package app

import (
	"context"
	"flag"
	"fmt"
	"os"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/extensions"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tracing"
)

// ExtensionsReportUsage is the help of `messora admin extensions-report`.
const ExtensionsReportUsage = `usage: messora admin extensions-report [--tenant <id or slug>] [--json]

Lists, per workspace, the built-in extensions (Public API, Webhook, AI
agents, MCP and its packs, the AI assistant) the owner would have to
install by hand to keep what the workspace has and uses today. Read-only:
it installs and changes nothing (docs/EXTENSIONS.md §15).
`

// RunAdminExtensionsReport prints the hand-install report. It connects
// as messora_app on a read-only pool (every transaction read-only), reads
// the workspaces as platform work and each workspace's rows under its own
// tenant; logs go to standard error, the report to standard output.
func RunAdminExtensionsReport(ctx context.Context, args []string) error {
	fs := flag.NewFlagSet("admin extensions-report", flag.ContinueOnError)
	fs.Usage = func() { _, _ = fmt.Fprint(os.Stderr, ExtensionsReportUsage) }
	which := fs.String("tenant", "", "workspace ID or slug (default: every workspace)")
	asJSON := fs.Bool("json", false, "print JSON instead of the table")
	if err := fs.Parse(args); err != nil {
		return err
	}
	cfg, log, err := bootstrapTo(config.RoleWorker, os.Stderr)
	if err != nil {
		return reportFatal(log, err)
	}
	dsn, err := cfg.Database.AppDSN()
	if err != nil {
		return reportFatal(log, err)
	}
	pool, err := database.Open(ctx, database.PoolOptions{DSN: dsn, MaxConns: 2, ApplicationName: "messora-extensions-report",
		Traced: tracing.Enabled(), TenantScoped: true, ReadOnly: true}, dependencyTimeout, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer pool.Close()
	plans := entitlements.NewDBProvider(pool, entitlements.NewSettingsProvider(pool))
	rep, err := extensions.HandInstallReport(ctx, pool, plans, *which, time.Now())
	if err != nil {
		_, _ = fmt.Fprintln(os.Stderr, "messora admin extensions-report:", err)
		return err
	}
	if *asJSON {
		return rep.WriteJSON(os.Stdout)
	}
	return rep.WriteText(os.Stdout)
}
