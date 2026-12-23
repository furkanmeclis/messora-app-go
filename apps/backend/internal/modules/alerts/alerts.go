// Package alerts e-mails the platform's operations alerts
// (docs/OPERATIONS.md "Uyarılar"): the uptime monitor's failures and
// recoveries, certificates about to expire, stale backups, failed-job
// spikes, payment callback failures, new error groups. Recipients, which
// events alert and how severe they are, the quiet hours and the cooldown
// are platform settings the admin panel manages (owner decision: no
// Ponte in production). Mail goes through the platform sender with the
// branded ops_alert / ops_recovered templates.
//
// Any module raises an alert with (*Service).Raise (or the package-level
// Raise once the process set a default): every alert is recorded in
// alert_events with what became of it.
package alerts

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Field is one detail row of an alert.
type Field struct {
	// Label in English; LabelTR in Turkish (defaults to Label).
	Label, LabelTR string
	// Value; ValueTR in Turkish when it differs.
	Value, ValueTR string
	// Mono shows the value in a monospace font (codes, hosts, errors).
	Mono bool
}

// Alert is something that needs the operators' attention.
type Alert struct {
	Kind Kind
	// Key deduplicates: alerts with the same key are sent at most once per
	// cooldown. Empty means Kind. Use e.g. "probe:redis" or
	// "payment_callback:<provider>".
	Key string
	// Title in English; TitleTR in Turkish (defaults to Title). Short:
	// it is the e-mail's subject.
	Title, TitleTR string
	Fields         []Field
	// Recovered sends the recovery template (ops_recovered); Since is
	// when the problem began (optional).
	Recovered bool
	Since     time.Time
	// PanelPath is the admin panel page about it ("/system" by default).
	PanelPath string
}

// Outcome is what became of an alert.
type Outcome string

// Outcomes.
const (
	Sent         Outcome = "sent"
	QuietHour    Outcome = "quiet_hours"
	Cooldown     Outcome = "cooldown"
	Disabled     Outcome = "disabled"
	NoRecipients Outcome = "no_recipients"
	NoSender     Outcome = "no_sender"
	Failed       Outcome = "failed"
)

// Event is a recorded alert.
type Event struct {
	ID         uuid.UUID
	Kind       Kind
	Key        string
	Severity   Severity
	Title      string
	Detail     map[string]string
	Recovered  bool
	Outcome    Outcome
	Recipients int
	CreatedAt  time.Time
}

// Raiser raises alerts (a *Service; a no-op in tests that do not care).
type Raiser interface {
	Raise(ctx context.Context, a Alert) (Event, error)
}

// Options configures the service.
type Options struct {
	// Mail is the sender; alerts use the platform sender (the context is
	// tenant-less), never a company's own server.
	Mail mailer.Sender
	// AdminURL is the platform admin panel's origin (links in alerts).
	AdminURL string
	Logger   *slog.Logger
	// Now is the clock (tests).
	Now func() time.Time
}

// Service raises, records and sends alerts.
type Service struct {
	pool *pgxpool.Pool
	o    Options
	tpl  *templates.Renderer
}

// New returns the alert service.
func New(pool *pgxpool.Pool, o Options) (*Service, error) {
	tpl, err := templates.Default()
	if err != nil {
		return nil, err
	}
	if strings.HasPrefix(o.AdminURL, "http://") {
		tpl = tpl.AllowHTTP()
	}
	if o.Now == nil {
		o.Now = time.Now
	}
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	o.AdminURL = strings.TrimRight(o.AdminURL, "/")
	return &Service{pool: pool, o: o, tpl: tpl}, nil
}

// SetClock replaces the clock (tests).
func (s *Service) SetClock(now func() time.Time) { s.o.Now = now }

// SenderConfigured reports whether the platform sender can send.
func (s *Service) SenderConfigured(ctx context.Context) bool {
	return s.o.Mail != nil && s.o.Mail.Enabled(sysctx(ctx))
}

func sysctx(ctx context.Context) context.Context { return tenant.System(context.WithoutCancel(ctx)) }

// Settings reads the alert settings.
func (s *Service) Settings(ctx context.Context) (Settings, error) { return Load(ctx, s.pool) }

// SaveSettings validates and stores in (the platform admin panel),
// recording it in the platform audit log.
func (s *Service) SaveSettings(ctx context.Context, in Settings) (Settings, error) {
	if err := in.Validate(); err != nil {
		return Settings{}, err
	}
	in = in.withDefaults()
	raw, err := json.Marshal(in)
	if err != nil {
		return Settings{}, err
	}
	pctx := tenant.Platform(ctx)
	err = database.InTx(pctx, s.pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(pctx, `INSERT INTO platform_settings (key, value) VALUES ($1, $2)
			ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, SettingsKey, raw); err != nil {
			return err
		}
		return audit.Record(pctx, db.New(tx), audit.Entry{Action: "platform.alerts.update", EntityType: "platform_settings",
			Changes: map[string]any{"recipients": len(in.Recipients), "cooldown_minutes": in.CooldownMinutes,
				"quiet_hours": in.QuietHours.Enabled}})
	})
	return in, err
}

var std atomic.Pointer[Service]

// SetDefault makes s the service of the package-level Raise (the API and
// worker processes set it at start-up; tests use their own service).
func SetDefault(s *Service) { std.Store(s) }

// Raise raises a with the default service; without one it does nothing.
// Code that has a *Service (or a Raiser) should use it instead.
func Raise(ctx context.Context, a Alert) (Event, error) {
	if s := std.Load(); s != nil {
		return s.Raise(ctx, a)
	}
	return Event{}, nil
}

// lockKey serialises the decision for one dedup key across processes.
const lockKey = `SELECT pg_advisory_xact_lock(hashtextextended('alerts:' || $1, 0))`

// Raise decides, records and sends a: not when its rule is off, nor during
// the quiet hours unless it is critical, nor when an alert with the same
// key went out within the cooldown. The e-mails go out after the decision
// is recorded (synchronously: call it from a background path, or in a
// goroutine with a detached context, never on a latency-sensitive one).
func (s *Service) Raise(ctx context.Context, a Alert) (Event, error) {
	if a.Kind == "" || a.Title == "" {
		return Event{}, errors.New("alerts: kind and title are required")
	}
	if a.Key == "" {
		a.Key = string(a.Kind)
	}
	ctx = sysctx(ctx)
	set, err := Load(ctx, s.pool)
	if err != nil {
		return Event{}, err
	}
	rule := set.Rule(a.Kind)
	now := s.o.Now()
	ev := Event{Kind: a.Kind, Key: a.Key, Severity: rule.Severity, Title: a.Title, Detail: detail(a), Recovered: a.Recovered}
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, lockKey, a.Key); err != nil {
			return err
		}
		ev.Outcome = Sent
		switch {
		case !rule.Enabled:
			ev.Outcome = Disabled
		case a.Kind != Test && rule.Severity != Critical && set.QuietHours.InQuietHours(now):
			ev.Outcome = QuietHour
		case len(set.Recipients) == 0:
			ev.Outcome = NoRecipients
		case !s.SenderConfigured(ctx):
			ev.Outcome = NoSender
		}
		if ev.Outcome == Sent && a.Kind != Test {
			var recent bool
			if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM alert_events WHERE dedup_key = $1 AND outcome = 'sent'
				AND created_at > $2)`, a.Key, now.Add(-time.Duration(set.CooldownMinutes)*time.Minute)).Scan(&recent); err != nil {
				return err
			}
			if recent {
				ev.Outcome = Cooldown
			}
		}
		if ev.Outcome == Sent {
			ev.Recipients = len(set.Recipients)
		}
		return s.insert(ctx, tx, &ev, now)
	})
	if err != nil {
		return Event{}, err
	}
	if ev.Outcome != Sent {
		return ev, nil
	}
	if sent := s.send(ctx, set.Recipients, a, rule.Severity, now); sent < len(set.Recipients) {
		ev.Recipients = sent
		if sent == 0 {
			ev.Outcome = Failed
		}
		if _, err := s.pool.Exec(ctx, `UPDATE alert_events SET outcome = $2, recipients = $3 WHERE id = $1`,
			ev.ID, ev.Outcome, ev.Recipients); err != nil {
			return ev, err
		}
	}
	return ev, nil
}

// Test sends a test alert to every recipient, or only to to, whatever the
// quiet hours and the cooldown.
func (s *Service) Test(ctx context.Context, to string) (Event, error) {
	ctx = sysctx(ctx)
	set, err := Load(ctx, s.pool)
	if err != nil {
		return Event{}, err
	}
	recipients := set.Recipients
	if to != "" {
		recipients = []string{to}
	}
	now := s.o.Now()
	a := Alert{Kind: Test, Key: "test", Title: "Test alert", TitleTR: "Test uyarısı", PanelPath: "/settings/alerts"}
	ev := Event{Kind: Test, Key: a.Key, Severity: Info, Title: a.Title, Detail: map[string]string{}, Outcome: Sent}
	switch {
	case len(recipients) == 0:
		ev.Outcome = NoRecipients
	case !s.SenderConfigured(ctx):
		ev.Outcome = NoSender
	default:
		ev.Recipients = s.send(ctx, recipients, a, Info, now)
		if ev.Recipients == 0 {
			ev.Outcome = Failed
		}
	}
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error { return s.insert(ctx, tx, &ev, now) })
	return ev, err
}

func (s *Service) insert(ctx context.Context, tx pgx.Tx, ev *Event, now time.Time) error {
	raw, err := json.Marshal(ev.Detail)
	if err != nil {
		return err
	}
	title := ev.Title
	if len(title) > 300 {
		title = title[:300]
	}
	return tx.QueryRow(ctx, `INSERT INTO alert_events (kind, dedup_key, severity, title, detail, recovered, outcome, recipients, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id, created_at`,
		ev.Kind, ev.Key, ev.Severity, title, raw, ev.Recovered, ev.Outcome, ev.Recipients, now).Scan(&ev.ID, &ev.CreatedAt)
}

// detail is the alert's fields as recorded (English labels).
func detail(a Alert) map[string]string {
	out := make(map[string]string, len(a.Fields))
	for _, f := range a.Fields {
		v := f.Value
		if len(v) > 500 {
			v = v[:500]
		}
		out[f.Label] = v
	}
	return out
}

// send e-mails every recipient in their language (a platform admin's
// locale; Turkish otherwise) and reports how many went out.
func (s *Service) send(ctx context.Context, recipients []string, a Alert, sev Severity, now time.Time) int {
	if s.o.Mail == nil {
		return 0
	}
	panel := s.o.AdminURL
	path := a.PanelPath
	if path == "" {
		path = "/system"
	}
	if panel == "" {
		s.o.Logger.ErrorContext(ctx, "alert without the admin panel's address", "kind", a.Kind)
		return 0
	}
	sent := 0
	for _, to := range recipients {
		loc := s.locale(ctx, to)
		tr := loc == "tr"
		pick := func(en, trv string) string {
			if tr && trv != "" {
				return trv
			}
			return en
		}
		fields := make([]templates.Field, 0, len(a.Fields))
		for _, f := range a.Fields {
			if f.Value != "" {
				fields = append(fields, templates.Field{K: pick(f.Label, f.LabelTR), V: pick(f.Value, f.ValueTR), Mono: f.Mono})
			}
		}
		var data templates.Data
		kind := templates.OpsAlert
		if a.Recovered {
			kind = templates.OpsRecovered
			data = templates.OpsRecoveredData{Title: pick(a.Title, a.TitleTR), Since: a.Since, RecoveredAt: now, Fields: fields,
				PanelURL: panel + path}
		} else {
			data = templates.OpsAlertData{Title: pick(a.Title, a.TitleTR), Severity: string(sev), Event: EventLabel(a.Kind, tr),
				Fields: fields, OccurredAt: now, PanelURL: panel + path, Test: a.Kind == Test}
		}
		msg, err := s.tpl.Message(to, kind, loc, data)
		if err != nil {
			s.o.Logger.ErrorContext(ctx, "render alert", "kind", a.Kind, "err", logger.SafeErr(err))
			continue
		}
		if err := s.o.Mail.Send(ctx, msg); err != nil {
			s.o.Logger.ErrorContext(ctx, "send alert", "kind", a.Kind, "err", err)
			continue
		}
		sent++
	}
	return sent
}

// locale is a platform admin's language for their address, else Turkish.
func (s *Service) locale(ctx context.Context, email string) string {
	var loc string
	if err := s.pool.QueryRow(ctx, `SELECT locale FROM users WHERE email = $1`, email).Scan(&loc); err != nil {
		return "tr"
	}
	return templates.Locale(loc)
}

// EventLabel names an event for people.
func EventLabel(k Kind, tr bool) string {
	labels := map[Kind][2]string{
		ComponentDown:         {"Component down", "Bileşen çalışmıyor"},
		ComponentDegraded:     {"Component degraded", "Bileşende yavaşlama"},
		ComponentRecovered:    {"Component recovered", "Bileşen düzeldi"},
		CertificateExpiring:   {"Certificate expiring", "Sertifika süresi doluyor"},
		BackupStale:           {"Backup stale", "Yedek eskidi"},
		DiskLow:               {"Disk space low", "Disk alanı azaldı"},
		QueueBacklog:          {"Queue backlog", "Kuyruk birikti"},
		FailedJobsSpike:       {"Failed jobs spike", "Başarısız iş artışı"},
		PaymentCallbackFailed: {"Payment callback failed", "Ödeme bildirimi başarısız"},
		ErrorNew:              {"New error", "Yeni hata"},
		SupportSLADue:         {"Support deadline approaching", "Destek talebinin süresi doluyor"},
		PriceCheck:            {"Price check", "Fiyat kontrolü"},
		Test:                  {"Test", "Test"},
	}
	l, ok := labels[k]
	if !ok {
		return string(k)
	}
	if tr {
		return l[1]
	}
	return l[0]
}

// Events lists the latest alerts, newest first.
func (s *Service) Events(ctx context.Context, limit int) ([]Event, error) {
	limit = min(max(limit, 1), 200)
	rows, err := s.pool.Query(sysctx(ctx), `SELECT id, kind, dedup_key, severity, title, detail, recovered, outcome, recipients, created_at
		FROM alert_events ORDER BY created_at DESC, id DESC LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Event{}
	for rows.Next() {
		var e Event
		var raw []byte
		if err := rows.Scan(&e.ID, &e.Kind, &e.Key, &e.Severity, &e.Title, &raw, &e.Recovered, &e.Outcome, &e.Recipients, &e.CreatedAt); err != nil {
			return nil, err
		}
		e.Detail = map[string]string{}
		_ = json.Unmarshal(raw, &e.Detail)
		out = append(out, e)
	}
	return out, rows.Err()
}

// Retention is how long alert_events are kept.
const Retention = 90 * 24 * time.Hour

// Prune removes alerts older than Retention.
func (s *Service) Prune(ctx context.Context) error {
	_, err := s.pool.Exec(sysctx(ctx), `DELETE FROM alert_events WHERE created_at < $1`, s.o.Now().Add(-Retention))
	if err != nil {
		return fmt.Errorf("prune alert events: %w", err)
	}
	return nil
}
