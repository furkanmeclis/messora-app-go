// Package support is Messora's own customer support: workspaces open
// tickets (with screenshots and files), talk to the support team in a
// thread, close, reopen and rate them, and send quick feedback; the
// platform admin panel works every company's tickets (assignment, internal
// notes, canned responses, merging, SLA timers, support access) and the
// feedback board (docs/SUPPORT.md).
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
	"net/http"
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
	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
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

// StartSupportFunc opens a support access session (the platform module's
// StartSupport).
type StartSupportFunc func(ctx context.Context, admin *principal.Principal, tenantID uuid.UUID, req api.StartSupportSessionRequest) (api.SupportSessionStarted, error)

// Options wires the service.
type Options struct {
	Identity *identity.Service
	// Store is the private object store of attachments.
	Store        storage.Store
	StartSupport StartSupportFunc
	AppVersion   string
	Logger       *slog.Logger

	// Inbound e-mail.
	// Sealer seals the Resend signing secret and API key.
	Sealer Sealer
	// BaseDomain is the domain whose addresses are received
	// (TENANT_BASE_DOMAIN: kvkk@messora.tech).
	BaseDomain string
	// HooksURL is the webhook host's public origin (the webhook address
	// shown in the admin panel).
	HooksURL string
	// ResendAPI is Resend's API (DefaultResendAPI when empty);
	// HTTPClient talks to it; AllowHTTP accepts http download links
	// (test servers only).
	ResendAPI  string
	HTTPClient *http.Client
	AllowHTTP  bool
	// ResendKey is the fallback API key: the platform sender's password
	// when it sends through smtp.resend.com ("" otherwise).
	ResendKey func(ctx context.Context) string
	// Raise raises an operations alert (the KVKK deadline alert).
	Raise func(ctx context.Context, a alerts.Alert) (alerts.Event, error)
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
			{Key: CategoryGeneral, LabelTr: "Genel", LabelEn: "General", Active: true},
			kvkkCategory(),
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
	s.Inbound = DefaultInbound()
	translate(s.Categories)
	return s
}

// The categories inbound e-mail lands in by default.
const (
	CategoryGeneral = "general"
	CategoryKVKK    = "kvkk"
)

// kvkkCategory is the KVKK request category: the law gives the data
// controller 30 days to answer (KVKK m. 13), so the resolution target is
// 720 hours whatever the priority, with an alert five days before.
func kvkkCategory() api.SupportCategory {
	return api.SupportCategory{Key: CategoryKVKK, LabelTr: "KVKK başvurusu", LabelEn: "KVKK request", Active: true,
		FirstResponseHours: ptr(72), ResolutionHours: ptr(720), AlertBeforeHours: ptr(120)}
}

// DefaultInbound are the inbound e-mail settings before an admin changes
// them: merhaba@ is general, kvkk@ a KVKK request (high priority).
func DefaultInbound() api.SupportInboundSettings {
	return api.SupportInboundSettings{Enabled: true, DefaultCategory: CategoryGeneral, RateLimitPerHour: 10,
		MaxTotalBytes: 25 << 20, DropFailedAuth: true, Acknowledge: true,
		Addresses: []api.SupportInboundAddress{
			{LocalPart: "merhaba", Category: CategoryGeneral, Priority: api.SupportPriorityNormal},
			{LocalPart: "kvkk", Category: CategoryKVKK, Priority: api.SupportPriorityHigh},
		}}
}

// upgrade completes a settings document saved before inbound e-mail existed:
// the general and KVKK categories and the inbound
// defaults.
func upgrade(v *api.SupportSettings) {
	if v.Inbound.DefaultCategory != "" {
		return
	}
	if _, ok := category(*v, CategoryGeneral); !ok {
		v.Categories = append(v.Categories, api.SupportCategory{Key: CategoryGeneral, LabelTr: "Genel", LabelEn: "General", Active: true})
	}
	if _, ok := category(*v, CategoryKVKK); !ok {
		v.Categories = append(v.Categories, kvkkCategory())
	}
	v.Inbound = DefaultInbound()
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
		if err := json.Unmarshal(raw, &stored); err == nil && validateSettings(upgraded(&stored)) == nil {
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
			return apperr.Validation(fmt.Sprintf("categories[%d]", i), "The Turkish and the English label are required")
		}
		for _, l := range []**string{&c.LabelDe, &c.LabelFr, &c.LabelIt, &c.LabelEs} {
			if *l != nil {
				*l = ptr(clip(strings.TrimSpace(**l), 60))
			}
		}
		for name, h := range map[string]*int{"first_response_hours": c.FirstResponseHours, "resolution_hours": c.ResolutionHours,
			"alert_before_hours": c.AlertBeforeHours} {
			if h != nil && (*h < 1 || *h > 8760) {
				return apperr.Validation(fmt.Sprintf("categories[%d].%s", i, name), "Between 1 and 8760 hours")
			}
		}
		if c.FirstResponseHours != nil && c.ResolutionHours != nil && *c.ResolutionHours < *c.FirstResponseHours {
			return apperr.Validation(fmt.Sprintf("categories[%d].resolution_hours", i), "The resolution target cannot be shorter than the first response target")
		}
		if c.AlertBeforeHours != nil && c.ResolutionHours != nil && *c.AlertBeforeHours >= *c.ResolutionHours {
			return apperr.Validation(fmt.Sprintf("categories[%d].alert_before_hours", i), "The alert must come before the resolution target")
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
	return validateInbound(v)
}

func upgraded(v *api.SupportSettings) *api.SupportSettings {
	upgrade(v)
	translate(v.Categories)
	return v
}

// ownLabels are the categories Messora comes with in the further languages
// (de, fr, it, es), by key and English label.
var ownLabels = map[string][4]string{
	"question/Question":       {"Frage", "Question", "Domanda", "Pregunta"},
	"bug/Bug":                 {"Fehler", "Anomalie", "Errore", "Error"},
	"feature/Feature request": {"Funktionswunsch", "Demande de fonctionnalité", "Richiesta di funzionalità", "Solicitud de función"},
	"billing/Billing":         {"Abrechnung", "Facturation", "Fatturazione", "Facturación"},
	"account/Account":         {"Konto", "Compte", "Account", "Cuenta"},
	"general/General":         {"Allgemein", "Général", "Generale", "General"},
	"kvkk/KVKK request":       {"KVKK-Antrag", "Demande KVKK", "Richiesta KVKK", "Solicitud KVKK"},
}

// translate adds the further languages to the categories Messora comes with,
// unless the admin renamed them or wrote (or emptied) a language.
func translate(list []api.SupportCategory) {
	for i := range list {
		c := &list[i]
		own, ok := ownLabels[c.Key+"/"+c.LabelEn]
		if !ok {
			continue
		}
		for j, l := range []**string{&c.LabelDe, &c.LabelFr, &c.LabelIt, &c.LabelEs} {
			if *l == nil {
				*l = ptr(own[j])
			}
		}
	}
}

// validateInbound checks the inbound e-mail block and the signatures.
func validateInbound(v *api.SupportSettings) error {
	in := &v.Inbound
	in.DefaultCategory = strings.TrimSpace(in.DefaultCategory)
	if _, ok := category(*v, in.DefaultCategory); !ok {
		return apperr.Validation("inbound.default_category", "Unknown category")
	}
	if in.RateLimitPerHour < 1 || in.RateLimitPerHour > 1000 {
		return apperr.Validation("inbound.rate_limit_per_hour", "Between 1 and 1000")
	}
	if in.MaxTotalBytes < 1<<20 || in.MaxTotalBytes > 40<<20 {
		return apperr.Validation("inbound.max_total_bytes", "Between 1 MB and 40 MB")
	}
	if in.Addresses == nil {
		in.Addresses = []api.SupportInboundAddress{}
	}
	seen := map[string]bool{}
	for i := range in.Addresses {
		a := &in.Addresses[i]
		a.LocalPart = strings.ToLower(strings.TrimSpace(a.LocalPart))
		if !validLocalPart(a.LocalPart) {
			return apperr.Validation(fmt.Sprintf("inbound.addresses[%d].local_part", i), "Letters, digits and . _ + - before the @")
		}
		if seen[a.LocalPart] {
			return apperr.Validation(fmt.Sprintf("inbound.addresses[%d].local_part", i), "Each address once")
		}
		seen[a.LocalPart] = true
		if _, ok := category(*v, a.Category); !ok {
			return apperr.Validation(fmt.Sprintf("inbound.addresses[%d].category", i), "Unknown category")
		}
		switch a.Priority {
		case api.SupportPriorityLow, api.SupportPriorityNormal, api.SupportPriorityHigh:
		default:
			a.Priority = api.SupportPriorityNormal
		}
	}
	g := &v.Signature
	for _, l := range []*string{&g.Tr, &g.En, g.De, g.Fr, g.It, g.Es} {
		if l == nil {
			continue
		}
		if *l = strings.TrimSpace(*l); len([]rune(*l)) > 4000 {
			return apperr.Validation("signature", "At most 4000 characters")
		}
	}
	return nil
}

func validLocalPart(s string) bool {
	if s == "" || len(s) > 64 || strings.ContainsAny(s[:1], "._+-") {
		return false
	}
	for _, r := range s {
		if (r < 'a' || r > 'z') && (r < '0' || r > '9') && !strings.ContainsRune("._+-", r) {
			return false
		}
	}
	return true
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
	return inLanguage(locale, c.LabelTr, c.LabelEn, map[string]*string{"de": c.LabelDe, "fr": c.LabelFr, "it": c.LabelIt, "es": c.LabelEs})
}

// target is the SLA target of a category and priority: the priority's,
// unless the category sets its own (KVKK requests: 30 days).
func target(st api.SupportSettings, cat, priority string) api.SupportSLATarget {
	var t api.SupportSLATarget
	switch priority {
	case "high":
		t = st.Sla.High
	case "low":
		t = st.Sla.Low
	default:
		t = st.Sla.Normal
	}
	if c, ok := category(st, cat); ok {
		if c.FirstResponseHours != nil {
			t.FirstResponseHours = *c.FirstResponseHours
		}
		if c.ResolutionHours != nil {
			t.ResolutionHours = *c.ResolutionHours
		}
	}
	return t
}

// dueDates are a ticket's first response and resolution due times.
func dueDates(st api.SupportSettings, cat, priority string, created time.Time) (first, resolution time.Time) {
	t := target(st, cat, priority)
	return created.Add(time.Duration(t.FirstResponseHours) * time.Hour), created.Add(time.Duration(t.ResolutionHours) * time.Hour)
}

// movedDueDates are the due times after a new priority or category. A timer
// that has ended (answered, resolved or already late) keeps its due time: a
// missed target stays missed.
func movedDueDates(st api.SupportSettings, cat, priority string, cur db.SupportTicket, now time.Time) (first, resolution time.Time) {
	first, resolution = dueDates(st, cat, priority, cur.CreatedAt)
	if d := cur.FirstResponseDueAt; d != nil && (cur.FirstRespondedAt != nil || now.After(*d)) {
		first = *d
	}
	if d := cur.ResolutionDueAt; d != nil && (cur.ResolvedAt != nil || now.After(*d)) {
		resolution = *d
	}
	return first, resolution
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
	tg := target(st, t.Category, t.Priority)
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
// txq is the queries of a transaction together with the transaction, which
// the realtime events of its changes are written in (announce).
type txq struct {
	*db.Queries
	tx pgx.Tx
}

// announce tells the open panels that ticket id changed, once q's
// transaction commits: the support team always, the ticket's company only
// when it can see the change (public).
func announce(ctx context.Context, q txq, company *uuid.UUID, id uuid.UUID, public bool) error {
	return realtime.PublishSupportTicket(ctx, q.tx, company, id, public)
}

func (s *Service) tx(ctx context.Context, fn func(q txq) error) error {
	t, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = t.Rollback(ctx) }()
	if err := fn(txq{Queries: s.q.WithTx(t), tx: t}); err != nil {
		return err
	}
	return t.Commit(ctx)
}

// pctx is ctx as platform work.
func pctx(ctx context.Context) context.Context { return tenant.Platform(ctx) }

// tenantTx is a platform transaction scoped to one company's rows; for
// nil (an e-mail ticket without a company) it stays the platform's, so
// new rows get no company either.
func (s *Service) tenantTx(ctx context.Context, id *uuid.UUID, fn func(ctx context.Context, q txq) error) error {
	c := pctx(ctx)
	return s.tx(c, func(q txq) error {
		if id != nil {
			if err := q.SetTenantLocal(c, id.String()); err != nil {
				return err
			}
		}
		return fn(c, q)
	})
}

// platformOwner is the storage prefix segment of files without a company
// (inbound e-mail): t/platform/support/…; never a company's id (UUIDs).
const platformOwner = "platform"

// owner is the storage owner of a company's (or, nil, the platform's)
// support files.
func owner(id *uuid.UUID) string {
	if id == nil {
		return platformOwner
	}
	return id.String()
}

// storageCtx is ctx for the object store of owner's files.
func storageCtx(ctx context.Context, id *uuid.UUID) context.Context {
	if id == nil {
		return storage.WithTenant(ctx, platformOwner)
	}
	return tenant.WithID(ctx, *id)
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
