package app

import (
	"cmp"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"sync/atomic"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/hibiken/asynq"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	goredis "github.com/redis/go-redis/v9"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/answerreview"
	"github.com/furkanmeclis/messora-app-go/internal/modules/approvals"
	"github.com/furkanmeclis/messora-app-go/internal/modules/assistant"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation"
	"github.com/furkanmeclis/messora-app-go/internal/modules/autoreply"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/clickfix"
	"github.com/furkanmeclis/messora-app-go/internal/modules/colleagues"
	"github.com/furkanmeclis/messora-app-go/internal/modules/commerce"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
	"github.com/furkanmeclis/messora-app-go/internal/modules/credits"
	"github.com/furkanmeclis/messora-app-go/internal/modules/departments"
	"github.com/furkanmeclis/messora-app-go/internal/modules/errtrack"
	"github.com/furkanmeclis/messora-app-go/internal/modules/extensions"
	"github.com/furkanmeclis/messora-app-go/internal/modules/feedback"
	"github.com/furkanmeclis/messora-app-go/internal/modules/google"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/iys"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge"
	"github.com/furkanmeclis/messora-app-go/internal/modules/library"
	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/memory"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/mobileapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/offers"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ops"
	"github.com/furkanmeclis/messora-app-go/internal/modules/partners"
	"github.com/furkanmeclis/messora-app-go/internal/modules/plans"
	"github.com/furkanmeclis/messora-app-go/internal/modules/platform"
	"github.com/furkanmeclis/messora-app-go/internal/modules/presence"
	"github.com/furkanmeclis/messora-app-go/internal/modules/pricewatch"
	"github.com/furkanmeclis/messora-app-go/internal/modules/privacy"
	"github.com/furkanmeclis/messora-app-go/internal/modules/quickreplies"
	"github.com/furkanmeclis/messora-app-go/internal/modules/quiethours"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/referrals"
	"github.com/furkanmeclis/messora-app-go/internal/modules/routines"
	"github.com/furkanmeclis/messora-app-go/internal/modules/search"
	"github.com/furkanmeclis/messora-app-go/internal/modules/settings"
	"github.com/furkanmeclis/messora-app-go/internal/modules/sla"
	"github.com/furkanmeclis/messora-app-go/internal/modules/status"
	"github.com/furkanmeclis/messora-app-go/internal/modules/support"
	"github.com/furkanmeclis/messora-app-go/internal/modules/system"
	"github.com/furkanmeclis/messora-app-go/internal/modules/tickets"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/apidocs"
	"github.com/furkanmeclis/messora-app-go/internal/platform/apiguard"
	"github.com/furkanmeclis/messora-app-go/internal/platform/centrifugo"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/fairness"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer"
	"github.com/furkanmeclis/messora-app-go/internal/platform/platformcfg"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/platform/turnstile"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Aliases give each embedded module handler a distinct field name.
type (
	identityHandler     = identity.Handler
	settingsHandler     = settings.Handler
	auditHandler        = audit.Handler
	systemHandler       = system.Handler
	channelsHandler     = channels.Handler
	messagesHandler     = messaging.Handler
	contactsHandler     = contacts.Handler
	campaignHandler     = campaigns.Handler
	realtimeHandler     = realtime.Handler
	inboxHandler        = conversations.Handler
	webhooksHandler     = webhooks.Handler
	automationHandler   = automation.Handler
	offersHandler       = offers.Handler
	quickRepliesHandler = quickreplies.Handler
	consentHandler      = consent.Handler
	aiHandler           = ai.Handler
	opsHandler          = ops.Handler
	platformHandler     = platform.Handler
	plansHandler        = plans.Handler
	billingHandler      = billing.Handler
	libraryHandler      = library.Handler
	supportHandler      = support.Handler
	feedbackHandler     = feedback.Handler
	notifyHandler       = notify.Handler
	statusHandler       = status.Handler
	alertsHandler       = alerts.Handler
	errorsHandler       = errtrack.Handler
	searchHandler       = search.Handler
	mcpHandler          = mcp.Handler
	assistantHandler    = assistant.Handler
	quietHandler        = quiethours.Handler
	autoReplyHandler    = autoreply.Handler
	privacyHandler      = privacy.Handler
	referralsHandler    = referrals.Handler
	partnersHandler     = partners.Handler
	googleHandler       = google.Handler
	pricewatchHandler   = pricewatch.Handler
	marketHandler       = extensions.Handler
	mobileHandler       = mobileapp.Handler
	approvalsHandler    = approvals.Handler
	departmentsHandler  = departments.Handler
	presenceHandler     = presence.Handler
	colleaguesHandler   = colleagues.Handler
	reviewHandler       = answerreview.Handler
	routinesHandler     = routines.Handler
	memoryHandler       = memory.Handler
	ticketsHandler      = tickets.Handler
	commerceHandler     = commerce.Handler
	slaHandler          = sla.Handler
	iysHandler          = iys.Handler
	knowledgeHandler    = knowledge.Handler
	clickfixHandler     = clickfix.Handler
)

// apiServer composes every module handler into api.ServerInterface; the
// compiler guarantees each spec operation has an implementation.
type apiServer struct {
	*identityHandler
	*settingsHandler
	*auditHandler
	*systemHandler
	*channelsHandler
	*messagesHandler
	*contactsHandler
	*campaignHandler
	*realtimeHandler
	*inboxHandler
	*webhooksHandler
	*automationHandler
	*offersHandler
	*quickRepliesHandler
	*consentHandler
	*aiHandler
	*opsHandler
	*platformHandler
	*plansHandler
	*billingHandler
	*libraryHandler
	*supportHandler
	*feedbackHandler
	*notifyHandler
	*statusHandler
	*alertsHandler
	*errorsHandler
	*searchHandler
	*mcpHandler
	*assistantHandler
	*quietHandler
	*autoReplyHandler
	*privacyHandler
	*referralsHandler
	*partnersHandler
	*googleHandler
	*marketHandler
	*pricewatchHandler
	*mobileHandler
	*approvalsHandler
	*departmentsHandler
	*presenceHandler
	*colleaguesHandler
	*reviewHandler
	*routinesHandler
	*memoryHandler
	*ticketsHandler
	*commerceHandler
	*slaHandler
	*iysHandler
	*knowledgeHandler
	*clickfixHandler
}

var _ api.ServerInterface = apiServer{}

// mfaEnrolmentOps are reachable while a mandatory second factor is not set up.
var mfaEnrolmentOps = []string{"getMe", "logout", "reauthenticate", "startTotpSetup", "confirmTotp", "getAuthCapabilities", "getAppearance", "getLogo",
	"getPlatformMe", "platformLogout", "startPlatformTotpSetup", "confirmPlatformTotp"}

// services holds what the API and CLI commands need.
type services struct {
	cfg      *config.Config
	throttle *messaging.Throttle
	limits   *notify.Limits
	quiet    *quiethours.Service
	// autoReplies recognises automatic greeting and away messages
	// (docs/AUTO_REPLIES.md).
	autoReplies *autoreply.Service
	identity    *identity.Service
	settings    *settings.Store
	mail        *settings.Mail // nil when a test injects its own mailer
	queries     *db.Queries
	channels    *channels.Service
	messaging   *messaging.Service
	contacts    *contacts.Service
	campaigns   *campaigns.Service
	offers      *offers.Service
	inbox       *conversations.Service
	webhooks    *webhooks.Service
	automation  *automation.Service
	ai          *ai.Service
	stores      *storage.Stores
	// tenants maps request hosts to tenants (tenant_domains).
	tenants *tenant.Resolver
	// hosts are the platform's own addresses (base domain, admin host).
	hosts    tenant.Hosts
	platform *platform.Service
	// mcp is the MCP server, created with the API routes (mountAPI).
	mcp *mcp.Service
	// fairness holds the noisy-neighbour limits (platform setting).
	fairness *fairness.Source
	// runtime holds the admin panel's runtime settings.
	runtime *platformcfg.Source
	// plans answers each tenant's plan (docs/ENTITLEMENTS.md). Read
	// through planOf, so tests can replace it after the API is mounted.
	plans entitlements.Provider
	// planDB is the plan table provider behind plans (invalidated by the
	// platform panel); credits the AI credit ledger; plansSvc the plan
	// pages of workspaces and of the platform panel.
	planDB   *entitlements.DBProvider
	credits  *credits.Service
	plansSvc *plans.Service
	// billing is subscriptions, proformas, transfers and the message
	// balance (docs/BILLING.md).
	billing *billing.Service
	// library is the company media library (docs/LIBRARY.md).
	library *library.Service
	// support is support tickets and feedback (docs/SUPPORT.md).
	support *support.Service
	// feedback is the feedback engine (docs/SUPPORT.md "Feedback engine").
	feedback *feedback.Service
	// privacy is the company data requests (export, anonymization,
	// deletion; docs/PHASE-19.md P1).
	privacy *privacy.Service
	// referrals is the referral programme (docs/BILLING.md "Referral
	// programme").
	referrals *referrals.Service
	// partners is the notification provider programme: applications,
	// sub-customers, the credit ledger and the template tariff
	// (docs/PARTNERS.md).
	partners *partners.Service
	// google is the admin panel's Google section: the website's visitors,
	// search results, index status and tags (docs/GOOGLE.md).
	google *google.Service
	// market is the extensions market (docs/EXTENSIONS.md).
	market *extensions.Service
	// notify is the per-user notification layer (docs/NOTIFICATIONS.md).
	notify *notify.Service
	// status is the status page's data, alerts the operations alerts,
	// errors the error tracking.
	status *status.Service
	alerts *alerts.Service
	// prices checks the published prices (docs/AI.md "Price check").
	prices *pricewatch.Service
	errors *errtrack.Recorder
	// mobile is the mobile app's versions, error reports and widgets
	// (docs/MOBILE-101.md).
	mobile *mobileapp.Service
	// search is GET /search, indexer writes the documents (worker, CLI);
	// both work without an engine (MEILI_URL unset): search then answers
	// from the database.
	search  *search.Service
	indexer *search.Indexer
	// assistant is the in-panel AI assistant (set when the API mounts).
	assistant *assistant.Service
	// assistantFiles are its files, also read by the worker.
	assistantFiles *assistant.Files
	// approvals is the company's approval mechanism (template creation
	// by members who may not submit on their own).
	approvals *approvals.Service
	// departments is the Departmanlar extension package (departments,
	// members and leads, the package's settings).
	departments *departments.Service
	// presence are the members' statuses; colleagues the questions they have
	// Ora ask each other.
	presence   *presence.Service
	colleagues *colleagues.Service
	// reviews of the team's answers (docs/ANSWER_REVIEWS.md).
	reviews *answerreview.Service
	// routines is what Ora does by itself for members, memory what it
	// remembers of them.
	routines *routines.Service
	memory   *memory.Service
	tickets  *tickets.Service
	commerce *commerce.Service
	sla      *sla.Service
	// router places conversations in departments (Departments mode);
	// classifier calls the company's external classifier.
	router     *departments.Router
	classifier *departments.Classifier
	// iys is the İYS extension (docs/IYS.md).
	iys *iys.Service
	// knowledge is the AI knowledge base (docs/KNOWLEDGE.md).
	knowledge *knowledge.Service
	// clickfix is the ClickFix connection (docs/CLICKFIX.md).
	clickfix *clickfix.Service
}

// planOf is the services' plan provider as it is at call time.
func (s *services) planOf() entitlements.Provider {
	return entitlements.ProviderFunc(func(ctx context.Context, id uuid.UUID) (entitlements.Plan, error) {
		return s.plans.Limits(ctx, id)
	})
}

// openStorage opens the object store the configuration selects.
func openStorage(cfg *config.Config) (*storage.Stores, error) {
	s := cfg.Storage
	return storage.Open(context.Background(), storage.Options{
		Driver: s.Driver, LocalDir: s.LocalDir, AppURL: cfg.PublicAppURL, PublicAssetBaseURL: s.PublicAssetBaseURL,
		SigningKey: s.SigningKey, BucketPrivate: s.S3.BucketPrivate, BucketPublic: s.S3.BucketPublic,
		S3: storage.S3Options{Region: s.S3.Region, Endpoint: s.S3.Endpoint, ForcePathStyle: s.S3.ForcePathStyle,
			AccessKeyID: s.S3.AccessKeyID, SecretAccessKey: s.S3.SecretAccessKey.Reveal(), SSE: s.S3.SSE},
	})
}

func newServices(cfg *config.Config, pool *pgxpool.Pool, rdb goredis.UniversalClient, log *slog.Logger) (*services, error) {
	return newServicesWith(cfg, pool, rdb, log, nil, crypto.DefaultArgon2)
}

// newServicesWith lets tests inject a mailer and cheaper hashing parameters.
// A nil mailer uses SMTP_* from the environment or, without SMTP_HOST, the
// configuration chosen in the panel.
func newServicesWith(cfg *config.Config, pool *pgxpool.Pool, rdb goredis.UniversalClient, log *slog.Logger, mail mailer.Sender, argon crypto.Argon2Params) (*services, error) {
	sealer, err := crypto.NewSealer(cfg.EncryptionKey, nil)
	if err != nil {
		return nil, err
	}
	stores, err := openStorage(cfg)
	if err != nil {
		return nil, err
	}
	q := db.New(pool)
	// Every module reads the tenant's plan at call time through planOf
	// (out is set below; nothing calls it before).
	var out *services
	planOf := entitlements.ProviderFunc(func(ctx context.Context, id uuid.UUID) (entitlements.Plan, error) {
		return out.plans.Limits(ctx, id)
	})
	st := settings.NewStore(q, 15*time.Second)
	if err := st.SetOverrides(cfg.Workspace); err != nil {
		return nil, err
	}
	var mailSettings *settings.Mail
	if mail == nil {
		mailSettings, err = settings.NewMail(q, sealer, mailer.Config{
			Host: cfg.SMTP.Host, Port: cfg.SMTP.Port, Username: cfg.SMTP.Username,
			Password: cfg.SMTP.Password.Reveal(), From: cfg.SMTP.From, TLS: cfg.SMTP.TLS,
		})
		if err != nil {
			return nil, err
		}
		// Only plans with custom_smtp send through the company's own server.
		mailSettings.SetPlans(planOf)
		mailSettings.SetLogger(log)
		mail = mailSettings
	}
	hosts := tenant.NewHosts(cfg.PublicAppURL, cfg.TenantBaseDomain)
	resolver := tenant.NewResolver(pool, 15*time.Second)
	// Only tenants whose plan includes own addresses (custom_domain,
	// Kurumsal) are served at their sub-domain and custom domains; every
	// tenant works at the shared app host.
	resolver.SetOwnHost(func(ctx context.Context, id uuid.UUID) (bool, error) {
		return entitlements.OwnHosts(ctx, planOf, id)
	})
	idsvc := identity.New(pool, rdb, sealer, st, mail, identity.Options{PublicAppURL: cfg.PublicAppURL, Hosts: hosts, Logger: log, Argon2: argon,
		InvalidateHosts: resolver.Invalidate, HooksURL: cfg.Meta.WebhookBaseURL,
		App: identity.ParseAppIdentity(cfg.MobileAppleAppIDs, cfg.MobileAndroidPackage, cfg.MobileAndroidCerts)})
	idsvc.SetPlans(planOf)
	// Runtime settings (trial, brand, links, media limits, flags): the
	// platform admin panel edits them, every process re-reads them.
	rt := platformcfg.NewSource(pool)
	idsvc.SetRuntime(rt)
	platOpts := platform.Options{Hosts: hosts, Invalidate: resolver.Invalidate, Logger: log, Plans: planOf, Runtime: rt,
		Sender: platform.Sender{Configured: cfg.SMTP.Host != "", From: cfg.SMTP.From, Host: cfg.SMTP.Host}}
	if mailSettings != nil {
		// Test e-mails are the branded smtp_test template, in the asker's
		// language.
		mailSettings.SetTestMessage(idsvc.SMTPTestMessage)
		// The platform settings page shows the sender in effect (the
		// admin panel's, else SMTP_*).
		platOpts.CurrentSender = func(ctx context.Context) platform.Sender {
			v, err := mailSettings.PlatformView(ctx, q)
			if err != nil {
				return platOpts.Sender
			}
			return platform.Sender{Configured: v.Source != "none", From: v.From, Host: v.Host}
		}
	}
	plat := platform.New(pool, idsvc, platOpts)
	wa, err := whatsapp.New(whatsapp.Options{BaseURL: cfg.Meta.GraphBaseURL, Version: cfg.Meta.GraphVersion, DryRun: cfg.Meta.DryRun})
	if err != nil {
		return nil, err
	}
	ch := channels.New(pool, sealer, wa, log)
	ch.SetPlans(planOf)
	plat.SetOnboardings(ch)
	// A new workspace gets its Meta connection (webhook address and verify
	// token) at once.
	idsvc.SetTenantOpened(func(ctx context.Context) error { _, err := ch.Connection(ctx); return err })
	// Token problems reach the owners and admins by e-mail (when SMTP is
	// set up); the panel shows them regardless.
	ch.SetNotifier(func(ctx context.Context, a channels.Attention) {
		idsvc.NotifyChannelAttention(ctx, identity.ChannelAttentionNotice{AccountName: a.AccountName, WabaID: a.WabaID,
			Reason: func(locale string) string { return channels.AttentionReason(locale, a) }})
	})
	media := messaging.NewMediaStore(stores.Private)
	msg := messaging.New(pool, ch, media, log)
	msg.SetMediaLimit(func(ctx context.Context) int64 { return rt.Get(ctx).Media.InboundBytes() })
	cts := contacts.New(pool, stores, log)
	cts.SetImportLimit(func(ctx context.Context) int64 { return rt.Get(ctx).Media.ImportBytes() })
	cts.SetPlans(planOf)
	cts.SetErasureKey(cfg.ErasureKey())
	msg.SetErasureKey(cfg.ErasureKey())
	msg.SetWebhookRetention(time.Duration(cfg.WebhookRetentionDays) * 24 * time.Hour)
	// Contacts WhatsApp shows are one person are merged by the contacts
	// service, inside the webhook's transaction.
	msg.SetContactMerger(cts)
	camp := campaigns.New(pool, cts, log)
	camp.SetMessages(msg)
	msg.SetCampaignProgress(camp.PublishProgress)
	msg.SetCampaignWithheld(camp.ScheduleResend)
	// Campaign analytics: replies, quick replies, opt-outs and spam signals
	// are attributed in the transactions that record them.
	msg.SetCampaignHooks(messaging.CampaignHooks{Inbound: camp.RecordInbound, MessageError: camp.MessageSignal, Priced: camp.MessagePriced, Button: camp.RecordButton, Answered: camp.Answered,
		Account: func(ctx context.Context, tx pgx.Tx, q *db.Queries, sig messaging.AccountSignal) error {
			return camp.AccountSignal(ctx, tx, q, campaigns.AccountSignalInfo(sig))
		}})
	// A campaign is sent for the template category somebody approved.
	ch.SetCategoryHook(camp.TemplateCategoryChanged)
	camp.SetTemplateReader(ch.ReadTemplate)
	// A disconnected account pauses its campaigns and fails what the API
	// queued; what people wrote waits. After the reconnect both go on.
	ch.SetDisconnectHooks(channels.DisconnectHooks{
		Disconnected: func(ctx context.Context, tx pgx.Tx, q *db.Queries, acc db.WhatsappAccount) error {
			if err := camp.AccountDisconnected(ctx, tx, q, acc); err != nil {
				return err
			}
			return msg.AccountDisconnected(ctx, tx, q, acc)
		},
		Released: func(ctx context.Context, tx pgx.Tx, q *db.Queries, acc db.WhatsappAccount) error {
			if err := camp.AccountReleased(ctx, tx, acc); err != nil {
				return err
			}
			return msg.AccountReleased(ctx, tx, q, acc)
		},
	})
	consent.ObserveOptOuts("campaigns", camp.RecordOptOut)
	camp.SetExportStore(campaigns.NewExportStore(stores))
	// The send scheduler: the worker paces sends with it, the dispatcher
	// and the queue view read capacities and shares from it.
	// Each tenant's campaigns together send at most the fairness setting's
	// rate, whatever numbers they use.
	fair := fairness.NewSource(pool)
	plat.SetFairness(fair)
	// The plan's campaign_messages_per_second caps it further (the lower
	// of the two wins).
	throttle := messaging.NewThrottle(rdb, messaging.DefaultThroughput).WithCeilings(msg.ThroughputCeiling).
		SetReservedShare(float64(cfg.Worker.CampaignReservedPercent) / 100).WithTenantCampaignCap(campaignCap(fair, planOf))
	camp.SetScheduler(throttle)
	ch.OnThroughputCap(throttle.LimitTo)
	inbox := conversations.New(pool, msg, media, log)
	inbox.SetScratch(stores.Scratch)
	msg.SetTemplateFiller(inbox.FillTemplate)
	// Outgoing webhooks: https only outside development; private
	// destinations are always refused (internal/platform/safehttp).
	// Plans come from the plan table (tenants.plan_key, plans, overrides);
	// a tenant without a plan gets the platform's default plan.
	planDB := entitlements.NewDBProvider(pool, entitlements.NewSettingsProvider(pool))
	credit := credits.New(pool, planOf)
	hooks := webhooks.New(pool, sealer, webhooks.Options{AllowHTTP: cfg.Env == config.EnvDevelopment, Logger: log, Limiter: ratelimit.New(rdb, "messora:rl"),
		AllowedPrefixes: cfg.WebhookAllowedCIDRs})
	// AI provider calls go through an SSRF-safe client (https, public
	// addresses only); the fake provider only with AI_FAKE_PROVIDER.
	aiSvc := ai.New(pool, sealer, ai.Options{AllowFake: cfg.AIFakeProvider}, log)
	// ai_agents and byo_ai_keys come from the plan; calls with Messora's
	// keys are paid with AI credits.
	aiSvc.SetPlans(planOf)
	aiSvc.SetMeter(credit)
	// A lost AI access is told to the people who manage AI (D24).
	aiSvc.SetAccessNotifier(func(ctx context.Context, tx pgx.Tx, _ string) error {
		return notify.Send(ctx, tx, notify.Event{Kind: notify.AIAccessLost, Permission: "ai.manage", Link: "/settings/ai",
			GroupKey: "ai_access", Key: "ai_access_lost:" + time.Now().UTC().Format("2006-01-02")})
	})
	// The AI reply loop: inbound messages of conversations the AI answers
	// schedule an ai:reply turn (see conversations.HandleAIReply).
	inbox.SetAI(aiSvc)
	storeModel := commerce.New(pool, log)
	msg.SetPhoneReplyHook(inbox.OnPhoneReply)
	msg.SetAgentHook(inbox.OnAgentMessage)
	wireCampaignAI(aiSvc, camp, inbox, q)
	// Automations: AI steps use the AI module, handoff and note steps the
	// conversations module.
	auto := automation.New(pool, msg, mail, automationHTTP(cfg), log)
	auto.SetPlans(planOf)
	auto.SetAI(aiSvc)
	auto.SetInbox(inbox)
	// AI field steps store values with their provenance (never over a
	// person's or verified value).
	auto.SetFieldWriter(inbox)
	// Template buttons of campaigns start the automations assigned to them.
	camp.SetButtonRunner(auto.StartForButton)
	// Billing: a read-only subscription stops sending, AI replies and
	// automations. Meta's message fees are paid by each company to Meta.
	bill := billing.New(pool, billing.Options{InvalidatePlan: planDB.Invalidate, Plan: planDB.Limits, Credits: credit, Notify: idsvc.NotifyBilling, NotifyBuyer: idsvc.NotifyBuyer,
		Store: stores.Private, Logger: log, Sealer: sealer, LinkOrigin: idsvc.LinkOrigin,
		// Card payments (PayTR) and the TCMB rate; the merchant and every
		// business setting are in the platform panel.
		PaytrBaseURL: cfg.Payments.PaytrBaseURL, PaytrIFrameURL: cfg.Payments.PaytrIFrameURL,
		PaytrCallbackURL: paytrCallbackURL(cfg.Meta.WebhookBaseURL), TCMBURL: cfg.Payments.TCMBURL})
	wireBilling(bill, msg, camp, auto, inbox)
	// The media library: files reused by every send, uploaded to Meta per
	// number and reused while the Meta id lives.
	offs := offers.New(pool, camp, log)
	lib := library.New(pool, stores, msg, planOf, log)
	msg.SetAssets(lib.ForSending())
	lib.SetConversationAccess(func(ctx context.Context, conversationID, assetID uuid.UUID) error {
		return inbox.TemplateAsset(ctx, principal.From(ctx), conversationID, assetID)
	})
	wireLibrary(lib, camp, auto, offs)
	ch.SetSampleFiles(lib)
	// Notifications: in-app, web push (platform VAPID key) and e-mail as
	// the workspace (identity's branding and sender).
	notes := notify.New(pool, notify.Options{Mail: idsvc, Sealer: sealer, PlatformTx: idsvc.PlatformTx,
		AllowHTTPPush: cfg.Env == config.EnvDevelopment, Logger: log})
	// The contact quota (contact tiers): sends that create a contact for a
	// new number and campaign starts check it (docs/ENTITLEMENTS.md).
	msg.SetContactGate(cts)
	// Workspace quiet hours (docs/NOTIFICATIONS.md): campaign sends and
	// automation messages wait for the window's end, in the workspace
	// time zone.
	zone := func(ctx context.Context) string {
		v, err := st.Get(ctx)
		if err != nil {
			return ""
		}
		return v.DefaultTimezone
	}
	inbox.SetTimezone(zone)
	quiet := quiethours.New(pool, zone, log)
	camp.SetQuietHours(quiet.Until)
	msg.SetQuietHours(quiet.Until)
	// Read receipts and the typing indicator follow the workspace setting.
	msg.SetReceipts(rdb, func(ctx context.Context) (bool, error) {
		v, err := st.Get(ctx)
		return v.SendReadReceipts, err
	})
	auto.SetQuietHours(quiet.Until)
	auto.SetZone(zone)
	// Plan-limit notifications (docs/NOTIFICATIONS.md): refusals whose
	// transaction rolled back are reported after it, in their own.
	limits := notify.NewLimits(pool, log)
	msg.SetLimits(limits)
	cts.SetLimits(limits)
	lib.SetLimits(limits)
	// Operations: alerts by e-mail through the platform
	// sender, the status page's data, error tracking.
	alertSvc, err := alerts.New(pool, alerts.Options{Mail: mail, AdminURL: hosts.AdminURL(), Logger: log})
	if err != nil {
		return nil, err
	}
	errRec := errtrack.New(pool, Version, alertSvc, log)
	engine := search.NewEngine(search.EngineOptions{URL: cfg.Search.URL, MasterKey: cfg.Search.MasterKey.Reveal(),
		IndexPrefix: cfg.Search.IndexPrefix, Logger: log})
	out = &services{search: search.NewService(pool, engine, planOf, log), indexer: search.NewIndexer(pool, engine, log), status: status.New(pool, log), alerts: alertSvc, errors: errRec, notify: notes, cfg: cfg, ai: aiSvc, billing: bill, identity: idsvc, settings: st, mail: mailSettings, queries: q, channels: ch, messaging: msg, contacts: cts,
		campaigns: camp, throttle: throttle, offers: offs, inbox: inbox, webhooks: hooks,
		automation: auto, stores: stores, tenants: resolver, hosts: hosts, platform: plat, fairness: fair, runtime: rt, plans: planDB,
		planDB: planDB, credits: credit, library: lib, limits: limits, quiet: quiet}
	out.prices = pricewatch.New(pricewatch.Options{Queries: q, Tx: idsvc.PlatformTx, AI: aiSvc, Raise: alertSvc.Raise, Scheduled: cfg.PriceChecks, Logger: log})
	out.approvals = approvals.New(pool, log)
	out.approvals.SetMemberPrincipal(idsvc.MemberPrincipal)
	out.departments = departments.New(pool, departments.NewPlanGate(planOf, pool), log)
	out.presence = presence.New(pool, log)
	out.departments.UsePresence(out.presence)
	idsvc.SetSeen(out.presence.Seen)
	out.colleagues = colleagues.New(colleagues.Options{Pool: pool, Member: idsvc.MemberPrincipal, Logger: log,
		Sees: func(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation) (bool, error) {
			a, err := inbox.AccessOf(ctx, q, p, c)
			return a != conversations.AccessNone, err
		}})
	// A member's own time zone, else the workspace's.
	memberZone := func(ctx context.Context, id uuid.UUID) string {
		if u, err := out.queries.GetUserByID(ctx, id); err == nil && u.Timezone != "" {
			return u.Timezone
		}
		return zone(ctx)
	}
	out.routines = routines.New(routines.Options{Pool: pool, Model: aiSvc, Member: idsvc.MemberPrincipal, Zone: memberZone, Plans: out.planOf(), Logger: log,
		ReadOnly: func(ctx context.Context) bool { return out.billing.ReadOnlyTenant(ctx, tenant.ID(ctx)) }})
	out.memory = memory.New(memory.Options{Pool: pool, Zone: memberZone, Logger: log})
	offs.SetTemplates(offerTemplates{ch: ch, lib: lib, depts: out.departments})
	out.tickets = tickets.New(pool, log)
	out.commerce = storeModel
	// Department leads create templates (through approval) while
	// Departments mode runs.
	idsvc.AddPermissionExtender(out.departments.LeadPermissions)
	// API key scopes of the departments extensions need them active, and
	// payloads carry the department only in Departments mode.
	idsvc.SetScopeGate(out.departments.ScopeAllowed)
	webhooks.SetDepartmentRef(out.departments.PayloadDepartment)
	// The inbox follows the one visibility rule of Departments mode.
	inbox.SetDepartmentsMode(out.departments.Mode)
	// Conversation and message events reach department channels in the
	// mode (process-wide: published from many modules).
	realtime.SetAudience(out.departments.Audience)
	// Routing of Departments mode: the inbound hook holds a new
	// conversation's automations and AI turn until it has a department.
	out.router = departments.NewRouter(out.departments, departments.NumberMethod{}, departments.TagMethod{},
		departments.AIMethod{AI: aiSvc})
	out.router.SetResume(msg.ResumeInbound)
	out.departments.SetAIAccess(aiSvc.Access)
	// Transfers through the inbox's POST /conversations/{id}/transfer.
	inbox.SetTransfer(func(ctx context.Context, p *principal.Principal, id, department uuid.UUID, assignee *uuid.UUID, note string) (api.ConversationTransfer, error) {
		res, err := out.departments.Transfer(ctx, p, id, departments.TransferInput{DepartmentID: department, AssigneeID: assignee, Note: note}, departments.ActorOf(p))
		if err != nil {
			return api.ConversationTransfer{}, err
		}
		rows, err := out.departments.TransferRows(ctx, id)
		if err != nil {
			return api.ConversationTransfer{}, err
		}
		for _, r := range rows {
			if r.ID == res.Transfer.ID {
				return departments.TransferToAPI(r), nil
			}
		}
		return api.ConversationTransfer{}, errors.New("departments: the transfer row is missing")
	})
	inbox.SetAutomationDepartments(out.departments)
	inbox.SetTemplateCheck(out.departments.TemplateAllowed)
	inbox.SetDepartmentNotes(out.departments)
	// Tickets (departments-tickets): sent through the inbox, notes with
	// departments-notes, webhooks and notifications on every change, and
	// the assignee told when the customer writes.
	out.tickets.SetInbox(inbox)
	out.tickets.SetNotes(out.departments)
	out.tickets.SetActive(func(ctx context.Context) (bool, error) {
		return out.departments.ExtensionActive(ctx, departments.KeyTickets)
	})
	out.tickets.OnChange(tickets.Announce)
	// SLA (departments-sla, in Departments mode): response clocks follow
	// the conversation's messages and transfers, resolution clocks the
	// tickets; due times count in the department's business hours in the
	// workspace time zone.
	out.sla = sla.New(pool, func(ctx context.Context) (bool, error) {
		ok, err := out.departments.ExtensionActive(ctx, departments.KeySLA)
		if err != nil || !ok {
			return false, err
		}
		return out.departments.Mode(ctx)
	}, func(ctx context.Context) string {
		v, err := st.Get(ctx)
		if err != nil {
			return ""
		}
		return v.DefaultTimezone
	}, log)
	out.tickets.OnChange(out.sla.OnTicket)
	out.departments.OnTransfer(out.sla.OnTransfer)
	msg.SetOutboundHook(out.sla.OnOutbound)
	msg.SetReopenHook(out.sla.OnReopened)
	msg.SetInboundHook(func(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, m db.Message, p messaging.InboundParts) error {
		// A connected system's record of the customer, and who looks after
		// them there (out.market is set below, before any message comes).
		if err := out.market.OnInbound(ctx, tx, q, c, out.departments.AssignMember); err != nil {
			return err
		}
		if p.AI {
			if err := inbox.OnInbound(ctx, tx, q, c, m); err != nil {
				return err
			}
		}
		if p.Notify {
			if err := out.tickets.OnInbound(ctx, tx, q, c, m); err != nil {
				return err
			}
		}
		if !p.Clocks {
			return nil
		}
		return out.sla.OnInbound(ctx, tx, q, c, m)
	})
	inbox.SetWaiting(func(ctx context.Context) (settings.WaitingAlerts, error) {
		v, err := st.Get(ctx)
		return v.WaitingAlerts, err
	}, out.sla.Active)
	inbox.SetWaitDelivery(notes.DeliverWaits)
	out.sla.SetInboxWarnings(func(ctx context.Context) (bool, error) {
		v, err := st.Get(ctx)
		return v.WaitingAlerts.UnassignedEnabled, err
	})
	inbox.SetNoReplyHook(out.sla.OnNoReply)
	// Automatic greeting and away messages: decided before a customer
	// message changes its conversation.
	out.autoReplies = autoreply.New(pool, msg, camp, autoreply.Options{AI: aiSvc, Waiting: out.sla.OnNoReply,
		CanAnswer: func(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation) (bool, error) {
			a, err := inbox.AccessOf(ctx, q, p, c)
			return a == conversations.AccessFull, err
		}}, log)
	msg.SetAutoReplies(out.autoReplies.OnInbound, out.autoReplies.OnDelivery)
	inbox.SetAutoReplies(out.autoReplies.On)
	inbox.SetHandOver(out.departments.HandOver)
	inbox.SetTake(func(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
		_, err := out.departments.Take(ctx, p, id)
		return err
	})
	// Transfers follow the inbox's access rule.
	out.departments.SetConversationAccess(func(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation) (int, error) {
		a, err := inbox.AccessOf(ctx, q, p, c)
		return int(a), err
	})
	// The company's external classifier: an SSRF-safe client like the
	// outgoing webhooks'; a tripped breaker is told to department managers.
	out.classifier = departments.NewClassifier(out.departments, sealer, safehttp.New(safehttp.Options{
		AllowHTTP: cfg.Env == config.EnvDevelopment, AllowedPrefixes: cfg.WebhookAllowedCIDRs, MaxResponseBytes: 64 << 10,
		UserAgent: "Messora-Classifier/1"}))
	out.classifier.SetUnavailableNotifier(func(ctx context.Context, tx pgx.Tx) error {
		return notify.Send(ctx, tx, notify.Event{Kind: notify.ClassifierUnavailable, Permission: departments.PermManage,
			Link: "/departments/classifier", GroupKey: "classifier"})
	})
	out.router.AddMethod(departments.ExternalMethod{C: out.classifier})
	// Webhook mode: the chain waits for the answer up to wait_seconds (the
	// routing deadline follows), a missing answer is logged, and the answer
	// comes through POST /conversations/{id}/route.
	out.router.SetMethodWait(out.classifier.Wait)
	out.router.SetTimedOut(out.classifier.TimedOut)
	inbox.SetRouteAnswer(func(ctx context.Context, id uuid.UUID, department, assignee, note string) error {
		_, err := out.classifier.Answer(ctx, id, departments.ClassifierAnswer{Department: department, Assignee: assignee, Note: note})
		return err
	})
	msg.SetRoutingHook(out.router.HandleInbound)
	camp.SetReplyDepartmentCheck(out.departments.ReplyDepartmentCheck)
	// Mentions and push previews follow the inbox's visibility (D22).
	inbox.SetMemberPrincipal(idsvc.MemberPrincipal)
	notes.SetConversationCheck(inbox.CanUserRead)
	// Search finds what the inbox shows.
	out.search.SetInbox(func(ctx context.Context, p *principal.Principal) (search.Inbox, error) {
		v, err := inbox.Viewer(ctx, p)
		return search.Inbox{SeesAll: v.SeesAll, DeptMode: v.DeptMode, Departments: v.Departments}, err
	})
	out.mobile = mobileapp.New(pool, mobileapp.Options{Store: stores.Private, TempDir: stores.Scratch, Limiter: ratelimit.New(rdb, "messora:rl"), Alerts: alertSvc,
		Logger: log, Viewer: inbox.Viewer})
	// App versions without the e-mail code step may sign in as before until
	// the minimum version has it (docs/SIGN_IN.md).
	idsvc.SetOlderAppsOpen(func(ctx context.Context, platform string) (bool, error) {
		v, err := out.mobile.Versions(ctx)
		if err != nil {
			return false, err
		}
		minimum := v.Of(platform).Minimum
		return minimum == "" || mobileapp.Below(minimum, identity.EmailCodeAppVersion), nil
	})
	// Support tickets: attachments in the private store,
	// e-mails through identity, support access through the platform module.
	// Inbound e-mail: Resend's webhook on the webhook host, the
	// secrets sealed, the API key falling back to the platform sender's.
	out.support = support.New(pool, support.Options{Identity: idsvc, Store: stores.Private, StartSupport: plat.StartSupport,
		AppVersion: Version, Logger: log, Sealer: sealer, BaseDomain: cfg.TenantBaseDomain, HooksURL: cfg.Meta.WebhookBaseURL,
		ResendAPI: cfg.Payments.ResendAPIURL, AllowHTTP: cfg.Payments.ResendAPIURL != "" && cfg.Env != config.EnvProduction,
		ResendKey: func(ctx context.Context) string {
			if mailSettings == nil { // a test's own sender
				return ""
			}
			return mailSettings.PlatformResendKey(ctx)
		}, Raise: alertSvc.Raise})
	out.feedback = feedback.New(pool, feedback.Options{Logger: log, Plans: func() entitlements.Provider { return planOf },
		Company: func(ctx context.Context) (string, bool, error) {
			v, err := st.Get(ctx)
			return v.OrganizationName, v.Logo != nil, err
		},
		Attachments: func(ctx context.Context) (api.SupportAttachmentLimits, error) {
			v, err := out.support.Settings(ctx)
			return v.Attachments, err
		}})
	// Company data requests: exports in the private store with their
	// passwords sealed; the erasure ends Messora's own WhatsApp
	// connections first and purges the search documents.
	privOpts := privacy.Options{Identity: idsvc, Private: stores.Private, Public: stores.Public, Scratch: stores.Scratch,
		Sealer: sealer, Logger: log, Raise: alertSvc.Raise, Invalidate: func() { resolver.Invalidate() },
		Disconnect:  func(ctx context.Context) error { return disconnectTechProvider(ctx, q, ch) },
		Revocations: idsvc.IdentityRevocations, AccountGraceDays: cfg.AccountDeletionGraceDays}
	if engine != nil {
		privOpts.Search = engine
	}
	out.privacy = privacy.New(pool, privOpts)
	// Self-service account deletion: a sign-in cancels a pending one; the
	// platform panel's account page shows it.
	idsvc.SetSignedIn(out.privacy.CancelAccountDeletionOnSignIn)
	plat.SetAccountDeletion(out.privacy.LatestAccountDeletionOf)
	// The referral programme: sign-ups with an invitation code, the first
	// payment and refunds of invited companies (billing hooks), rewards
	// through billing's rewards service.
	out.referrals = referrals.New(pool, referrals.Options{Billing: bill, Identity: idsvc, Limiter: ratelimit.New(rdb, "messora:rl"), Logger: log})
	bill.SetReferrals(out.referrals)
	idsvc.SetReferral(out.referrals.Signup)
	out.plansSvc = plans.New(pool, plans.Options{Plans: func() entitlements.Provider { return out.plans },
		Invalidate: planDB.Invalidate, InvalidateAll: planDB.InvalidateAll, Credits: credit, AI: aiSvc, Identity: idsvc, Redis: rdb, Logger: log})
	// The website's Google accounts (the admin panel): the settings page's
	// values, else GOOGLE_* of the environment.
	out.google = google.New(pool, google.Options{Sealer: sealer, Env: cfg.Google, Logger: log})
	// The market: the versions messora-extensions publishes, installed per
	// workspace (docs/EXTENSIONS.md).
	// Connections of integrations seal their credentials; the third party
	// sends the member back to the host the request came to.
	// Installing changes the extension states (the plan cache is dropped,
	// preflight F-25: workers follow within their TTL); built-ins behind
	// an off platform switch are not in the Market (F-18).
	out.market = extensions.New(pool, extensions.Options{Plans: func() entitlements.Provider { return out.plans }, Logger: log,
		Invalidate: planDB.Invalidate, InvalidateAll: planDB.InvalidateAll,
		Sealer: sealer, PublicURL: cfg.ExtensionsPublicURL,
		Origin: func(ctx context.Context) string { return hosts.URL(tenant.RequestHostOf(ctx)) },
		// Authorizations and connection keys name the workspace's own
		// address; one without (its plan) is reached on the shared host.
		WorkspaceURL: func(ctx context.Context) (string, error) {
			own, err := resolver.OwnHost(ctx, tenant.ID(ctx))
			if err != nil {
				return "", err
			}
			host := hosts.SharedHost()
			if own {
				primary, err := q.PrimaryHost(tenant.System(ctx), tenant.ID(ctx))
				if err != nil && !errors.Is(err, pgx.ErrNoRows) {
					return "", err
				}
				if err == nil {
					host = primary
				}
			}
			if host == "" {
				return "", nil
			}
			return hosts.URL(host), nil
		},
		TimeZone: func(ctx context.Context) string {
			v, err := st.Get(ctx)
			if err != nil {
				return ""
			}
			return v.DefaultTimezone
		},
		// Removing an extension may delete its templates at Meta.
		DeleteTemplate: ch.DeleteTemplate,
		// Removing a bought extension stops its renewal; a reinstall
		// within the paid period resumes it (docs/BILLING.md "Extensions").
		OnInstalled: bill.ExtensionInstalled, OnRemoving: bill.ExtensionRemoving,
		DecorateOffers: bill.DecorateOffers})
	wireSearch(out.search, out.market, rt)
	// The Departmanlar package keeps its data when uninstalled; the
	// installs and uninstalls release or place waiting conversations and
	// pause or resume the SLA clocks.
	out.departments.RegisterLifecycle(out.market)
	out.sla.RegisterLifecycle(out.market)
	// The automation editor's extension triggers and actions are checked
	// against the installed extensions.
	auto.SetExtensionPoints(out.market)
	// The provider programme: approvals open the workspace through the
	// platform module and assign the plan through the plans module.
	out.partners = partners.New(pool, partners.Options{Identity: idsvc, Limiter: ratelimit.New(rdb, "messora:rl"), Logger: log,
		CreateWorkspace: plat.CreateTenant, SetPlan: out.plansSvc.SetTenantPlan, DocsURL: docsURL(hosts), Messaging: msg,
		Timezone: func(ctx context.Context) string {
			v, err := st.Get(ctx)
			if err != nil {
				return ""
			}
			return v.DefaultTimezone
		},
		PlanFeatures: out.plansSvc.PlanFeatures,
		InstallPublicAPI: func(ctx context.Context, id uuid.UUID) (bool, error) {
			// The approval read the plan matrix fresh (PlanFeatures); the
			// install decides on the cached plans, so drop them first: a
			// matrix changed in the database within the cache TTL would
			// otherwise refuse what the approval accepted.
			planDB.InvalidateAll()
			return out.market.InstallIncluded(ctx, id, "public-api")
		}})
	// Partner API sends settle their credits and reach the provider's
	// webhooks in the transactions that record their states and replies.
	msg.SetPartnerHooks(messaging.PartnerHooks{State: out.partners.OnMessageState, Inbound: out.partners.OnInbound})
	// /me tells the panel the plan's features, whether AI credits ran out
	// and the subscription's state (billing banners).
	out.plansSvc.SetMeBilling(func(ctx context.Context, id uuid.UUID) plans.MeBilling { return plans.MeBilling(bill.Me(ctx, id)) })
	idsvc.SetMePlan(out.plansSvc.MePlan)
	// İYS (docs/IYS.md): the platform requirement, the company's
	// integrator and the marketing guard of every send path.
	out.iys = iys.New(pool, iys.Options{Sealer: sealer, Plans: func() entitlements.Provider { return out.plans }, Runtime: rt,
		PlatformTx: idsvc.PlatformTx, InvalidateRuntime: rt.Invalidate, WebhookBaseURL: cfg.Meta.WebhookBaseURL, Logger: log})
	plat.SetAIReady(aiSvc.SystemAvailable)
	plat.SetTenantIYS(out.iys.TenantState)
	consent.SetMarketingGuard(out.iys)
	iys.InstallObservers()
	// The AI knowledge base (docs/KNOWLEDGE.md): removing the extension
	// deletes what it read.
	out.knowledge = knowledge.New(pool, knowledge.Options{Plans: func() entitlements.Provider { return out.plans }, Stores: stores,
		Limiter: ratelimit.New(rdb, "messora:rl"), Logger: log, Viewer: func(ctx context.Context, p *principal.Principal) (knowledge.Viewer, error) {
			v, err := inbox.ViewerFor(ctx, db.New(pool), p)
			return knowledge.Viewer{All: v.SeesAll, None: !v.CanRead, DeptMode: v.DeptMode, Departments: v.SQLDepartments()}, err
		}})
	out.knowledge.RegisterLifecycle(out.market)
	out.assistantFiles = assistant.NewFiles(assistant.FileOptions{Pool: pool, Stores: stores,
		Plans: func() entitlements.Provider { return out.plans }, Logger: log})
	// The ClickFix connection (docs/CLICKFIX.md): removing the extension
	// ends every connection.
	out.clickfix = clickfix.New(pool, clickfix.Options{Clients: clickfixClients(cfg, log), Tenants: out.tenants,
		Plans: func() entitlements.Provider { return out.plans }, Origin: cmp.Or(out.hosts.SharedURL(), cfg.PublicAppURL),
		OwnerChanged: inbox.OwnerChanged, Logger: log})
	out.clickfix.RegisterExtension(out.market)
	inbox.SetCiter(out.knowledge)
	out.reviews = answerreview.New(answerreview.Options{Pool: pool, AI: aiSvc, PlatformTx: idsvc.PlatformTx, Logger: log,
		Sources: reviewSources(out.knowledge), Sees: func(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation) (bool, error) {
			a, err := inbox.AccessOf(ctx, q, p, c)
			return a != conversations.AccessNone, err
		}})
	// What the AI may look up while it answers (docs/AI.md "Lookups").
	if err := registerLookups(aiSvc, storeModel, out.knowledge, out.market); err != nil {
		return nil, err
	}
	// Webhook limits and the webhooks feature come from the tenant's plan;
	// an endpoint switched off automatically is reported to the
	// workspace's owners and admins by e-mail.
	hooks.SetPlans(out.planOf())
	hooks.SetOnDisabled(func(ctx context.Context, d webhooks.Disabled) {
		idsvc.NotifyWebhookDisabled(ctx, identity.WebhookDisabledNotice{URL: webhooks.RedactURL(d.Endpoint.Url),
			Description: d.Endpoint.Description, Reason: d.Reason, Failures: d.Failures, FailingSince: d.Endpoint.FailingSince,
			DisabledAt: d.Endpoint.DisabledAt, LastError: d.LastError})
	})
	return out, nil
}

// embeddedSpecValid records that the embedded spec passed validation in
// this process: it never changes, so later mounts (the tests mount the API
// once per test) skip validating it again.
var embeddedSpecValid atomic.Bool

// mountAPI registers the guarded API under /api/v1 on r.
func mountAPI(r chi.Router, svc *services, pool *pgxpool.Pool, sys *system.Handler, rdb goredis.UniversalClient, log *slog.Logger) error {
	spec, err := api.GetSpec()
	if err != nil {
		return fmt.Errorf("load embedded spec: %w", err)
	}
	guard, err := apiguard.New(spec, apiguard.Options{
		Auth:            svc.identity,
		Tenants:         svc.tenants,
		Limiter:         ratelimit.New(rdb, "messora:rl"),
		Queries:         svc.queries,
		Logger:          log,
		MFAEnrolmentOps: mfaEnrolmentOps,
		SessionLimit:    ratelimit.PerMinute(apiguard.SessionPerMinute),
		APIKeyLimit:     ratelimit.PerMinute(apiguard.APIKeyPerMinute),
		AnonymousLimit:  ratelimit.PerMinute(apiguard.AnonymousPerMinute),
		Plans:           svc.planOf(),
		ReadOnly:        svc.billing.ReadOnlyTenant,
		SpecValidated:   embeddedSpecValid.Load(),
		// The monthly API quota's plan-limit notifications.
		OnQuota: func(ctx context.Context, used, limit int64, month time.Time, reached bool) {
			svc.limits.Report(ctx, notify.Usage{Resource: notify.LimitAPICalls, Used: used, Limit: limit, Period: month, Reached: reached})
		},
	})
	if err != nil {
		return err
	}
	embeddedSpecValid.Store(true)
	rtIssuer, err := realtime.NewIssuer(svc.cfg.Centrifugo.HMACSecret.Reveal())
	if err != nil {
		return err
	}
	sh := settings.NewHandler(pool, svc.settings, svc.mail, svc.stores, log)
	sh.SetPlans(svc.planOf())
	sh.SetLimits(svc.limits)
	sh.SetLogoLimit(func(ctx context.Context) int64 { return svc.runtime.Get(ctx).Media.LogoBytes() })
	sh.SetRegion(settings.NewRegionService(pool, svc.billing.RegionBilling))
	ch := channels.NewHandler(svc.channels, channels.HandlerOptions{PublicURL: svc.cfg.PublicAppURL, WebhookBaseURL: svc.cfg.Meta.WebhookBaseURL}, log)
	aih := ai.NewHandler(svc.ai, log)
	nh := notify.NewHandler(svc.notify, log)
	// The contact of a conversation the member may read.
	contactOf := func(ctx context.Context, p *principal.Principal, id uuid.UUID) (uuid.UUID, error) {
		c, _, err := svc.inbox.Get(ctx, p, id)
		return c.ContactID, err
	}
	srv := apiServer{
		identityHandler: identity.NewHandler(svc.identity, log, turnstile.New(svc.cfg.Turnstile.Secret.Reveal(), log)),
		settingsHandler: sh,
		auditHandler:    audit.NewHandler(svc.queries, log),
		systemHandler:   sys,
		channelsHandler: ch,
		messagesHandler: messaging.NewHandler(svc.messaging, log),
		contactsHandler: contacts.NewHandler(svc.contacts, log),
		campaignHandler: campaigns.NewHandler(svc.campaigns, log),
		realtimeHandler: realtime.NewHandler(rtIssuer.WithConversationAccess(svc.inbox.CanRead).
			WithDepartments(svc.departments.MemberOf, svc.departments.ModeOn, svc.departments.InAny), log).WithSync(svc.inbox.ChangedSince, svc.campaigns.ChangedSince).
			WithNotificationSync(nh.Sync()),
		inboxHandler:        conversations.NewHandler(svc.inbox, log),
		webhooksHandler:     newWebhooksHandler(svc, log),
		automationHandler:   automation.NewHandler(svc.automation, log),
		consentHandler:      consent.NewHandler(pool, log),
		offersHandler:       offers.NewHandler(svc.offers, log),
		quickRepliesHandler: quickreplies.NewHandler(quickreplies.New(pool), log),
		aiHandler:           aih,
		platformHandler:     platform.NewHandler(svc.platform, ch.AllMetaRates, aih.ListAllPrices, sys.FailedJobs(), log),
		opsHandler: ops.NewHandler(ops.New(pool, ops.Deps{Campaigns: svc.campaigns, FailedJobs: sys.FailedJobsTotal,
			AIEnabled: svc.ai.Enabled, Viewer: svc.inbox.Viewer}), log),
		plansHandler:       plans.NewHandler(svc.plansSvc, svc.mail, log),
		billingHandler:     billing.NewHandler(svc.billing, log),
		libraryHandler:     library.NewHandler(svc.library, svc.channels, log),
		supportHandler:     support.NewHandler(svc.support, log),
		feedbackHandler:    feedback.NewHandler(svc.feedback, log),
		notifyHandler:      nh,
		statusHandler:      status.NewHandler(svc.status, log),
		pricewatchHandler:  pricewatch.NewHandler(svc.prices, log),
		alertsHandler:      alerts.NewHandler(svc.alerts, func() alerts.Monitor { return svc.monitorDefaults() }, log),
		errorsHandler:      errtrack.NewHandler(svc.errors, log),
		searchHandler:      search.NewHandler(svc.search, ratelimit.New(rdb, "messora:rl"), log),
		quietHandler:       quiethours.NewHandler(svc.quiet, log),
		autoReplyHandler:   autoreply.NewHandler(svc.autoReplies, log),
		privacyHandler:     privacy.NewHandler(svc.privacy, log),
		referralsHandler:   referrals.NewHandler(svc.referrals, log),
		partnersHandler:    partners.NewHandler(svc.partners, log),
		googleHandler:      google.NewHandler(svc.google, log),
		marketHandler:      extensions.NewHandler(svc.market, contactOf, log),
		mobileHandler:      mobileapp.NewHandler(svc.mobile, log),
		approvalsHandler:   approvals.NewHandler(svc.approvals, log),
		departmentsHandler: departments.NewHandler(svc.departments, log),
		presenceHandler:    presence.NewHandler(svc.presence, log),
		colleaguesHandler:  colleagues.NewHandler(svc.colleagues, log),
		reviewHandler:      answerreview.NewHandler(svc.reviews, log),
		routinesHandler:    routines.NewHandler(svc.routines, log),
		memoryHandler:      memory.NewHandler(svc.memory),
		ticketsHandler: tickets.NewHandler(svc.tickets, func(ctx context.Context, key string) error {
			return svc.departments.RequireExtension(ctx, key)
		}, log),
		commerceHandler: commerce.NewHandler(svc.commerce, contactOf, log),
		slaHandler: sla.NewHandler(svc.sla, func(ctx context.Context, key string) error {
			return svc.departments.RequireExtension(ctx, key)
		}, sla.Access{
			Conversation: func(ctx context.Context, p *principal.Principal, id uuid.UUID) (*time.Time, error) {
				c, _, err := svc.inbox.Get(ctx, p, id)
				return c.LastInboundAt, err
			},
			Ticket: func(ctx context.Context, p *principal.Principal, id uuid.UUID) (*uuid.UUID, error) {
				t, err := svc.tickets.Get(ctx, p, id)
				return t.ConversationID, err
			},
		}, log),
		iysHandler:       iys.NewHandler(svc.iys, log),
		knowledgeHandler: knowledge.NewHandler(svc.knowledge, log), clickfixHandler: clickfix.NewHandler(svc.clickfix, log),
	}
	// Templates of members without templates.manage wait for the
	// company's approval; an approved one is submitted as its requester.
	svc.approvals.Register(approvals.TemplateCreate{Submit: ch.SubmitTemplate})
	ch.SetTemplateApproval(svc.approvals.TemplateApproval)
	svc.approvals.Register(approvals.TemplateUpdate{Submit: ch.ResubmitTemplate})
	ch.SetTemplateEditApproval(svc.approvals.TemplateEditApproval)
	// Departments mode: template lists show their departments and narrow to
	// a conversation's department.
	ch.SetTemplateView(svc.departments.TemplateList)
	// The MCP server (docs/MCP.md): its tools are API
	// operations, called in-process through the guard as the member.
	catalogue, err := mcp.NewCatalogue(spec)
	if err != nil {
		return err
	}
	// The admin gate (docs/MCP.md "Admin gate"): platform admins' tools.
	adminCatalogue, err := mcp.NewAdminCatalogue(spec)
	if err != nil {
		return err
	}
	mcpSvc := mcp.New(mcp.Options{Pool: pool, Members: svc.identity, Tenants: svc.tenants, Hosts: svc.hosts, Plans: svc.planOf(),
		Limiter: ratelimit.New(rdb, "messora:rl"), Catalogue: catalogue, Admins: svc.identity, AdminCatalogue: adminCatalogue,
		Version: Version, Logger: log})
	svc.mcp = mcpSvc
	srv.mcpHandler = mcp.NewHandler(mcpSvc, log)
	// The in-panel AI assistant (docs/ASSISTANT.md): the MCP
	// catalogue's tools, run in-process as the member; Messora's AI keys.
	svc.assistant = assistant.New(assistant.Options{Pool: pool, Model: svc.ai, Tools: mcpSvc, Files: svc.assistantFiles, Plans: svc.planOf(),
		Tenants: svc.tenants, Limiter: ratelimit.New(rdb, "messora:rl"), Colleagues: svc.colleagues,
		Routines: svc.routines, Memory: svc.memory, Logger: log})
	svc.routines.SetRunner(svc.assistant)
	srv.assistantHandler = assistant.NewHandler(svc.assistant, log)
	// The platform's system health page shows the object store, the
	// monitor's probes and the public status next to the live checks.
	sys.AddCheck("storage", svc.stores.Check)
	sys.SetMonitor(svc.status.Snapshot)
	// The public API description (only what an API key can call), anonymous.
	raw, err := api.GetSpecJSON()
	if err != nil {
		return fmt.Errorf("load embedded spec: %w", err)
	}
	// The main document and the Partner API's (notification providers,
	// docs/PARTNERS.md) are published separately, each with its reference.
	for _, doc := range []apidocs.Document{apidocs.Main, apidocs.Partner} {
		public, err := apidocs.NewPublished(raw, apidocs.Options{Document: doc, Version: Version,
			APIKeyPerMinute: apiguard.APIKeyPerMinute, SharedOrigin: svc.hosts.SharedURL()})
		if err != nil {
			return err
		}
		// A Kurumsal workspace's own address serves the document with that
		// address; the shared app host, platform and unknown hosts the
		// generic one, whose server is the shared host (the key names the
		// workspace).
		docs := apidocs.PerRequest(func(r *http.Request) ([]byte, error) {
			w, ok, err := svc.workspaceDocs(r)
			if err != nil {
				log.WarnContext(r.Context(), "workspace of the API document", "err", err)
			}
			if !ok {
				return public.Generic(), nil
			}
			return public.For(w)
		}, log)
		r.Method(http.MethodGet, doc.Path(), docs)
		r.Method(http.MethodHead, doc.Path(), docs)
	}
	// Meta's rate card, published (docs/WHATSAPP.md "Rate card"): the one
	// platform-wide card with its effective dates, on any host, without
	// authentication; limited per client address.
	rates := publicMetaRates(ch.AllMetaRates, ratelimit.New(rdb, "messora:rl"), log)
	r.Method(http.MethodGet, MetaRatesPath, rates)
	r.Method(http.MethodHead, MetaRatesPath, rates)
	// Everything below runs as the tenant of the request's host (unknown
	// hosts get 404, suspended tenants 403; the own host of a tenant
	// without own addresses in its plan 404 TENANT_HOST_NOT_IN_PLAN for
	// the API, a redirect to the shared host otherwise). At the shared
	// host the credentials bring the tenant (the API guard).
	byHost := tenant.Middleware(svc.tenants, svc.hosts, log)
	// Meta's host webhook paths keep answering at an address configured
	// before a downgrade: they authenticate by the tenant's own secrets.
	byHostAnyPlan := tenant.Middleware(svc.tenants, svc.hosts, log, tenant.AnyPlan())
	// Presigned local downloads and public assets without a CDN:
	// authenticated by signature (or public), not by the API guard. The
	// key names its tenant (t/<tenant>/…) and the signature covers it; a
	// signed link answers only at an address of that tenant. Public assets
	// (logos) stay reachable from any host, e.g. in e-mails.
	r.Handle(storage.PublicPrefix+"*", svc.stores.Handler())
	r.With(byHost).Handle(storage.SignedPrefix+"*", svc.stores.Handler())
	// Meta's webhooks: authenticated by the tenant's verify token and app
	// secrets, not by the API guard (docs/SECURITY.md "Meta webhook'ları").
	// The keyed address names its tenant by the key, whatever the host;
	// the host paths serve the tenant of the address.
	// The Tech Provider's one platform address (Messora's app; 404 while
	// the method is off) is matched before the keyed ones.
	// PayTR's callbacks (Bildirim URL): authenticated by their hash (and the
	// platform's address allowlist), not by the API guard; any host.
	paytrCallback := srv.CallbackHandler()
	r.Handle(billing.PaytrCallbackPath, paytrCallback)
	// Resend's inbound e-mail webhook: authenticated by its Svix
	// signature with the stored secret; any host (hooks.<base> in Resend).
	r.Handle(support.InboundPath, svc.support.InboundHandler())
	// NetGSM's İYS consent changes: authenticated by the company's random
	// token in the address (NetGSM signs nothing); any host.
	r.Post(iys.NetgsmWebhookPath+"{token}", svc.iys.NetgsmWebhookHandler(func(r *http.Request) string { return chi.URLParam(r, "token") }).ServeHTTP)
	// Apple's sign-in notifications: their signature authenticates them.
	r.With(httpx.ClientMeta, perAddress("apple-sign-in", appleNotificationsPerMinute, ratelimit.New(rdb, "messora:rl"), log)).
		Post(identity.AppleNotificationPath, srv.AppleNotification)
	tp := svc.messaging.TechProviderWebhookHandler()
	r.Handle(channels.TechProviderWebhookPath, tp)
	r.Handle("/webhooks"+channels.TechProviderWebhookPath, tp)
	keyed := svc.messaging.KeyedWebhookHandler(func(r *http.Request) string { return chi.URLParam(r, "webhookKey") })
	r.Handle(channels.WebhookKeyPath+"{webhookKey}", keyed)
	r.Handle("/webhooks"+channels.WebhookKeyPath+"{webhookKey}", keyed)
	r.With(byHostAnyPlan).Handle("/webhooks/whatsapp", svc.messaging.WebhookHandler())
	r.With(byHostAnyPlan).Handle("/webhooks/meta", svc.messaging.WebhookHandler())
	r.Group(func(g chi.Router) {
		g.Use(byHost, httpx.ClientMeta, guard.Middleware) // the guard applies per-operation body limits
		api.HandlerWithOptions(srv, api.ChiServerOptions{
			BaseURL:    "/api/v1",
			BaseRouter: g,
			// Malformed path or query parameters the guard did not catch.
			ErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, err error) {
				httpx.WriteError(w, r, apperr.Validation("", err.Error()), log)
			},
		})
	})
	// The guarded API once more, without the host middleware: the MCP
	// server's tools call it in-process as the member (the request's
	// tenant and host are already resolved).
	inner := chi.NewRouter()
	inner.Use(guard.Middleware)
	api.HandlerWithOptions(srv, api.ChiServerOptions{BaseURL: "/api/v1", BaseRouter: inner,
		ErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, err error) {
			httpx.WriteError(w, r, apperr.Validation("", err.Error()), log)
		}})
	mcpSvc.SetAPI(inner)
	// /mcp and its OAuth 2.1 authorization server, at workspace addresses
	// (the shared app host: the token names its workspace) and at the
	// admin host (the admin gate). The consent page itself
	// (/oauth/authorize) is the panel's, or the admin panel's.
	r.Group(func(g chi.Router) {
		g.Use(byHost, httpx.ClientMeta, mcp.GateHosts, mcp.CORS)
		g.Handle(mcp.EndpointPath, mcpSvc.Handler())
		g.HandleFunc(mcp.ResourceMetadataPath, mcpSvc.ResourceMetadata)
		g.HandleFunc(mcp.ResourceMetadataPath+mcp.EndpointPath, mcpSvc.ResourceMetadata)
		g.HandleFunc(mcp.AuthServerMetadata, mcpSvc.AuthorizationServerMetadata)
		g.HandleFunc(mcp.RegisterPath, mcpSvc.Register)
		g.HandleFunc(mcp.TokenPath, mcpSvc.Token)
		g.HandleFunc(mcp.RevokePath, mcpSvc.Revoke)
	})
	// The plan catalogue for the marketing website (docs/ENTITLEMENTS.md
	// "Public catalogue"): anonymous on any host, like the rate card. It is
	// an operation of the spec (x-messora-public, published in the API
	// reference), so the generated router above registers it too, behind
	// the guard that refuses it; registered after the group, this route
	// takes over that endpoint (TestPlansAndEntitlements checks it).
	catalog := publicRoute("plans", srv.ListPublicPlans, ratelimit.New(rdb, "messora:rl"), log)
	r.Method(http.MethodGet, PublicPlansPath, catalog)
	r.Method(http.MethodHead, PublicPlansPath, catalog)
	// The company details for the website's legal texts and footer: public
	// like the catalogue, an allowlist of the seller setting.
	company := publicRoute("company", srv.GetPublicCompany, ratelimit.New(rdb, "messora:rl"), log)
	r.Method(http.MethodGet, PublicCompanyPath, company)
	r.Method(http.MethodHead, PublicCompanyPath, company)
	// The service status (status.<base>, the login page's banner): public
	// like the catalogue, coarse states only (docs/OPERATIONS.md).
	// The provider programme's application form (the website's server
	// posts it): public like the catalogue, with the module's own limits
	// per address and per applicant on top.
	r.Method(http.MethodPost, PartnerApplicationsPath, publicRoute("partner-applications", srv.CreatePartnerApplication,
		ratelimit.New(rdb, "messora:rl"), log))
	// ClickFix's code exchange (docs/CLICKFIX.md §2): the client secret and
	// the code authenticate it; the code names the workspace.
	r.Method(http.MethodPost, ConnectTokenPath, publicRoute("connect-token", srv.ExchangeConnectCode, ratelimit.New(rdb, "messora:rl"), log))
	current := publicRoute("status", srv.GetPublicStatus, ratelimit.New(rdb, "messora:rl"), log)
	r.Method(http.MethodGet, PublicStatusPath, current)
	r.Method(http.MethodHead, PublicStatusPath, current)
	history := publicRoute("status-history", srv.GetPublicStatusHistory, ratelimit.New(rdb, "messora:rl"), log)
	r.Method(http.MethodGet, PublicStatusHistoryPath, history)
	r.Method(http.MethodHead, PublicStatusHistoryPath, history)
	// The panel's browser errors, forwarded by the BFF only (outside the
	// spec), limited per client address.
	r.With(httpx.RequireBFF, httpx.ClientMeta, perAddress("client-errors", clientErrorsPerMinute, ratelimit.New(rdb, "messora:rl"), log)).
		Post(errtrack.ClientErrorsPath, srv.ClientErrors)
	// The mobile app (docs/MOBILE-101.md): its version rules, public and
	// cacheable like the catalogue; its crash and error reports, public with
	// a tighter per-address limit (and the module's per-installation one);
	// the build pipeline's source maps, authenticated by the upload token.
	appConfig := publicRoute("mobile-app-config", func(w http.ResponseWriter, r *http.Request) { srv.GetMobileAppConfig(cacheable{w}, r) },
		ratelimit.New(rdb, "messora:rl"), log)
	r.Method(http.MethodGet, MobileAppConfigPath, appConfig)
	r.Method(http.MethodHead, MobileAppConfigPath, appConfig)
	r.With(httpx.ClientMeta, perAddress("mobile-error-reports", mobileapp.ReportsPerMinute, ratelimit.New(rdb, "messora:rl"), log)).
		Post(MobileErrorReportsPath, func(w http.ResponseWriter, r *http.Request) {
			srv.CreateMobileErrorReports(w, r.WithContext(tenant.System(r.Context())))
		})
	r.With(httpx.ClientMeta, perAddress("mobile-source-maps", sourceMapsPerMinute, ratelimit.New(rdb, "messora:rl"), log)).
		Put(mobileapp.SourceMapsPath, func(w http.ResponseWriter, r *http.Request) {
			srv.UploadSourceMap(w, r.WithContext(tenant.System(r.Context())))
		})
	return nil
}

// The mobile app's public paths (operations getMobileAppConfig and
// createMobileErrorReports, x-messora-public).
const (
	MobileAppConfigPath    = "/api/v1/mobile/app-config"
	MobileErrorReportsPath = "/api/v1/mobile/error-reports"
)

// sourceMapsPerMinute bounds one address's source map uploads.
const sourceMapsPerMinute = 30

// Public status paths (operations getPublicStatus, getPublicStatusHistory).
const (
	PublicStatusPath        = "/api/v1/status"
	PublicStatusHistoryPath = "/api/v1/status/history"
)

// appleNotificationsPerMinute bounds one address's sign-in notifications.
const appleNotificationsPerMinute = 300

// clientErrorsPerMinute bounds one browser's error reports.
const clientErrorsPerMinute = 30

// perAddress limits each client address to n requests per minute.
func perAddress(name string, n int, lim *ratelimit.Limiter, log *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if ip := principal.Meta(r.Context()).IP; ip.IsValid() && lim != nil {
				res, err := lim.Allow(r.Context(), tenant.GlobalRedisKey("rl:"+name+":"+ip.String()), ratelimit.PerMinute(n))
				if err == nil && !res.Allowed {
					httpx.WriteError(w, r, apperr.RateLimited("RATE_LIMITED", "Too many requests", res.RetryAfter), log)
					return
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}

// monitorDefaults are the monitor's own targets (the alerts page shows
// them for empty fields).
func (s *services) monitorDefaults() alerts.Monitor {
	return status.NewMonitor(s.status, status.Deps{}, s.hosts, nil, nil).Defaults()
}

func newSystemHandler(pool *pgxpool.Pool, rdb goredis.UniversalClient, insp *asynq.Inspector, cf *centrifugo.Client, log *slog.Logger) *system.Handler {
	return system.NewHandler(Version, pool, rdb, insp, cf, log)
}

// automationHTTP is the client automation HTTP steps use: the same
// SSRF-safe client as outgoing webhooks (plain http only in development).
func automationHTTP(cfg *config.Config) automation.Doer {
	return webhooks.NewClient(cfg.Env == config.EnvDevelopment)
}

// wireCampaignAI connects the AI module and campaign analytics: one
// campaign attribution window (the campaign protection setting) for
// replies, opt-outs and AI usage, and free-text campaign replies classified
// by the AI with the result stored as the recipient's reaction (source ai)
// that counters and analysis read.
func wireCampaignAI(aiSvc *ai.Service, camp *campaigns.Service, inbox *conversations.Service, q *db.Queries) {
	aiSvc.SetAttributionWindow(func(ctx context.Context) (time.Duration, error) {
		st, err := campaigns.CachedAnalyticsSettings(ctx, q)
		return st.AttributionWindow(), err
	})
	camp.SetReplyClassifier(inbox.CampaignReplyClassifier())
	aiSvc.SetClassificationSink(func(ctx context.Context, campaignID, recipientID uuid.UUID, sentiment string) error {
		_, err := camp.SetReaction(ctx, campaignID, recipientID, &sentiment, campaigns.ReactionSourceAI)
		return err
	})
}

// wireLibrary lets campaigns, automations and offers choose library files
// (checked when saved, recorded as uses).
func wireLibrary(lib *library.Service, camp *campaigns.Service, auto *automation.Service, offs *offers.Service) {
	camp.SetLibrary(lib)
	auto.SetLibrary(lib)
	offs.SetLibrary(lib)
}

// offerTemplates creates the limited-time offer template of an offer made
// on the offer screen: channels submits it, the library uploads the
// offer's image as its header example, departments opens it to the chosen
// departments.
type offerTemplates struct {
	ch    *channels.Service
	lib   *library.Service
	depts *departments.Service
}

func (o offerTemplates) CheckDepartments(ctx context.Context, ids []uuid.UUID) error {
	return o.depts.CheckTemplateDepartments(ctx, principal.From(ctx), ids)
}

func (o offerTemplates) OpenToDepartments(ctx context.Context, templateID uuid.UUID, ids []uuid.UUID) error {
	_, err := o.depts.SetTemplateDepartments(ctx, principal.From(ctx), templateID, ids)
	return err
}

func (o offerTemplates) TemplateAccount(ctx context.Context, id *uuid.UUID) (uuid.UUID, error) {
	return o.ch.TemplateAccount(ctx, id)
}

func (o offerTemplates) CreateTemplate(ctx context.Context, in channels.TemplateInput) (db.MessageTemplate, error) {
	return o.ch.CreateTemplate(ctx, in)
}

func (o offerTemplates) Sample(ctx context.Context, accountID, assetID uuid.UUID) (string, error) {
	handle, _, _, err := o.lib.TemplateSample(ctx, o.ch, accountID, assetID)
	return handle, err
}

// wireBilling connects billing to the engines that send: every queued
// message and campaign tick asks it first (a read-only subscription stops
// them). Meta's message fees are not Messora's: every company pays Meta
// itself, so nothing is checked or debited for them.
func wireBilling(bill *billing.Service, msg *messaging.Service, camp *campaigns.Service, auto *automation.Service, inbox *conversations.Service) {
	msg.SetSendGate(bill.CheckWritable)
	camp.SetSendGate(func(ctx context.Context, _ *db.Queries, _ db.Campaign) (string, error) {
		if err := bill.CheckWritable(ctx); err != nil {
			return campaigns.PauseReasonReadOnly, err
		}
		return "", nil
	})
	auto.SetReadOnly(bill.ReadOnly)
	inbox.SetReadOnly(bill.ReadOnly)
}

// campaignCap is each tenant's campaign send rate: the fairness setting,
// lowered by the plan's campaign_messages_per_second (0 = no cap).
func campaignCap(fair *fairness.Source, plans entitlements.Provider) func(context.Context) float64 {
	return func(ctx context.Context) float64 {
		capMPS := fair.TenantCampaignMPS(ctx)
		plan, err := entitlements.For(ctx, plans)
		if err != nil || plan.CampaignMessagesPerSecond <= 0 {
			return capMPS
		}
		if p := float64(plan.CampaignMessagesPerSecond); capMPS <= 0 || p < capMPS {
			return p
		}
		return capMPS
	}
}

// MetaRatesPath is the public Meta rate card.
const MetaRatesPath = "/api/v1/meta-rates"

// ConnectTokenPath is the code exchange of the ClickFix connection.
const ConnectTokenPath = "/api/v1/connect/token" //nolint:gosec // an address, no credential

// clickfixClients are the registered connect clients with the secrets of
// the server settings.
func clickfixClients(cfg *config.Config, log *slog.Logger) []clickfix.Client {
	var dev []uuid.UUID
	for _, v := range cfg.ClickFix.DevWorkspaces {
		id, err := uuid.Parse(v)
		if err != nil {
			log.Warn("CLICKFIX_DEV_WORKSPACES holds something that is not a workspace id; it is ignored")
			continue
		}
		dev = append(dev, id)
	}
	return clickfix.Clients(string(cfg.ClickFix.ClientSecret), string(cfg.ClickFix.DevClientSecret), dev)
}

// PartnerApplicationsPath is the provider programme's public application
// form (operation createPartnerApplication, x-messora-public).
const PartnerApplicationsPath = "/api/v1/partner-applications"

// docsURL is the Partner API reference an approved provider is pointed to
// (at the shared app host).
func docsURL(h tenant.Hosts) string {
	if u := h.SharedURL(); u != "" {
		return u + "/docs/partner"
	}
	return ""
}

// PublicPlansPath is the public plan catalogue (operation listPublicPlans,
// x-messora-public; the spec's x-rate-limit states publicPerMinute).
const PublicPlansPath = "/api/v1/plans"

// PublicCompanyPath is the company behind Messora, for the website
// (operation getPublicCompany, x-messora-public).
const PublicCompanyPath = "/api/v1/company"

// publicPerMinute bounds one client address on each public route.
const publicPerMinute = 60

// publicMetaRates serves the rate card without a session: the card is
// platform data, read without a tenant; responses may be cached for five
// minutes by anyone.
func publicMetaRates(list http.HandlerFunc, lim *ratelimit.Limiter, log *slog.Logger) http.Handler {
	return publicRoute("meta-rates", func(w http.ResponseWriter, r *http.Request) { list(cacheable{w}, r) }, lim, log)
}

// publicRoute serves platform data without a session or a tenant on any
// host (outside the guarded API, whose operations all need credentials):
// limited per client address, readable by any website. The handler sets
// its own caching headers. The panel's own server-side reads (BFF secret,
// e.g. the sign-in page's status banner) are not limited: they all come
// from the BFF's address.
func publicRoute(name string, next http.HandlerFunc, lim *ratelimit.Limiter, log *slog.Logger) http.Handler {
	return httpx.ClientMeta(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if ip := principal.Meta(r.Context()).IP; ip.IsValid() && lim != nil && !httpx.FromBFF(r.Context()) {
			res, err := lim.Allow(r.Context(), tenant.GlobalRedisKey("rl:"+name+":"+ip.String()), ratelimit.PerMinute(publicPerMinute))
			if err == nil && !res.Allowed {
				httpx.WriteError(w, r, apperr.RateLimited("RATE_LIMITED", "Too many requests", res.RetryAfter), log)
				return
			}
		}
		w.Header().Set("Access-Control-Allow-Origin", "*")
		next(w, r.WithContext(tenant.System(r.Context())))
	}))
}

// cacheable marks a successful response as cacheable by anyone for five
// minutes (the JSON writer marks every response no-store first).
type cacheable struct{ http.ResponseWriter }

func (c cacheable) WriteHeader(status int) {
	if status == http.StatusOK {
		c.Header().Set("Cache-Control", "public, max-age=300")
	}
	c.ResponseWriter.WriteHeader(status)
}

// paytrCallbackURL is PayTR's Bildirim URL: /webhooks/paytr at the webhook
// host (HOOKS_PUBLIC_URL, https://hooks.<base>), or below
// <PUBLIC_APP_URL>/webhooks without a base domain.
func paytrCallbackURL(hooksBase string) string {
	if base, ok := strings.CutSuffix(hooksBase, "/webhooks"); ok {
		return base + billing.PaytrCallbackPath
	}
	return hooksBase + billing.PaytrCallbackPath
}

// disconnectTechProvider ends the Tech Provider connections (Messora's
// app) of ctx's company before its data is erased: Messora's app leaves
// the company's WhatsApp accounts. A refusal by Meta is not fatal (the
// routes are removed with the company's data either way).
func disconnectTechProvider(ctx context.Context, q *db.Queries, ch *channels.Service) error {
	accounts, err := q.ListWhatsAppAccounts(ctx)
	if err != nil {
		return err
	}
	for _, a := range accounts {
		if a.ConnectionMethod != channels.MethodTechProvider {
			continue
		}
		if _, _, err := ch.DisconnectTechProvider(ctx, a.ID); err != nil {
			return err
		}
	}
	return nil
}

// newWebhooksHandler is the webhooks handler; its event list marks the
// events of inactive extensions.
func newWebhooksHandler(svc *services, log *slog.Logger) *webhooks.Handler {
	h := webhooks.NewHandler(svc.webhooks, log)
	h.SetExtensionActive(svc.departments.ExtensionActive)
	return h
}
