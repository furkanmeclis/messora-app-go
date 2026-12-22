// Package platformcfg holds the platform's runtime settings that used to be
// constants or environment variables but are not server secrets: sign-up
// trial length, media limits, the brand and support links of e-mails and
// sign-in screens, legal page addresses and feature flags. The platform admin panel edits them (admin.<base>
// → Platform settings); every value has a default, so an empty
// platform_settings table behaves exactly as before. Alert recipients and
// rules belong to monitoring.
//
// Each section is one platform_settings row (a JSON object; missing fields
// keep their defaults). Readers use a Source: the rows are read together
// and cached for half a minute (invalidated at once on the replica that
// wrote them), so a change applies without a restart.
package platformcfg

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/mail"
	"net/url"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Section keys in platform_settings.
const (
	KeySignup   = "signup"
	KeyMedia    = "media_limits"
	KeyBranding = "branding"
	KeyLegal    = "legal_links"
	KeyFlags    = "feature_flags"
	// KeyIYS is the İYS requirement (docs/IYS.md); written by the İYS
	// module's platform endpoints, not by the runtime settings page.
	KeyIYS = "iys"
)

// Keys lists every section key.
var Keys = []string{KeySignup, KeyMedia, KeyBranding, KeyLegal, KeyFlags, KeyIYS}

// Signup configures self sign-up (signup_enabled stays its own row).
type Signup struct {
	// TrialDays is the trial of new workspaces (sign-up and the admin
	// panel's default).
	TrialDays int `json:"trial_days"`
}

// Media bounds uploads below the server's hard limits (they can only
// tighten them: Meta's and the API's limits stay the ceiling).
type Media struct {
	// ImportMaxMB is the largest contact import file.
	ImportMaxMB int `json:"import_max_mb"`
	// LogoMaxKB is the largest workspace logo.
	LogoMaxKB int `json:"logo_max_kb"`
	// InboundMaxMB is the largest customer file Messora stores.
	InboundMaxMB int `json:"inbound_max_mb"`
}

// Hard limits of Media.
const (
	MaxImportMB  = 50
	MaxLogoKB    = 2048
	MaxInboundMB = 100
)

// ImportBytes is ImportMaxMB in bytes.
func (m Media) ImportBytes() int64 { return int64(m.ImportMaxMB) << 20 }

// LogoBytes is LogoMaxKB in bytes.
func (m Media) LogoBytes() int64 { return int64(m.LogoMaxKB) << 10 }

// InboundBytes is InboundMaxMB in bytes.
func (m Media) InboundBytes() int64 { return int64(m.InboundMaxMB) << 20 }

// Branding is the platform identity in e-mails and on the sign-in screens.
type Branding struct {
	ProductName    string `json:"product_name"`
	CompanyName    string `json:"company_name"`
	CompanyAddress string `json:"company_address"`
	WebsiteURL     string `json:"website_url"`
	SupportURL     string `json:"support_url"`
	SupportEmail   string `json:"support_email"`
	HelpURL        string `json:"help_url"`
	StatusURL      string `json:"status_url"`
}

// Legal are the addresses of the legal pages the app and e-mails link to.
// Public addresses are in English.
type Legal struct {
	PrivacyURL     string `json:"privacy_url"`
	TermsURL       string `json:"terms_url"`
	CookiesURL     string `json:"cookies_url"`
	DataRequestURL string `json:"data_request_url"`
	// KVKKURL is the KVKK disclosure, shown to people in Türkiye ("" hides it).
	KVKKURL string `json:"kvkk_url"`
}

// IYS is the platform's İYS requirement: when on, marketing templates to
// Turkish (+90) numbers need the İYS extension or recorded consent, except
// for the companies the platform admin exempted. Off by default.
type IYS struct {
	Required bool `json:"required"`
}

// Settings are every section.
type Settings struct {
	Signup   Signup          `json:"signup"`
	Media    Media           `json:"media"`
	Branding Branding        `json:"branding"`
	Legal    Legal           `json:"legal"`
	Flags    map[string]bool `json:"flags"`
	IYS      IYS             `json:"iys"`
}

// Flag is a platform-wide switch of a capability (a kill switch, not a plan
// feature: plans decide who gets it, the flag whether it exists at all).
type Flag struct {
	Key string
}

// Flags is the catalogue of feature flags; every flag is off by default.
// A new capability adds its flag here and the admin panel shows it.
var Flags = []Flag{
	{"oauth_github"},
	{"oauth_google"},
	{"passkeys"},
	{"global_search"},
	{"web_push"},
	{"support_tickets"},
	{"media_library"},
	{"mcp_server"},
	{"ai_assistant"},
	{"status_page"},
}

// Defaults is every value before the admin changes anything.
func Defaults() Settings {
	fl := map[string]bool{}
	for _, f := range Flags {
		fl[f.Key] = false
	}
	return Settings{
		Signup: Signup{TrialDays: 14},
		Media:  Media{ImportMaxMB: MaxImportMB, LogoMaxKB: MaxLogoKB, InboundMaxMB: MaxInboundMB},
		Branding: Branding{ProductName: "Messora", CompanyName: "Messora", WebsiteURL: "https://messora.tech",
			SupportURL: "https://messora.tech/contact", HelpURL: "https://messora.tech/help"},
		Legal: Legal{PrivacyURL: "https://messora.tech/legal/privacy-policy", TermsURL: "https://messora.tech/legal/terms",
			CookiesURL: "https://messora.tech/legal/cookie-policy", DataRequestURL: "https://messora.tech/data-request",
			KVKKURL: "https://messora.tech/legal/kvkk-notice"},
		Flags: fl,
	}
}

// FieldError is a validation failure of one field ("branding.website_url").
type FieldError struct {
	Field, Message string
}

func (e *FieldError) Error() string { return e.Field + ": " + e.Message }

func bad(field, msg string) error { return &FieldError{Field: field, Message: msg} }

func checkURL(field, v string, required bool) error {
	if v == "" {
		if required {
			return bad(field, "Required")
		}
		return nil
	}
	u, err := url.Parse(v)
	if err != nil || u.Scheme != "https" || u.Host == "" || len(v) > 500 {
		return bad(field, "Use an https:// address")
	}
	return nil
}

func checkLen(field, v string, lo, hi int) error {
	if n := len([]rune(strings.TrimSpace(v))); n < lo || n > hi {
		return bad(field, fmt.Sprintf("Use %d–%d characters", lo, hi))
	}
	return nil
}

func inRange(field string, v, lo, hi int) error {
	if v < lo || v > hi {
		return bad(field, fmt.Sprintf("Use a value from %d to %d", lo, hi))
	}
	return nil
}

// Validate checks the sign-up section.
func (s Signup) Validate() error { return inRange("signup.trial_days", s.TrialDays, 1, 90) }

// Validate checks the media section.
func (m Media) Validate() error {
	return errors.Join(inRange("media.import_max_mb", m.ImportMaxMB, 1, MaxImportMB),
		inRange("media.logo_max_kb", m.LogoMaxKB, 50, MaxLogoKB),
		inRange("media.inbound_max_mb", m.InboundMaxMB, 1, MaxInboundMB))
}

// Validate checks the branding section.
func (b Branding) Validate() error {
	errs := []error{checkLen("branding.product_name", b.ProductName, 1, 40), checkLen("branding.company_name", b.CompanyName, 1, 120)}
	if len(b.CompanyAddress) > 300 {
		errs = append(errs, bad("branding.company_address", "Use at most 300 characters"))
	}
	errs = append(errs, checkURL("branding.website_url", b.WebsiteURL, true), checkURL("branding.support_url", b.SupportURL, true),
		checkURL("branding.help_url", b.HelpURL, false), checkURL("branding.status_url", b.StatusURL, false))
	if b.SupportEmail != "" {
		if a, err := mail.ParseAddress(b.SupportEmail); err != nil || a.Address != b.SupportEmail {
			errs = append(errs, bad("branding.support_email", "Enter an e-mail address"))
		}
	}
	return errors.Join(errs...)
}

// Validate checks the legal section.
func (l Legal) Validate() error {
	return errors.Join(checkURL("legal.privacy_url", l.PrivacyURL, true), checkURL("legal.terms_url", l.TermsURL, true),
		checkURL("legal.cookies_url", l.CookiesURL, false), checkURL("legal.data_request_url", l.DataRequestURL, false),
		checkURL("legal.kvkk_url", l.KVKKURL, false))
}

// ValidateFlags checks that every flag is in the catalogue.
func ValidateFlags(f map[string]bool) error {
	for k := range f {
		if !slices.ContainsFunc(Flags, func(x Flag) bool { return x.Key == k }) {
			return bad("flags", "Unknown flag: "+k)
		}
	}
	return nil
}

// Decode applies the stored rows (key → JSON) over the defaults. A row that
// does not decode, or holds out-of-range values (an edit by SQL), keeps
// its defaults.
func Decode(rows map[string][]byte) Settings {
	s, def := Defaults(), Defaults()
	dec := func(key string, into any, valid func() error, reset func()) {
		raw, ok := rows[key]
		if !ok {
			return
		}
		if json.Unmarshal(raw, into) != nil || valid() != nil {
			reset()
		}
	}
	dec(KeySignup, &s.Signup, func() error { return s.Signup.Validate() }, func() { s.Signup = def.Signup })
	dec(KeyMedia, &s.Media, func() error { return s.Media.Validate() }, func() { s.Media = def.Media })
	dec(KeyBranding, &s.Branding, func() error { return s.Branding.Validate() }, func() { s.Branding = def.Branding })
	dec(KeyLegal, &s.Legal, func() error { return s.Legal.Validate() }, func() { s.Legal = def.Legal })
	dec(KeyIYS, &s.IYS, func() error { return nil }, func() { s.IYS = def.IYS })
	var fl map[string]bool
	if raw, ok := rows[KeyFlags]; ok && json.Unmarshal(raw, &fl) == nil {
		for k, v := range fl {
			if _, known := s.Flags[k]; known {
				s.Flags[k] = v
			}
		}
	}
	return s
}

// ttl is how long a read value is used.
const ttl = 30 * time.Second

// Source reads the settings, cached in process.
type Source struct {
	pool *pgxpool.Pool
	now  func() time.Time

	mu      sync.Mutex
	v       Settings
	expires time.Time
}

// NewSource reads through pool (platform_settings is readable without a
// tenant). A nil pool always answers the defaults.
func NewSource(pool *pgxpool.Pool) *Source {
	return &Source{pool: pool, now: time.Now, v: Defaults()}
}

// Static answers s forever (tests).
func Static(s Settings) *Source {
	return &Source{v: s, expires: time.Unix(1<<62, 0), now: time.Now}
}

// Invalidate makes the next Get read the rows again.
func (s *Source) Invalidate() {
	if s == nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.pool != nil {
		s.expires = time.Time{}
	}
}

// Get returns the current settings. A failed read keeps the last value for
// another period.
func (s *Source) Get(ctx context.Context) Settings {
	if s == nil {
		return Defaults()
	}
	now := s.now()
	s.mu.Lock()
	if now.Before(s.expires) || s.pool == nil {
		v := s.v
		s.mu.Unlock()
		return v
	}
	s.mu.Unlock()
	rows, err := Read(ctx, s.pool)
	s.mu.Lock()
	defer s.mu.Unlock()
	if err == nil {
		s.v = Decode(rows)
	}
	s.expires = now.Add(ttl)
	return s.v
}

// Flag reports whether the feature flag key is on.
func (s *Source) Flag(ctx context.Context, key string) bool { return s.Get(ctx).Flags[key] }

// Read loads the section rows.
func Read(ctx context.Context, pool *pgxpool.Pool) (map[string][]byte, error) {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 2*time.Second)
	defer cancel()
	if !tenant.IsPlatform(ctx) {
		ctx = tenant.System(ctx)
	}
	rows, err := pool.Query(ctx, `SELECT key, value FROM platform_settings WHERE key = ANY($1)`, Keys)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string][]byte{}
	for rows.Next() {
		var k string
		var v []byte
		if err := rows.Scan(&k, &v); err != nil {
			return nil, err
		}
		out[k] = v
	}
	return out, rows.Err()
}
