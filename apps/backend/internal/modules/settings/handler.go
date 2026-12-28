package settings

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the settings operations.
type Handler struct {
	pool   *pgxpool.Pool
	store  *Store
	mail   *Mail
	stores *storage.Stores
	log    *slog.Logger
	// plans caps the storage an upload may take.
	plans entitlements.Provider
	// logoLimit is the platform's logo size limit.
	logoLimit func(ctx context.Context) int64
	// limits reports the logo's storage notifications (nil: none).
	limits *notify.Limits
	// region serves the company's region.
	region *RegionService
}

// SetPlans installs the plan provider.
func (h *Handler) SetPlans(p entitlements.Provider) { h.plans = p }

// SetLimits installs the plan-limit notification reporter.
func (h *Handler) SetLimits(l *notify.Limits) { h.limits = l }

// SetLogoLimit installs the platform's logo size limit (runtime settings);
// it never exceeds maxLogoBytes.
func (h *Handler) SetLogoLimit(fn func(ctx context.Context) int64) { h.logoLimit = fn }

func (h *Handler) maxLogo(ctx context.Context) int64 {
	if h.logoLimit != nil {
		if n := h.logoLimit(ctx); n > 0 && n < maxLogoBytes {
			return n
		}
	}
	return maxLogoBytes
}

// NewHandler returns the settings handler. mail may be nil when e-mail is
// injected by tests; the SMTP operations then report it as unavailable.
func NewHandler(pool *pgxpool.Pool, store *Store, mail *Mail, stores *storage.Stores, log *slog.Logger) *Handler {
	return &Handler{pool: pool, store: store, mail: mail, stores: stores, log: log}
}

func logoToAPI(l *Logo) *api.LogoInfo {
	if l == nil {
		return nil
	}
	return &api.LogoInfo{ContentType: l.ContentType, Version: l.Version}
}

func toAPI(s Settings) api.Settings {
	roles := make([]api.RoleKey, len(s.MFARequiredRoles))
	for i, r := range s.MFARequiredRoles {
		roles[i] = api.RoleKey(r)
	}
	steps := make([]api.SetupStep, len(s.Setup.Steps))
	for i, st := range s.Setup.Steps {
		steps[i] = api.SetupStep(st)
	}
	locked := s.Locked
	if locked == nil {
		locked = []string{}
	}
	return api.Settings{OrganizationName: s.OrganizationName, DefaultTimezone: s.DefaultTimezone, MfaRequiredRoles: roles,
		SessionIdleHours: s.SessionIdleHours, SessionLifetimeDays: s.SessionLifetimeDays, SendReadReceipts: s.SendReadReceipts,
		DefaultLocale: api.Locale(s.DefaultLocale), DateFormat: api.DateFormat(s.DateFormat), TimeFormat: api.TimeFormat(s.TimeFormat),
		Logo: logoToAPI(s.Logo), Setup: api.SetupProgress{Completed: s.Setup.Completed, Steps: steps,
			Suggestions: api.SetupSuggestions{Templates: s.Setup.Suggestions.Templates, Automations: s.Setup.Suggestions.Automations}},
		Locked: locked, Industry: industryToAPI(s.Industry)}
}

func industryToAPI(v string) *api.Industry {
	if v == "" {
		return nil
	}
	i := api.Industry(v)
	return &i
}

// GetAppearance implements api.ServerInterface. Every page needs it, the
// sign-in page included, so it carries nothing confidential.
func (h *Handler) GetAppearance(w http.ResponseWriter, r *http.Request) {
	s, err := h.store.Get(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.Appearance{OrganizationName: s.OrganizationName, DefaultLocale: api.Locale(s.DefaultLocale),
		DefaultTimezone: s.DefaultTimezone, DateFormat: api.DateFormat(s.DateFormat), TimeFormat: api.TimeFormat(s.TimeFormat),
		Logo: logoToAPI(s.Logo), SetupCompleted: s.Setup.Completed})
}

// GetSettings implements api.ServerInterface.
func (h *Handler) GetSettings(w http.ResponseWriter, r *http.Request) {
	s, err := h.store.Get(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, toAPI(s))
}

// UpdateSettings implements api.ServerInterface.
func (h *Handler) UpdateSettings(w http.ResponseWriter, r *http.Request) {
	var req api.UpdateSettingsRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	actor := principal.From(r.Context())
	p := Patch{OrganizationName: req.OrganizationName, DefaultTimezone: req.DefaultTimezone,
		SessionIdleHours: req.SessionIdleHours, SessionLifetimeDays: req.SessionLifetimeDays, SendReadReceipts: req.SendReadReceipts, SetupCompleted: req.SetupCompleted}
	if req.MfaRequiredRoles != nil {
		roles := make([]string, len(*req.MfaRequiredRoles))
		for i, rk := range *req.MfaRequiredRoles {
			roles[i] = string(rk)
		}
		p.MFARequiredRoles = &roles
	}
	if req.DefaultLocale != nil {
		v := string(*req.DefaultLocale)
		p.DefaultLocale = &v
	}
	if req.DateFormat != nil {
		v := string(*req.DateFormat)
		p.DateFormat = &v
	}
	if req.TimeFormat != nil {
		v := string(*req.TimeFormat)
		p.TimeFormat = &v
	}
	if req.SetupSteps != nil {
		steps := make([]string, len(*req.SetupSteps))
		for i, st := range *req.SetupSteps {
			steps[i] = string(st)
		}
		p.SetupSteps = &steps
	}
	if req.SetupSuggestions != nil {
		p.SetupSuggestions = &Suggestions{Templates: req.SetupSuggestions.Templates, Automations: req.SetupSuggestions.Automations}
	}
	if req.OrganizationName != nil {
		v := strings.TrimSpace(*req.OrganizationName)
		if v == "" {
			httpx.WriteError(w, r, apperr.Validation("organization_name", "Enter a name."), h.log)
			return
		}
		p.OrganizationName = &v
	}
	var industry *string
	if req.Industry != nil {
		v := string(*req.Industry)
		if !slices.Contains(Industries, v) {
			httpx.WriteError(w, r, apperr.Validation("industry", "Unknown sector."), h.log)
			return
		}
		industry = &v
	}
	var updated Settings
	err := inTx(r.Context(), h.pool, func(q *db.Queries) error {
		old, upd, err := h.store.Update(r.Context(), q, p, &actor.ID)
		if err != nil {
			return err
		}
		if industry != nil && *industry != old.Industry {
			// The registry is a platform table: the column is written by a
			// platform transaction naming this company only.
			id, ok := tenant.FromCtx(r.Context())
			if !ok {
				return tenant.ErrNoTenant
			}
			if err := inTx(tenant.Platform(r.Context()), h.pool, func(pq *db.Queries) error {
				_, err := pq.SetTenantIndustry(r.Context(), db.SetTenantIndustryParams{ID: id, Industry: industry})
				return err
			}); err != nil {
				return err
			}
		}
		if industry != nil {
			upd.Industry = *industry
		}
		updated = upd
		ch := changes(old, upd)
		if old.Industry != upd.Industry {
			ch["industry"] = []string{old.Industry, upd.Industry}
		}
		return recordChanges(r.Context(), q, ch)
	})
	h.store.Invalidate()
	if err != nil {
		httpx.WriteError(w, r, settingsError(err), h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, toAPI(updated))
}

func templateDefaultsToAPI(d TemplateDefaults) api.TemplateDefaults {
	return api.TemplateDefaults{Language: d.Language, Category: api.TemplateDefaultsCategory(d.Category), Footer: d.Footer}
}

// GetTemplateDefaults implements api.ServerInterface.
func (h *Handler) GetTemplateDefaults(w http.ResponseWriter, r *http.Request) {
	s, err := h.store.Get(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, templateDefaultsToAPI(s.TemplateDefaults))
}

func waitingAlertsToAPI(a WaitingAlerts) api.WaitingAlerts {
	return api.WaitingAlerts{WaitingEnabled: a.WaitingEnabled, WaitingMinutes: a.WaitingMinutes,
		UnassignedEnabled: a.UnassignedEnabled, UnassignedMinutes: a.UnassignedMinutes}
}

// GetWaitingAlerts implements api.ServerInterface.
func (h *Handler) GetWaitingAlerts(w http.ResponseWriter, r *http.Request) {
	s, err := h.store.Get(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, waitingAlertsToAPI(s.WaitingAlerts))
}

// UpdateWaitingAlerts implements api.ServerInterface.
func (h *Handler) UpdateWaitingAlerts(w http.ResponseWriter, r *http.Request) {
	var req api.WaitingAlerts
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if s, ok := h.patch(w, r, Patch{WaitingAlerts: &WaitingAlerts{WaitingEnabled: req.WaitingEnabled, WaitingMinutes: req.WaitingMinutes,
		UnassignedEnabled: req.UnassignedEnabled, UnassignedMinutes: req.UnassignedMinutes}}); ok {
		httpx.JSON(w, r, http.StatusOK, waitingAlertsToAPI(s.WaitingAlerts))
	}
}

// patch applies p with its audit entry; false: the error was answered.
func (h *Handler) patch(w http.ResponseWriter, r *http.Request, p Patch) (Settings, bool) {
	actor := principal.From(r.Context())
	var updated Settings
	err := inTx(r.Context(), h.pool, func(q *db.Queries) error {
		old, upd, err := h.store.Update(r.Context(), q, p, &actor.ID)
		if err != nil {
			return err
		}
		updated = upd
		return recordChanges(r.Context(), q, changes(old, upd))
	})
	h.store.Invalidate()
	if err != nil {
		httpx.WriteError(w, r, settingsError(err), h.log)
		return updated, false
	}
	return updated, true
}

// UpdateTemplateDefaults implements api.ServerInterface.
func (h *Handler) UpdateTemplateDefaults(w http.ResponseWriter, r *http.Request) {
	var req api.TemplateDefaults
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if s, ok := h.patch(w, r, Patch{TemplateDefaults: &TemplateDefaults{Language: req.Language, Category: string(req.Category), Footer: req.Footer}}); ok {
		httpx.JSON(w, r, http.StatusOK, templateDefaultsToAPI(s.TemplateDefaults))
	}
}

func settingsError(err error) error {
	switch {
	case errors.Is(err, ErrLocked):
		return apperr.Conflict("SETTING_MANAGED_BY_ENV", strings.TrimPrefix(err.Error(), "settings: ")+".")
	case errors.Is(err, ErrSMTPManagedByEnv):
		return apperr.Conflict("SMTP_MANAGED_BY_ENV", "E-mail is configured by environment variables (SMTP_HOST).")
	case errors.Is(err, errCustomSMTP):
		return entitlements.ErrFeature(entitlements.CustomSMTP)
	case errors.Is(err, ErrInvalid):
		return apperr.Validation("", strings.TrimPrefix(err.Error(), "settings: invalid: "))
	}
	return err
}

// recordChanges writes the audit entry of a settings update. A save that
// changed nothing leaves no entry.
func recordChanges(ctx context.Context, q *db.Queries, ch map[string]any) error {
	if len(ch) == 0 {
		return nil
	}
	return audit.Record(ctx, q, audit.Entry{Action: "settings.update", EntityType: "settings", Changes: ch})
}

func changes(a, b Settings) map[string]any {
	out := map[string]any{}
	str := func(name, x, y string) {
		if x != y {
			out[name] = []string{x, y}
		}
	}
	str("organization_name", a.OrganizationName, b.OrganizationName)
	str("default_timezone", a.DefaultTimezone, b.DefaultTimezone)
	str("default_locale", a.DefaultLocale, b.DefaultLocale)
	str("date_format", a.DateFormat, b.DateFormat)
	str("time_format", a.TimeFormat, b.TimeFormat)
	if !slices.Equal(a.MFARequiredRoles, b.MFARequiredRoles) {
		out["mfa_required_roles"] = []any{a.MFARequiredRoles, b.MFARequiredRoles}
	}
	if a.SessionIdleHours != b.SessionIdleHours {
		out["session_idle_hours"] = []int{a.SessionIdleHours, b.SessionIdleHours}
	}
	if a.SessionLifetimeDays != b.SessionLifetimeDays {
		out["session_lifetime_days"] = []int{a.SessionLifetimeDays, b.SessionLifetimeDays}
	}
	if a.SendReadReceipts != b.SendReadReceipts {
		out["send_read_receipts"] = []bool{a.SendReadReceipts, b.SendReadReceipts}
	}
	str("template_defaults.language", a.TemplateDefaults.Language, b.TemplateDefaults.Language)
	str("template_defaults.category", a.TemplateDefaults.Category, b.TemplateDefaults.Category)
	str("template_defaults.footer", a.TemplateDefaults.Footer, b.TemplateDefaults.Footer)
	if a.WaitingAlerts != b.WaitingAlerts {
		out["waiting_alerts"] = []WaitingAlerts{a.WaitingAlerts, b.WaitingAlerts}
	}
	if !slices.Equal(a.Setup.Steps, b.Setup.Steps) {
		out["setup_steps"] = []any{a.Setup.Steps, b.Setup.Steps}
	}
	if !slices.Equal(a.Setup.Suggestions.Templates, b.Setup.Suggestions.Templates) {
		out["setup_suggestions.templates"] = []any{a.Setup.Suggestions.Templates, b.Setup.Suggestions.Templates}
	}
	if !slices.Equal(a.Setup.Suggestions.Automations, b.Setup.Suggestions.Automations) {
		out["setup_suggestions.automations"] = []any{a.Setup.Suggestions.Automations, b.Setup.Suggestions.Automations}
	}
	if a.Setup.Completed != b.Setup.Completed {
		out["setup_completed"] = []bool{a.Setup.Completed, b.Setup.Completed}
	}
	return out
}

// Logo storage -------------------------------------------------------------

const maxLogoBytes = 2 << 20

// LogoKey is the public object of a logo version. The key changes with
// every upload, so a CDN never serves a stale logo.
func LogoKey(tenantID, version string) string {
	return storage.TenantPrefix(tenantID) + "branding/logo-" + version
}

// legacyLogoKey is where logos were kept before the object store (MEDIA_DIR/branding/logo).
const legacyLogoKey = "branding/logo"

// OpenLogo opens the workspace's logo of a version.
func OpenLogo(ctx context.Context, stores *storage.Stores, version string) (io.ReadCloser, error) {
	rc, _, err := stores.Public.Get(ctx, LogoKey(storage.TenantKey(ctx), version))
	if errors.Is(err, storage.ErrNotFound) && storage.TenantKey(ctx) == storage.LegacyTenant {
		rc, _, err = stores.Private.Get(ctx, legacyLogoKey)
	}
	return rc, err
}

func (h *Handler) currentLogo(r *http.Request) *Logo {
	if s, err := h.store.Get(r.Context()); err == nil {
		return s.Logo
	}
	return nil
}

func (h *Handler) removeLogo(r *http.Request, old *Logo, keep string) {
	if old == nil {
		return
	}
	key := LogoKey(storage.TenantKey(r.Context()), old.Version)
	if key == keep {
		return
	}
	if err := h.stores.Public.Delete(context.WithoutCancel(r.Context()), key); err != nil {
		h.log.WarnContext(r.Context(), "removing logo file", "error", err)
	}
}

// sniffLogo returns the image type, or "" for anything that is not a
// PNG, JPEG, WebP or SVG image.
func sniffLogo(b []byte) string {
	switch ct := http.DetectContentType(b); ct {
	case "image/png", "image/jpeg", "image/webp":
		return ct
	}
	head := strings.ToLower(string(b[:min(len(b), 1024)]))
	head = strings.TrimSpace(strings.TrimPrefix(head, "\ufeff"))
	if strings.HasPrefix(head, "<svg") || (strings.HasPrefix(head, "<?xml") && strings.Contains(head, "<svg")) {
		return "image/svg+xml"
	}
	return ""
}

// UploadLogo implements api.ServerInterface.
func (h *Handler) UploadLogo(w http.ResponseWriter, r *http.Request) {
	limit := h.maxLogo(r.Context())
	body, err := io.ReadAll(io.LimitReader(r.Body, limit+1))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if int64(len(body)) > limit {
		msg := fmt.Sprintf("The logo must be %d KB or smaller.", limit>>10)
		if limit == maxLogoBytes {
			msg = "The logo must be 2 MB or smaller."
		}
		httpx.WriteError(w, r, apperr.Validation("", msg), h.log)
		return
	}
	ct := sniffLogo(body)
	if ct == "" {
		httpx.WriteError(w, r, apperr.Validation("", "The logo must be a PNG, JPEG, WebP or SVG image."), h.log)
		return
	}
	if plan, err := entitlements.For(r.Context(), h.plans); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	} else if plan.Limited(entitlements.Storage) {
		used, err := db.New(h.pool).StorageBytesUsed(r.Context())
		if err == nil {
			err = plan.AllowStorage(used, int64(len(body)), time.Now())
			// No transaction is open here: the notification has its own.
			h.limits.ReportRefusal(r.Context(), err)
		}
		if err != nil {
			httpx.WriteError(w, r, err, h.log)
			return
		}
		h.limits.Report(r.Context(), notify.Usage{Resource: notify.LimitStorage, Used: used + int64(len(body)), Limit: plan.StorageBytes,
			Period: notify.MonthPeriod(time.Now())})
	}
	sum := sha256.Sum256(body)
	logo := &Logo{ContentType: ct, Version: hex.EncodeToString(sum[:8])}
	old := h.currentLogo(r)
	key := LogoKey(storage.TenantKey(r.Context()), logo.Version)
	if err := h.stores.Public.Put(r.Context(), key, bytes.NewReader(body), int64(len(body)), ct,
		storage.PutOptions{CacheControl: "public, max-age=31536000, immutable"}); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if h.saveLogo(w, r, logo, "settings.logo_upload") {
		h.removeLogo(r, old, key)
	}
}

// DeleteLogo implements api.ServerInterface.
func (h *Handler) DeleteLogo(w http.ResponseWriter, r *http.Request) {
	old := h.currentLogo(r)
	if h.saveLogo(w, r, nil, "settings.logo_delete") {
		h.removeLogo(r, old, "")
		if storage.TenantKey(r.Context()) == storage.LegacyTenant {
			_ = h.stores.Private.Delete(context.WithoutCancel(r.Context()), legacyLogoKey)
		}
	}
}

// saveLogo stores the logo setting and answers with the settings; it
// reports whether the change was saved.
func (h *Handler) saveLogo(w http.ResponseWriter, r *http.Request, logo *Logo, action string) bool {
	actor := principal.From(r.Context())
	err := inTx(r.Context(), h.pool, func(q *db.Queries) error {
		if err := h.store.SetLogo(r.Context(), q, logo, &actor.ID); err != nil {
			return err
		}
		return audit.Record(r.Context(), q, audit.Entry{Action: action, EntityType: "settings"})
	})
	h.store.Invalidate()
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return false
	}
	s, err := h.store.Get(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return true
	}
	httpx.JSON(w, r, http.StatusOK, toAPI(s))
	return true
}

// GetLogo implements api.ServerInterface.
func (h *Handler) GetLogo(w http.ResponseWriter, r *http.Request) {
	s, err := h.store.Get(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if s.Logo == nil {
		httpx.WriteError(w, r, apperr.NotFound("No logo has been uploaded."), h.log)
		return
	}
	// Streamed, never redirected to the CDN: the panel's BFF fetches this
	// route server-side, and an SVG must keep the sandboxing policy below.
	// PUBLIC_ASSET_BASE_URL serves the same object to e-mails and Meta
	// (LogoKey, storage.Store.PublicURL).
	rc, err := OpenLogo(r.Context(), h.stores, s.Logo.Version)
	if errors.Is(err, storage.ErrNotFound) {
		httpx.WriteError(w, r, apperr.NotFound("No logo has been uploaded."), h.log)
		return
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	defer func() { _ = rc.Close() }()
	w.Header().Set("Content-Type", s.Logo.ContentType)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	// An SVG opened directly must not run scripts.
	w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox")
	w.Header().Set("Cache-Control", "public, max-age=300")
	w.Header().Set("ETag", `"`+s.Logo.Version+`"`)
	if r.Header.Get("If-None-Match") == `"`+s.Logo.Version+`"` {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	_, _ = io.Copy(w, rc)
}

// E-mail -------------------------------------------------------------------

func smtpToAPI(v SMTPView) api.SmtpSettings {
	tls := v.TLS
	if tls == "" {
		tls = "starttls"
	}
	return api.SmtpSettings{Host: v.Host, Port: v.Port, Username: v.Username, From: v.From, Tls: api.SmtpTls(tls),
		PasswordSet: v.PasswordSet, ManagedByEnv: v.ManagedByEnv, Enabled: v.Enabled}
}

func smtpInput(in api.SmtpSettingsInput) SMTPInput {
	return SMTPInput{Host: in.Host, Port: in.Port, Username: in.Username, Password: in.Password, From: in.From, TLS: string(in.Tls)}
}

func (h *Handler) mailUnavailable(w http.ResponseWriter, r *http.Request) bool {
	if h.mail == nil {
		httpx.WriteError(w, r, apperr.Unavailable("MAIL_UNAVAILABLE", "E-mail settings are not available."), h.log)
		return true
	}
	return false
}

// GetSmtpSettings implements api.ServerInterface.
func (h *Handler) GetSmtpSettings(w http.ResponseWriter, r *http.Request) {
	if h.mailUnavailable(w, r) {
		return
	}
	v, err := h.mail.View(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, smtpToAPI(v))
}

// errCustomSMTP refuses a company's own SMTP server without custom_smtp
// (the guard checks the operation's x-messora-feature first).
var errCustomSMTP = errors.New("settings: custom SMTP is not in the plan")

// UpdateSmtpSettings implements api.ServerInterface.
func (h *Handler) UpdateSmtpSettings(w http.ResponseWriter, r *http.Request) {
	if h.mailUnavailable(w, r) {
		return
	}
	if !h.mail.CustomAllowed(r.Context()) {
		httpx.WriteError(w, r, settingsError(errCustomSMTP), h.log)
		return
	}
	var req api.SmtpSettingsInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	actor := principal.From(r.Context())
	err := inTx(r.Context(), h.pool, func(q *db.Queries) error {
		c, err := h.mail.Prepare(r.Context(), q, smtpInput(req))
		if err != nil {
			return err
		}
		if err := h.mail.Save(r.Context(), q, c, &actor.ID); err != nil {
			return err
		}
		// The password is never written to the audit log.
		return audit.Record(r.Context(), q, audit.Entry{Action: "settings.smtp_update", EntityType: "settings",
			Changes: map[string]any{"host": c.Host, "port": c.Port, "username": c.Username, "from": c.From, "tls": c.TLS,
				"password_changed": req.Password != nil}})
	})
	h.mail.Invalidate()
	if err != nil {
		httpx.WriteError(w, r, settingsError(err), h.log)
		return
	}
	h.GetSmtpSettings(w, r)
}

// TestSmtpSettings implements api.ServerInterface.
func (h *Handler) TestSmtpSettings(w http.ResponseWriter, r *http.Request) {
	if h.mailUnavailable(w, r) {
		return
	}
	if !h.mail.CustomAllowed(r.Context()) {
		httpx.WriteError(w, r, settingsError(errCustomSMTP), h.log)
		return
	}
	var req api.SmtpTestRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	var in *SMTPInput
	if req.Config != nil {
		v := smtpInput(*req.Config)
		in = &v
	}
	s, err := h.store.Get(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if err := h.mail.Test(r.Context(), in, string(req.To), s.OrganizationName); err != nil {
		if errors.Is(err, ErrInvalid) || errors.Is(err, ErrSMTPManagedByEnv) {
			httpx.WriteError(w, r, settingsError(err), h.log)
			return
		}
		// The server's answer helps fix the configuration; it holds no secret.
		httpx.WriteError(w, r, apperr.Validation("", "The test e-mail could not be sent: "+err.Error()), h.log)
		return
	}
	httpx.NoContent(w)
}

func inTx(ctx context.Context, pool *pgxpool.Pool, fn func(*db.Queries) error) error {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(db.New(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// E-mail identity -------------------------------------------------------------

func (h *Handler) emailSettings(ctx context.Context) (api.EmailSettings, error) {
	s, err := h.store.Get(ctx)
	if err != nil {
		return api.EmailSettings{}, err
	}
	v, err := h.mail.View(ctx)
	if err != nil {
		return api.EmailSettings{}, err
	}
	allowed := h.mail.CustomAllowed(ctx)
	out := api.EmailSettings{Mode: api.EmailSettingsModePlatform, CustomSmtpAllowed: allowed, CustomConfigured: v.Enabled,
		DisplayName: s.OrganizationName}
	if allowed && v.Enabled {
		out.Mode = api.EmailSettingsModeCustom
	}
	out.Sender.From = h.mail.PlatformFrom(ctx)
	out.Sender.Configured = h.mail.Platform(ctx).Enabled(ctx)
	if rt := TenantReplyTo(ctx, db.New(h.pool)); rt != "" {
		out.ReplyTo = &rt
	}
	if f := h.mail.LastFailure(ctx); f != nil && allowed {
		out.LastFailure = &struct {
			At    time.Time `json:"at"`
			Error string    `json:"error"`
		}{At: f.At, Error: f.Error}
	}
	return out, nil
}

// GetEmailSettings implements api.ServerInterface.
func (h *Handler) GetEmailSettings(w http.ResponseWriter, r *http.Request) {
	if h.mailUnavailable(w, r) {
		return
	}
	out, err := h.emailSettings(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// UpdateEmailSettings implements api.ServerInterface.
func (h *Handler) UpdateEmailSettings(w http.ResponseWriter, r *http.Request) {
	if h.mailUnavailable(w, r) {
		return
	}
	var req api.UpdateEmailSettingsRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	replyTo := ""
	if req.ReplyTo != nil {
		replyTo = string(*req.ReplyTo)
	}
	actor := principal.From(r.Context())
	err := inTx(r.Context(), h.pool, func(q *db.Queries) error {
		if err := h.mail.SetReplyTo(r.Context(), q, replyTo, &actor.ID); err != nil {
			return err
		}
		return audit.Record(r.Context(), q, audit.Entry{Action: "settings.email_update", EntityType: "settings",
			Changes: map[string]any{"reply_to": replyTo}})
	})
	h.mail.Invalidate()
	if err != nil {
		httpx.WriteError(w, r, settingsError(err), h.log)
		return
	}
	h.GetEmailSettings(w, r)
}
