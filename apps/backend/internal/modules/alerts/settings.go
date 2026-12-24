package alerts

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/mail"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// SettingsKey is the platform_settings row of the alert settings.
const SettingsKey = "alerts"

// Kind is an alert event: what raised the alert. Every kind has a rule
// (enabled, severity) in Settings.
type Kind string

// The alert events (api.AlertEventKind).
const (
	ComponentDown         Kind = "component_down"
	ComponentDegraded     Kind = "component_degraded"
	ComponentRecovered    Kind = "component_recovered"
	CertificateExpiring   Kind = "certificate_expiring"
	BackupStale           Kind = "backup_stale"
	DiskLow               Kind = "disk_low"
	QueueBacklog          Kind = "queue_backlog"
	FailedJobsSpike       Kind = "failed_jobs_spike"
	PaymentCallbackFailed Kind = "payment_callback_failed"
	ErrorNew              Kind = "error_new"
	// SupportSLADue: a support ticket of a category with a legal deadline
	// (KVKK requests) is close to its resolution target.
	SupportSLADue Kind = "support_sla_due"
	// PriceCheck: Meta or an AI provider changed its published prices, or
	// their page cannot be read (pricewatch).
	PriceCheck Kind = "price_check"
	// Test is the alerts page's test alert (no rule; always sent).
	Test Kind = "test"
)

// Kinds lists the events with a rule, in display order.
var Kinds = []Kind{ComponentDown, ComponentDegraded, ComponentRecovered, CertificateExpiring, BackupStale, DiskLow,
	QueueBacklog, FailedJobsSpike, PaymentCallbackFailed, ErrorNew, SupportSLADue, PriceCheck}

// Severity decides what the quiet hours hold back: only critical alerts
// are sent during them.
type Severity string

// Severities.
const (
	Critical Severity = "critical"
	Warning  Severity = "warning"
	Info     Severity = "info"
)

// Rule says whether an event alerts and how severe it is.
type Rule struct {
	Enabled  bool     `json:"enabled"`
	Severity Severity `json:"severity"`
}

// defaultRules: every event alerts; outages and stale backups are
// critical, recoveries informational.
var defaultRules = map[Kind]Rule{
	ComponentDown:         {true, Critical},
	ComponentDegraded:     {true, Warning},
	ComponentRecovered:    {true, Info},
	CertificateExpiring:   {true, Warning},
	BackupStale:           {true, Critical},
	DiskLow:               {true, Warning},
	QueueBacklog:          {true, Warning},
	FailedJobsSpike:       {true, Warning},
	PaymentCallbackFailed: {true, Critical},
	ErrorNew:              {true, Warning},
	SupportSLADue:         {true, Warning},
	PriceCheck:            {true, Warning},
}

// QuietHours hold back non-critical alerts between Start and End (HH:MM,
// in Timezone; may wrap midnight).
type QuietHours struct {
	Enabled  bool   `json:"enabled"`
	Start    string `json:"start"`
	End      string `json:"end"`
	Timezone string `json:"timezone"`
}

// Monitor configures the uptime monitor (internal/modules/status): what it
// checks from the outside and its thresholds. Empty URLs use the
// installation's own addresses.
type Monitor struct {
	AppURL            string   `json:"app_url,omitempty"`
	AdminURL          string   `json:"admin_url,omitempty"`
	APIURL            string   `json:"api_url,omitempty"`
	HooksURL          string   `json:"hooks_url,omitempty"`
	WebsiteURL        string   `json:"website_url,omitempty"`
	CertHosts         []string `json:"cert_hosts,omitempty"`
	FailureThreshold  int      `json:"failure_threshold,omitempty"`
	RecoveryThreshold int      `json:"recovery_threshold,omitempty"`
	QueueBacklog      int      `json:"queue_backlog,omitempty"`
	FailedJobsSpike   int      `json:"failed_jobs_spike,omitempty"`
	CertWarnDays      int      `json:"cert_warn_days,omitempty"`
	BackupStaleHours  int      `json:"backup_stale_hours,omitempty"`
	DiskFreePercent   int      `json:"disk_free_percent,omitempty"`
}

// Monitor defaults.
const (
	DefaultFailureThreshold  = 2
	DefaultRecoveryThreshold = 2
	DefaultQueueBacklog      = 1000
	DefaultFailedJobsSpike   = 20
	DefaultCertWarnDays      = 14
	DefaultBackupStaleHours  = 26
	DefaultDiskFreePercent   = 10
	DefaultCooldownMinutes   = 30
)

// WithDefaults fills unset thresholds.
func (m Monitor) WithDefaults() Monitor {
	def := func(v *int, d int) {
		if *v <= 0 {
			*v = d
		}
	}
	def(&m.FailureThreshold, DefaultFailureThreshold)
	def(&m.RecoveryThreshold, DefaultRecoveryThreshold)
	def(&m.QueueBacklog, DefaultQueueBacklog)
	def(&m.FailedJobsSpike, DefaultFailedJobsSpike)
	def(&m.CertWarnDays, DefaultCertWarnDays)
	def(&m.BackupStaleHours, DefaultBackupStaleHours)
	def(&m.DiskFreePercent, DefaultDiskFreePercent)
	return m
}

// Settings are the alert recipients and rules, the quiet hours, the
// cooldown and the monitor's targets (platform_settings.alerts, the admin
// panel's alerts page).
type Settings struct {
	Recipients      []string      `json:"recipients"`
	CooldownMinutes int           `json:"cooldown_minutes"`
	QuietHours      QuietHours    `json:"quiet_hours"`
	Rules           map[Kind]Rule `json:"rules"`
	Monitor         Monitor       `json:"monitor"`
}

// DefaultSettings has no recipients (nothing is sent until an admin adds
// one), every rule on, a 30-minute cooldown and quiet hours off.
func DefaultSettings() Settings {
	s := Settings{Recipients: []string{}, CooldownMinutes: DefaultCooldownMinutes,
		QuietHours: QuietHours{Start: "23:00", End: "08:00", Timezone: "Europe/Istanbul"}, Rules: map[Kind]Rule{}}
	for k, r := range defaultRules {
		s.Rules[k] = r
	}
	s.Monitor = s.Monitor.WithDefaults()
	return s
}

// withDefaults completes stored settings (rules added later default on).
func (s Settings) withDefaults() Settings {
	d := DefaultSettings()
	if s.Recipients == nil {
		s.Recipients = []string{}
	}
	if s.CooldownMinutes <= 0 {
		s.CooldownMinutes = d.CooldownMinutes
	}
	if s.QuietHours.Start == "" {
		s.QuietHours = d.QuietHours
	}
	if s.Rules == nil {
		s.Rules = map[Kind]Rule{}
	}
	for k, r := range d.Rules {
		if _, ok := s.Rules[k]; !ok {
			s.Rules[k] = r
		}
	}
	s.Monitor = s.Monitor.WithDefaults()
	return s
}

// Rule returns kind's rule (a test alert has none and is always on).
func (s Settings) Rule(kind Kind) Rule {
	if kind == Test {
		return Rule{Enabled: true, Severity: Info}
	}
	if r, ok := s.Rules[kind]; ok {
		return r
	}
	if r, ok := defaultRules[kind]; ok {
		return r
	}
	// An event raised before it has a rule: on.
	return Rule{Enabled: true, Severity: Warning}
}

var hhmm = regexp.MustCompile(`^([01][0-9]|2[0-3]):[0-5][0-9]$`)

// InQuietHours reports whether t falls inside the quiet hours.
func (q QuietHours) InQuietHours(t time.Time) bool {
	if !q.Enabled || !hhmm.MatchString(q.Start) || !hhmm.MatchString(q.End) || q.Start == q.End {
		return false
	}
	loc, err := time.LoadLocation(q.Timezone)
	if err != nil {
		loc = time.UTC
	}
	now := t.In(loc).Format("15:04")
	if q.Start < q.End {
		return now >= q.Start && now < q.End
	}
	return now >= q.Start || now < q.End // wraps midnight
}

// Validate checks settings an admin submits.
func (s Settings) Validate() error {
	seen := map[string]bool{}
	for i, r := range s.Recipients {
		a, err := mail.ParseAddress(r)
		if err != nil || a.Address != strings.TrimSpace(r) {
			return apperr.Validation(fmt.Sprintf("recipients.%d", i), "Not a valid e-mail address")
		}
		if seen[strings.ToLower(r)] {
			return apperr.Validation(fmt.Sprintf("recipients.%d", i), "Listed twice")
		}
		seen[strings.ToLower(r)] = true
	}
	if s.CooldownMinutes < 1 || s.CooldownMinutes > 1440 {
		return apperr.Validation("cooldown_minutes", "Between 1 and 1440 minutes")
	}
	if !hhmm.MatchString(s.QuietHours.Start) {
		return apperr.Validation("quiet_hours.start", "Use HH:MM")
	}
	if !hhmm.MatchString(s.QuietHours.End) {
		return apperr.Validation("quiet_hours.end", "Use HH:MM")
	}
	if _, err := time.LoadLocation(s.QuietHours.Timezone); err != nil || s.QuietHours.Timezone == "" {
		return apperr.Validation("quiet_hours.timezone", "Unknown time zone")
	}
	for k, r := range s.Rules {
		if !slices.Contains(Kinds, k) {
			return apperr.Validation("rules", "Unknown event "+string(k))
		}
		if r.Severity != Critical && r.Severity != Warning && r.Severity != Info {
			return apperr.Validation("rules", "Unknown severity for "+string(k))
		}
	}
	m := s.Monitor
	for field, u := range map[string]string{"monitor.app_url": m.AppURL, "monitor.admin_url": m.AdminURL, "monitor.api_url": m.APIURL,
		"monitor.hooks_url": m.HooksURL, "monitor.website_url": m.WebsiteURL} {
		if u == "" {
			continue
		}
		p, err := url.Parse(u)
		if err != nil || (p.Scheme != "https" && p.Scheme != "http") || p.Host == "" || p.User != nil {
			return apperr.Validation(field, "Use an http(s) address")
		}
	}
	for i, h := range m.CertHosts {
		if h != tenant.NormalizeHost(h) || strings.ContainsAny(h, "/:@ ") || !strings.Contains(h, ".") {
			return apperr.Validation(fmt.Sprintf("monitor.cert_hosts.%d", i), "Use a host name such as app.example.com")
		}
	}
	return nil
}

// Row reads one row (a pool or a transaction).
type Row interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// Load reads the settings (defaults when none are stored). ctx may be any
// platform or system context: platform_settings belongs to no tenant.
func Load(ctx context.Context, q Row) (Settings, error) {
	var raw []byte
	err := q.QueryRow(tenant.System(ctx), `SELECT value FROM platform_settings WHERE key = $1`, SettingsKey).Scan(&raw)
	if errors.Is(err, pgx.ErrNoRows) {
		return DefaultSettings(), nil
	}
	if err != nil {
		return Settings{}, err
	}
	var s Settings
	if err := json.Unmarshal(raw, &s); err != nil {
		return DefaultSettings(), nil //nolint:nilerr // a broken row falls back to the defaults
	}
	return s.withDefaults(), nil
}
