package app

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"log/slog"
	"runtime/debug"

	"github.com/go-chi/chi/v5"
	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5/pgxpool"
	goredis "github.com/redis/go-redis/v9"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/routines"
	"github.com/furkanmeclis/messora-app-go/internal/platform/centrifugo"
)

// mountForWorker gives the worker the assistant with its tools: a member's
// job runs there, and its tools are API operations, called in-process
// through the API guard as the member. Nothing listens on the router.
func mountForWorker(svc *services, pool *pgxpool.Pool, rdb goredis.UniversalClient, insp *asynq.Inspector, cf *centrifugo.Client, log *slog.Logger) error {
	if !svc.cfg.Centrifugo.HMACSecret.IsSet() {
		// Only the API issues realtime tokens and needs the real one; a worker
		// without it gets one nobody accepts.
		c := *svc.cfg
		c.Centrifugo.HMACSecret = config.Secret(rand.Text())
		svc.cfg = &c
	}
	// The API checks the same embedded spec when it starts; once is enough.
	embeddedSpecValid.Store(true)
	if err := mountAPI(chi.NewRouter(), svc, pool, newSystemHandler(pool, rdb, insp, cf, log), rdb, log); err != nil {
		return err
	}
	// Reading the spec leaves some hundred megabytes of garbage behind and
	// keeps about 25: the worker's container also runs the document readers.
	debug.FreeOSMemory()
	return nil
}

// registerRoutines registers what Ora does by itself (docs/ASSISTANT.md
// "Ora's own work").
func registerRoutines(mux *asynq.ServeMux, svc *routines.Service) {
	mux.HandleFunc(routines.TypeTick, func(ctx context.Context, _ *asynq.Task) error { return svc.Tick(ctx) })
	mux.HandleFunc(routines.TypeRetention, func(ctx context.Context, _ *asynq.Task) error { return svc.Forget(ctx) })
	mux.HandleFunc(routines.TypeRun, func(ctx context.Context, t *asynq.Task) error {
		var p routines.RunPayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return svc.Run(ctx, p.RunID)
	})
}
