package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/sync/errgroup"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/answerreview"
	"github.com/furkanmeclis/messora-app-go/internal/modules/assistant"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/modules/autoreply"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/clickfix"
	"github.com/furkanmeclis/messora-app-go/internal/modules/colleagues"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
	"github.com/furkanmeclis/messora-app-go/internal/modules/departments"
	"github.com/furkanmeclis/messora-app-go/internal/modules/google"
	"github.com/furkanmeclis/messora-app-go/internal/modules/iys"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge"
	"github.com/furkanmeclis/messora-app-go/internal/modules/library"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/offers"
	"github.com/furkanmeclis/messora-app-go/internal/modules/partners"
	"github.com/furkanmeclis/messora-app-go/internal/modules/privacy"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/referrals"
	"github.com/furkanmeclis/messora-app-go/internal/modules/search"
	"github.com/furkanmeclis/messora-app-go/internal/modules/sla"
	"github.com/furkanmeclis/messora-app-go/internal/modules/status"
	"github.com/furkanmeclis/messora-app-go/internal/modules/support"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/centrifugo"
	"github.com/furkanmeclis/messora-app-go/internal/platform/health"
	"github.com/furkanmeclis/messora-app-go/internal/platform/metrics"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/scheduler"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tracing"
)

// outboxRetention is how long published outbox rows are kept for debugging.
const outboxRetention = 7 * 24 * time.Hour

// RunWorker processes queued tasks and relays the outbox.
func RunWorker(ctx context.Context) error {
	cfg, log, err := bootstrap(config.RoleWorker)
	if err != nil {
		return reportFatal(log, err)
	}
	cfg.Database.MaxConns = workerConns(cfg.Database.MaxConns, workersOptions(cfg.Worker).Slots())
	pool, err := openAppPool(ctx, cfg, config.RoleWorker, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer pool.Close()
	// The outbox relay and the outbox cleanup cover every tenant.
	sysPool, err := openSystemPool(ctx, cfg, config.RoleWorker, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer sysPool.Close()
	rdb, err := openRedis(ctx, cfg, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer rdb.Close()

	reg := metrics.NewRegistry(Version, string(config.RoleWorker))
	insp := queue.NewInspector(rdb)
	defer insp.Close()
	reg.MustRegister(metrics.NewPoolCollector(pool), metrics.NewRedisUpGauge(rdb), queue.NewStatsCollector(insp, queue.AllQueues))
	taskMetrics := queue.NewMetrics(reg)

	client := queue.NewClient(rdb)
	defer client.Close()

	router := outbox.NewRouter()
	router.Handle(outbox.TaskTopicPrefix, outbox.TaskPublisher(client))
	cf, err := centrifugo.New(cfg.Centrifugo)
	if err != nil {
		return reportFatal(log, err)
	}
	router.Handle(realtime.TopicPrefix, widgetRefreshTrigger(realtime.Publisher(cf), client, log))
	router.Handle(realtime.PlatformTopicPrefix, realtime.PlatformPublisher(cf))
	relay := outbox.NewRelay(sysPool, router, outbox.RelayOptions{Logger: log.With("component", "outbox"), Registerer: reg})

	svc, err := newServices(cfg, pool, rdb, log)
	if err != nil {
		return reportFatal(log, err)
	}

	mux := asynq.NewServeMux()
	// Every handler runs as its task's tenant (queue.TenantMiddleware;
	// tasks without one are refused unless they are platform tasks), and no
	// tenant holds more than its share of this process's handler slots
	// (queue.Limiters, fairness setting).
	slots := workersOptions(cfg.Worker)
	limiter := queue.NewLimiters(slots, svc.fairness.TenantShare)
	limiter.Register(reg)
	mux.Use(taskMetrics.Middleware, tracing.TaskMiddleware, svc.errors.TaskMiddleware, queue.TenantMiddleware, limiter.Middleware)
	alerts.SetDefault(svc.alerts)
	// The uptime monitor and the status page.
	mux.Handle(status.TypeMonitor, monitorHandler(newMonitor(svc, pool, rdb, insp, cf, log), log))
	// Periodic jobs run once per active tenant: the scheduler enqueues one
	// fan-out per slot, which lists the tenants on the system pool.
	mux.Handle(queue.TypeTenantFanOut, scheduler.FanOutHandler(func(ctx context.Context) ([]uuid.UUID, error) {
		return tenant.ListActive(ctx, sysPool)
	}, client, log))
	mux.Handle(queue.TypeOutboxCleanup, outbox.CleanupHandler(sysPool, outboxRetention, log))
	mux.HandleFunc(queue.TypeIdentityCleanup, func(ctx context.Context, _ *asynq.Task) error {
		sessions, keys, err := svc.identity.Cleanup(ctx)
		if err != nil {
			return err
		}
		// The platform admin panel's sessions belong to no tenant.
		platform, err := svc.identity.CleanupPlatform(ctx)
		if err == nil {
			log.InfoContext(ctx, "identity cleanup finished", "sessions_deleted", sessions, "idempotency_keys_deleted", keys,
				"platform_sessions_deleted", platform)
		}
		return err
	})

	// Each number's ceiling is the throughput Meta reports for it (80 when unknown).
	svc.messaging.SetThrottle(svc.throttle)
	svc.messaging.SetSendMetrics(messaging.NewSendMetrics(reg))
	registerMessaging(mux, svc.messaging, svc.contacts)
	registerSignals(mux, svc.channels, svc.messaging, svc.campaigns, log)
	registerTemplateFiles(mux, svc.library, log)
	registerCampaigns(mux, svc.campaigns, svc.messaging, log)
	// İYS reports: an approval or an automatic opt-out wakes the sender;
	// the 15-minute tick retries and escalates.
	mux.HandleFunc(iys.TypeReport, func(ctx context.Context, _ *asynq.Task) error {
		_, err := svc.iys.SendReports(ctx)
		return err
	})
	mux.HandleFunc(iys.TypeReportsTick, func(ctx context.Context, _ *asynq.Task) error {
		return svc.iys.Tick(ctx)
	})
	registerKnowledge(mux, svc.knowledge)
	registerAssistantFiles(mux, svc.assistantFiles)
	if err := mountForWorker(svc, pool, rdb, insp, cf, log); err != nil {
		return reportFatal(log, err)
	}
	registerRoutines(mux, svc.routines)
	mux.HandleFunc(clickfix.TypeTick, func(ctx context.Context, _ *asynq.Task) error { return svc.clickfix.Tick(ctx) })
	mux.HandleFunc(offers.TypeTick, func(ctx context.Context, _ *asynq.Task) error {
		n, err := svc.offers.Tick(ctx)
		if n > 0 {
			log.InfoContext(ctx, "offers changed status", "count", n)
		}
		return err
	})
	registerAutomations(mux, svc.automation, log)
	mux.HandleFunc(channels.TypeTokenCheck, func(ctx context.Context, _ *asynq.Task) error {
		// Problems are recorded on the accounts; a failed run is simply
		// repeated by the next one.
		if err := svc.channels.CheckTokens(ctx); err != nil {
			log.WarnContext(ctx, "whatsapp token check", "err", err)
		}
		return nil
	})
	registerWebhooks(mux, svc.webhooks, log)
	mux.HandleFunc(conversations.TypeAIReply, func(ctx context.Context, t *asynq.Task) error {
		var p conversations.AIReplyPayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return svc.inbox.HandleAIReply(ctx, p.ConversationID, p.MessageID)
	})
	mux.HandleFunc(conversations.TypeHeldReply, func(ctx context.Context, t *asynq.Task) error {
		var p conversations.HeldReplyPayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return svc.inbox.HandleHeldReply(ctx, p.MessageID)
	})
	registerAutoReplies(mux, svc.autoReplies)
	mux.HandleFunc(ai.TypeClassifyReply, func(ctx context.Context, t *asynq.Task) error {
		var p struct {
			ClassificationID uuid.UUID `json:"classification_id"`
		}
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return svc.ai.RunClassification(ctx, p.ClassificationID)
	})
	mux.HandleFunc(ai.TypeAttributionReconcile, func(ctx context.Context, _ *asynq.Task) error {
		n, err := svc.ai.ReconcileAttribution(ctx)
		if n > 0 {
			log.InfoContext(ctx, "ai usage attributed to campaigns", "count", n)
		}
		return err
	})
	mux.HandleFunc(contacts.TypeImportRetention, func(ctx context.Context, _ *asynq.Task) error {
		n, err := svc.contacts.ExpireImports(ctx, contacts.ImportRetention)
		if n > 0 {
			log.InfoContext(ctx, "old contact imports removed", "count", n)
		}
		return err
	})
	mux.HandleFunc(contacts.TypeTrashPurge, func(ctx context.Context, _ *asynq.Task) error {
		n, err := svc.contacts.PurgeTrash(ctx, contacts.TrashRetention)
		if n > 0 {
			log.InfoContext(ctx, "contacts left the trash for good", "count", n)
		}
		return err
	})
	mux.HandleFunc(conversations.TypeWaitingTick, func(ctx context.Context, _ *asynq.Task) error {
		_, err := svc.inbox.AnnounceWaiting(ctx)
		return errors.Join(err, svc.inbox.SweepTeamQuestions(ctx))
	})
	mux.HandleFunc(conversations.TypeTeamQuestionRetention, func(ctx context.Context, _ *asynq.Task) error {
		return svc.inbox.ForgetTeamQuestions(ctx)
	})
	mux.HandleFunc(conversations.TypeTeamQuestion, func(ctx context.Context, t *asynq.Task) error {
		var p conversations.TeamQuestionPayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return svc.inbox.HandleTeamQuestion(ctx, p.QuestionID)
	})
	mux.HandleFunc(colleagues.TypeLook, func(ctx context.Context, t *asynq.Task) error {
		var p colleagues.LookPayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return svc.colleagues.Look(ctx, p.QuestionID)
	})
	mux.HandleFunc(answerreview.TypeSweep, func(ctx context.Context, _ *asynq.Task) error { return svc.reviews.Sweep(ctx) })
	mux.HandleFunc(colleagues.TypeSweep, func(ctx context.Context, _ *asynq.Task) error { return svc.colleagues.Sweep(ctx) })
	mux.HandleFunc(conversations.TypeTellTeam, func(ctx context.Context, t *asynq.Task) error {
		var n conversations.TeamNotice
		if err := json.Unmarshal(t.Payload(), &n); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return svc.inbox.TellTeam(ctx, n)
	})
	mux.HandleFunc(billing.TypeTick, func(ctx context.Context, _ *asynq.Task) error {
		res, err := svc.billing.Tick(ctx)
		if len(res.Transitions)+len(res.Issued)+len(res.Reminders) > 0 {
			log.InfoContext(ctx, "billing", "transitions", res.Transitions, "issued", res.Issued, "reminders", res.Reminders)
		}
		return err
	})
	mux.HandleFunc(support.TypeTick, func(ctx context.Context, _ *asynq.Task) error {
		n, err := svc.support.AutoClose(ctx)
		if n > 0 {
			log.InfoContext(ctx, "support tickets closed automatically", "count", n)
		}
		// How often members opened which module is kept 90 days.
		_, uerr := svc.feedback.CleanUsage(ctx)
		return errors.Join(err, uerr)
	})
	registerPrivacy(mux, svc.privacy, sysPool, client, log)
	mux.HandleFunc(partners.TypeExpire, func(ctx context.Context, _ *asynq.Task) error {
		res, err := svc.partners.ExpireDue(ctx)
		if res.Credits > 0 {
			log.InfoContext(ctx, "partner credits expired", "customers", res.Customers, "credits", res.Credits)
		}
		// Sends whose outcome stayed unknown for seven days give their
		// credits back.
		rel, rerr := svc.partners.ReleaseUnsettled(ctx)
		if rel.Sends > 0 {
			log.InfoContext(ctx, "partner sends released (outcome unknown)", "sends", rel.Sends, "credits", rel.Credits)
		}
		return errors.Join(err, rerr)
	})
	mux.HandleFunc(google.TypeIndexTick, func(ctx context.Context, _ *asynq.Task) error {
		res, err := svc.google.IndexTick(ctx)
		if res.Ran {
			log.InfoContext(ctx, "google index status", "pages", res.Pages, "inspected", res.Inspected)
		}
		return err
	})
	mux.HandleFunc(google.TypeDataTick, func(ctx context.Context, _ *asynq.Task) error {
		res, err := svc.google.DataTick(ctx)
		for _, r := range res {
			log.InfoContext(ctx, "google figures stored", "service", r.Service, "parts", r.Parts, "rows", r.Rows, "calls", r.Calls)
		}
		return err
	})
	mux.HandleFunc(google.TypeSignupsTick, func(ctx context.Context, _ *asynq.Task) error {
		n, err := svc.google.SignupsTick(ctx)
		if n > 0 {
			log.InfoContext(ctx, "sign_up events sent to google analytics", "count", n)
		}
		return err
	})
	mux.HandleFunc(referrals.TypeTick, func(ctx context.Context, _ *asynq.Task) error {
		res, err := svc.referrals.Tick(ctx)
		if res != (referrals.TickResult{}) {
			log.InfoContext(ctx, "referrals", "qualified", res.Qualified, "review", res.Review, "cancelled", res.Cancelled,
				"rejected", res.Rejected, "granted", res.Granted, "waiting", res.Waiting)
		}
		return err
	})
	mux.HandleFunc(support.TypeInboxTick, func(ctx context.Context, _ *asynq.Task) error {
		closed, alerted, err := svc.support.InboxTick(ctx)
		if closed+alerted > 0 {
			log.InfoContext(ctx, "support inbox", "closed", closed, "deadline_alerts", alerted)
		}
		return err
	})
	mux.HandleFunc(queue.TypeDomainVerify, func(ctx context.Context, _ *asynq.Task) error {
		n, err := svc.platform.RecheckPendingDomains(ctx)
		if n > 0 {
			log.InfoContext(ctx, "custom domains verified", "count", n)
		}
		if err != nil {
			return err
		}
		dropped, err := svc.platform.RecheckVerifiedDomains(ctx)
		for _, host := range dropped {
			log.WarnContext(ctx, "custom domain no longer served: its TXT record is missing", "host", host)
		}
		return err
	})
	mux.HandleFunc(queue.TypeTenantActivity, func(ctx context.Context, _ *asynq.Task) error {
		_, err := svc.platform.CountActivity(ctx, sysPool)
		return err
	})
	mux.HandleFunc(queue.TypePriceCheck, func(ctx context.Context, _ *asynq.Task) error {
		return svc.prices.Tick(ctx)
	})
	mux.HandleFunc(billing.TypeFXFetch, func(ctx context.Context, _ *asynq.Task) error {
		applied, err := svc.billing.FetchFX(ctx)
		if err != nil {
			// The last rate stays in effect; the next run tries again.
			log.WarnContext(ctx, "TCMB rates", "err", err)
			return nil
		}
		if applied {
			log.InfoContext(ctx, "TCMB rate applied")
		}
		return nil
	})
	mux.HandleFunc(billing.TypeNotify, func(ctx context.Context, t *asynq.Task) error {
		return svc.billing.HandleNotify(ctx, t.Payload())
	})
	registerNotify(mux, svc.notify, log)
	mux.HandleFunc(contacts.TypeImport, func(ctx context.Context, t *asynq.Task) error {
		var p struct {
			ImportID uuid.UUID `json:"import_id"`
		}
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return svc.contacts.Run(ctx, p.ImportID)
	})

	registerSearch(mux, svc.indexer, sysPool, log)
	registerDepartments(mux, svc.router, svc.departments, log)
	mux.HandleFunc(sla.TypeTick, func(ctx context.Context, _ *asynq.Task) error {
		res, err := svc.sla.Tick(ctx)
		if res.Breached+res.Warned+res.Windows > 0 {
			log.InfoContext(ctx, "sla tick", "breached", res.Breached, "warned", res.Warned, "windows", res.Windows)
		}
		return err
	})
	// Changed records reach the search engine through search_outbox
	// (triggers) and this relay; tasks are tenant-tagged, so the fair share
	// above applies to indexing too.
	searchRelay := search.NewRelay(sysPool, client, svc.indexer.Engine(), search.RelayOptions{Logger: log.With("component", "search"), Registerer: reg})

	slots.ShutdownTimeout, slots.Logger, slots.OnArchived = cfg.ShutdownTimeout, log.With("component", "asynq"), opsFailedJobHint(pool, log)
	srv := queue.NewWorkers(rdb, slots)

	ready := health.NewChecker(2*time.Second).
		Add("postgres", health.Postgres(pool)).
		Add("schema", health.Schema(pool)).
		Add("redis", health.Redis(rdb)).
		Add("storage", svc.stores.Check).
		AddOptional("search", svc.indexer.Engine().Check)

	g, gctx := errgroup.WithContext(ctx)
	g.Go(func() error {
		if err := srv.Start(mux); err != nil {
			return err
		}
		log.Info("worker processing", "queues", cfg.Worker.Queues, "concurrency", cfg.Worker.Concurrency,
			"interactive_concurrency", cfg.Worker.InteractiveConcurrency)
		<-gctx.Done()
		// Shutdown stops pulling new tasks and waits up to ShutdownTimeout
		// for running handlers; unfinished tasks are returned to the queue.
		srv.Shutdown()
		return nil
	})
	g.Go(func() error { return relay.Run(gctx) })
	g.Go(func() error { return searchRelay.Run(gctx) })
	g.Go(func() error {
		return serve(gctx, internalServer(cfg.InternalAddr, reg, ready), cfg.ShutdownTimeout, log, "internal")
	})
	if err := g.Wait(); err != nil && !errors.Is(err, context.Canceled) {
		return reportFatal(log, err)
	}
	flushTracing()
	log.Info("stopped")
	return nil
}

// workersOptions are the handler slots of the configuration.
func workersOptions(c config.WorkerConfig) queue.WorkersOptions {
	return queue.WorkersOptions{ServerOptions: queue.ServerOptions{Concurrency: c.Concurrency, Queues: c.Queues}, Interactive: c.InteractiveConcurrency}
}

// registerMessaging wires the WhatsApp task handlers.
func registerMessaging(mux *asynq.ServeMux, m *messaging.Service, cts *contacts.Service) {
	idFrom := func(t *asynq.Task, key string) (uuid.UUID, error) {
		var p map[string]string
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return uuid.Nil, fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		id, err := uuid.Parse(p[key])
		if err != nil {
			return uuid.Nil, fmt.Errorf("%w: bad %s", asynq.SkipRetry, key)
		}
		return id, nil
	}
	retry := func(err error) error {
		var r *messaging.ErrRetry
		if errors.As(err, &r) {
			return &queue.RetryAfterError{After: r.After, Reason: r.Reason}
		}
		return err
	}
	mux.HandleFunc(messaging.TypeSend, func(ctx context.Context, t *asynq.Task) error {
		id, err := idFrom(t, "message_id")
		if err != nil {
			return err
		}
		return retry(m.Send(ctx, id))
	})
	mux.HandleFunc(messaging.TypeWebhook, func(ctx context.Context, t *asynq.Task) error {
		id, err := idFrom(t, "event_id")
		if err != nil {
			return err
		}
		n, _ := asynq.GetRetryCount(ctx)
		maxN, _ := asynq.GetMaxRetry(ctx)
		return retry(m.ProcessWebhook(ctx, id, n, maxN+1))
	})
	mux.HandleFunc(messaging.TypeHistoryImport, func(ctx context.Context, t *asynq.Task) error {
		var p struct {
			PhoneNumberID string `json:"phone_number_id"`
		}
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return m.ImportCoexistence(ctx, p.PhoneNumberID)
	})
	mux.HandleFunc(messaging.TypeCoexistenceSweep, func(ctx context.Context, _ *asynq.Task) error {
		return m.SweepCoexistence(ctx)
	})
	mux.HandleFunc(messaging.TypePastOptOutRequests, func(ctx context.Context, _ *asynq.Task) error {
		_, err := m.RecordPastOptOutRequests(ctx)
		return err
	})
	mux.HandleFunc(messaging.TypeWebhookCleanup, func(ctx context.Context, _ *asynq.Task) error {
		_, err := cts.CleanWebhooks(ctx)
		return errors.Join(m.CleanWebhookEvents(ctx), err)
	})
	for _, typ := range []string{messaging.TypeMediaDownload, messaging.TypeHistoryMedia} {
		mux.HandleFunc(typ, func(ctx context.Context, t *asynq.Task) error {
			id, err := idFrom(t, "media_id")
			if err != nil {
				return err
			}
			return retry(m.DownloadMedia(ctx, id))
		})
	}
	mux.HandleFunc(messaging.TypeMediaDelete, func(ctx context.Context, t *asynq.Task) error {
		var p struct {
			StorageKey string `json:"storage_key"`
		}
		if err := json.Unmarshal(t.Payload(), &p); err != nil || p.StorageKey == "" {
			return fmt.Errorf("media delete without a storage key: %w", asynq.SkipRetry)
		}
		return m.DeleteMedia(ctx, p.StorageKey)
	})
	mux.HandleFunc(messaging.TypeStopDisconnected, func(ctx context.Context, t *asynq.Task) error {
		id, err := idFrom(t, "message_id")
		if err != nil {
			return err
		}
		return m.StopDisconnected(ctx, id)
	})
	mux.HandleFunc(messaging.TypeMarkRead, func(ctx context.Context, t *asynq.Task) error {
		id, err := idFrom(t, "conversation_id")
		if err != nil {
			return err
		}
		return m.MarkRead(ctx, id)
	})
	mux.HandleFunc(messaging.TypeLinkPreview, func(ctx context.Context, t *asynq.Task) error {
		id, err := idFrom(t, "message_id")
		if err != nil {
			return err
		}
		return m.FetchLinkPreview(ctx, id)
	})
}

// registerSignals wires Meta's account signals, cost reconciliation and the
// user-preference event.
// registerTemplateFiles finds the library files of templates after a sync.
func registerTemplateFiles(mux *asynq.ServeMux, lib *library.Service, log *slog.Logger) {
	mux.HandleFunc(channels.TypeTemplateFiles, func(ctx context.Context, t *asynq.Task) error {
		var p struct {
			AccountID uuid.UUID `json:"account_id"`
		}
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return err
		}
		// The next hourly sync looks again.
		if err := lib.FillTemplateFiles(ctx, p.AccountID); err != nil {
			log.WarnContext(ctx, "library files of templates", "err", err)
		}
		return nil
	})
}

func registerSignals(mux *asynq.ServeMux, ch *channels.Service, m *messaging.Service, camp *campaigns.Service, log *slog.Logger) {
	mux.HandleFunc(channels.TypeSignalSync, func(ctx context.Context, t *asynq.Task) error {
		var p struct {
			AccountID *uuid.UUID `json:"account_id"`
		}
		_ = json.Unmarshal(t.Payload(), &p) // empty payload (scheduler) = every account
		// Problems are logged; the next hourly run repeats the sync.
		if err := ch.SyncSignals(ctx, p.AccountID); err != nil {
			log.WarnContext(ctx, "whatsapp signal sync", "err", err)
		}
		// A number's quality may have dropped: campaign spam protection.
		if err := camp.ProtectActive(ctx); err != nil {
			log.WarnContext(ctx, "campaign protection after signal sync", "err", err)
		}
		return nil
	})
	mux.HandleFunc(channels.TypeTemplateSync, func(ctx context.Context, t *asynq.Task) error {
		var p struct {
			AccountID *uuid.UUID `json:"account_id"`
		}
		_ = json.Unmarshal(t.Payload(), &p) // empty payload (scheduler) = every account
		// Problems are logged; the next hourly run repeats the sync.
		if err := ch.SyncAccountTemplates(ctx, p.AccountID); err != nil {
			log.WarnContext(ctx, "whatsapp template sync", "err", err)
			return nil
		}
		if p.AccountID == nil {
			return nil
		}
		// A template may have been paused or lost quality: campaign spam
		// protection.
		if err := camp.ProtectActive(ctx); err != nil {
			log.WarnContext(ctx, "campaign protection after template sync", "err", err)
		}
		return nil
	})
	mux.HandleFunc(channels.TypeConfirmDisconnect, func(ctx context.Context, t *asynq.Task) error {
		var r channels.DisconnectReport
		if err := json.Unmarshal(t.Payload(), &r); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		after, err := ch.ConfirmDisconnect(ctx, r)
		if err == nil && after > 0 {
			return &queue.RetryAfterError{After: after, Reason: "Meta has not confirmed that the account is disconnected"}
		}
		return err
	})
	mux.HandleFunc(channels.TypeSMBSyncWatchdog, func(ctx context.Context, _ *asynq.Task) error {
		// Runs every minute, so a failed run is repaired by the next.
		if err := ch.WatchCoexistence(ctx); err != nil {
			log.WarnContext(ctx, "coexistence watchdog", "err", err)
		}
		return nil
	})
	mux.HandleFunc(channels.TypeCostReconcile, func(ctx context.Context, _ *asynq.Task) error {
		// Every run re-reads the last days, so a failed one is repaired by the next.
		if err := ch.ReconcileCosts(ctx, time.Now()); err != nil {
			log.WarnContext(ctx, "meta cost reconciliation", "err", err)
		}
		return nil
	})
	mux.HandleFunc(messaging.TypeUserPreference, func(ctx context.Context, t *asynq.Task) error {
		// Recorded in meta_user_preferences; here it becomes the contact's
		// "stopped marketing in WhatsApp" flag.
		var e messaging.UserPreferenceEvent
		if err := json.Unmarshal(t.Payload(), &e); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return m.ApplyUserPreference(ctx, e)
	})
}

// campaignEngine is what the campaign tasks call (*campaigns.Service).
type campaignEngine interface {
	Materialize(ctx context.Context, id uuid.UUID) error
	Dispatch(ctx context.Context, id uuid.UUID, gen int32) error
	ResumeAfterReconnect(ctx context.Context, accountID uuid.UUID) error
	CategoryPaused(ctx context.Context, id uuid.UUID) error
	StartDue(ctx context.Context) (int, error)
	ReconcileCounters(ctx context.Context) (int, error)
	RunExport(ctx context.Context, exportID uuid.UUID) error
	RunComparisonExport(ctx context.Context, id uuid.UUID) error
	Reap(ctx context.Context, send func(context.Context, uuid.UUID) error) (int, error)
}

// registerCampaigns wires the campaign engine's task handlers.
func registerCampaigns(mux *asynq.ServeMux, c campaignEngine, m *messaging.Service, log *slog.Logger) {
	type payload struct {
		CampaignID uuid.UUID `json:"campaign_id"`
		Gen        int32     `json:"gen"`
	}
	// Handlers run at the same time: each call has its own payload.
	decode := func(t *asynq.Task) (p payload, err error) {
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return p, fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return p, nil
	}
	mux.HandleFunc(campaigns.TypeMaterialize, func(ctx context.Context, t *asynq.Task) error {
		p, err := decode(t)
		if err != nil {
			return err
		}
		return c.Materialize(ctx, p.CampaignID)
	})
	mux.HandleFunc(campaigns.TypeDispatch, func(ctx context.Context, t *asynq.Task) error {
		p, err := decode(t)
		if err != nil {
			return err
		}
		return c.Dispatch(ctx, p.CampaignID, p.Gen)
	})
	mux.HandleFunc(campaigns.TypeResumeReconnected, func(ctx context.Context, t *asynq.Task) error {
		var r struct {
			AccountID uuid.UUID `json:"account_id"`
		}
		if err := json.Unmarshal(t.Payload(), &r); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return c.ResumeAfterReconnect(ctx, r.AccountID)
	})
	mux.HandleFunc(campaigns.TypeCategoryPaused, func(ctx context.Context, t *asynq.Task) error {
		p, err := decode(t)
		if err != nil {
			return err
		}
		return c.CategoryPaused(ctx, p.CampaignID)
	})
	mux.HandleFunc(campaigns.TypeStartDue, func(ctx context.Context, _ *asynq.Task) error {
		n, err := c.StartDue(ctx)
		if n > 0 {
			log.InfoContext(ctx, "scheduled campaigns started", "count", n)
		}
		return err
	})
	mux.HandleFunc(campaigns.TypeAnalyticsReconcile, func(ctx context.Context, _ *asynq.Task) error {
		n, err := c.ReconcileCounters(ctx)
		if n > 0 {
			log.WarnContext(ctx, "campaign counters repaired", "campaigns", n)
		}
		return err
	})
	mux.HandleFunc(campaigns.TypeExport, func(ctx context.Context, t *asynq.Task) error {
		var e struct {
			ExportID uuid.UUID `json:"export_id"`
		}
		if err := json.Unmarshal(t.Payload(), &e); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return c.RunExport(ctx, e.ExportID)
	})
	mux.HandleFunc(campaigns.TypeComparisonExport, func(ctx context.Context, t *asynq.Task) error {
		var e struct {
			ExportID uuid.UUID `json:"export_id"`
		}
		if err := json.Unmarshal(t.Payload(), &e); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return c.RunComparisonExport(ctx, e.ExportID)
	})
	mux.HandleFunc(campaigns.TypeReaper, func(ctx context.Context, _ *asynq.Task) error {
		n, err := c.Reap(ctx, m.Send)
		if n > 0 {
			log.WarnContext(ctx, "campaign reaper repaired work left by a stopped worker", "items", n)
		}
		return err
	})
}

// registerWebhooks wires outgoing webhook fan-out, delivery and retention.
func registerWebhooks(mux *asynq.ServeMux, w *webhooks.Service, log *slog.Logger) {
	idFrom := func(t *asynq.Task, key string) (uuid.UUID, error) {
		var p map[string]string
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return uuid.Nil, fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		id, err := uuid.Parse(p[key])
		if err != nil {
			return uuid.Nil, fmt.Errorf("%w: bad %s", asynq.SkipRetry, key)
		}
		return id, nil
	}
	mux.HandleFunc(webhooks.TypeFanOut, func(ctx context.Context, t *asynq.Task) error {
		id, err := idFrom(t, "event_id")
		if err != nil {
			return err
		}
		_, err = w.FanOut(ctx, id)
		return err
	})
	mux.HandleFunc(webhooks.TypeDeliver, func(ctx context.Context, t *asynq.Task) error {
		id, err := idFrom(t, "delivery_id")
		if err != nil {
			return err
		}
		return w.Deliver(ctx, id)
	})
	mux.HandleFunc(webhooks.TypeCleanup, func(ctx context.Context, _ *asynq.Task) error {
		n, err := w.Cleanup(ctx, webhooks.Retention)
		if n > 0 {
			log.InfoContext(ctx, "webhook cleanup finished", "events_deleted", n)
		}
		return err
	})
}

// registerSearch wires the search indexing tasks.
// Without an engine they finish at once: there is nothing to index into.
func registerSearch(mux *asynq.ServeMux, x *search.Indexer, sysPool *pgxpool.Pool, log *slog.Logger) {
	enabled := x.Engine() != nil
	mux.HandleFunc(search.TypeSync, func(ctx context.Context, t *asynq.Task) error {
		if !enabled {
			return nil
		}
		var p search.SyncPayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return x.Sync(ctx, p.Items, false)
	})
	mux.HandleFunc(search.TypeReindex, func(ctx context.Context, _ *asynq.Task) error {
		if !enabled {
			return nil
		}
		n, err := x.Reindex(ctx)
		if err == nil {
			log.InfoContext(ctx, "search reindex finished", "documents", n)
		}
		return err
	})
	mux.HandleFunc(search.TypeReconcile, func(ctx context.Context, _ *asynq.Task) error {
		reindexed, err := x.Reconcile(ctx)
		if reindexed {
			log.InfoContext(ctx, "search documents rebuilt by the reconcile job")
		}
		return err
	})
	mux.HandleFunc(queue.TypeSearchMaintenance, func(ctx context.Context, _ *asynq.Task) error {
		n, err := search.Maintain(ctx, x.Engine(), sysPool)
		if n > 0 {
			log.InfoContext(ctx, "search documents of deleted workspaces purged", "workspaces", n)
		}
		return err
	})
}

// registerAutomations wires the automation engine's task handlers.
func registerAutomations(mux *asynq.ServeMux, a *automation.Service, log *slog.Logger) {
	runID := func(t *asynq.Task) (uuid.UUID, error) {
		var p struct {
			RunID uuid.UUID `json:"run_id"`
		}
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return uuid.Nil, fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return p.RunID, nil
	}
	mux.HandleFunc(trigger.TypeEvaluate, func(ctx context.Context, t *asynq.Task) error {
		var e trigger.Event
		if err := json.Unmarshal(t.Payload(), &e); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return a.Evaluate(ctx, e)
	})
	run := func(ctx context.Context, t *asynq.Task) error {
		id, err := runID(t)
		if err != nil {
			return err
		}
		err = a.Run(ctx, id)
		if errors.Is(err, automation.ErrRetriesExhausted) {
			// The run is marked failed; archiving the task puts it on the
			// failed jobs page (dead-letter queue).
			return fmt.Errorf("%w: run %s: %w", asynq.SkipRetry, id, err)
		}
		return err
	}
	mux.HandleFunc(automation.TypeRun, run)
	mux.HandleFunc(automation.TypeResume, run)
	mux.HandleFunc(automation.TypeScan, func(ctx context.Context, _ *asynq.Task) error {
		n, err := a.Scan(ctx)
		if n > 0 {
			log.InfoContext(ctx, "time-based automation triggers fired", "runs", n)
		}
		return err
	})
	mux.HandleFunc(automation.TypeReaper, func(ctx context.Context, _ *asynq.Task) error {
		n, err := a.Reap(ctx)
		if n > 0 {
			log.WarnContext(ctx, "automation reaper restarted runs", "runs", n)
		}
		return err
	})
}

// opsFailedJobHint tells the operations center that a job reached the dead
// letter (its alerts count failed jobs), as an ops.updated hint.
func opsFailedJobHint(pool *pgxpool.Pool, log *slog.Logger) func(context.Context, string) {
	return func(ctx context.Context, taskType string) {
		ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		if err := realtime.PublishOps(ctx, pool, realtime.OpsSectionAlerts); err != nil {
			log.WarnContext(ctx, "could not announce a failed job", "task_type", taskType, "err", err)
		}
	}
}

// registerNotify handles the notification tasks (docs/NOTIFICATIONS.md).
// registerDepartments wires the routing tasks of Departments mode.
func registerDepartments(mux *asynq.ServeMux, r *departments.Router, d *departments.Service, log *slog.Logger) {
	skip := func(err error) error {
		if errors.Is(err, departments.ErrBadPayload) {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return err
	}
	mux.HandleFunc(departments.TypeRoute, func(ctx context.Context, t *asynq.Task) error {
		return skip(r.HandleRoute(ctx, t.Payload()))
	})
	mux.HandleFunc(departments.TypeRouteCap, func(ctx context.Context, t *asynq.Task) error {
		return skip(r.HandleReplyCap(ctx, t.Payload()))
	})
	mux.HandleFunc(departments.TypeRouteDeadline, func(ctx context.Context, t *asynq.Task) error {
		return skip(r.HandleRouteDeadline(ctx, t.Payload()))
	})
	mux.HandleFunc(departments.TypeRouteResume, func(ctx context.Context, t *asynq.Task) error {
		return skip(r.HandleRouteResume(ctx, t.Payload()))
	})
	mux.HandleFunc(departments.TypeRelease, func(ctx context.Context, t *asynq.Task) error {
		return r.HandleRelease(ctx, t.Payload())
	})
	mux.HandleFunc(departments.TypeBackfill, func(ctx context.Context, t *asynq.Task) error {
		return r.HandleBackfill(ctx, t.Payload())
	})
	mux.HandleFunc(departments.TypePresenceSweep, func(ctx context.Context, _ *asynq.Task) error {
		n, err := d.PresenceSweep(ctx)
		if n > 0 {
			log.InfoContext(ctx, "members marked offline", "count", n)
		}
		return err
	})
	mux.HandleFunc(departments.TypeDrain, func(ctx context.Context, t *asynq.Task) error {
		return skip(d.HandleDrain(ctx, t.Payload()))
	})
	mux.HandleFunc(departments.TypeClassifierRetention, func(ctx context.Context, _ *asynq.Task) error {
		removed, err := d.ClassifierRetention(ctx)
		if removed > 0 {
			log.InfoContext(ctx, "old classifier calls removed", "count", removed)
		}
		return err
	})
}

func registerNotify(mux *asynq.ServeMux, n *notify.Service, log *slog.Logger) {
	skip := func(err error) error {
		if errors.Is(err, notify.ErrBadPayload) {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return err
	}
	mux.HandleFunc(notify.TypeDeliver, func(ctx context.Context, t *asynq.Task) error {
		id, _ := asynq.GetTaskID(ctx)
		return skip(n.Deliver(ctx, t.Payload(), id))
	})
	mux.HandleFunc(notify.TypePush, func(ctx context.Context, t *asynq.Task) error {
		return skip(n.HandlePush(ctx, t.Payload()))
	})
	mux.HandleFunc(notify.TypeMobilePush, func(ctx context.Context, t *asynq.Task) error {
		return skip(n.HandleMobilePush(ctx, t.Payload()))
	})
	mux.HandleFunc(notify.TypeMobileReceipts, func(ctx context.Context, t *asynq.Task) error {
		return skip(n.HandleMobileReceipts(ctx, t.Payload()))
	})
	mux.HandleFunc(notify.TypeWidgetRefresh, func(ctx context.Context, _ *asynq.Task) error {
		_, err := n.HandleWidgetRefresh(ctx)
		return skip(err)
	})
	mux.HandleFunc(notify.TypeEmail, func(ctx context.Context, t *asynq.Task) error {
		return skip(n.HandleEmail(ctx, t.Payload()))
	})
	mux.HandleFunc(notify.TypeDigest, func(ctx context.Context, _ *asynq.Task) error {
		sent, err := n.Digest(ctx)
		if sent > 0 {
			log.InfoContext(ctx, "notification digests sent", "count", sent)
		}
		return err
	})
	mux.HandleFunc(notify.TypeRetention, func(ctx context.Context, _ *asynq.Task) error {
		removed, err := n.Retention(ctx)
		if removed > 0 {
			log.InfoContext(ctx, "old notifications removed", "count", removed)
		}
		return err
	})
}

// registerPrivacy registers the company data request jobs: the platform
// tick and the run of one request (an export or an erasure, on the system
// pool). A run is one task per attempt; a lost one is found by the tick.
func registerPrivacy(mux *asynq.ServeMux, svc *privacy.Service, sysPool *pgxpool.Pool, client *asynq.Client, log *slog.Logger) {
	svc.SetSystemPool(sysPool)
	svc.SetEnqueue(func(ctx context.Context, id uuid.UUID, attempt int32) error {
		payload, _ := json.Marshal(map[string]string{"request_id": id.String()})
		err := queue.Enqueue(ctx, client, privacy.TypeRun, payload, asynq.TaskID(fmt.Sprintf("privacy:run:%s:%d", id, attempt)),
			asynq.Timeout(privacy.StaleAfter-30*time.Minute), asynq.Retention(24*time.Hour))
		if errors.Is(err, queue.ErrDuplicate) {
			return nil
		}
		return err
	})
	svc.SetEnqueuePurge(purgeEnqueuer(client))
	mux.HandleFunc(privacy.TypePurge, func(ctx context.Context, t *asynq.Task) error {
		var p struct {
			RunID uuid.UUID `json:"run_id"`
		}
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return svc.RunPurge(ctx, p.RunID)
	})
	mux.HandleFunc(privacy.TypeContactExport, func(ctx context.Context, t *asynq.Task) error {
		var p struct {
			ExportID uuid.UUID `json:"export_id"`
		}
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return svc.RunContactExport(ctx, p.ExportID)
	})
	mux.HandleFunc(privacy.TypeTick, func(ctx context.Context, _ *asynq.Task) error {
		res, err := svc.Tick(ctx)
		if res != (privacy.TickResult{}) {
			log.InfoContext(ctx, "data requests", "started", res.Started, "retried", res.Retried, "failed", res.Failed,
				"expired", res.Expired, "deadline_alerts", res.Alerted, "accounts_erased", res.Accounts.Erased,
				"accounts_retried", res.Accounts.Retried, "accounts_failed", res.Accounts.Failed,
				"person_exports_removed", res.ContactExports, "purges", res.Purges, "purges_lost", res.LostPurges)
		}
		return err
	})
	mux.HandleFunc(privacy.TypeRun, func(ctx context.Context, t *asynq.Task) error {
		var p struct {
			RequestID uuid.UUID `json:"request_id"`
		}
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return svc.Run(ctx, p.RequestID)
	})
}

// purgeEnqueuer queues a purge run, one task per run (the API at once, the
// platform tick for one that was missed).
func purgeEnqueuer(client *asynq.Client) func(ctx context.Context, runID uuid.UUID) error {
	return func(ctx context.Context, runID uuid.UUID) error {
		payload, _ := json.Marshal(map[string]string{"run_id": runID.String()})
		err := queue.Enqueue(ctx, client, privacy.TypePurge, payload, asynq.TaskID("privacy:purge:"+runID.String()),
			asynq.Timeout(privacy.PurgeTimeout))
		if errors.Is(err, queue.ErrDuplicate) {
			return nil
		}
		return err
	}
}

// widgetRefreshTrigger publishes realtime events through next and, for a
// change of a conversation, queues the workspace's widget refresh push
// (notify.TypeWidgetRefresh), one task per workspace and minute. Queueing
// is best effort: it never holds up the realtime event.
func widgetRefreshTrigger(next outbox.BatchPublisher, client *asynq.Client, log *slog.Logger) outbox.BatchPublisher {
	return widgetRefresher{next, client, log}
}

type widgetRefresher struct {
	next   outbox.BatchPublisher
	client *asynq.Client
	log    *slog.Logger
}

func (w widgetRefresher) Publish(ctx context.Context, e outbox.Event) error {
	if err := w.next.Publish(ctx, e); err != nil {
		return err
	}
	if notify.IsWidgetChange(e) {
		w.refresh(ctx, e.TenantID)
	}
	return nil
}

func (w widgetRefresher) PublishBatch(ctx context.Context, events []outbox.Event) ([]error, error) {
	errs, err := w.next.PublishBatch(ctx, events)
	if err != nil {
		return nil, err
	}
	told := map[uuid.UUID]bool{}
	for i, e := range events {
		if errs[i] == nil && !told[e.TenantID] && notify.IsWidgetChange(e) {
			told[e.TenantID] = true
			w.refresh(ctx, e.TenantID)
		}
	}
	return errs, nil
}

func (w widgetRefresher) refresh(ctx context.Context, tenantID uuid.UUID) {
	err := queue.EnqueueFor(ctx, w.client, tenantID, notify.TypeWidgetRefresh, []byte("{}"),
		asynq.TaskID(notify.WidgetRefreshTaskID(tenantID, time.Now())), asynq.ProcessIn(notify.WidgetRefreshDelay))
	if err != nil && !errors.Is(err, queue.ErrDuplicate) {
		w.log.WarnContext(ctx, "widget refresh not queued", "tenant_id", tenantID, "error", err)
	}
}

// registerKnowledge handles the AI knowledge base's reads (docs/KNOWLEDGE.md).
func registerKnowledge(mux *asynq.ServeMux, svc *knowledge.Service) {
	mux.HandleFunc(knowledge.TypeRead, func(ctx context.Context, t *asynq.Task) error {
		var p knowledge.ReadPayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return svc.Read(ctx, p)
	})
	mux.HandleFunc(knowledge.TypeTick, func(ctx context.Context, _ *asynq.Task) error { return svc.Tick(ctx) })
	mux.HandleFunc(knowledge.TypeDeleteFiles, func(ctx context.Context, t *asynq.Task) error {
		var p knowledge.FilesPayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return svc.DeleteFiles(ctx, p)
	})
}

// registerAssistantFiles handles the files of the in-panel assistant
// (docs/ASSISTANT.md "Files").
func registerAssistantFiles(mux *asynq.ServeMux, files *assistant.Files) {
	mux.HandleFunc(assistant.TypeReadFile, func(ctx context.Context, t *asynq.Task) error {
		var p assistant.ReadFilePayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
		}
		return files.Read(ctx, p.FileID)
	})
	mux.HandleFunc(assistant.TypeFilesTick, func(ctx context.Context, _ *asynq.Task) error { return files.Tick(ctx) })
}

// registerAutoReplies registers what decides about customers' automatic
// messages after their arrival (docs/AUTO_REPLIES.md).
func registerAutoReplies(mux *asynq.ServeMux, svc *autoreply.Service) {
	for typ, run := range map[string]func(context.Context, uuid.UUID) error{
		autoreply.TypeRecheck: svc.Release,
		autoreply.TypeSettle:  svc.Recheck,
		autoreply.TypeAI:      svc.AskAI,
	} {
		mux.HandleFunc(typ, func(ctx context.Context, t *asynq.Task) error {
			var p autoreply.TaskPayload
			if err := json.Unmarshal(t.Payload(), &p); err != nil {
				return fmt.Errorf("%w: %w", asynq.SkipRetry, err)
			}
			return run(ctx, p.MessageID)
		})
	}
	mux.HandleFunc(autoreply.TypeSweep, func(ctx context.Context, _ *asynq.Task) error { return svc.Sweep(ctx) })
}
