// Package config loads and validates Messora's runtime configuration.
//
// Values are resolved in this order: a non-empty process environment
// variable, then the secrets file referenced by MESSORA_SECRETS_FILE (written
// by `messora init` on first start), then the built-in default.
package config

import (
	"crypto/hkdf"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"math"
	"net"
	"net/netip"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

// Environment names.
const (
	EnvDevelopment = "development"
	EnvProduction  = "production"
	EnvTest        = "test"
)

// Role identifies which process is being configured; validation differs.
type Role string

// Process roles.
const (
	RoleAPI       Role = "api"
	RoleWorker    Role = "worker"
	RoleScheduler Role = "scheduler"
	RoleMigrate   Role = "migrate"
	// RoleExtensions is messora-extensions: it publishes the extensions
	// registry into the database (docs/EXTENSIONS.md) and needs nothing but
	// the application role's connection.
	RoleExtensions Role = "extensions"
)

// Secret is a string that never prints its value.
type Secret string

// String implements fmt.Stringer and always redacts.
func (Secret) String() string { return "[redacted]" }

// GoString implements fmt.GoStringer and always redacts.
func (Secret) GoString() string { return "[redacted]" }

// Reveal returns the underlying value. Call sites are easy to audit.
func (s Secret) Reveal() string { return string(s) }

// IsSet reports whether a value is present.
func (s Secret) IsSet() bool { return s != "" }

// Config is the full process configuration.
type Config struct {
	Env         string
	LogLevel    string
	LogFormat   string
	ServiceName string

	// AccountDeletionGraceDays is the grace period of a self-service
	// account deletion: signing in before it ends cancels it
	// (ACCOUNT_DELETION_GRACE_DAYS, 1-90, default 30).
	AccountDeletionGraceDays int
	// WebhookRetentionDays is how long a processed raw webhook of Meta's is
	// kept (RETENTION_WEBHOOK_EVENTS_DAYS, 8-365, default 30). Meta delivers
	// a webhook again for up to 7 days, which is recognised by the kept one.
	WebhookRetentionDays int

	HTTPAddr        string // public API listener (api role)
	InternalAddr    string // metrics + health listener (all long-running roles)
	ShutdownTimeout time.Duration

	PublicAppURL string
	// ExtensionsPublicURL is messora-extensions' public address
	// (EXTENSIONS_PUBLIC_URL): third-party webhooks (/hooks/…) and the
	// single authorization callback (/oauth/callback) of the extensions.
	ExtensionsPublicURL string
	// ExtensionsAddr is messora-extensions' public listener
	// (EXTENSIONS_ADDR, extensions role).
	ExtensionsAddr string
	// ClickFix are the two connect clients (docs/CLICKFIX.md).
	ClickFix ClickFixConfig
	// TenantBaseDomain is the platform domain whose sub-domains are the
	// tenants' addresses (TENANT_BASE_DOMAIN, e.g. messora.tech); empty
	// registers no sub-domain for tenant #1.
	TenantBaseDomain string
	// The mobile app's identity, for its passkeys (MOBILE_APPLE_APP_IDS,
	// MOBILE_ANDROID_PACKAGE, MOBILE_ANDROID_CERT_SHA256; the panel and the
	// website read the same values).
	MobileAppleAppIDs, MobileAndroidPackage, MobileAndroidCerts string

	Database DatabaseConfig
	Redis    RedisConfig

	EncryptionKey   []byte // 32 bytes, decoded from APP_ENCRYPTION_KEY
	BFFSharedSecret Secret

	Centrifugo CentrifugoConfig

	// Search is the Meilisearch engine; without
	// MEILI_URL search answers from the database (contacts only).
	Search SearchConfig

	Worker WorkerConfig

	SMTP SMTPConfig

	Meta MetaConfig
	// Payments are PayTR's and TCMB's addresses: the defaults in
	// production; a fake in the E2E stack and tests. The merchant's
	// credentials and every business setting live in the platform panel.
	Payments PaymentsConfig
	// Google is the platform admin panel's Google connection (GOOGLE_*,
	// docs/GOOGLE.md); values saved in the panel win over it.
	Google GoogleConfig
	// Turnstile is the Cloudflare Turnstile secret that guards the sign-up
	// and password-reset endpoints (TURNSTILE_SECRET). An empty secret
	// disables the check, so panels and CI without it keep working.
	Turnstile TurnstileConfig
	// ObsoleteEnv lists the ignored variables of ObsoleteMetaEnv that are
	// set in the environment.
	ObsoleteEnv []string

	// AIFakeProvider enables the scriptable "fake" AI provider
	// (AI_FAKE_PROVIDER); refused in production.
	AIFakeProvider bool

	// PriceChecks reads the price pages of Meta and the AI providers once
	// a day (PRICE_CHECKS; on in production only by default, so tests and
	// development call nobody).
	PriceChecks bool

	// WebhookAllowedCIDRs (WEBHOOK_ALLOWED_CIDRS, comma-separated) are
	// private networks outgoing webhooks may reach anyway: an operator's
	// explicit allowlist of internal receivers (and the E2E receiver). The
	// metadata services and loopback can never be listed.
	WebhookAllowedCIDRs []netip.Prefix
	webhookCIDRs        string

	// Storage configures the object store for media, imports, exports and
	// branding assets (internal/platform/storage, docs/STORAGE.md).
	Storage StorageConfig

	// Workspace holds workspace settings set by environment variables
	// (APP_ORGANIZATION_NAME …), keyed by setting name. They win over the
	// values chosen in the panel, which shows them as locked.
	Workspace map[string]string
}

// WorkspaceEnv maps workspace setting names to their environment variables.
var WorkspaceEnv = map[string]string{
	"organization_name":  "APP_ORGANIZATION_NAME",
	"default_locale":     "APP_DEFAULT_LOCALE",
	"default_timezone":   "APP_DEFAULT_TIMEZONE",
	"date_format":        "APP_DATE_FORMAT",
	"time_format":        "APP_TIME_FORMAT",
	"mfa_required_roles": "APP_MFA_REQUIRED_ROLES",
}

// MetaConfig configures the platform side of the WhatsApp Cloud API
// integration. Every company connects its own Meta app in Settings: app
// IDs, app secrets, tokens and verify tokens live in the database, per
// tenant; nothing here is a company's credential.
type MetaConfig struct {
	GraphVersion string
	GraphBaseURL string // override for the mock server; empty = Meta
	DryRun       bool   // refuse requests to Meta (forced in APP_ENV=test)
	// WebhookBaseURL is the public base of the tenants' keyed webhook
	// addresses (<base>/meta/<key>): HOOKS_PUBLIC_URL, by default
	// https://hooks.<TENANT_BASE_DOMAIN>, or <PUBLIC_APP_URL>/webhooks
	// without a base domain.
	WebhookBaseURL string
}

// PaymentsConfig points the card and exchange rate clients at their
// services (overrides for fakes only).
type PaymentsConfig struct {
	// PaytrBaseURL is PayTR's API (PAYTR_BASE_URL; empty = www.paytr.com),
	// PaytrIFrameURL where browsers load its payment page
	// (PAYTR_IFRAME_BASE_URL; empty = the API's address).
	PaytrBaseURL, PaytrIFrameURL string
	// TCMBURL is the daily bulletin (TCMB_RATES_URL; empty = TCMB's
	// today.xml).
	TCMBURL string
	// ResendAPIURL is Resend's API, where inbound e-mail is fetched
	// (RESEND_API_URL; empty = https://api.resend.com).
	ResendAPIURL string
}

// GoogleConfig connects the platform admin panel to the website's Google
// accounts. Every field is optional.
type GoogleConfig struct {
	// ServiceAccount is the service account's JSON key, plain or
	// base64-encoded (GOOGLE_SERVICE_ACCOUNT).
	ServiceAccount Secret
	// GA4PropertyID and GA4MeasurementID: GOOGLE_GA4_PROPERTY_ID,
	// GOOGLE_GA4_MEASUREMENT_ID (G-…).
	GA4PropertyID, GA4MeasurementID string
	// GA4APISecret is the data stream's Measurement Protocol secret
	// (GOOGLE_GA4_API_SECRET); without it no sign_up event is sent.
	GA4APISecret Secret
	// GTMAccountID and GTMContainerID are the numeric ids:
	// GOOGLE_GTM_ACCOUNT_ID, GOOGLE_GTM_CONTAINER_ID.
	GTMAccountID, GTMContainerID string
	// SearchConsoleSite is the property (sc-domain:example.com):
	// GOOGLE_SEARCH_CONSOLE_SITE.
	SearchConsoleSite string
	// APIBaseURL points every Google API at a fake (GOOGLE_API_BASE_URL;
	// empty = Google).
	APIBaseURL string
}

// ObsoleteMetaEnv are the platform-wide Meta credentials of the
// self-hosted edition. They are ignored; API start-up warns when one is set.
var ObsoleteMetaEnv = []string{"META_APP_ID", "META_APP_SECRET", "META_VERIFY_TOKEN", "META_ACCESS_TOKEN", "META_WABA_ID"}

// Storage drivers.
const (
	StorageLocal = "local"
	StorageS3    = "s3"
)

// StorageConfig selects and configures the object store.
type StorageConfig struct {
	Driver string // STORAGE_DRIVER: local (default) | s3
	// LocalDir holds the objects of the local driver and, for every
	// driver, the scratch space (STORAGE_LOCAL_DIR; MEDIA_DIR is read as
	// its older name).
	LocalDir string
	S3       S3Config
	// PublicAssetBaseURL is the CDN in front of the public bucket
	// (PUBLIC_ASSET_BASE_URL); empty serves public assets from the app.
	PublicAssetBaseURL string
	// SigningKey signs local download links: MEDIA_SIGNING_KEY, or derived
	// from APP_ENCRYPTION_KEY when unset.
	SigningKey []byte
}

// S3Config configures the s3 driver (AWS S3, Cloudflare R2, MinIO).
type S3Config struct {
	Region          string
	BucketPrivate   string
	BucketPublic    string
	Endpoint        string
	ForcePathStyle  bool
	AccessKeyID     string
	SecretAccessKey Secret
	SSE             string
}

// TurnstileConfig holds the Cloudflare Turnstile secret used to verify the
// challenge token on sign-up and password-reset requests. An empty Secret
// disables verification (the endpoints then accept requests without a token).
type TurnstileConfig struct {
	Secret Secret // TURNSTILE_SECRET
}

// SMTPConfig configures outgoing e-mail; an empty Host disables e-mail.
type SMTPConfig struct {
	Host     string
	Port     int
	Username string
	Password Secret
	From     string
	TLS      string
}

// ClickFixConfig holds the connect clients' secrets, shared with ClickFix's
// server. A client without a secret is off.
type ClickFixConfig struct {
	ClientSecret    Secret // clickfix
	DevClientSecret Secret // clickfix-dev
	// DevWorkspaces are the workspace ids clickfix-dev may be used in.
	DevWorkspaces []string
}

// DatabaseConfig describes the PostgreSQL connection.
type DatabaseConfig struct {
	URL Secret // full DSN; when set it wins over the discrete fields
	// App and System are the roles the services connect as (migration
	// 00024): messora_app, limited by row-level security, and
	// messora_system, which bypasses it on the few cross-tenant paths. The
	// owner (User/Password or URL) only runs migrations. Each role's DSN is
	// the owner's with its own user and password unless the *URL is set.
	App      RoleLogin
	System   RoleLogin
	Host     string
	Port     int
	User     string
	Password Secret
	Name     string
	SSLMode  string
	MaxConns int32
	MinConns int32
}

// RoleLogin is one database role's credentials.
type RoleLogin struct {
	User     string
	Password Secret
	URL      Secret // full DSN; wins over User/Password
}

// IsSet reports whether the role can connect.
func (r RoleLogin) IsSet() bool { return r.URL.IsSet() || (r.User != "" && r.Password.IsSet()) }

// AppDSN is the connection string of the application role.
func (d DatabaseConfig) AppDSN() (string, error) { return d.roleDSN(d.App) }

// SystemDSN is the connection string of the system role.
func (d DatabaseConfig) SystemDSN() (string, error) { return d.roleDSN(d.System) }

func (d DatabaseConfig) roleDSN(r RoleLogin) (string, error) {
	if r.URL.IsSet() {
		return r.URL.Reveal(), nil
	}
	u, err := url.Parse(d.DSN())
	if err != nil || (u.Scheme != "postgres" && u.Scheme != "postgresql") {
		return "", errors.New("database: DATABASE_URL is not a postgres:// URL; set DATABASE_APP_URL and DATABASE_SYSTEM_URL")
	}
	u.User = url.UserPassword(r.User, r.Password.Reveal())
	return u.String(), nil
}

// DSN returns the owner's connection string.
func (d DatabaseConfig) DSN() string {
	if d.URL.IsSet() {
		return d.URL.Reveal()
	}
	u := url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(d.User, d.Password.Reveal()),
		Host:     net.JoinHostPort(d.Host, strconv.Itoa(d.Port)),
		Path:     "/" + d.Name,
		RawQuery: url.Values{"sslmode": {d.SSLMode}}.Encode(),
	}
	return u.String()
}

// RedisConfig describes the Redis connection.
type RedisConfig struct {
	URL      Secret // redis://[:password@]host:port/db — wins over discrete fields
	Addr     string
	Password Secret
	DB       int
}

// CentrifugoConfig describes the realtime server.
type CentrifugoConfig struct {
	APIURL     string
	APIKey     Secret
	HMACSecret Secret
}

// SearchConfig describes the search engine. Only the API and the worker
// talk to it, over the internal network; the master key never leaves them.
type SearchConfig struct {
	URL         string // MEILI_URL, e.g. http://meilisearch:7700; empty disables the engine
	MasterKey   Secret // MEILI_MASTER_KEY (generated by messora init)
	IndexPrefix string // MEILI_INDEX_PREFIX, default messora_
}

// WorkerConfig tunes the asynq server.
type WorkerConfig struct {
	// Concurrency is the number of handler slots shared by every queue but
	// critical (WORKER_CONCURRENCY); InteractiveConcurrency those that only
	// run critical: replies and customers' messages
	// (WORKER_INTERACTIVE_CONCURRENCY, as many as Concurrency by default).
	Concurrency            int
	InteractiveConcurrency int
	Queues                 map[string]int
	// CampaignReservedPercent is the share of each number's throughput
	// campaigns leave for inbox, API and automation messages
	// (CAMPAIGN_RESERVED_PERCENT, 5–90, default 20).
	CampaignReservedPercent int
}

// Load reads configuration from the environment and the optional secrets file.
func Load() (*Config, error) {
	file := map[string]string{}
	if p := os.Getenv("MESSORA_SECRETS_FILE"); p != "" {
		m, err := LoadDotenvFile(p)
		if err != nil {
			return nil, fmt.Errorf("read secrets file: %w", err)
		}
		file = m
	}
	return loadFrom(os.Getenv, file)
}

func loadFrom(getenv func(string) string, file map[string]string) (*Config, error) {
	l := &loader{getenv: getenv, file: file}

	cfg := &Config{
		Env:                 l.str("APP_ENV", EnvProduction),
		LogLevel:            l.str("LOG_LEVEL", "info"),
		LogFormat:           l.str("LOG_FORMAT", "json"),
		ServiceName:         l.str("OTEL_SERVICE_NAME", "messora"),
		HTTPAddr:            l.str("API_ADDR", ":8080"),
		InternalAddr:        l.str("INTERNAL_ADDR", ":9100"),
		ShutdownTimeout:     l.duration("SHUTDOWN_TIMEOUT", 30*time.Second),
		PublicAppURL:        strings.TrimRight(l.str("PUBLIC_APP_URL", "http://localhost"), "/"),
		ExtensionsPublicURL: strings.TrimRight(l.str("EXTENSIONS_PUBLIC_URL", "https://extensions.messora.tech"), "/"),
		ExtensionsAddr:      l.str("EXTENSIONS_ADDR", ":8090"),
		ClickFix: ClickFixConfig{ClientSecret: Secret(l.str("CLICKFIX_CLIENT_SECRET", "")), DevClientSecret: Secret(l.str("CLICKFIX_DEV_CLIENT_SECRET", "")),
			DevWorkspaces: strings.FieldsFunc(l.str("CLICKFIX_DEV_WORKSPACES", ""), func(r rune) bool { return r == ',' || r == ' ' })},
		TenantBaseDomain:  strings.Trim(strings.ToLower(l.str("TENANT_BASE_DOMAIN", "")), "."),
		MobileAppleAppIDs: l.str("MOBILE_APPLE_APP_IDS", ""), MobileAndroidPackage: l.str("MOBILE_ANDROID_PACKAGE", ""),
		MobileAndroidCerts: l.str("MOBILE_ANDROID_CERT_SHA256", ""),
		Database: DatabaseConfig{
			URL: Secret(l.str("DATABASE_URL", "")),
			App: RoleLogin{User: l.str("POSTGRES_APP_USER", "messora_app"), Password: Secret(l.str("POSTGRES_APP_PASSWORD", "")),
				URL: Secret(l.str("DATABASE_APP_URL", ""))},
			System: RoleLogin{User: l.str("POSTGRES_SYSTEM_USER", "messora_system"), Password: Secret(l.str("POSTGRES_SYSTEM_PASSWORD", "")),
				URL: Secret(l.str("DATABASE_SYSTEM_URL", ""))},
			Host:     l.str("POSTGRES_HOST", "postgres"),
			Port:     l.int("POSTGRES_PORT", 5432),
			User:     l.str("POSTGRES_USER", "messora"),
			Password: Secret(l.str("POSTGRES_PASSWORD", "")),
			Name:     l.str("POSTGRES_DB", "messora"),
			SSLMode:  l.str("POSTGRES_SSLMODE", "disable"),
			MaxConns: l.int32Range("DB_MAX_CONNS", 20, 1, 1000),
			MinConns: l.int32Range("DB_MIN_CONNS", 2, 0, 1000),
		},
		Redis: RedisConfig{
			URL:      Secret(l.str("REDIS_URL", "")),
			Addr:     l.str("REDIS_ADDR", "redis:6379"),
			Password: Secret(l.str("REDIS_PASSWORD", "")),
			DB:       l.int("REDIS_DB", 0),
		},
		BFFSharedSecret: Secret(l.str("BFF_SHARED_SECRET", "")),
		Centrifugo: CentrifugoConfig{
			APIURL:     l.str("CENTRIFUGO_API_URL", "http://centrifugo:8000/api"),
			APIKey:     Secret(l.str("CENTRIFUGO_API_KEY", "")),
			HMACSecret: Secret(l.str("CENTRIFUGO_HMAC_SECRET", "")),
		},
		Search: SearchConfig{
			URL:         l.str("MEILI_URL", ""),
			MasterKey:   Secret(l.str("MEILI_MASTER_KEY", "")),
			IndexPrefix: l.str("MEILI_INDEX_PREFIX", "messora_"),
		},
		WebhookRetentionDays:     int(l.int32Range("RETENTION_WEBHOOK_EVENTS_DAYS", 30, 8, 365)),
		AccountDeletionGraceDays: int(l.int32Range("ACCOUNT_DELETION_GRACE_DAYS", 30, 1, 90)),
		Worker: WorkerConfig{
			Concurrency:             l.int("WORKER_CONCURRENCY", 20),
			CampaignReservedPercent: l.int("CAMPAIGN_RESERVED_PERCENT", 20),
		},
		SMTP: SMTPConfig{
			Host:     l.str("SMTP_HOST", ""),
			Port:     l.int("SMTP_PORT", 0),
			Username: l.str("SMTP_USERNAME", ""),
			Password: Secret(l.str("SMTP_PASSWORD", "")),
			From:     l.str("SMTP_FROM", ""),
			TLS:      l.str("SMTP_TLS", "starttls"),
		},
		Meta: MetaConfig{
			GraphVersion:   l.str("META_GRAPH_API_VERSION", "v26.0"),
			GraphBaseURL:   l.str("META_GRAPH_BASE_URL", ""),
			DryRun:         l.bool("META_DRY_RUN", false),
			WebhookBaseURL: strings.TrimRight(l.str("HOOKS_PUBLIC_URL", ""), "/"),
		},
		Payments: PaymentsConfig{
			PaytrBaseURL:   strings.TrimRight(l.str("PAYTR_BASE_URL", ""), "/"),
			PaytrIFrameURL: strings.TrimRight(l.str("PAYTR_IFRAME_BASE_URL", ""), "/"),
			TCMBURL:        l.str("TCMB_RATES_URL", ""),
			ResendAPIURL:   strings.TrimRight(l.str("RESEND_API_URL", ""), "/"),
		},
		Google: GoogleConfig{
			ServiceAccount:    Secret(l.str("GOOGLE_SERVICE_ACCOUNT", "")),
			GA4PropertyID:     strings.TrimSpace(l.str("GOOGLE_GA4_PROPERTY_ID", "")),
			GA4MeasurementID:  strings.TrimSpace(l.str("GOOGLE_GA4_MEASUREMENT_ID", "")),
			GA4APISecret:      Secret(strings.TrimSpace(l.str("GOOGLE_GA4_API_SECRET", ""))),
			GTMAccountID:      strings.TrimSpace(l.str("GOOGLE_GTM_ACCOUNT_ID", "")),
			GTMContainerID:    strings.TrimSpace(l.str("GOOGLE_GTM_CONTAINER_ID", "")),
			SearchConsoleSite: strings.TrimSpace(l.str("GOOGLE_SEARCH_CONSOLE_SITE", "")),
			APIBaseURL:        strings.TrimRight(l.str("GOOGLE_API_BASE_URL", ""), "/"),
		},
		Turnstile: TurnstileConfig{
			Secret: Secret(l.str("TURNSTILE_SECRET", "")),
		},
		AIFakeProvider: l.bool("AI_FAKE_PROVIDER", false),
		PriceChecks:    l.bool("PRICE_CHECKS", l.str("APP_ENV", EnvProduction) == EnvProduction),
		webhookCIDRs:   l.str("WEBHOOK_ALLOWED_CIDRS", ""),
		Storage: StorageConfig{
			Driver:   strings.ToLower(l.str("STORAGE_DRIVER", StorageLocal)),
			LocalDir: l.str("STORAGE_LOCAL_DIR", l.str("MEDIA_DIR", "/var/lib/messora/media")),
			S3: S3Config{
				Region:          l.str("S3_REGION", l.str("AWS_REGION", "")),
				BucketPrivate:   l.str("S3_BUCKET_PRIVATE", ""),
				BucketPublic:    l.str("S3_BUCKET_PUBLIC", ""),
				Endpoint:        strings.TrimRight(l.str("S3_ENDPOINT", ""), "/"),
				ForcePathStyle:  l.bool("S3_FORCE_PATH_STYLE", false),
				AccessKeyID:     l.str("S3_ACCESS_KEY_ID", ""),
				SecretAccessKey: Secret(l.str("S3_SECRET_ACCESS_KEY", "")),
				SSE:             l.str("S3_SSE", "AES256"),
			},
			PublicAssetBaseURL: strings.TrimRight(l.str("PUBLIC_ASSET_BASE_URL", ""), "/"),
		},
		Workspace: map[string]string{},
	}
	for name, env := range WorkspaceEnv {
		if v := strings.TrimSpace(l.str(env, "")); v != "" {
			cfg.Workspace[name] = v
		}
	}
	if cfg.Meta.WebhookBaseURL == "" {
		cfg.Meta.WebhookBaseURL = defaultWebhookBase(cfg.PublicAppURL, cfg.TenantBaseDomain)
	}
	for _, k := range ObsoleteMetaEnv {
		// Only the environment: secrets.env files written by older
		// `messora init` runs still carry META_VERIFY_TOKEN.
		if strings.TrimSpace(getenv(k)) != "" {
			cfg.ObsoleteEnv = append(cfg.ObsoleteEnv, k)
		}
	}
	if cfg.Env == EnvTest {
		// Tests must never reach Meta, whatever the environment says.
		cfg.Meta.DryRun = true
	}

	queues, err := ParseQueues(l.str("WORKER_QUEUES", "critical=6,campaigns=3,default=3,ai=2,bulk=1"))
	if err != nil {
		l.errs = append(l.errs, fmt.Errorf("WORKER_QUEUES: %w", err))
	}
	cfg.Worker.Queues = queues
	cfg.Worker.InteractiveConcurrency = l.int("WORKER_INTERACTIVE_CONCURRENCY", cfg.Worker.Concurrency)

	if raw := l.str("APP_ENCRYPTION_KEY", ""); raw != "" {
		key, err := base64.StdEncoding.DecodeString(raw)
		switch {
		case err != nil:
			l.errs = append(l.errs, errors.New("APP_ENCRYPTION_KEY: must be standard base64"))
		case len(key) != 32:
			l.errs = append(l.errs, fmt.Errorf("APP_ENCRYPTION_KEY: must decode to 32 bytes, got %d", len(key)))
		default:
			cfg.EncryptionKey = key
		}
	}

	if raw := l.str("MEDIA_SIGNING_KEY", ""); raw != "" {
		cfg.Storage.SigningKey = []byte(raw)
	} else if cfg.EncryptionKey != nil {
		cfg.Storage.SigningKey = deriveKey(cfg.EncryptionKey, "messora media signing v1")
	}

	if len(l.errs) > 0 {
		return nil, errors.Join(l.errs...)
	}
	return cfg, nil
}

// ErasureKey hashes the phones and user ids of deleted people who must not
// come back with old data. It is derived from EncryptionKey: with another
// one, the people deleted in the last weeks are no longer recognised.
func (c *Config) ErasureKey() []byte {
	if c.EncryptionKey == nil {
		return nil
	}
	return deriveKey(c.EncryptionKey, "messora erased identities v1")
}

// deriveKey derives a purpose-bound 32-byte key from the master key
// (HKDF-SHA256), so one leaked derived key reveals nothing else.
func deriveKey(master []byte, info string) []byte {
	k, err := hkdf.Key(sha256.New, master, nil, info, 32)
	if err != nil {
		panic(err) // only for impossible lengths
	}
	return k
}

// validateStorage checks the object store settings.
func (c *Config) validateStorage() []error {
	var errs []error
	s := c.Storage
	if s.LocalDir == "" {
		errs = append(errs, errors.New("STORAGE_LOCAL_DIR is required (scratch space for every driver)"))
	}
	switch s.Driver {
	case StorageLocal:
		if len(s.SigningKey) < 32 {
			errs = append(errs, errors.New("MEDIA_SIGNING_KEY must be at least 32 characters (or set APP_ENCRYPTION_KEY to derive it)"))
		}
	case StorageS3:
		if s.S3.Region == "" {
			errs = append(errs, errors.New("S3_REGION is required with STORAGE_DRIVER=s3"))
		}
		if s.S3.BucketPrivate == "" || s.S3.BucketPublic == "" {
			errs = append(errs, errors.New("S3_BUCKET_PRIVATE and S3_BUCKET_PUBLIC are required with STORAGE_DRIVER=s3"))
		}
		if s.S3.BucketPrivate != "" && s.S3.BucketPrivate == s.S3.BucketPublic {
			errs = append(errs, errors.New("S3_BUCKET_PRIVATE and S3_BUCKET_PUBLIC must be different buckets"))
		}
		if (s.S3.AccessKeyID != "") != s.S3.SecretAccessKey.IsSet() {
			errs = append(errs, errors.New("S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be set together (or both left empty for the default credential chain)"))
		}
		if s.S3.Endpoint != "" {
			if u, err := url.Parse(s.S3.Endpoint); err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" {
				errs = append(errs, fmt.Errorf("S3_ENDPOINT must be an http(s) URL (got %q)", s.S3.Endpoint))
			}
		}
		switch strings.ToLower(s.S3.SSE) {
		case "aes256", "none":
		default:
			errs = append(errs, fmt.Errorf("S3_SSE must be AES256 or none (got %q)", s.S3.SSE))
		}
	default:
		errs = append(errs, fmt.Errorf("STORAGE_DRIVER must be local or s3 (got %q)", s.Driver))
	}
	if b := s.PublicAssetBaseURL; b != "" {
		u, err := url.Parse(b)
		switch {
		case err != nil || u.Host == "" || u.RawQuery != "" || u.Fragment != "":
			errs = append(errs, fmt.Errorf("PUBLIC_ASSET_BASE_URL must be an absolute URL such as https://cdn.example.com (got %q)", b))
		case u.Scheme != "https" && (u.Scheme != "http" || c.Env == EnvProduction):
			errs = append(errs, errors.New("PUBLIC_ASSET_BASE_URL must use https in production"))
		}
	}
	return errs
}

// Validate checks that everything the given role needs is present.
func (c *Config) Validate(role Role) error {
	var errs []error
	req := func(ok bool, name string) {
		if !ok {
			errs = append(errs, fmt.Errorf("%s is required", name))
		}
	}

	switch c.Env {
	case EnvDevelopment, EnvProduction, EnvTest:
	default:
		errs = append(errs, fmt.Errorf("APP_ENV must be one of development, production, test (got %q)", c.Env))
	}
	if c.AIFakeProvider && c.Env == EnvProduction {
		errs = append(errs, errors.New("AI_FAKE_PROVIDER is only allowed with APP_ENV=development or test"))
	}
	if cidrs, err := ParseWebhookCIDRs(c.webhookCIDRs); err != nil {
		errs = append(errs, err)
	} else if len(c.WebhookAllowedCIDRs) == 0 {
		c.WebhookAllowedCIDRs = cidrs
	}
	switch c.LogFormat {
	case "json", "text":
	default:
		errs = append(errs, fmt.Errorf("LOG_FORMAT must be json or text (got %q)", c.LogFormat))
	}

	if role == RoleMigrate {
		// Only migrations connect as the owner.
		req(c.Database.URL.IsSet() || c.Database.Password.IsSet(), "DATABASE_URL or POSTGRES_PASSWORD")
	}
	if role == RoleAPI || role == RoleWorker || role == RoleExtensions {
		// The services never connect as the owner.
		req(c.Database.App.IsSet(), "POSTGRES_APP_PASSWORD (or DATABASE_APP_URL)")
	}
	if role == RoleWorker {
		req(c.Database.System.IsSet(), "POSTGRES_SYSTEM_PASSWORD (or DATABASE_SYSTEM_URL)")
	}

	if role != RoleMigrate && role != RoleExtensions {
		req(c.Redis.URL.IsSet() || c.Redis.Addr != "", "REDIS_URL or REDIS_ADDR")
		req(len(c.EncryptionKey) == 32, "APP_ENCRYPTION_KEY")
		if c.Worker.Concurrency < 1 {
			errs = append(errs, errors.New("WORKER_CONCURRENCY must be >= 1"))
		}
		if c.Worker.InteractiveConcurrency < 1 {
			errs = append(errs, errors.New("WORKER_INTERACTIVE_CONCURRENCY must be >= 1"))
		}
		if p := c.Worker.CampaignReservedPercent; p < 5 || p > 90 {
			errs = append(errs, fmt.Errorf("CAMPAIGN_RESERVED_PERCENT must be between 5 and 90 (got %d)", p))
		}
	}
	if role == RoleExtensions && len(c.EncryptionKey) > 0 {
		// APP_ENCRYPTION_KEY turns the integrations on (docs/EXTENSIONS.md
		// §13): they need the queue too.
		req(len(c.EncryptionKey) == 32, "APP_ENCRYPTION_KEY (32 bytes)")
		req(c.Redis.URL.IsSet() || c.Redis.Addr != "", "REDIS_URL or REDIS_ADDR")
		if u, err := url.Parse(c.ExtensionsPublicURL); err != nil || u.Host == "" || (u.Scheme != "https" && (u.Scheme != "http" || u.Hostname() != "localhost")) {
			errs = append(errs, fmt.Errorf("EXTENSIONS_PUBLIC_URL must be an https URL (got %q)", c.ExtensionsPublicURL))
		}
	}
	if role == RoleAPI || role == RoleWorker {
		errs = append(errs, c.validateStorage()...)
	}
	if role == RoleAPI {
		req(c.BFFSharedSecret.IsSet(), "BFF_SHARED_SECRET")
		if c.BFFSharedSecret.IsSet() && len(c.BFFSharedSecret) < 32 {
			errs = append(errs, errors.New("BFF_SHARED_SECRET must be at least 32 characters"))
		}
		req(c.Centrifugo.APIKey.IsSet(), "CENTRIFUGO_API_KEY")
		req(c.Centrifugo.HMACSecret.IsSet(), "CENTRIFUGO_HMAC_SECRET")
	}
	if role == RoleWorker {
		req(c.Centrifugo.APIKey.IsSet(), "CENTRIFUGO_API_KEY")
	}
	if c.Search.URL != "" {
		if u, err := url.Parse(c.Search.URL); err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
			errs = append(errs, fmt.Errorf("MEILI_URL must be an http(s) URL (got %q)", c.Search.URL))
		}
		if role == RoleAPI || role == RoleWorker {
			req(len(c.Search.MasterKey) >= 16, "MEILI_MASTER_KEY (at least 16 characters, with MEILI_URL)")
		}
	}
	if v := c.Meta.GraphVersion; len(v) < 2 || v[0] != 'v' {
		errs = append(errs, fmt.Errorf("META_GRAPH_API_VERSION must look like v26.0 (got %q)", v))
	}
	if u, err := url.Parse(c.Meta.WebhookBaseURL); err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" {
		errs = append(errs, fmt.Errorf("HOOKS_PUBLIC_URL must be an http(s) URL (got %q)", c.Meta.WebhookBaseURL))
	}
	if c.ShutdownTimeout <= 0 {
		errs = append(errs, errors.New("SHUTDOWN_TIMEOUT must be positive"))
	}
	return errors.Join(errs...)
}

// defaultWebhookBase is https://hooks.<base domain> (with the scheme of
// the public URL), or <public URL>/webhooks without a base domain.
func defaultWebhookBase(publicURL, baseDomain string) string {
	if baseDomain == "" {
		return publicURL + "/webhooks"
	}
	scheme := "https"
	if u, err := url.Parse(publicURL); err == nil && u.Scheme == "http" {
		scheme = "http"
	}
	return scheme + "://hooks." + baseDomain
}

// ParseQueues parses "name=priority,name=priority".
func ParseQueues(s string) (map[string]int, error) {
	out := map[string]int{}
	for part := range strings.SplitSeq(s, ",") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		name, prio, ok := strings.Cut(part, "=")
		if !ok {
			return nil, fmt.Errorf("%q: expected name=priority", part)
		}
		p, err := strconv.Atoi(strings.TrimSpace(prio))
		if err != nil || p < 1 {
			return nil, fmt.Errorf("%q: priority must be a positive integer", part)
		}
		out[strings.TrimSpace(name)] = p
	}
	if len(out) == 0 {
		return nil, errors.New("at least one queue is required")
	}
	return out, nil
}

type loader struct {
	getenv func(string) string
	file   map[string]string
	errs   []error
}

func (l *loader) str(key, def string) string {
	if v := strings.TrimSpace(l.getenv(key)); v != "" {
		return v
	}
	if v := strings.TrimSpace(l.file[key]); v != "" {
		return v
	}
	return def
}

func (l *loader) int(key string, def int) int {
	raw := l.str(key, "")
	if raw == "" {
		return def
	}
	v, err := strconv.Atoi(raw)
	if err != nil {
		l.errs = append(l.errs, fmt.Errorf("%s: must be an integer", key))
		return def
	}
	return v
}

// int32Range reads an integer that must lie within [lo, hi].
func (l *loader) int32Range(key string, def, lo, hi int32) int32 {
	v := l.int(key, int(def))
	if v < math.MinInt32 || v > math.MaxInt32 || v < int(lo) || v > int(hi) {
		l.errs = append(l.errs, fmt.Errorf("%s: must be between %d and %d", key, lo, hi))
		return def
	}
	return int32(v) //nolint:gosec // bounds checked above
}

func (l *loader) duration(key string, def time.Duration) time.Duration {
	raw := l.str(key, "")
	if raw == "" {
		return def
	}
	v, err := time.ParseDuration(raw)
	if err != nil {
		l.errs = append(l.errs, fmt.Errorf("%s: must be a Go duration such as 30s", key))
		return def
	}
	return v
}

func (l *loader) bool(key string, def bool) bool {
	raw := l.str(key, "")
	if raw == "" {
		return def
	}
	v, err := strconv.ParseBool(raw)
	if err != nil {
		l.errs = append(l.errs, fmt.Errorf("%s: must be true or false", key))
		return def
	}
	return v
}
