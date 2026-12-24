package app

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"maps"
	"os"
	"slices"
	"strings"
	"text/tabwriter"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/privacy"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// PurgeUsage documents `messora purge`.
const PurgeUsage = `usage:
  messora purge company --company <id or slug> [--accounts] [--execute]
  messora purge account --account <id or e-mail> [--execute]

Deletes a company or an account for good: every row, stored file and search
document, and an account's Sign in with Apple authorization. Without
--execute nothing changes: it prints what would be deleted.

--accounts also purges the accounts whose only company is this one.

Refused: the first company, an active company (suspend it first), a company
with issued invoices or received payments, platform admins, and the only
owner of a company. No e-mail or webhook is sent. It runs here with the
worker's settings, not in the worker.
`

// RunPurge runs `messora purge`.
func RunPurge(ctx context.Context, args []string) error {
	req, which, err := parsePurge(args)
	if err != nil {
		_, _ = fmt.Fprintf(os.Stderr, "%v\n\n%s", err, PurgeUsage)
		return err
	}
	cfg, log, err := bootstrap(config.RoleWorker)
	if err != nil {
		return reportFatal(log, err)
	}
	pool, err := openAppPool(ctx, cfg, config.RoleWorker, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer pool.Close()
	sys, err := openSystemPool(ctx, cfg, config.RoleWorker, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer sys.Close()
	rdb, err := openRedis(ctx, cfg, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer rdb.Close()
	svc, err := newServices(cfg, pool, rdb, log)
	if err != nil {
		return reportFatal(log, err)
	}
	svc.privacy.SetSystemPool(sys)
	if err := purge(ctx, svc.privacy, sys, req, which, os.Stdout); err != nil {
		_, _ = fmt.Fprintln(os.Stderr, err)
		return err
	}
	return nil
}

// parsePurge reads the arguments: the request without its target, and the
// target as typed.
func parsePurge(args []string) (privacy.PurgeRequest, string, error) {
	var req privacy.PurgeRequest
	if len(args) == 0 || (args[0] != privacy.PurgeCompany && args[0] != privacy.PurgeAccount) {
		return req, "", errors.New("say what to purge: company or account")
	}
	req.Kind = args[0]
	fs := flag.NewFlagSet("purge "+req.Kind, flag.ContinueOnError)
	fs.SetOutput(io.Discard)
	which := fs.String(req.Kind, "", "")
	fs.BoolVar(&req.Execute, "execute", false, "")
	if req.Kind == privacy.PurgeCompany {
		fs.BoolVar(&req.IncludeAccounts, "accounts", false, "")
	}
	if err := fs.Parse(args[1:]); err != nil {
		return req, "", err
	}
	if fs.NArg() > 0 {
		return req, "", fmt.Errorf("unknown argument %q", fs.Arg(0))
	}
	if strings.TrimSpace(*which) == "" {
		return req, "", fmt.Errorf("--%s is missing", req.Kind)
	}
	return req, strings.TrimSpace(*which), nil
}

// purge finds the target, runs the purge and prints its report.
func purge(ctx context.Context, svc *privacy.Service, sys *pgxpool.Pool, req privacy.PurgeRequest, which string, out io.Writer) error {
	q := `SELECT id FROM tenants WHERE id::text = lower($1) OR slug = lower($1)`
	if req.Kind == privacy.PurgeAccount {
		q = `SELECT id FROM users WHERE id::text = lower($1) OR lower(email::text) = lower($1)`
	}
	err := sys.QueryRow(tenant.System(ctx), q, which).Scan(&req.Target)
	if errors.Is(err, pgx.ErrNoRows) {
		return fmt.Errorf("no %s %q", req.Kind, which)
	}
	if err != nil {
		return err
	}
	rep, err := svc.Purge(ctx, req)
	if err != nil {
		return err
	}
	printPurge(out, req, req.Target, rep)
	return nil
}

func printPurge(out io.Writer, req privacy.PurgeRequest, id uuid.UUID, rep privacy.PurgeReport) {
	verb := "Dry run: nothing was changed. A purge would delete"
	if req.Execute {
		verb = "Purged"
	}
	_, _ = fmt.Fprintf(out, "%s %s %s:\n\n", verb, req.Kind, id)
	w := tabwriter.NewWriter(out, 0, 0, 2, ' ', 0)
	for _, t := range slices.Sorted(maps.Keys(rep.Tables)) {
		_, _ = fmt.Fprintf(w, "  %s\t%d\n", t, rep.Tables[t])
	}
	_, _ = fmt.Fprintf(w, "\nrows\t%d\n", rep.Rows)
	_, _ = fmt.Fprintf(w, "stored files\t%d (%d bytes)\n", rep.Files.Count, rep.Files.Bytes)
	search := "no search engine"
	if rep.SearchDocuments != nil {
		search = fmt.Sprint(*rep.SearchDocuments)
	}
	_, _ = fmt.Fprintf(w, "search documents\t%s\n", search)
	if req.Kind == privacy.PurgeCompany {
		_, _ = fmt.Fprintf(w, "accounts\t%d of %d whose only company this is\n", rep.Accounts, rep.SoleAccounts)
	}
	_ = w.Flush()
	if req.Execute {
		return
	}
	if len(rep.Blockers) > 0 {
		_, _ = fmt.Fprintln(out, "\nIt would be refused:")
		for _, b := range rep.Blockers {
			_, _ = fmt.Fprintf(out, "  - %s\n", b)
		}
		return
	}
	_, _ = fmt.Fprintln(out, "\nRun it again with --execute to delete all of this for good.")
}
