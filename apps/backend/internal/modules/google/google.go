// Package google is the Google section of the platform admin panel
// (docs/GOOGLE.md): the public website's visitors (Analytics 4), search
// results, sitemaps and index status (Search Console) and the tags of its
// Tag Manager container, read and changed as one service account.
//
// The connection is a platform setting: the service account's key is sealed
// and write-only, and every field may come from the server's environment
// (GOOGLE_*) instead; a value saved in the panel wins. Reads are cached in
// the process for minutes. The index status is the exception: Google allows
// few inspections a day, so the worker stores their results (index.go) and
// the page only reads them. Every write at Google is audited before it is
// made and again with its outcome.
//
// Conversions (conversions.go) come from Messora's own records; the sign_up
// event is sent to Analytics from the server.
//
// Nothing here puts a tag on a page of Messora: the container is loaded by
// the public website only.
package google

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/sync/singleflight"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/googleapi"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/conversionswitch"
)

// SettingKey is the platform setting of the connection; it holds the
// conversion switches too.
const SettingKey = conversionswitch.SettingKey

const (
	serviceAccountAD = "platform:google.service_account"
	apiSecretAD      = "platform:google.ga4_api_secret"
)

// Options are the module's dependencies.
type Options struct {
	Sealer *crypto.Sealer
	Env    config.GoogleConfig
	Logger *slog.Logger
	// Fetch reads a sitemap; nil uses an SSRF-safe client.
	Fetch func(ctx context.Context, address string) ([]byte, error)
	// HTTP calls Google; nil uses a client with sane timeouts.
	HTTP *http.Client
}

// Service implements the Google section.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	o    Options
	now  func() time.Time

	mu        sync.Mutex
	client    *googleapi.Client                   // of clientKey
	checks    map[api.PlatformGoogleService]check // last stored by this process
	clientKey [32]byte
	cache     map[string]entry
	// dropped counts forget calls: an answer asked for before one is not
	// cached after it.
	dropped int
	flight  singleflight.Group
}

// New returns the service.
func New(pool *pgxpool.Pool, o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	if o.Fetch == nil {
		o.Fetch = fetcher(safehttp.New(safehttp.Options{Timeout: 20 * time.Second, MaxResponseBytes: maxSitemapBytes, MaxRedirects: 3,
			UserAgent: "Messora-Sitemap/1.0"}))
	}
	return &Service{pool: pool, q: db.New(pool), o: o, now: time.Now, cache: map[string]entry{}, checks: map[api.PlatformGoogleService]check{}}
}

// SetEnv replaces the environment's connection and the sitemap reader
// (tests).
func (s *Service) SetEnv(env config.GoogleConfig, fetch func(context.Context, string) ([]byte, error)) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.o.Env, s.client, s.cache = env, nil, map[string]entry{}
	if fetch != nil {
		s.o.Fetch = fetch
	}
}

func (s *Service) tx(ctx context.Context, fn func(q *db.Queries) error) error {
	return pgx.BeginFunc(ctx, s.pool, func(t pgx.Tx) error { return fn(s.q.WithTx(t)) })
}

// ── Settings ───────────────────────────────────────────────────────────────

type stored struct {
	ServiceAccountEnc []byte     `json:"service_account_enc,omitempty"`
	PropertyID        string     `json:"ga4_property_id,omitempty"`
	MeasurementID     string     `json:"ga4_measurement_id,omitempty"`
	APISecretEnc      []byte     `json:"ga4_api_secret_enc,omitempty"`
	GTMAccountID      string     `json:"gtm_account_id,omitempty"`
	GTMContainerID    string     `json:"gtm_container_id,omitempty"`
	Site              string     `json:"search_console_site,omitempty"`
	UpdatedAt         *time.Time `json:"updated_at,omitempty"`
	// The conversion switches (docs/GOOGLE.md "Conversions").
	conversionswitch.Off
}

// value is a setting with where it came from.
type value struct {
	v      string
	source api.PlatformGoogleSource
}

func pick(panel, env string) value {
	switch {
	case panel != "":
		return value{panel, api.PlatformGoogleSourcePanel}
	case env != "":
		return value{env, api.PlatformGoogleSourceEnvironment}
	}
	return value{source: api.PlatformGoogleSourceNone}
}

func (v value) api() api.PlatformGoogleSettingValue {
	return api.PlatformGoogleSettingValue{Value: v.v, Source: v.source}
}

// connection is the settings in effect.
type connection struct {
	account       googleapi.ServiceAccount
	accountErr    error
	accountSource api.PlatformGoogleSource
	accountKey    [32]byte // identifies the key, for the client's cache

	// apiSecret is the Measurement Protocol's.
	apiSecret       string
	apiSecretErr    error
	apiSecretSource api.PlatformGoogleSource

	property, measurement, gtmAccount, gtmContainer, site value
	updatedAt                                             *time.Time

	switches conversionswitch.Switches
}

func (c connection) hasAccount() bool {
	return c.accountSource != api.PlatformGoogleSourceNone && c.accountErr == nil
}

// eventsConfigured reports whether the measurement id and the API secret
// are set.
func (c connection) eventsConfigured() bool { return c.measurement.v != "" && c.apiSecret != "" }

// sendsEvents reports whether sign_up events go to Analytics: configured and
// not switched off.
func (c connection) sendsEvents() bool { return c.eventsConfigured() && c.switches.SignupEvents }

// configured reports whether the service's settings are complete.
func (c connection) configured(svc api.PlatformGoogleService) bool {
	if !c.hasAccount() {
		return false
	}
	switch svc {
	case api.Analytics:
		return c.property.v != ""
	case api.SearchConsole:
		return c.site.v != ""
	case api.TagManager:
		return c.gtmAccount.v != "" && c.gtmContainer.v != ""
	}
	return false
}

func (s *Service) loadStored(ctx context.Context, q *db.Queries) (stored, error) {
	raw, err := q.GetPlatformSetting(ctx, SettingKey)
	if errors.Is(err, pgx.ErrNoRows) {
		return stored{}, nil
	}
	if err != nil {
		return stored{}, err
	}
	var st stored
	if err := json.Unmarshal(raw, &st); err != nil {
		return stored{}, fmt.Errorf("google: settings: %w", err)
	}
	return st, nil
}

// resolve lays the panel's values over the environment's.
func (s *Service) resolve(st stored) connection {
	s.mu.Lock()
	env := s.o.Env
	s.mu.Unlock()
	c := connection{property: pick(st.PropertyID, env.GA4PropertyID), measurement: pick(st.MeasurementID, env.GA4MeasurementID),
		gtmAccount: pick(st.GTMAccountID, env.GTMAccountID), gtmContainer: pick(st.GTMContainerID, env.GTMContainerID),
		site: pick(st.Site, env.SearchConsoleSite), accountSource: api.PlatformGoogleSourceNone, updatedAt: st.UpdatedAt, switches: st.On()}
	c.apiSecret, c.apiSecretSource, c.apiSecretErr = s.resolveAPISecret(st, env)
	var raw string
	switch {
	case len(st.ServiceAccountEnc) > 0:
		c.accountSource = api.PlatformGoogleSourcePanel
		if s.o.Sealer == nil {
			c.accountErr = &googleapi.ErrBadKey{Reason: "The stored key cannot be opened on this server."}
			return c
		}
		b, err := s.o.Sealer.Open(st.ServiceAccountEnc, serviceAccountAD)
		if err != nil {
			c.accountErr = &googleapi.ErrBadKey{Reason: "The stored key cannot be opened (another APP_ENCRYPTION_KEY?). Add it again."}
			return c
		}
		raw = string(b)
	case env.ServiceAccount.IsSet():
		c.accountSource = api.PlatformGoogleSourceEnvironment
		raw = env.ServiceAccount.Reveal()
	default:
		return c
	}
	c.account, c.accountErr = googleapi.ParseServiceAccount(raw)
	c.accountKey = sha256.Sum256([]byte(raw))
	return c
}

func (s *Service) resolveAPISecret(st stored, env config.GoogleConfig) (string, api.PlatformGoogleSource, error) {
	switch {
	case len(st.APISecretEnc) > 0:
		if s.o.Sealer != nil {
			if b, err := s.o.Sealer.Open(st.APISecretEnc, apiSecretAD); err == nil {
				return string(b), api.PlatformGoogleSourcePanel, nil
			}
		}
		return "", api.PlatformGoogleSourcePanel, errors.New("The stored API secret cannot be opened (another APP_ENCRYPTION_KEY?). Add it again.") //nolint:staticcheck // shown in the panel
	case env.GA4APISecret.IsSet():
		return env.GA4APISecret.Reveal(), api.PlatformGoogleSourceEnvironment, nil
	}
	return "", api.PlatformGoogleSourceNone, nil
}

// endpoints are Google's, or the fake's.
func (s *Service) endpoints() googleapi.Endpoints {
	s.mu.Lock()
	defer s.mu.Unlock()
	return endpointsOf(s.o.Env)
}

func endpointsOf(env config.GoogleConfig) googleapi.Endpoints {
	if env.APIBaseURL != "" {
		return googleapi.At(env.APIBaseURL)
	}
	return googleapi.DefaultEndpoints()
}

func (s *Service) connection(ctx context.Context) (connection, error) {
	st, err := s.loadStored(tenant.Platform(ctx), s.q)
	if err != nil {
		return connection{}, err
	}
	return s.resolve(st), nil
}

var errNotConfigured = apperr.Conflict("GOOGLE_NOT_CONFIGURED", "This Google service is not connected yet. Add it under Platform settings → Google.")

// connect returns the client and the settings for one service.
func (s *Service) connect(ctx context.Context, svc api.PlatformGoogleService) (*googleapi.Client, connection, error) {
	c, err := s.connection(ctx)
	if err != nil {
		return nil, c, err
	}
	if c.accountErr != nil {
		return nil, c, apperr.Conflict("GOOGLE_KEY_INVALID", c.accountErr.Error())
	}
	if !c.configured(svc) {
		return nil, c, errNotConfigured
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.client == nil || s.clientKey != c.accountKey {
		s.client, s.clientKey = googleapi.New(c.account, endpointsOf(s.o.Env), s.o.HTTP), c.accountKey
	}
	return s.client, c, nil
}

func settingsView(c connection) api.PlatformGoogleSettings {
	out := api.PlatformGoogleSettings{Ga4PropertyId: c.property.api(), Ga4MeasurementId: c.measurement.api(), GtmAccountId: c.gtmAccount.api(),
		GtmContainerId: c.gtmContainer.api(), SearchConsoleSite: c.site.api(), Configured: []api.PlatformGoogleService{}, UpdatedAt: c.updatedAt,
		AdsConversionsEnabled: c.switches.AdsConversions, SignupEventsEnabled: c.switches.SignupEvents}
	out.Ga4ApiSecret.Source = c.apiSecretSource
	if c.apiSecretErr != nil {
		out.Ga4ApiSecret.Error = ptr(c.apiSecretErr.Error())
	}
	out.ServiceAccount.Source = c.accountSource
	if c.accountErr != nil {
		out.ServiceAccount.Error = ptr(c.accountErr.Error())
	} else if c.hasAccount() {
		out.ServiceAccount.ClientEmail, out.ServiceAccount.ProjectId = ptr(c.account.ClientEmail), opt(c.account.ProjectID)
	}
	for _, svc := range services {
		if c.configured(svc) {
			out.Configured = append(out.Configured, svc)
		}
	}
	return out
}

// Settings is the admin panel's view; the key is never part of it.
func (s *Service) Settings(ctx context.Context) (api.PlatformGoogleSettings, error) {
	c, err := s.connection(ctx)
	if err != nil {
		return api.PlatformGoogleSettings{}, err
	}
	out := settingsView(c)
	out.Checks, err = s.storedChecks(ctx, c)
	return out, err
}

var (
	digits        = regexp.MustCompile(`^[0-9]{1,20}$`)
	measurementRe = regexp.MustCompile(`^G-[A-Z0-9]{4,20}$`)
	apiSecretRe   = regexp.MustCompile(`^[A-Za-z0-9_-]{10,100}$`)
	domainRe      = regexp.MustCompile(`^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$`)
)

// normalizeSite checks a Search Console property's name.
func normalizeSite(v string) (string, error) {
	const msg = "Use sc-domain:example.com or the property's https:// address."
	if d, ok := strings.CutPrefix(strings.ToLower(v), "sc-domain:"); ok {
		if !domainRe.MatchString(d) {
			return "", apperr.Validation("search_console_site", msg)
		}
		return "sc-domain:" + d, nil
	}
	u, err := url.Parse(v)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" || u.RawQuery != "" || u.Fragment != "" || u.User != nil {
		return "", apperr.Validation("search_console_site", msg)
	}
	u.Host = strings.ToLower(u.Host)
	if !strings.HasSuffix(u.Path, "/") {
		u.Path += "/"
	}
	return u.String(), nil
}

// UpdateSettings changes the panel's values; "" removes one.
func (s *Service) UpdateSettings(ctx context.Context, req api.UpdatePlatformGoogleSettingsRequest) (api.PlatformGoogleSettings, error) {
	pctx := tenant.Platform(ctx)
	err := s.tx(pctx, func(q *db.Queries) error {
		st, err := s.loadStored(pctx, q)
		if err != nil {
			return err
		}
		changes := map[string]any{}
		set := func(field string, in *string, dst *string, clean func(string) (string, error)) error {
			if in == nil {
				return nil
			}
			v := strings.TrimSpace(*in)
			if v != "" {
				c, err := clean(v)
				if err != nil {
					return err
				}
				v = c
			}
			if v != *dst {
				changes[field] = []string{*dst, v}
				*dst = v
			}
			return nil
		}
		number := func(field, msg string) func(string) (string, error) {
			return func(v string) (string, error) {
				if !digits.MatchString(v) {
					return "", apperr.Validation(field, msg)
				}
				return v, nil
			}
		}
		if err := errors.Join(
			set("ga4_property_id", req.Ga4PropertyId, &st.PropertyID, func(v string) (string, error) {
				return number("ga4_property_id", "The property id is a number (Analytics → Admin → Property details), not the G-… measurement id.")(strings.TrimPrefix(v, "properties/"))
			}),
			set("ga4_measurement_id", req.Ga4MeasurementId, &st.MeasurementID, func(v string) (string, error) {
				v = strings.ToUpper(v)
				if !measurementRe.MatchString(v) {
					return "", apperr.Validation("ga4_measurement_id", "A measurement id looks like G-ABC1234567.")
				}
				return v, nil
			}),
			set("gtm_account_id", req.GtmAccountId, &st.GTMAccountID, number("gtm_account_id", "The account id is a number (in the address of Tag Manager).")),
			set("gtm_container_id", req.GtmContainerId, &st.GTMContainerID, number("gtm_container_id", "Use the container's number (in the address of Tag Manager), not GTM-….")),
			set("search_console_site", req.SearchConsoleSite, &st.Site, normalizeSite),
		); err != nil {
			if e, ok := apperr.As(err); ok {
				return e // the first field
			}
			return err
		}
		if req.ServiceAccountJson != nil {
			raw := strings.TrimSpace(*req.ServiceAccountJson)
			switch {
			case raw == "" && len(st.ServiceAccountEnc) > 0:
				st.ServiceAccountEnc = nil
				changes["service_account"] = "removed"
			case raw != "":
				acc, err := googleapi.ParseServiceAccount(raw)
				if err != nil {
					return apperr.Validation("service_account_json", err.Error())
				}
				if s.o.Sealer == nil {
					return apperr.Unavailable("SEALER_UNAVAILABLE", "Secrets cannot be stored.")
				}
				if st.ServiceAccountEnc, err = s.o.Sealer.Seal([]byte(raw), serviceAccountAD); err != nil {
					return err
				}
				changes["service_account"] = acc.ClientEmail
			}
		}
		if req.Ga4ApiSecret != nil {
			raw := strings.TrimSpace(*req.Ga4ApiSecret)
			switch {
			case raw == "" && len(st.APISecretEnc) > 0:
				st.APISecretEnc = nil
				changes["ga4_api_secret"] = "removed"
			case raw != "":
				if !apiSecretRe.MatchString(raw) {
					return apperr.Validation("ga4_api_secret", "Use the secret's value (Analytics → Admin → Data streams → Measurement Protocol API secrets).")
				}
				if s.o.Sealer == nil {
					return apperr.Unavailable("SEALER_UNAVAILABLE", "Secrets cannot be stored.")
				}
				if st.APISecretEnc, err = s.o.Sealer.Seal([]byte(raw), apiSecretAD); err != nil {
					return err
				}
				changes["ga4_api_secret"] = "set"
			}
		}
		// The switches are stored as "off" so that a missing one is on.
		toggle := func(field string, in *bool, off *bool) {
			if in != nil && *in == *off {
				changes[field] = []bool{!*off, *in}
				*off = !*in
			}
		}
		toggle("ads_conversions_enabled", req.AdsConversionsEnabled, &st.AdsConversions)
		toggle("signup_events_enabled", req.SignupEventsEnabled, &st.SignupEvents)
		if len(changes) > 0 {
			now := s.now().UTC()
			st.UpdatedAt = &now
			raw, err := json.Marshal(st)
			if err != nil {
				return err
			}
			if err := q.UpsertPlatformSetting(pctx, db.UpsertPlatformSettingParams{Key: SettingKey, Value: raw}); err != nil {
				return err
			}
			if err := audit.Record(pctx, q, audit.Entry{Action: "platform.google_settings_update", EntityType: "platform_settings", Changes: changes}); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return api.PlatformGoogleSettings{}, err
	}
	s.forget("")
	return s.Settings(ctx)
}

// Test makes one read against a service with the settings in effect.
func (s *Service) Test(ctx context.Context, svc api.PlatformGoogleService) (api.PlatformGoogleTest, error) {
	out := api.PlatformGoogleTest{Service: svc}
	cl, c, err := s.connect(ctx, svc)
	if err == nil {
		switch svc {
		case api.Analytics:
			// The report is what the page needs; the name is a courtesy of
			// another API, which may be off.
			if _, err = cl.BatchReports(ctx, c.property.v, []googleapi.ReportRequest{{
				DateRanges: []googleapi.DateRange{{StartDate: "yesterday", EndDate: "today"}}, Metrics: googleapi.Fields("activeUsers")}}); err == nil {
				out.Detail = c.property.v
				if name, nerr := cl.PropertyName(ctx, c.property.v); nerr == nil && name != "" {
					out.Detail = name + " (" + c.property.v + ")"
				}
			}
		case api.SearchConsole:
			var level string
			if level, err = cl.SitePermission(ctx, c.site.v); err == nil {
				if level == "siteUnverifiedUser" {
					err = &googleapi.Error{Kind: googleapi.KindForbidden, Status: http.StatusForbidden}
				}
				out.Detail = c.site.v + " (" + level + ")"
			}
		case api.TagManager:
			var ct googleapi.Container
			if ct, err = cl.TagManager(c.gtmAccount.v, c.gtmContainer.v).Container(ctx); err == nil {
				out.Detail = ct.Name + " (" + ct.PublicID + ")"
			}
		}
		err = s.fail(ctx, err, c)
	}
	if err == nil {
		out.Ok = true
	} else {
		e, ok := apperr.As(err)
		if !ok {
			return out, err
		}
		out.Code, out.Detail = ptr(e.Code), e.Message
	}
	if c.configured(svc) {
		s.remember(ctx, svc, c, check{OK: out.Ok, Code: deref(out.Code), Detail: out.Detail})
	}
	return out, nil
}

// ── Checks ─────────────────────────────────────────────────────────────────

// check is how a service answered last: a test, or a page's read. It is
// about the settings it was made with, so a change makes it void.
type check struct {
	OK       bool      `json:"ok"`
	At       time.Time `json:"at"`
	Code     string    `json:"code,omitempty"`
	Detail   string    `json:"detail,omitempty"`
	Settings string    `json:"settings"`
}

// checkEvery is how often an unchanged outcome of the pages' reads is
// written again.
const checkEvery = 15 * time.Minute

var services = []api.PlatformGoogleService{api.Analytics, api.SearchConsole, api.TagManager}

func checkKey(svc api.PlatformGoogleService) string { return "google_check_" + string(svc) }

// settingsHash identifies the settings a service is read with.
func (c connection) settingsHash(svc api.PlatformGoogleService) string {
	id := []string{hex.EncodeToString(c.accountKey[:])}
	switch svc {
	case api.Analytics:
		id = append(id, c.property.v)
	case api.SearchConsole:
		id = append(id, c.site.v)
	case api.TagManager:
		id = append(id, c.gtmAccount.v, c.gtmContainer.v)
	}
	return hashOf(id)
}

// remember stores a check. Losing one is no reason to fail the read.
func (s *Service) remember(ctx context.Context, svc api.PlatformGoogleService, c connection, k check) {
	k.At, k.Settings = s.now().UTC(), c.settingsHash(svc)
	raw, err := json.Marshal(k)
	if err == nil {
		pctx := tenant.Platform(context.WithoutCancel(ctx))
		err = s.q.UpsertPlatformSetting(pctx, db.UpsertPlatformSettingParams{Key: checkKey(svc), Value: raw})
	}
	if err != nil {
		s.o.Logger.WarnContext(ctx, "google: the check was not stored", "service", svc, "err", err)
		return
	}
	s.mu.Lock()
	s.checks[svc] = k
	s.mu.Unlock()
}

// checked notes the outcome of a page's read and returns its error. What a
// test found (a property's name) stays while nothing changed.
func (s *Service) checked(ctx context.Context, svc api.PlatformGoogleService, c connection, err error) error {
	k := check{OK: err == nil}
	if e, ok := apperr.As(err); ok {
		k.Code, k.Detail = e.Code, e.Message
	} else if err != nil {
		return err
	}
	s.mu.Lock()
	last, known := s.checks[svc]
	s.mu.Unlock()
	if !known { // another process, or the one before this, may have stored one
		if raw, rerr := s.q.GetPlatformSetting(tenant.Platform(ctx), checkKey(svc)); rerr == nil {
			_ = json.Unmarshal(raw, &last)
		}
	}
	if last.Settings == c.settingsHash(svc) && last.OK == k.OK && last.Code == k.Code {
		if s.now().Sub(last.At) < checkEvery {
			return err
		}
		k.Detail = last.Detail
	}
	s.remember(ctx, svc, c, k)
	return err
}

// storedChecks are the checks made with the settings in effect.
func (s *Service) storedChecks(ctx context.Context, c connection) ([]api.PlatformGoogleCheck, error) {
	out := []api.PlatformGoogleCheck{}
	for _, svc := range services {
		if !c.configured(svc) {
			continue
		}
		raw, err := s.q.GetPlatformSetting(tenant.Platform(ctx), checkKey(svc))
		if errors.Is(err, pgx.ErrNoRows) {
			continue
		}
		if err != nil {
			return nil, err
		}
		var k check
		if json.Unmarshal(raw, &k) != nil || k.Settings != c.settingsHash(svc) {
			continue
		}
		out = append(out, api.PlatformGoogleCheck{Service: svc, Ok: k.OK, CheckedAt: k.At, Code: opt(k.Code), Detail: opt(k.Detail)})
	}
	return out, nil
}

// ── Errors, audit, cache ───────────────────────────────────────────────────

// fail turns a failed call into an answer that says what to do.
func (s *Service) fail(ctx context.Context, err error, c connection) error {
	var g *googleapi.Error
	if !errors.As(err, &g) {
		return err
	}
	who := c.account.ClientEmail
	switch g.Kind {
	case googleapi.KindAuth:
		return &apperr.Error{Status: http.StatusConflict, Code: "GOOGLE_AUTH_FAILED",
			Message: "Google refused the service account's key. It may have been deleted or disabled; add a new key."}
	case googleapi.KindForbidden:
		return apperr.Conflict("GOOGLE_ACCESS_DENIED", "The service account has no access there. Give "+who+" access in the Google product.")
	case googleapi.KindDisabled:
		return apperr.Conflict("GOOGLE_API_DISABLED", "The API is switched off in the service account's Google Cloud project. Google says: "+g.Message)
	case googleapi.KindNotFound:
		return apperr.Conflict("GOOGLE_NOT_FOUND", "Google does not know this id, or the service account cannot see it. Check the connection settings.")
	case googleapi.KindQuota:
		return apperr.RateLimited("GOOGLE_QUOTA", "Google's request limit is reached. Try again in a few minutes.", 0)
	case googleapi.KindInvalid:
		return &apperr.Error{Status: http.StatusUnprocessableEntity, Code: "GOOGLE_REJECTED", Message: "Google refused the request: " + g.Message}
	}
	s.o.Logger.WarnContext(ctx, "google unavailable", "status", g.Status, "err", g)
	return apperr.Unavailable("GOOGLE_UNAVAILABLE", "Google did not answer. Try again in a moment.")
}

func (s *Service) record(ctx context.Context, action string, changes map[string]any) error {
	pctx := tenant.Platform(ctx)
	return s.tx(pctx, func(q *db.Queries) error {
		return audit.Record(pctx, q, audit.Entry{Action: action, EntityType: "google", Changes: changes})
	})
}

// writeTimeout bounds a write at Google. It goes on when the admin's browser
// gives up: half a write is worse than a late answer.
const writeTimeout = 60 * time.Second

// write makes a change at Google. The audit log gets an entry before it
// (without one there is no write) and one with the outcome.
func (s *Service) write(ctx context.Context, action string, what map[string]any, fn func(ctx context.Context) (map[string]any, error)) error {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	entry := func(stage string, extra map[string]any) map[string]any {
		out := map[string]any{"stage": stage}
		for k, v := range what {
			out[k] = v
		}
		for k, v := range extra {
			out[k] = v
		}
		return out
	}
	if err := s.record(ctx, action, entry("requested", nil)); err != nil {
		return err
	}
	res, err := fn(ctx)
	stage := "done"
	if err != nil {
		stage = "failed"
		if res == nil {
			res = map[string]any{}
		}
		res["error"] = err.Error()
	}
	// The outcome is written even when the write used up its time.
	if rerr := s.record(context.WithoutCancel(ctx), action, entry(stage, res)); rerr != nil {
		s.o.Logger.ErrorContext(ctx, "google: the outcome of a write was not audited", "action", action, "stage", stage, "err", rerr)
	}
	return err
}

type entry struct {
	v       any
	at      time.Time
	expires time.Time
}

// minRefresh is how old an answer must be before "refresh" asks Google
// again.
const minRefresh = 10 * time.Second

// readTimeout bounds one page's calls together.
const readTimeout = 45 * time.Second

// cached returns the answer under key, from the cache or from fn. Equal
// requests at the same time share one call.
func cached[T any](ctx context.Context, s *Service, key string, ttl time.Duration, refresh bool, fn func(ctx context.Context) (T, error)) (T, error) {
	now := s.now()
	s.mu.Lock()
	e, ok := s.cache[key]
	dropped := s.dropped
	s.mu.Unlock()
	if ok && now.Before(e.expires) && (!refresh || now.Sub(e.at) < minRefresh) {
		return e.v.(T), nil
	}
	v, err, _ := s.flight.Do(key, func() (any, error) {
		ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), readTimeout)
		defer cancel()
		v, err := fn(ctx)
		if err != nil {
			return nil, err
		}
		at := s.now()
		s.mu.Lock()
		defer s.mu.Unlock()
		for k, old := range s.cache {
			if !at.Before(old.expires) {
				delete(s.cache, k)
			}
		}
		if s.dropped != dropped {
			return v, nil
		}
		s.cache[key] = entry{v: v, at: at, expires: at.Add(ttl)}
		return v, nil
	})
	if err != nil {
		var zero T
		return zero, err
	}
	return v.(T), nil
}

// expire shortens how long an answer is kept.
func (s *Service) expire(key string, ttl time.Duration) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if e, ok := s.cache[key]; ok {
		e.expires = e.at.Add(ttl)
		s.cache[key] = e
	}
}

// forget drops the cached answers whose key starts with prefix.
func (s *Service) forget(prefix string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.dropped++
	for k := range s.cache {
		if strings.HasPrefix(k, prefix) {
			delete(s.cache, k)
		}
	}
}

func hashOf(lines []string) string {
	h := sha256.Sum256([]byte(strings.Join(lines, "\n")))
	return hex.EncodeToString(h[:16])
}

func ptr[T any](v T) *T { return &v }

// opt is nil for "".
func opt(v string) *string {
	if v == "" {
		return nil
	}
	return &v
}

func clip(v string, n int) string {
	v = strings.ToValidUTF8(v, "")
	if r := []rune(v); len(r) > n {
		return string(r[:n])
	}
	return v
}
