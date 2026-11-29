// Package support is Messora's own customer support: workspaces open
// tickets (with screenshots and files), talk to the support team in a
// thread, close, reopen and rate them, and send quick feedback; the
// platform admin panel works every company's tickets (assignment, internal
// notes, canned responses, merging, SLA timers, support access) and the
// feedback board (docs/SUPPORT.md, Phase 18 P8).
//
// Tickets are the company's rows (row-level security). The platform panel
// reads across companies with the platform role and scopes every write to
// the ticket's company first. Internal notes are hidden from the
// application role by the database itself (hide_internal policies).
package support

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/mail"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// PermissionManage lets a member reply to, close, reopen and rate every
// ticket of the workspace (not only their own).
const PermissionManage = "support.manage"

// TypeTick is the hourly job of every company: automatic closing and the
// removal of unsent uploads.
const TypeTick = "support:tick"

// SettingKey is the platform setting that holds the support settings.
const SettingKey = "support"

// Event is a support event for the notification centre (Phase 18 P6):
// Options.Notify receives it after the change is committed.
type Event struct {
	// Kind: support.ticket_created, support.replied, support.status_changed,
	// support.customer_replied, support.feedback_created.
	Kind     string
	TenantID uuid.UUID
	TicketID uuid.UUID
	Number   string
	Subject  string
	Status   string
	// Users are the workspace members it concerns (the ticket's creator).
	Users []uuid.UUID
}

// StartSupportFunc opens a support access session (the platform module's
// StartSupport, Phase 17 WP2).
type StartSupportFunc func(ctx context.Context, admin *principal.Principal, tenantID uuid.UUID, req api.StartSupportSessionRequest) (api.SupportSessionStarted, error)

// Options wires the service.
type Options struct {
	Identity *identity.Service
	// Store is the private object store of attachments.
	Store        storage.Store
	StartSupport StartSupportFunc
	// Notify, when set, receives every support event (in-app and push
	// notifications of P6). Best effort.
	Notify     func(ctx context.Context, e Event)
	AppVersion string
	Logger     *slog.Logger
}

// Service implements the support module.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	o    Options
	now  func() time.Time

	mu       sync.Mutex
	cached   *api.SupportSettings
	cachedAt time.Time
}

// New returns the service.
func New(pool *pgxpool.Pool, o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	return &Service{pool: pool, q: db.New(pool), o: o, now: time.Now}
}

// SetClock replaces the clock (tests).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

// SetNotify installs the notification centre's hook (P6).
func (s *Service) SetNotify(fn func(ctx context.Context, e Event)) { s.o.Notify = fn }

// Number is the human-friendly ticket number: MSR-T-000123.
func Number(n int64) string { return fmt.Sprintf("MSR-T-%06d", n) }

// ── Settings ───────────────────────────────────────────────────────────────

// DefaultSettings are the support settings before an admin changes them.
func DefaultSettings() api.SupportSettings {
	s := api.SupportSettings{
		Categories: []api.SupportCategory{
			{Key: "question", LabelTr: "Soru", LabelEn: "Question", Active: true},
			{Key: "bug", LabelTr: "Hata", LabelEn: "Bug", Active: true},
			{Key: "feature", LabelTr: "Özellik isteği", LabelEn: "Feature request", Active: true},
			{Key: "billing", LabelTr: "Faturalama", LabelEn: "Billing", Active: true},
			{Key: "account", LabelTr: "Hesap", LabelEn: "Account", Active: true},
		},
		AutoCloseDays: 7,
		Attachments: api.SupportAttachmentLimits{MaxBytes: 10 << 20, MaxFiles: 5, AllowedTypes: []string{
			"image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf", "text/plain", "text/csv",
			"application/json", "application/zip",
		}},
	}
	s.Sla.Low = api.SupportSLATarget{FirstResponseHours: 48, ResolutionHours: 168}
	s.Sla.Normal = api.SupportSLATarget{FirstResponseHours: 24, ResolutionHours: 72}
	s.Sla.High = api.SupportSLATarget{FirstResponseHours: 4, ResolutionHours: 24}
	s.Notify.NewTickets = api.SupportSettingsNotifyNewTicketsAll
	s.Notify.Recipients = []api.Email{}
	return s
}

const settingsTTL = 15 * time.Second

// Settings are the platform's support settings (cached for 15 seconds).
func (s *Service) Settings(ctx context.Context) (api.SupportSettings, error) {
	s.mu.Lock()
	if s.cached != nil && s.now().Sub(s.cachedAt) < settingsTTL {
		v := *s.cached
		s.mu.Unlock()
		return v, nil
	}
	s.mu.Unlock()
	v := DefaultSettings()
	raw, err := s.q.GetPlatformSetting(tenant.System(ctx), SettingKey)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
	case err != nil:
		return v, err
	default:
		var stored api.SupportSettings
		if err := json.Unmarshal(raw, &stored); err == nil && validateSettings(&stored) == nil {
			v = stored
		}
	}
	s.mu.Lock()
	s.cached, s.cachedAt = &v, s.now()
	s.mu.Unlock()
	return v, nil
}

func (s *Service) invalidateSettings() {
	s.mu.Lock()
	s.cached = nil
	s.mu.Unlock()
}

// validateSettings checks and normalises a settings document.
func validateSettings(v *api.SupportSettings) error {
	seen := map[string]bool{}
	active := 0
	for i := range v.Categories {
		c := &v.Categories[i]
		c.Key = strings.TrimSpace(c.Key)
		c.LabelTr, c.LabelEn = strings.TrimSpace(c.LabelTr), strings.TrimSpace(c.LabelEn)
		if !validKey(c.Key) {
			return apperr.Validation(fmt.Sprintf("categories[%d].key", i), "Use a–z, 0–9 and _ (starting with a letter)")
		}
		if seen[c.Key] {
			return apperr.Validation(fmt.Sprintf("categories[%d].key", i), "Category keys must be unique")
		}
		if c.LabelTr == "" || c.LabelEn == "" {
			return apperr.Validation(fmt.Sprintf("categories[%d]", i), "Both labels are required")
		}
		seen[c.Key] = true
		if c.Active {
			active++
		}
	}
	if active == 0 {
		return apperr.Validation("categories", "At least one category must be active")
	}
	for name, t := range map[string]api.SupportSLATarget{"low": v.Sla.Low, "normal": v.Sla.Normal, "high": v.Sla.High} {
		if t.FirstResponseHours < 1 || t.ResolutionHours < t.FirstResponseHours {
			return apperr.Validation("sla."+name, "The resolution target cannot be shorter than the first response target")
		}
	}
	if v.AutoCloseDays < 0 || v.AutoCloseDays > 90 {
		return apperr.Validation("auto_close_days", "Between 0 and 90 days")
	}
	a := &v.Attachments
	if a.MaxBytes < 100<<10 || a.MaxBytes > MaxUpload || a.MaxFiles < 1 || a.MaxFiles > 10 {
		return apperr.Validation("attachments", "Files of 100 KB to 25 MB, 1 to 10 per message")
	}
	types := make([]string, 0, len(a.AllowedTypes))
	for _, t := range a.AllowedTypes {
		t = strings.ToLower(strings.TrimSpace(t))
		if !strings.Contains(t, "/") || t == "image/svg+xml" || t == "text/html" {
			return apperr.Validation("attachments.allowed_types", "Not an allowed media type: "+t)
		}
		if !slices.Contains(types, t) {
			types = append(types, t)
		}
	}
	if len(types) == 0 {
		return apperr.Validation("attachments.allowed_types", "Allow at least one type")
	}
	a.AllowedTypes = types
	switch v.Notify.NewTickets {
	case api.SupportSettingsNotifyNewTicketsAll, api.SupportSettingsNotifyNewTicketsHigh, api.SupportSettingsNotifyNewTicketsNone:
	default:
		return apperr.Validation("notify.new_tickets", "all, high or none")
	}
	rec := make([]api.Email, 0, len(v.Notify.Recipients))
	for _, r := range v.Notify.Recipients {
		addr := strings.ToLower(strings.TrimSpace(string(r)))
		if _, err := mail.ParseAddress(addr); err != nil {
			return apperr.Validation("notify.recipients", "Not an e-mail address: "+addr)
		}
		if !slices.Contains(rec, api.Email(addr)) {
			rec = append(rec, api.Email(addr))
		}
	}
	v.Notify.Recipients = rec
	return nil
}

func validKey(k string) bool {
	if k == "" || len(k) > 40 || k[0] < 'a' || k[0] > 'z' {
		return false
	}
	for _, r := range k {
		if (r < 'a' || r > 'z') && (r < '0' || r > '9') && r != '_' {
			return false
		}
	}
	return true
}

// category returns the category of key (active or not).
func category(st api.SupportSettings, key string) (api.SupportCategory, bool) {
	for _, c := range st.Categories {
		if c.Key == key {
			return c, true
		}
	}
	return api.SupportCategory{}, false
}

// categoryLabel is key's label in locale (the key when unknown).
func categoryLabel(st api.SupportSettings, key, locale string) string {
	c, ok := category(st, key)
	if !ok {
		return key
	}
	if strings.HasPrefix(strings.ToLower(locale), "tr") {
		return c.LabelTr
	}
	return c.LabelEn
}

// target is the SLA target of a priority.
func target(st api.SupportSettings, priority string) api.SupportSLATarget {
	switch priority {
	case "high":
		return st.Sla.High
	case "low":
		return st.Sla.Low
	}
	return st.Sla.Normal
}

// dueDates are a ticket's first response and resolution due times.
func dueDates(st api.SupportSettings, priority string, created time.Time) (first, resolution time.Time) {
	t := target(st, priority)
	return created.Add(time.Duration(t.FirstResponseHours) * time.Hour), created.Add(time.Duration(t.ResolutionHours) * time.Hour)
}

// slaState is the state of one SLA timer: due at due (nil: none), met at
// done (nil: not yet), with the whole target span (for "due soon").
func slaState(due, done *time.Time, span time.Duration, now time.Time) api.SupportSLAState {
	out := api.SupportSLAState{DueAt: due, State: api.SupportSLAStateStateNone}
	switch {
	case due == nil:
	case done != nil && !done.After(*due):
		out.State = api.SupportSLAStateStateMet
	case done != nil:
		out.State = api.SupportSLAStateStateMissed
	case now.After(*due):
		out.State = api.SupportSLAStateStateBreached
	case due.Sub(now) < span/4:
		out.State = api.SupportSLAStateStateDueSoon
	default:
		out.State = api.SupportSLAStateStateRunning
	}
	return out
}

// sla is a ticket's SLA timers.
func sla(st api.SupportSettings, t db.SupportTicket, now time.Time) api.SupportSLA {
	tg := target(st, t.Priority)
	done := t.ResolvedAt
	if done == nil {
		done = t.ClosedAt
	}
	return api.SupportSLA{
		FirstResponse: slaState(t.FirstResponseDueAt, t.FirstRespondedAt, time.Duration(tg.FirstResponseHours)*time.Hour, now),
		Resolution:    slaState(t.ResolutionDueAt, done, time.Duration(tg.ResolutionHours)*time.Hour, now),
	}
}

// ── Transactions ───────────────────────────────────────────────────────────

// tx runs fn in a transaction of ctx (a company's request or job).
func (s *Service) tx(ctx context.Context, fn func(q *db.Queries) error) error {
	t, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = t.Rollback(ctx) }()
	if err := fn(s.q.WithTx(t)); err != nil {
		return err
	}
	return t.Commit(ctx)
}

// pctx is ctx as platform work.
func pctx(ctx context.Context) context.Context { return tenant.Platform(ctx) }

// tenantTx is a platform transaction scoped to one company's rows.
func (s *Service) tenantTx(ctx context.Context, id uuid.UUID, fn func(ctx context.Context, q *db.Queries) error) error {
	c := pctx(ctx)
	return s.tx(c, func(q *db.Queries) error {
		if err := q.SetTenantLocal(c, id.String()); err != nil {
			return err
		}
		return fn(c, q)
	})
}

// emit hands e to the notification hook.
func (s *Service) emit(ctx context.Context, e Event) {
	if s.o.Notify != nil {
		s.o.Notify(context.WithoutCancel(ctx), e)
	}
}

func notFound() error { return apperr.NotFound("Ticket not found.") }

func noRows(err error) bool { return errors.Is(err, pgx.ErrNoRows) }

func ptr[T any](v T) *T { return &v }

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
