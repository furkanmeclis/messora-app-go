//go:build integration

package app

import (
	"context"
	"testing"

	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/prometheus/client_golang/prometheus"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// startTestWorker runs the parts of RunWorker that a campaign and the inbox
// need, wired the same way.
func startTestWorker(t *testing.T, h *harness, cfg *config.Config, svc *services, _ *pgxpool.Pool, probe *latencyProbe) func() {
	log := testutil.DiscardLogger()
	client := queue.NewClient(h.rdb)
	router := outbox.NewRouter()
	router.Handle(outbox.TaskTopicPrefix, probe.publisher(outbox.TaskPublisher(client)))
	router.Handle(realtime.TopicPrefix, widgetRefreshTrigger(realtime.Publisher(probe.realtimeServer(t)), client, log))
	relay := outbox.NewRelay(h.sys, router, outbox.RelayOptions{Logger: log, Registerer: prometheus.NewRegistry()})
	mux := asynq.NewServeMux()
	slots := workersOptions(cfg.Worker)
	slots.Logger = log
	limiter := queue.NewLimiters(slots, svc.fairness.TenantShare)
	mux.Use(probe.middleware, queue.TenantMiddleware, limiter.Middleware)
	svc.messaging.SetSendMetrics(messaging.NewSendMetrics(prometheus.NewRegistry()))
	registerMessaging(mux, svc.messaging, svc.contacts)
	registerSignals(mux, svc.channels, svc.messaging, svc.campaigns, log)
	registerCampaigns(mux, svc.campaigns, svc.messaging, log)
	registerAutomations(mux, svc.automation, log)
	registerWebhooks(mux, svc.webhooks, log)
	registerNotify(mux, svc.notify, log)
	registerAutoReplies(mux, svc.autoReplies)
	srv := queue.NewWorkers(h.rdb, slots)
	if err := srv.Start(mux); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() { defer close(done); _ = relay.Run(ctx) }()
	return func() { cancel(); srv.Shutdown(); <-done; _ = client.Close() }
}
