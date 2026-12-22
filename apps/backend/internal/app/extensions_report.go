package app

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/user"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/extensions"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/platformcfg"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tracing"
)

// ExtensionsReportUsage is the help of `messora admin extensions-report`.
const ExtensionsReportUsage = `usage: messora admin extensions-report [--tenant <id or slug>] [--json] [--install [--yes]]

Lists, per workspace, the built-in extensions (Public API, Webhook, AI
agents, MCP and its packs, the AI assistant) the owner would have to
install by hand to keep what the workspace has and uses today. Read-only:
it installs and changes nothing (docs/EXTENSIONS.md §15).

--install plans installing, per workspace, the listed built-ins the plan
offers (included or owned), each after what it requires; purchasable and
hidden ones are left to the owner. While a platform switch (mcp_server,
ai_assistant) is off, the built-ins it hides, and what requires them,
wait for it: not installed, not a failure. Without --yes it is a dry run
and changes nothing. With --yes it installs them (no privacy consent is
recorded for anyone), writes a platform audit entry per installation
naming the OS user and host that ran it, and exits non-zero when any
install, audit entry or workspace read failed.
`

// errHandInstallsFailed is the exit error of an install run with failures.
var errHandInstallsFailed = errors.New("some hand installs failed")

// RunAdminExtensionsReport prints the hand-install report. It connects
// as messora_app on a read-only pool (every transaction read-only), reads
// the workspaces as platform work and each workspace's rows under its own
// tenant; logs go to standard error, the report to standard output. Only
// --install --yes opens a pool that writes.
func RunAdminExtensionsReport(ctx context.Context, args []string) error {
	fs := flag.NewFlagSet("admin extensions-report", flag.ContinueOnError)
	fs.Usage = func() { _, _ = fmt.Fprint(os.Stderr, ExtensionsReportUsage) }
	which := fs.String("tenant", "", "workspace ID or slug (default: every workspace)")
	asJSON := fs.Bool("json", false, "print JSON instead of the table")
	install := fs.Bool("install", false, "install the listed built-ins the plan offers (a dry run without --yes)")
	yes := fs.Bool("yes", false, "with --install: install for real")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if *yes && !*install {
		_, _ = fmt.Fprint(os.Stderr, "messora admin extensions-report: --yes needs --install\n\n"+ExtensionsReportUsage)
		return errors.New("--yes without --install")
	}
	cfg, log, err := bootstrapTo(config.RoleWorker, os.Stderr)
	if err != nil {
		return reportFatal(log, err)
	}
	dsn, err := cfg.Database.AppDSN()
	if err != nil {
		return reportFatal(log, err)
	}
	open := func(readOnly bool) (*pgxpool.Pool, error) {
		return database.Open(ctx, database.PoolOptions{DSN: dsn, MaxConns: 2, ApplicationName: "messora-extensions-report",
			Traced: tracing.Enabled(), TenantScoped: true, ReadOnly: readOnly}, dependencyTimeout, log)
	}
	ro, err := open(true)
	if err != nil {
		return reportFatal(log, err)
	}
	defer ro.Close()
	var rw *pgxpool.Pool
	if *install && *yes {
		if rw, err = open(false); err != nil {
			return reportFatal(log, err)
		}
		defer rw.Close()
	}
	err = extensionsReport(ctx, reportRun{RO: ro, RW: rw, Which: *which, JSON: *asJSON, Install: *install, Operator: operator(), Log: log}, os.Stdout)
	if err != nil {
		_, _ = fmt.Fprintln(os.Stderr, "messora admin extensions-report:", err)
	}
	return err
}

// reportRun is one run of the report command.
type reportRun struct {
	// RO is the read-only pool the report reads; RW, set only to install
	// (--install --yes), the pool that writes.
	RO, RW  *pgxpool.Pool
	Which   string
	JSON    bool
	Install bool
	// Operator names who ran the command in the audit entries
	// (operator()).
	Operator string
	Log      *slog.Logger
}

// operator is who runs the command, for the audit entries: the OS user
// and the host ("user@host"), or what of them is known.
func operator() string {
	name := os.Getenv("USER")
	if u, err := user.Current(); err == nil && u.Username != "" {
		name = u.Username
	}
	if name == "" {
		name = "unknown"
	}
	if host, err := os.Hostname(); err == nil && host != "" {
		return name + "@" + host
	}
	return name
}

// extensionsReport reads the report on the read-only pool and prints it,
// or with Install its hand installs: planned (no RW: a dry run) or done
// through extensions.Service.InstallIncluded on RW. An install run with a
// failure returns errHandInstallsFailed after printing.
func extensionsReport(ctx context.Context, r reportRun, out io.Writer) error {
	rep, err := extensions.HandInstallReport(ctx, r.RO, entitlements.NewDBProvider(r.RO, entitlements.NewSettingsProvider(r.RO)), r.Which, time.Now())
	if err != nil {
		return err
	}
	if !r.Install {
		if r.JSON {
			return rep.WriteJSON(out)
		}
		return rep.WriteText(out)
	}
	run := rep.InstallPlan(ctx, platformcfg.NewSource(r.RO).Flag)
	if r.RW != nil {
		planDB := entitlements.NewDBProvider(r.RW, entitlements.NewSettingsProvider(r.RW))
		svc := extensions.New(r.RW, extensions.Options{Plans: func() entitlements.Provider { return planDB }, Logger: r.Log,
			Invalidate: planDB.Invalidate, Flag: platformcfg.NewSource(r.RW).Flag})
		run = extensions.RunHandInstalls(ctx, run, r.Operator, svc.InstallIncluded, extensions.RecordHandInstall(r.RW))
		// The plans read the installations: drop every cached one. Other
		// processes follow within their cache's TTL (docs/EXTENSIONS.md §15.3).
		planDB.InvalidateAll()
	}
	if r.JSON {
		err = run.WriteJSON(out)
	} else {
		err = run.WriteText(out)
	}
	if err != nil {
		return err
	}
	if n := run.Failed(); n > 0 {
		return fmt.Errorf("%w: %d", errHandInstallsFailed, n)
	}
	return nil
}
