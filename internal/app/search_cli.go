package app

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/search"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// SearchUsage documents `messora search`.
const SearchUsage = `usage: messora search reindex [--tenant <id or slug>]

Rebuilds the search documents (docs/PHASE-18.md §P5) of one workspace or,
without --tenant, of every workspace that is not deleted. It applies the
index settings first and runs here, not in the worker; changes made while it
runs are indexed by the worker as usual. Needs MEILI_URL and MEILI_MASTER_KEY.
`

// RunSearch runs `messora search`.
func RunSearch(ctx context.Context, args []string) error {
	if len(args) == 0 || args[0] != "reindex" {
		_, _ = fmt.Fprint(os.Stderr, SearchUsage)
		return errors.New("missing sub-command")
	}
	fs := flag.NewFlagSet("search reindex", flag.ContinueOnError)
	which := fs.String("tenant", "", "workspace ID or slug (default: every workspace)")
	if err := fs.Parse(args[1:]); err != nil {
		return err
	}
	cfg, log, err := bootstrap(config.RoleWorker)
	if err != nil {
		return reportFatal(log, err)
	}
	if cfg.Search.URL == "" {
		return reportFatal(log, errors.New("MEILI_URL is not set: there is no search engine to index into"))
	}
	pool, err := openAppPool(ctx, cfg, config.RoleWorker, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer pool.Close()
	engine := search.NewEngine(search.EngineOptions{URL: cfg.Search.URL, MasterKey: cfg.Search.MasterKey.Reveal(),
		IndexPrefix: cfg.Search.IndexPrefix, Logger: log})
	if err := engine.EnsureIndexes(ctx); err != nil {
		return reportFatal(log, err)
	}
	ids, err := reindexTargets(ctx, pool, *which)
	if err != nil {
		return reportFatal(log, err)
	}
	return reportFatal(log, reindexTenants(ctx, search.NewIndexer(pool, engine, log), ids, os.Stdout))
}

// reindexTargets resolves --tenant (ID or slug), or lists every workspace
// that is not deleted.
func reindexTargets(ctx context.Context, pool *pgxpool.Pool, which string) ([]uuid.UUID, error) {
	sys := tenant.System(ctx)
	which = strings.TrimSpace(which)
	if which == "" {
		rows, err := pool.Query(sys, `SELECT id FROM tenants WHERE status <> 'deleted' ORDER BY created_at`)
		if err != nil {
			return nil, err
		}
		return pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
	}
	var id uuid.UUID
	err := pool.QueryRow(sys, `SELECT id FROM tenants WHERE (id::text = $1 OR slug = lower($1)) AND status <> 'deleted'`, which).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, fmt.Errorf("no workspace %q", which)
	}
	return []uuid.UUID{id}, err
}

func reindexTenants(ctx context.Context, x *search.Indexer, ids []uuid.UUID, out io.Writer) error {
	var failed int
	for _, id := range ids {
		n, err := x.Reindex(tenant.WithID(ctx, id))
		if err != nil {
			failed++
			_, _ = fmt.Fprintf(out, "%s: failed: %v\n", id, err)
			continue
		}
		_, _ = fmt.Fprintf(out, "%s: %d documents\n", id, n)
	}
	if failed > 0 {
		return fmt.Errorf("%d of %d workspaces failed", failed, len(ids))
	}
	return nil
}
