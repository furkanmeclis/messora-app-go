package app

import (
	"context"
	"log/slog"
	"net"
	"os"
	"strconv"

	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5/pgxpool"
	goredis "github.com/redis/go-redis/v9"

	"github.com/furkanmeclis/messora-app-go/internal/modules/status"
	"github.com/furkanmeclis/messora-app-go/internal/modules/system"
	"github.com/furkanmeclis/messora-app-go/internal/platform/centrifugo"
	"github.com/furkanmeclis/messora-app-go/internal/platform/health"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Where the monitor looks on the worker's file system (docker-compose.yml
// mounts the backup sidecar's work volume read-only at BackupMarkerDir).
const (
	BackupMarkerDir = "/var/lib/messora/backup"
	MediaDir        = "/var/lib/messora/media"
)

// existing returns dir when it exists, else "".
func existing(dir string) string {
	if st, err := os.Stat(dir); err == nil && st.IsDir() {
		return dir
	}
	return ""
}

// newMonitor wires the uptime monitor to the worker's components
// (docs/OPERATIONS.md "İzleme").
func newMonitor(svc *services, pool *pgxpool.Pool, rdb goredis.UniversalClient, insp *asynq.Inspector, cf *centrifugo.Client,
	log *slog.Logger) *status.Monitor {
	jobs := system.NewFailedJobs(insp)
	disk := existing(MediaDir)
	if disk == "" {
		disk = "/"
	}
	deps := status.Deps{
		Postgres:   health.Postgres(pool),
		Redis:      health.Redis(rdb),
		Storage:    svc.stores.Check,
		Worker:     system.WorkerCheck(insp),
		Scheduler:  system.SchedulerCheck(rdb),
		Centrifugo: system.CentrifugoCheck(cf),
		Pending:    system.Pending(insp),
		FailedJobs: func() (int, error) {
			counts, err := jobs.Count(system.PlatformScope())
			total := 0
			for _, n := range counts {
				total += n
			}
			return total, err
		},
		BackupDir: existing(BackupMarkerDir),
		DiskPath:  disk,
	}
	if svc.mail != nil {
		deps.SMTP = func(ctx context.Context) (string, bool) {
			v, err := svc.mail.PlatformView(tenant.System(ctx), svc.queries)
			if err != nil || v.Source == "none" || v.Host == "" {
				return "", false
			}
			return net.JoinHostPort(v.Host, strconv.Itoa(v.Port)), true
		}
	}
	m := status.NewMonitor(svc.status, deps, svc.hosts, svc.alerts, log)
	// Retention of the other operations tables rides on the monitor.
	m.AddMaintenance(svc.alerts.Prune)
	m.AddMaintenance(svc.errors.Prune)
	m.AddMaintenance(svc.mobile.Prune)
	return m
}

// monitorHandler runs the monitor (the scheduler enqueues it every minute).
func monitorHandler(m *status.Monitor, log *slog.Logger) asynq.HandlerFunc {
	return func(ctx context.Context, _ *asynq.Task) error {
		rep, err := m.Run(ctx)
		if len(rep.Transitions) > 0 {
			log.InfoContext(ctx, "monitor", "transitions", len(rep.Transitions), "alerts", len(rep.Alerts))
		}
		return err
	}
}
