// Package settings stores workspace-wide configuration as one typed document.
package settings

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

const workspaceKey = "workspace"

// Settings is the workspace configuration.
type Settings struct {
	OrganizationName    string   `json:"organization_name"`
	DefaultTimezone     string   `json:"default_timezone"`
	DefaultLocale       string   `json:"default_locale"`
	DateFormat          string   `json:"date_format"`
	TimeFormat          string   `json:"time_format"`
	MFARequiredRoles    []string `json:"mfa_required_roles"`
	SessionIdleHours    int      `json:"session_idle_hours"`
	SessionLifetimeDays int      `json:"session_lifetime_days"`
	// SendReadReceipts tells WhatsApp customers their messages were read
	// (blue ticks) and that an agent is typing; on unless a company turns
	// it off.
	SendReadReceipts bool  `json:"send_read_receipts"`
	Logo             *Logo `json:"logo,omitempty"`
	Setup            Setup `json:"setup"`
	// TemplateDefaults prefill new templates in the template builder.
	TemplateDefaults TemplateDefaults `json:"template_defaults"`
	// WaitingAlerts are when the team hears that a customer waits.
	WaitingAlerts WaitingAlerts `json:"waiting_alerts"`

	// Industry is the company's sector (tenants.industry, never stored in
	// the document); "" until chosen.
	Industry string `json:"-"`

	// Locked lists the fields set by environment variables (never stored).
	Locked []string `json:"-"`
}

// Logo is the uploaded organisation logo, stored under the media directory.
type Logo struct {
	ContentType string `json:"content_type"`
	// Version changes with every upload so browsers refetch it.
	Version string `json:"version"`
}

// Setup tracks the first-run wizard.
type Setup struct {
	Completed bool     `json:"completed"`
	Steps     []string `json:"steps"`
	// Suggestions is the sector guide's selection waiting for a WhatsApp
	// connection (the panel's catalogue keys).
	Suggestions Suggestions `json:"suggestions"`
}

// TemplateDefaults are what the template builder starts a new template
// with. Existing templates never change with them.
type TemplateDefaults struct {
	// Language is a Meta template language code (tr, en_US).
	Language string `json:"language"`
	// Category is MARKETING or UTILITY (authentication templates have their
	// own type in the builder).
	Category string `json:"category"`
	// Footer is the footer text; "" for none.
	Footer string `json:"footer"`
}

// WaitingAlerts are when somebody hears that a customer waits for an answer:
// the person responsible after WaitingMinutes (which is also what counts as
// overdue), the team when nobody took the conversation in UnassignedMinutes.
type WaitingAlerts struct {
	WaitingEnabled    bool `json:"waiting_enabled"`
	WaitingMinutes    int  `json:"waiting_minutes"`
	UnassignedEnabled bool `json:"unassigned_enabled"`
	UnassignedMinutes int  `json:"unassigned_minutes"`
}

// Limits of the waiting times, in minutes.
const (
	minWaiting = 5
	maxWaiting = 24 * 60
)

// Waiting is how long a customer may wait for an answer.
func (a WaitingAlerts) Waiting() time.Duration { return time.Duration(a.WaitingMinutes) * time.Minute }

// Unassigned is how long a conversation may lie without anybody responsible.
func (a WaitingAlerts) Unassigned() time.Duration {
	return time.Duration(a.UnassignedMinutes) * time.Minute
}

// Template default limits (Meta's: a footer has at most 60 characters and
// no variables).
var (
	TemplateCategories = []string{"MARKETING", "UTILITY"}
	templateLanguage   = regexp.MustCompile(`^[a-z]{2,3}(_[A-Z]{2})?$`)
	templateVariable   = regexp.MustCompile(`\{\{\s*[A-Za-z0-9_]+\s*\}\}`)
)

const maxFooter = 60

// Suggestions are keys of the panel's sector guide catalogue.
type Suggestions struct {
	Templates   []string `json:"templates"`
	Automations []string `json:"automations"`
}

// Locales, date and time formats the panel supports.
var (
	Locales     = []string{"en", "tr", "de", "fr", "it", "es"}
	DateFormats = []string{"dd.MM.yyyy", "dd/MM/yyyy", "MM/dd/yyyy", "yyyy-MM-dd", "d MMM yyyy"}
	TimeFormats = []string{"24h", "12h"}
	SetupSteps  = []string{"organization", "industry", "language", "region", "email", "whatsapp", "security", "team"}
	// Industries are the sectors of the setup wizard (migration 00040).
	Industries = []string{"ecommerce", "retail", "health", "education", "travel", "realestate", "services", "other"}
)

// Locale is the panel language of a language tag ("de-DE" → "de"), English
// when the panel has no such language.
func Locale(tag string) string {
	tag = strings.ToLower(strings.TrimSpace(tag))
	if i := strings.IndexAny(tag, "-_,;"); i >= 0 {
		tag = tag[:i]
	}
	if slices.Contains(Locales, tag) {
		return tag
	}
	return "en"
}

// Defaults returns the initial settings. Two-factor authentication is not
// required for any role until an owner or admin turns it on.
func Defaults() Settings {
	return Settings{
		OrganizationName:    "Messora",
		DefaultTimezone:     "UTC",
		DefaultLocale:       "en",
		DateFormat:          "dd.MM.yyyy",
		TimeFormat:          "24h",
		MFARequiredRoles:    []string{},
		SessionIdleHours:    12,
		SessionLifetimeDays: 30,
		SendReadReceipts:    true,
		Setup:               Setup{Steps: []string{}, Suggestions: Suggestions{Templates: []string{}, Automations: []string{}}},
		TemplateDefaults:    TemplateDefaults{Language: "tr", Category: "MARKETING"},
		WaitingAlerts:       WaitingAlerts{WaitingEnabled: true, WaitingMinutes: 30, UnassignedEnabled: true, UnassignedMinutes: 10},
	}
}

// Patch is a partial update; nil fields are unchanged.
type Patch struct {
	OrganizationName    *string
	DefaultTimezone     *string
	DefaultLocale       *string
	DateFormat          *string
	TimeFormat          *string
	MFARequiredRoles    *[]string
	SessionIdleHours    *int
	SessionLifetimeDays *int
	SendReadReceipts    *bool
	SetupSteps          *[]string
	SetupCompleted      *bool
	SetupSuggestions    *Suggestions
	TemplateDefaults    *TemplateDefaults
	WaitingAlerts       *WaitingAlerts
}

// fields names the patched fields (API names), for lock checks.
func (p Patch) fields() []string {
	var out []string
	add := func(set bool, name string) {
		if set {
			out = append(out, name)
		}
	}
	add(p.OrganizationName != nil, "organization_name")
	add(p.DefaultTimezone != nil, "default_timezone")
	add(p.DefaultLocale != nil, "default_locale")
	add(p.DateFormat != nil, "date_format")
	add(p.TimeFormat != nil, "time_format")
	add(p.MFARequiredRoles != nil, "mfa_required_roles")
	add(p.SessionIdleHours != nil, "session_idle_hours")
	add(p.SessionLifetimeDays != nil, "session_lifetime_days")
	return out
}

// ErrInvalid wraps validation failures.
var ErrInvalid = errors.New("settings: invalid")

// ErrLocked is returned for changes to fields set by environment variables.
var ErrLocked = errors.New("settings: managed by an environment variable")

// Apply returns s with p applied, or ErrInvalid.
func (s Settings) Apply(p Patch) (Settings, error) {
	for _, f := range p.fields() {
		if slices.Contains(s.Locked, f) {
			return s, fmt.Errorf("%w: %s", ErrLocked, f)
		}
	}
	if p.OrganizationName != nil {
		s.OrganizationName = *p.OrganizationName
	}
	if p.DefaultTimezone != nil {
		if _, err := time.LoadLocation(*p.DefaultTimezone); err != nil {
			return s, fmt.Errorf("%w: unknown timezone %q", ErrInvalid, *p.DefaultTimezone)
		}
		s.DefaultTimezone = *p.DefaultTimezone
	}
	if p.DefaultLocale != nil {
		if !slices.Contains(Locales, *p.DefaultLocale) {
			return s, fmt.Errorf("%w: unsupported language %q", ErrInvalid, *p.DefaultLocale)
		}
		s.DefaultLocale = *p.DefaultLocale
	}
	if p.DateFormat != nil {
		if !slices.Contains(DateFormats, *p.DateFormat) {
			return s, fmt.Errorf("%w: unsupported date format %q", ErrInvalid, *p.DateFormat)
		}
		s.DateFormat = *p.DateFormat
	}
	if p.TimeFormat != nil {
		if !slices.Contains(TimeFormats, *p.TimeFormat) {
			return s, fmt.Errorf("%w: time format must be 24h or 12h", ErrInvalid)
		}
		s.TimeFormat = *p.TimeFormat
	}
	if p.SetupSteps != nil {
		steps := []string{}
		for _, st := range *p.SetupSteps {
			if !slices.Contains(SetupSteps, st) {
				return s, fmt.Errorf("%w: unknown setup step %q", ErrInvalid, st)
			}
			if !slices.Contains(steps, st) {
				steps = append(steps, st)
			}
		}
		s.Setup.Steps = steps
	}
	if p.SetupCompleted != nil {
		s.Setup.Completed = *p.SetupCompleted
	}
	if p.SetupSuggestions != nil {
		s.Setup.Suggestions = Suggestions{Templates: dedupe(p.SetupSuggestions.Templates), Automations: dedupe(p.SetupSuggestions.Automations)}
	}
	if p.TemplateDefaults != nil {
		td, err := p.TemplateDefaults.normalized()
		if err != nil {
			return s, err
		}
		s.TemplateDefaults = td
	}
	if a := p.WaitingAlerts; a != nil {
		for _, m := range []int{a.WaitingMinutes, a.UnassignedMinutes} {
			if m < minWaiting || m > maxWaiting {
				return s, fmt.Errorf("%w: a waiting time is %d minutes to 24 hours", ErrInvalid, minWaiting)
			}
		}
		s.WaitingAlerts = *a
	}
	if p.MFARequiredRoles != nil {
		r := slices.Clone(*p.MFARequiredRoles)
		slices.Sort(r)
		s.MFARequiredRoles = slices.Compact(r)
	}
	if p.SendReadReceipts != nil {
		s.SendReadReceipts = *p.SendReadReceipts
	}
	if p.SessionIdleHours != nil {
		s.SessionIdleHours = *p.SessionIdleHours
	}
	if p.SessionLifetimeDays != nil {
		s.SessionLifetimeDays = *p.SessionLifetimeDays
	}
	if s.SessionIdleHours > s.SessionLifetimeDays*24 {
		return s, fmt.Errorf("%w: idle timeout cannot exceed the session lifetime", ErrInvalid)
	}
	return s, nil
}

// normalized trims the defaults and checks them against Meta's rules.
func (d TemplateDefaults) normalized() (TemplateDefaults, error) {
	d.Language = strings.TrimSpace(d.Language)
	d.Category = strings.TrimSpace(d.Category)
	d.Footer = strings.TrimSpace(d.Footer)
	if !templateLanguage.MatchString(d.Language) {
		return d, fmt.Errorf("%w: template language must be a code such as tr or en_US", ErrInvalid)
	}
	if !slices.Contains(TemplateCategories, d.Category) {
		return d, fmt.Errorf("%w: template category must be MARKETING or UTILITY", ErrInvalid)
	}
	if utf8.RuneCountInString(d.Footer) > maxFooter {
		return d, fmt.Errorf("%w: the footer is at most %d characters", ErrInvalid, maxFooter)
	}
	if strings.ContainsAny(d.Footer, "\r\n") || templateVariable.MatchString(d.Footer) {
		return d, fmt.Errorf("%w: the footer is one line without variables", ErrInvalid)
	}
	return d, nil
}

func dedupe(in []string) []string {
	out := []string{}
	for _, v := range in {
		if !slices.Contains(out, v) {
			out = append(out, v)
		}
	}
	return out
}

// MFARequired reports whether role must use two-factor authentication.
func (s Settings) MFARequired(role string) bool { return slices.Contains(s.MFARequiredRoles, role) }

// Store reads and writes settings with a short in-process cache per tenant.
type Store struct {
	q         db.Querier
	overrides Patch
	locked    []string

	mu    sync.Mutex
	cache *tenant.Cache[Settings]
}

// NewStore returns a store; ttl bounds how long other replicas may serve a
// stale value after an update.
func NewStore(q db.Querier, ttl time.Duration) *Store {
	return &Store{q: q, cache: tenant.NewCache[Settings](ttl)}
}

// SetOverrides installs values from environment variables (setting name →
// value). They are applied on every read of tenant #1, never stored, and
// its panel cannot change them. Other companies are not affected.
func (s *Store) SetOverrides(env map[string]string) error {
	var p Patch
	for name, v := range env {
		v := v
		switch name {
		case "organization_name":
			p.OrganizationName = &v
		case "default_locale":
			p.DefaultLocale = &v
		case "default_timezone":
			p.DefaultTimezone = &v
		case "date_format":
			p.DateFormat = &v
		case "time_format":
			p.TimeFormat = &v
		case "mfa_required_roles":
			roles := []string{}
			if v != "none" {
				for _, r := range strings.Split(v, ",") {
					if r = strings.TrimSpace(r); r != "" {
						roles = append(roles, r)
					}
				}
			}
			for _, r := range roles {
				if !slices.Contains([]string{"owner", "admin", "manager", "agent"}, r) {
					return fmt.Errorf("settings: unknown role %q in the two-factor roles variable", r)
				}
			}
			p.MFARequiredRoles = &roles
		default:
			return fmt.Errorf("settings: %q cannot be set by an environment variable", name)
		}
	}
	if _, err := Defaults().Apply(p); err != nil {
		return fmt.Errorf("settings from environment variables: %w", err)
	}
	locked := p.fields()
	slices.Sort(locked)
	s.mu.Lock()
	s.overrides, s.locked = p, locked
	s.mu.Unlock()
	s.cache.Clear()
	return nil
}

// withOverrides applies the environment values to a stored document. They
// belong to tenant #1 (the installation's first workspace) only: another
// company's settings are its own.
func (s *Store) withOverrides(ctx context.Context, v Settings) Settings {
	if tenant.ID(ctx) != tenant.DefaultID {
		v.Locked = []string{}
		return v
	}
	s.mu.Lock()
	p, locked := s.overrides, s.locked
	s.mu.Unlock()
	if out, err := v.Apply(p); err == nil {
		v = out
	}
	v.Locked = slices.Clone(locked)
	if v.Locked == nil {
		v.Locked = []string{}
	}
	return v
}

// Get returns the current settings (defaults merged in).
func (s *Store) Get(ctx context.Context) (Settings, error) {
	if v, ok := s.cache.Get(ctx); ok {
		return v, nil
	}
	v, err := s.load(ctx, s.q)
	if err != nil {
		return Settings{}, err
	}
	v = s.withOverrides(ctx, v)
	s.cache.Set(ctx, v)
	return v, nil
}

func (s *Store) load(ctx context.Context, q db.Querier) (Settings, error) {
	out := Defaults()
	raw, err := q.GetSetting(ctx, workspaceKey)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
	case err != nil:
		return out, err
	default:
		if err := json.Unmarshal(raw, &out); err != nil {
			return Defaults(), fmt.Errorf("settings: corrupt workspace document: %w", err)
		}
	}
	if out.Setup.Suggestions.Templates == nil {
		out.Setup.Suggestions.Templates = []string{}
	}
	if out.Setup.Suggestions.Automations == nil {
		out.Setup.Suggestions.Automations = []string{}
	}
	if id, ok := tenant.FromCtx(ctx); ok {
		ind, err := q.GetTenantIndustry(ctx, id)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return out, err
		}
		if ind != nil {
			out.Industry = *ind
		}
	}
	return out, nil
}

// Update applies p inside q's transaction and returns old and new values.
// Callers must call Invalidate after the transaction commits: invalidating
// earlier would let a concurrent read re-cache the pre-commit value.
func (s *Store) Update(ctx context.Context, q db.Querier, p Patch, updatedBy *uuid.UUID) (old, updated Settings, err error) {
	old, err = s.load(ctx, q)
	if err != nil {
		return
	}
	old.Locked = s.withOverrides(ctx, Settings{}).Locked
	stored, err := old.Apply(p)
	if err != nil {
		return
	}
	if err = s.save(ctx, q, stored, updatedBy); err != nil {
		return
	}
	return s.withOverrides(ctx, old), s.withOverrides(ctx, stored), nil
}

func (s *Store) save(ctx context.Context, q db.Querier, v Settings, updatedBy *uuid.UUID) error {
	b, _ := json.Marshal(v)
	return q.UpsertSetting(ctx, db.UpsertSettingParams{Key: workspaceKey, Value: b, UpdatedBy: updatedBy})
}

// SetLogo records (or with nil clears) the logo inside q's transaction.
// Callers must call Invalidate after the transaction commits.
func (s *Store) SetLogo(ctx context.Context, q db.Querier, logo *Logo, updatedBy *uuid.UUID) error {
	v, err := s.load(ctx, q)
	if err != nil {
		return err
	}
	v.Logo = logo
	return s.save(ctx, q, v, updatedBy)
}

// Invalidate drops the cache (of every tenant; changes are rare).
func (s *Store) Invalidate() { s.cache.Clear() }
