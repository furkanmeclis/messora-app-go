package app

import (
	"context"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"

	"golang.org/x/sync/errgroup"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/answerreview"
	"github.com/furkanmeclis/messora-app-go/internal/modules/assistant"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation"
	"github.com/furkanmeclis/messora-app-go/internal/modules/autoreply"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/clickfix"
	"github.com/furkanmeclis/messora-app-go/internal/modules/colleagues"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
	"github.com/furkanmeclis/messora-app-go/internal/modules/departments"
	"github.com/furkanmeclis/messora-app-go/internal/modules/iys"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/offers"
	"github.com/furkanmeclis/messora-app-go/internal/modules/routines"
	"github.com/furkanmeclis/messora-app-go/internal/modules/search"
	"github.com/furkanmeclis/messora-app-go/internal/modules/sla"
	"github.com/furkanmeclis/messora-app-go/internal/modules/support"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/health"
	"github.com/furkanmeclis/messora-app-go/internal/platform/metrics"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/scheduler"
)

// PeriodicJobs is the schedule. Every job runs once per active tenant
// (scheduler fan-out) except the platform jobs, which run once.
func PeriodicJobs() []scheduler.Job {
	return []scheduler.Job{
		{Name: "outbox_cleanup", Every: time.Hour, TaskType: queue.TypeOutboxCleanup, Platform: true},
		// The uptime monitor and the status page.
		{Name: "status_monitor", Every: time.Minute, TaskType: queue.TypeStatusMonitor, Platform: true},
		{Name: "identity_cleanup", Every: time.Hour, TaskType: queue.TypeIdentityCleanup},
		{Name: "campaigns_due", Every: time.Minute, TaskType: campaigns.TypeStartDue},
		{Name: "campaign_reaper", Every: time.Minute, TaskType: campaigns.TypeReaper},
		// İYS: send due opt-out reports, escalate those near the deadline.
		{Name: "iys_reports", Every: 15 * time.Minute, TaskType: iys.TypeReportsTick},
		// AI knowledge base: websites due to be read again, lost reads.
		{Name: "knowledge_tick", Every: 5 * time.Minute, TaskType: knowledge.TypeTick},
		// Files of the assistant: of deleted chats, unsent, expired, lost.
		{Name: "assistant_files_tick", Every: 15 * time.Minute, TaskType: assistant.TypeFilesTick},
		// ClickFix connections that are over: not activated, ended, plan.
		{Name: "clickfix_tick", Every: 5 * time.Minute, TaskType: clickfix.TypeTick},
		{Name: "campaign_analytics_reconcile", Every: 5 * time.Minute, TaskType: campaigns.TypeAnalyticsReconcile},
		{Name: "offers_tick", Every: time.Minute, TaskType: offers.TypeTick},
		{Name: "automation_reaper", Every: time.Minute, TaskType: automation.TypeReaper},
		{Name: "automation_scan", Every: time.Minute, TaskType: automation.TypeScan},
		{Name: "webhook_cleanup", Every: 6 * time.Hour, TaskType: webhooks.TypeCleanup},
		{Name: "whatsapp_token_check", Every: 6 * time.Hour, TaskType: channels.TypeTokenCheck},
		{Name: "whatsapp_signal_sync", Every: time.Hour, TaskType: channels.TypeSignalSync},
		{Name: "whatsapp_template_sync", Every: time.Hour, TaskType: channels.TypeTemplateSync},
		// Numbers that stay in the WhatsApp Business app: contacts and
		// history requests Meta has not accepted yet, for a day.
		{Name: "whatsapp_smb_sync_watchdog", Every: time.Minute, TaskType: channels.TypeSMBSyncWatchdog},
		{Name: "whatsapp_coexistence_sweep", Every: time.Minute, TaskType: messaging.TypeCoexistenceSweep},
		// Raw webhooks: deleted people, then the old ones.
		{Name: "whatsapp_webhook_cleanup", Every: 6 * time.Hour, TaskType: messaging.TypeWebhookCleanup},
		{Name: "meta_cost_reconcile", Every: 24 * time.Hour, TaskType: channels.TypeCostReconcile},
		{Name: "ai_attribution_reconcile", Every: time.Hour, TaskType: ai.TypeAttributionReconcile},
		{Name: "contact_import_retention", Every: 6 * time.Hour, TaskType: contacts.TypeImportRetention},
		// Deleted contacts leave the trash for good after 30 days.
		{Name: "contact_trash_purge", Every: 6 * time.Hour, TaskType: contacts.TypeTrashPurge},
		// Questions between members that are due (a lost task), and old ones.
		{Name: "colleague_questions", Every: time.Hour, TaskType: colleagues.TypeSweep},
		// Reviews of the team's answers, where they are on; old ones go.
		{Name: "answer_reviews", Every: time.Hour, TaskType: answerreview.TypeSweep},
		// What Ora does by itself: due routines, lost runs; and old ones.
		{Name: "assistant_routines", Every: time.Minute, TaskType: routines.TypeTick},
		{Name: "assistant_routine_retention", Every: 24 * time.Hour, TaskType: routines.TypeRetention},
		// Settled questions of the AI to the team are kept for 180 days.
		{Name: "team_question_retention", Every: 24 * time.Hour, TaskType: conversations.TypeTeamQuestionRetention},
		// Customers who wait too long, conversations nobody has taken.
		{Name: "conversations_waiting", Every: time.Minute, TaskType: conversations.TypeWaitingTick},
		// Customer messages whose decision (automatic or real) got lost.
		{Name: "autoreply_sweep", Every: time.Minute, TaskType: autoreply.TypeSweep},
		// Search: per tenant, rebuild old documents and expire old
		// messages; once, index settings and deleted workspaces' purge.
		{Name: "search_reconcile", Every: time.Hour, TaskType: search.TypeReconcile},
		{Name: "search_maintenance", Every: time.Hour, TaskType: queue.TypeSearchMaintenance, Platform: true},
		// Billing: trial end, renewals, reminders, grace and read-only.
		{Name: "billing_tick", Every: 15 * time.Minute, TaskType: billing.TypeTick},
		// Support: tickets waiting too long for the customer close, unsent
		// uploads go.
		{Name: "support_tick", Every: time.Hour, TaskType: support.TypeTick},
		// The platform's inbox: e-mail tickets close, KVKK deadlines alert.
		{Name: "support_inbox_tick", Every: time.Hour, TaskType: queue.TypeSupportInboxTick, Platform: true},
		// Company data requests: due exports and erasures start, expired
		// export links are removed, the KVKK deadline alerts.
		{Name: "privacy_tick", Every: time.Minute, TaskType: queue.TypePrivacyTick, Platform: true},
		// The referral programme: holds that ended are decided, pending
		// rewards granted.
		{Name: "referrals_tick", Every: time.Hour, TaskType: queue.TypeReferralsTick, Platform: true},
		// Provider credits: the remainders of lots past their expiry are
		// written off (an expire entry each).
		{Name: "partner_credits_expire", Every: 5 * time.Minute, TaskType: queue.TypePartnersExpire, Platform: true},
		// The website's index status in Search Console: a run starts when
		// the admin asked for one or the last is an hour old.
		{Name: "google_index_tick", Every: time.Minute, TaskType: queue.TypeGoogleIndexTick, Platform: true},
		// The website's Search Console and Analytics figures, stored per
		// day: the last days again every night at 00:00 UTC or when the
		// admin asks, and the backfill of older days part by part.
		{Name: "google_data_tick", Every: time.Minute, TaskType: queue.TypeGoogleDataTick, Platform: true},
		// Completed sign-ups with analytics consent: the sign_up event.
		{Name: "google_signups_tick", Every: time.Minute, TaskType: queue.TypeGoogleSignupsTick, Platform: true},
		// Notification e-mail digests (hourly/daily, and what quiet hours
		// held back) and the notification retention.
		{Name: "notification_digest", Every: 15 * time.Minute, TaskType: notify.TypeDigest},
		{Name: "notification_retention", Every: 24 * time.Hour, TaskType: notify.TypeRetention},
		// Departments mode: the classifier call log keeps 30 days.
		// Departments mode: members without activity go offline.
		{Name: "department_presence_sweep", Every: time.Minute, TaskType: departments.TypePresenceSweep},
		// SLA clocks: pauses, warnings, breaches and closing windows.
		{Name: "sla_tick", Every: time.Minute, TaskType: sla.TypeTick},
		{Name: "department_classifier_retention", Every: 24 * time.Hour, TaskType: departments.TypeClassifierRetention},
		// The TCMB exchange rate: once per bulletin, checked hourly.
		{Name: "billing_fx_fetch", Every: time.Hour, TaskType: billing.TypeFXFetch, Platform: true},
		// The published prices of Meta and the AI providers: each once a
		// day, a failed one every hour.
		{Name: "price_check", Every: time.Hour, TaskType: queue.TypePriceCheck, Platform: true},
		// The companies' messages per day, for the admin panel.
		{Name: "tenant_activity", Every: 15 * time.Minute, TaskType: queue.TypeTenantActivity, Platform: true},
		// Custom domains waiting for their TXT record are re-checked, and
		// verified ones once a day.
		{Name: "domain_verify", Every: 10 * time.Minute, TaskType: queue.TypeDomainVerify, Platform: true},
	}
}

// RunScheduler enqueues periodic tasks while holding the leader lease.
func RunScheduler(ctx context.Context) error {
	cfg, log, err := bootstrap(config.RoleScheduler)
	if err != nil {
		return reportFatal(log, err)
	}
	rdb, err := openRedis(ctx, cfg, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer rdb.Close()

	reg := metrics.NewRegistry(Version, string(config.RoleScheduler))
	reg.MustRegister(metrics.NewRedisUpGauge(rdb))
	client := queue.NewClient(rdb)
	defer client.Close()

	s, err := scheduler.New(rdb, client, PeriodicJobs(), scheduler.Options{Logger: log, Registerer: reg})
	if err != nil {
		return reportFatal(log, err)
	}
	ready := health.NewChecker(2*time.Second).Add("redis", health.Redis(rdb))

	g, gctx := errgroup.WithContext(ctx)
	g.Go(func() error { return s.Run(gctx) })
	g.Go(func() error {
		return serve(gctx, internalServer(cfg.InternalAddr, reg, ready), cfg.ShutdownTimeout, log, "internal")
	})
	if err := g.Wait(); err != nil {
		return reportFatal(log, err)
	}
	flushTracing()
	log.Info("stopped")
	return nil
}
