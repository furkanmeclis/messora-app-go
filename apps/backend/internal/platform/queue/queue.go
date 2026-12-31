// Package queue wraps asynq so that the rest of the code base depends on a
// small, stable surface: queue names, task routing, retry policy and
// instrumentation.
package queue

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"maps"
	"math/rand/v2"
	"strings"
	"time"

	"github.com/hibiken/asynq"
	"github.com/prometheus/client_golang/prometheus"
	goredis "github.com/redis/go-redis/v9"
)

// Queue names. Priorities are configured with WORKER_QUEUES.
const (
	// Critical is the interactive work: replies of agents, the API and
	// automations, customers' messages and what decides about them. It has
	// handler slots of its own (Workers), so nothing here ever waits for a
	// campaign: whatever comes with a campaign's size belongs in Campaigns.
	Critical = "critical"
	// Campaigns is campaign sends and the delivery reports they cause.
	Campaigns = "campaigns"
	AI        = "ai"
	Default   = "default"
	Bulk      = "bulk"
	// Extensions is processed only by messora-extensions
	// (docs/EXTENSIONS.md §3.5): the API and the worker put work for
	// installed extensions there, never run it. Every task type starting
	// with ExtensionsPrefix goes to it.
	Extensions = "extensions"
)

// ExtensionsPrefix starts the task types of the Extensions queue.
const ExtensionsPrefix = "extensions:"

// extensionsMaxRetry is the retry budget of extension tasks: third parties
// fail for minutes at a time, so they are retried with the usual backoff
// for about a day.
const extensionsMaxRetry = 12

// AllQueues lists every queue the application uses.
var AllQueues = []string{Critical, Campaigns, AI, Default, Bulk, Extensions}

// Platform maintenance task types.
const (
	TypeOutboxCleanup   = "maintenance:outbox_cleanup"
	TypeIdentityCleanup = "maintenance:identity_cleanup"
	// TypeSearchMaintenance is the search module's platform job.
	TypeSearchMaintenance = "search:maintenance"
	// TypeStatusMonitor is the uptime monitor (internal/modules/status),
	// once a minute without a tenant.
	TypeStatusMonitor = "platform:status_monitor"
)

// Policy is where a task type runs and how often a failing task is retried
// before asynq archives it (the dead letter, see docs/ARCHITECTURE.md §11).
type Policy struct {
	Queue    string
	MaxRetry int
}

// DefaultMaxRetry applies to task types without an explicit policy.
const DefaultMaxRetry = 10

// periodicMaxRetry: scheduled jobs run again at their next slot anyway, so
// a failing run is retried only briefly and then left visible as failed.
const periodicMaxRetry = 2

// policies maps task types to their queue and retry budget; unknown types go
// to Default with DefaultMaxRetry. Deliberate deferrals (RetryAfterError) do
// not consume the budget. Keep the table in docs/ARCHITECTURE.md §11 in sync.
var policies = map[string]Policy{
	TypeOutboxCleanup:   {Default, periodicMaxRetry},
	TypeIdentityCleanup: {Default, periodicMaxRetry},
	// The next minute runs it again: retried once at most.
	TypeStatusMonitor: {Critical, 1},
	// One slot of a periodic job, turned into a task per tenant. Retried a
	// little more: when it is lost, every tenant misses the slot.
	TypeTenantFanOut: {Critical, 5},
	// WhatsApp (constants live in the messaging module). A send's attempts
	// against Meta are capped by the messaging module (8) and retried as
	// deferrals; this budget only covers infrastructure errors around them.
	"whatsapp:send":           {Critical, 10},
	"whatsapp:webhook":        {Critical, 20},
	"whatsapp:media_download": {Default, 8},
	"whatsapp:link_preview":   {Default, 2},
	"whatsapp:mark_read":      {Default, 2},
	// The address book and chat history of a phone-app number, in batches;
	// the minute sweep starts a lost one again.
	"whatsapp:history_import":    {Bulk, 3},
	"whatsapp:history_media":     {Bulk, 8},
	"whatsapp:media_delete":      {Default, 8},
	"whatsapp:coexistence_sweep": {Default, periodicMaxRetry},
	"whatsapp:webhook_cleanup":   {Bulk, periodicMaxRetry},
	// Once per workspace, over all its contacts; a second run changes nothing.
	"whatsapp:past_opt_out_requests": {Bulk, 3},
	// After a disconnect: fails a queued API or partner message.
	"whatsapp:stop_disconnected": {Critical, 10},
	// Asks Meta whether an account really lost its connection.
	"channels:confirm_disconnect":  {Default, 10},
	"contacts:import":              {Bulk, 3},
	"contacts:import_retention":    {Bulk, periodicMaxRetry},
	"campaign:materialize":         {Campaigns, 10},
	"campaign:dispatch":            {Campaigns, 10},
	"campaign:start_due":           {Default, periodicMaxRetry},
	"campaign:resume_reconnected":  {Default, 10},
	"campaign:reaper":              {Default, periodicMaxRetry},
	"campaign:analytics_reconcile": {Default, periodicMaxRetry},
	"campaign:export":              {Bulk, 3},
	"campaign:comparison_export":   {Bulk, 3},
	"privacy:contact_export":       {Bulk, 3},
	"offers:tick":                  {Default, periodicMaxRetry},
	"automation:evaluate":          {Critical, 10},
	"automation:run":               {Default, 10},
	"automation:resume":            {Default, 10},
	"automation:reaper":            {Default, periodicMaxRetry},
	"automation:scan":              {Default, periodicMaxRetry},
	"webhook:fanout":               {Default, 10},
	"webhook:deliver":              {Default, 10},
	"webhook:cleanup":              {Default, periodicMaxRetry},
	"channels:token_check":         {Default, periodicMaxRetry},
	// One account's templates, or queueing that for every account: the next
	// hour repeats it.
	"channels:template_sync": {Default, periodicMaxRetry},
	"library:template_files": {Default, periodicMaxRetry},
	// One AI turn of a conversation; it never sends twice (see
	// conversations.HandleAIReply), so a few retries are safe.
	"ai:reply": {AI, 3},
	// A reply that waits for its time (docs/AI.md "Natural reply speed"): each
	// run shows "typing…" and comes again, or sends, at most once.
	"ai:held_reply": {Critical, 10},
	// Automatic greeting and away messages: a customer message waits for
	// the recheck, at most as long as its time runs; settle may only decide
	// it earlier. The AI is asked once per message whatever the retries.
	"autoreply:recheck": {Critical, 10},
	"autoreply:settle":  {Default, 10},
	"autoreply:ai":      {AI, 3},
	"autoreply:sweep":   {Default, periodicMaxRetry},
	// Classification of a campaign reply (stored once per campaign and
	// contact) and the campaign attribution reconcile job.
	"ai:classify":              {AI, 5},
	"ai:attribution_reconcile": {AI, periodicMaxRetry},
	// Search: a batch of changed records, a full
	// reindex of one tenant, the per-tenant reconcile job and the platform
	// upkeep. Every handler is idempotent (upserts and deletes by ID).
	"search:sync":         {Default, 10},
	"search:reindex":      {Bulk, 3},
	"search:reconcile":    {Bulk, periodicMaxRetry},
	TypeSearchMaintenance: {Default, periodicMaxRetry},
	// Company data requests: the minute tick and one export or erasure
	// (a failure is recorded on the request; a lost run is found by the
	// tick, so a retry only covers infrastructure errors).
	TypePrivacyTick: {Default, periodicMaxRetry},
	TypePrivacyRun:  {Bulk, 2},
	// A purge a platform admin waits for; its outcome is on its row.
	TypePrivacyPurge: {Default, 1},
	// The referral programme's hourly tick (idempotent: every decision
	// and grant re-checks its row under a lock).
	TypeReferralsTick: {Default, periodicMaxRetry},
	// The provider credit expiry (every five minutes; idempotent: each
	// customer's lots are re-read under a lock).
	TypePartnersExpire: {Default, periodicMaxRetry},
	// The Google index status (every minute; a run is claimed in its row,
	// and the next minute goes on): a lost run waits for its claim to age.
	TypeGoogleIndexTick: {Bulk, 1},
	// The stored Google figures (every minute, likewise claimed per source
	// and property; re-fetches and the backfill upsert, so a retry is safe).
	TypeGoogleDataTick: {Bulk, 1},
	// The companies' messages per day: the next run counts the same days.
	TypeTenantActivity: {Bulk, 1},
	// The published prices: what failed is read again by the next tick.
	TypePriceCheck: {Bulk, 1},
	// The sign_up events (every minute; each is claimed in its row and sent
	// once): what failed is tried again by the next tick.
	TypeGoogleSignupsTick: {Bulk, 1},
	// A silent widget refresh push: a device claimed and not reached waits
	// for the next change after its interval; one retry covers a lost
	// connection before the claim.
	"notify:widget_refresh": {Default, 1},
	// Departments mode: one conversation's routing chain (a placed
	// conversation is left alone, so retries are safe; the routing
	// deadline places it if every try fails).
	"departments:route": {Critical, 5},
	// The reply cap and the routing deadline (no-ops once placed).
	"departments:route_cap":      {Critical, 5},
	"departments:route_deadline": {Critical, 10},
	// The chain going on after the classifier's webhook wait (no-op once
	// placed).
	"departments:route_resume": {Critical, 5},
	// The setup's placing of open conversations (idempotent).
	"departments:backfill": {Default, 5},
	// The classifier call log's 30-day retention.
	"departments:classifier_retention": {Default, periodicMaxRetry},
	// The presence sweep (every minute) and a department's pool drain
	// (each assignment re-checks the conversation under a lock).
	"departments:presence_sweep": {Default, periodicMaxRetry},
	"departments:drain":          {Critical, 5},
	// Departments uninstalled: pending conversations let their held
	// messages go on (each re-checked under a lock).
	"departments:release": {Critical, 5},
	// SLA clocks: pauses, warnings, breaches and closing windows (every
	// minute).
	"sla:tick": {Default, periodicMaxRetry},
	// İYS reports (docs/IYS.md §6): the report rows keep their own retry
	// schedule; the task and the 15-minute tick only wake the sender.
	"iys:report":  {Default, 3},
	"iys:reports": {Default, periodicMaxRetry},
	// The AI knowledge base (docs/KNOWLEDGE.md): one source's read, a few
	// minutes at a time (every page is saved on its own; the tick wakes a
	// lost one), and the stored files of deleted sources.
	"clickfix:tick":          {Default, periodicMaxRetry},
	"knowledge:read":         {Bulk, 3},
	"knowledge:tick":         {Default, periodicMaxRetry},
	"knowledge:delete_files": {Bulk, 10},
	// A file a member gave the assistant: they wait for it in the chat. The
	// sweep of the assistant's files finds again what it missed.
	"assistant:read_file":  {Default, 3},
	"assistant:files_tick": {Default, periodicMaxRetry},
	// Questions between members: the hourly sweep finds what was missed.
	"colleagues:look":  {Default, 5},
	"colleagues:sweep": {Default, periodicMaxRetry},
	// Ora's own work. A run keeps its state: a repeated task finds nothing to
	// do, and the tick gives up a lost one.
	"routines:tick":      {Default, periodicMaxRetry},
	"routines:run":       {Bulk, 1},
	"routines:retention": {Default, periodicMaxRetry},
}

// Payload marks read by RouteTask. A task without them takes its type's
// queue: a mark that is missing or unreadable never makes interactive work
// wait behind a campaign.
const (
	// KindField = KindStatuses on a whatsapp:webhook: the event holds
	// nothing but delivery reports.
	KindField    = "kind"
	KindStatuses = "statuses"
	// ReplyField = ReplyYes on an automation:run: a customer waits for it.
	ReplyField = "reply"
	ReplyYes   = "yes"
)

// byPayload are the task types whose queue depends on their payload.
var byPayload = map[string]func(p routeFields) (string, bool){
	// Campaign sends never delay inbox, API and automation replies.
	"whatsapp:send": func(p routeFields) (string, bool) { return Campaigns, p.CampaignID != "" },
	// A campaign message comes back as two to four delivery reports; they
	// never delay a customer's message.
	"whatsapp:webhook": func(p routeFields) (string, bool) { return Campaigns, p.Kind == KindStatuses },
	// Nor do the automations that follow a campaign's delivery.
	"automation:evaluate": func(p routeFields) (string, bool) {
		return Campaigns, p.Type == "message_status" && p.CampaignID != ""
	},
	// An automation answering a customer is a reply.
	"automation:run": func(p routeFields) (string, bool) { return Critical, p.Reply == ReplyYes },
}

type routeFields struct {
	CampaignID string `json:"campaign_id"`
	Kind       string `json:"kind"`
	Type       string `json:"type"`
	Reply      string `json:"reply"`
}

// PolicyFor returns the policy of a task type.
func PolicyFor(taskType string) Policy {
	if p, ok := policies[taskType]; ok {
		return p
	}
	if strings.HasPrefix(taskType, ExtensionsPrefix) {
		return Policy{Queue: Extensions, MaxRetry: extensionsMaxRetry}
	}
	return Policy{Queue: Default, MaxRetry: DefaultMaxRetry}
}

// Policies returns a copy of every explicit policy.
func Policies() map[string]Policy { return maps.Clone(policies) }

// Route returns the queue a task type is routed to by default.
func Route(taskType string) string { return PolicyFor(taskType).Queue }

// RouteTask returns the queue for a concrete task: its type's queue, unless
// its payload says otherwise (byPayload).
func RouteTask(taskType string, payload []byte) string {
	if route, ok := byPayload[taskType]; ok {
		var p routeFields
		if json.Unmarshal(payload, &p) == nil {
			if q, ok := route(p); ok {
				return q
			}
		}
	}
	return Route(taskType)
}

// NewClient returns an asynq client sharing the given Redis connection.
func NewClient(rdb goredis.UniversalClient) *asynq.Client {
	return asynq.NewClientFromRedisClient(rdb)
}

// NewInspector returns an asynq inspector sharing the given Redis connection.
func NewInspector(rdb goredis.UniversalClient) *asynq.Inspector {
	return asynq.NewInspectorFromRedisClient(rdb)
}

// Enqueue submits a task routed to its queue (RouteTask) with its retry
// budget (PolicyFor); later options override both. A duplicate TaskID is
// reported as ErrDuplicate so callers can treat it as success.
func Enqueue(ctx context.Context, c *asynq.Client, taskType string, payload []byte, opts ...asynq.Option) error {
	return enqueue(ctx, c, asynq.NewTask(taskType, payload), opts...)
}

func enqueue(ctx context.Context, c *asynq.Client, t *asynq.Task, opts ...asynq.Option) error {
	opts = append([]asynq.Option{asynq.Queue(RouteTask(t.Type(), t.Payload())), asynq.MaxRetry(PolicyFor(t.Type()).MaxRetry)}, opts...)
	_, err := c.EnqueueContext(ctx, t, opts...)
	if errors.Is(err, asynq.ErrTaskIDConflict) || errors.Is(err, asynq.ErrDuplicateTask) {
		return ErrDuplicate
	}
	return err
}

// ErrDuplicate means an identical task (same TaskID or uniqueness key) is
// already queued or retained; the enqueue is idempotently satisfied.
var ErrDuplicate = errors.New("queue: duplicate task")

// RetryDelay is exponential backoff with ±20% jitter: 2s, 4s, 8s … capped at
// 10 minutes. Errors wrapping a *RetryAfterError use the requested delay.
func RetryDelay(n int, err error, _ *asynq.Task) time.Duration {
	var ra *RetryAfterError
	if errors.As(err, &ra) && ra.After > 0 {
		return ra.After
	}
	return backoff(n)
}

func backoff(n int) time.Duration {
	const base, maxDelay = 2 * time.Second, 10 * time.Minute
	if n < 0 {
		n = 0
	}
	d := base
	for i := 0; i < n && d < maxDelay; i++ {
		d *= 2
	}
	if d > maxDelay {
		d = maxDelay
	}
	jitter := 0.8 + rand.Float64()*0.4 //nolint:gosec // jitter, not security
	return time.Duration(float64(d) * jitter)
}

// RetryAfterError asks for a retry after a specific delay without counting as
// a failure (e.g. rate limited). See IsFailure.
type RetryAfterError struct {
	After  time.Duration
	Reason string
}

func (e *RetryAfterError) Error() string {
	return fmt.Sprintf("retry after %s: %s", e.After, e.Reason)
}

// IsFailure tells asynq whether an error should count against the retry
// budget and failure metrics. Deliberate deferrals do not.
func IsFailure(err error) bool {
	var ra *RetryAfterError
	return !errors.As(err, &ra)
}

// Metrics holds task instrumentation.
type Metrics struct {
	processed *prometheus.CounterVec
	duration  *prometheus.HistogramVec
}

// NewMetrics registers task metrics on reg.
func NewMetrics(reg prometheus.Registerer) *Metrics {
	m := &Metrics{
		processed: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "messora_tasks_processed_total",
			Help: "Tasks processed by type and outcome (success, failure, deferred).",
		}, []string{"task_type", "outcome"}),
		duration: prometheus.NewHistogramVec(prometheus.HistogramOpts{
			Name:    "messora_task_duration_seconds",
			Help:    "Task handler duration.",
			Buckets: []float64{.005, .01, .05, .1, .25, .5, 1, 2.5, 5, 10, 30, 60},
		}, []string{"task_type"}),
	}
	reg.MustRegister(m.processed, m.duration)
	return m
}

// Middleware records outcome and duration of every task.
func (m *Metrics) Middleware(next asynq.Handler) asynq.Handler {
	return asynq.HandlerFunc(func(ctx context.Context, t *asynq.Task) error {
		start := time.Now()
		err := next.ProcessTask(ctx, t)
		m.duration.WithLabelValues(t.Type()).Observe(time.Since(start).Seconds())
		outcome := "success"
		switch {
		case err == nil:
		case !IsFailure(err):
			outcome = "deferred"
		default:
			outcome = "failure"
		}
		m.processed.WithLabelValues(t.Type(), outcome).Inc()
		return err
	})
}

// ServerOptions configures NewServer.
type ServerOptions struct {
	Concurrency     int
	Queues          map[string]int
	ShutdownTimeout time.Duration
	Logger          *slog.Logger
	// PollInterval is how long an idle server waits before it looks for new
	// tasks again (0 = a second), DelayedInterval how often deferred tasks
	// return to their queue (0 = a second).
	PollInterval    time.Duration
	DelayedInterval time.Duration
	// OnArchived, when set, is called after a task failed for the last
	// time, i.e. asynq moves it to the dead letter (failed jobs).
	OnArchived func(ctx context.Context, taskType string)
}

// NewServer builds an asynq server with Messora's retry policy and logging.
func NewServer(rdb goredis.UniversalClient, o ServerOptions) *asynq.Server {
	log := o.Logger
	return asynq.NewServerFromRedisClient(rdb, asynq.Config{
		Concurrency:       o.Concurrency,
		Queues:            o.Queues,
		RetryDelayFunc:    RetryDelay,
		TaskCheckInterval: o.PollInterval,
		// Paced sends come back after sub-second delays (send scheduler);
		// asynq's default 5 s forwarding would leave capacity unused.
		DelayedTaskCheckInterval: cmp.Or(o.DelayedInterval, time.Second),
		IsFailure:                IsFailure,
		ShutdownTimeout:          o.ShutdownTimeout,
		Logger:                   slogAdapter{log},
		LogLevel:                 asynq.WarnLevel,
		ErrorHandler: asynq.ErrorHandlerFunc(func(ctx context.Context, t *asynq.Task, err error) {
			retried, _ := asynq.GetRetryCount(ctx)
			maxRetry, _ := asynq.GetMaxRetry(ctx)
			id, _ := asynq.GetTaskID(ctx)
			level := slog.LevelWarn
			// The final attempt, or SkipRetry: the task is archived (dead letter).
			archived := errors.Is(err, asynq.SkipRetry) || retried >= maxRetry
			switch {
			case archived:
				level = slog.LevelError
			case !IsFailure(err):
				// Deliberate deferrals (pacing, tenant fair share) are routine.
				level = slog.LevelDebug
			}
			log.Log(ctx, level, "task failed", "task_type", t.Type(), "job_id", id, "retry", retried, "max_retry", maxRetry, "err", err)
			// The hint is the tenant's own (its operations center);
			// platform tasks have none.
			if _, ok := TaskTenant(t); archived && ok && o.OnArchived != nil {
				o.OnArchived(TaskContext(ctx, t), t.Type())
			}
		}),
	})
}

// slogAdapter satisfies asynq.Logger.
type slogAdapter struct{ l *slog.Logger }

func (a slogAdapter) Debug(args ...any) { a.l.Debug(fmt.Sprint(args...), "component", "asynq") }
func (a slogAdapter) Info(args ...any)  { a.l.Info(fmt.Sprint(args...), "component", "asynq") }
func (a slogAdapter) Warn(args ...any)  { a.l.Warn(fmt.Sprint(args...), "component", "asynq") }
func (a slogAdapter) Error(args ...any) { a.l.Error(fmt.Sprint(args...), "component", "asynq") }
func (a slogAdapter) Fatal(args ...any) {
	a.l.Error(fmt.Sprint(args...), "component", "asynq", "fatal", true)
}

// StatsCollector exports queue depth from Redis at scrape time.
type StatsCollector struct {
	insp   *asynq.Inspector
	queues []string
	size   *prometheus.Desc
	lat    *prometheus.Desc
}

// NewStatsCollector creates a collector for the given queues.
func NewStatsCollector(insp *asynq.Inspector, queues []string) *StatsCollector {
	return &StatsCollector{
		insp:   insp,
		queues: queues,
		size:   prometheus.NewDesc("messora_queue_tasks", "Tasks in a queue by state.", []string{"queue", "state"}, nil),
		lat:    prometheus.NewDesc("messora_queue_latency_seconds", "Age of the oldest pending task.", []string{"queue"}, nil),
	}
}

// Describe implements prometheus.Collector.
func (c *StatsCollector) Describe(ch chan<- *prometheus.Desc) { ch <- c.size; ch <- c.lat }

// Collect implements prometheus.Collector.
func (c *StatsCollector) Collect(ch chan<- prometheus.Metric) {
	for _, q := range c.queues {
		info, err := c.insp.GetQueueInfo(q)
		if err != nil {
			continue // queue not created yet (no task ever enqueued) or Redis down
		}
		for state, n := range map[string]int{
			"pending": info.Pending, "active": info.Active, "scheduled": info.Scheduled,
			"retry": info.Retry, "archived": info.Archived,
		} {
			ch <- prometheus.MustNewConstMetric(c.size, prometheus.GaugeValue, float64(n), q, state)
		}
		ch <- prometheus.MustNewConstMetric(c.lat, prometheus.GaugeValue, info.Latency.Seconds(), q)
	}
}
