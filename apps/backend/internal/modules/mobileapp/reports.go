package mobileapp

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Kinds of reports.
const (
	KindJSError     = "js_error"
	KindJSFatal     = "js_fatal"
	KindNativeCrash = "native_crash"
	KindANR         = "anr"
)

// Kinds lists every kind.
var Kinds = []string{KindJSError, KindJSFatal, KindNativeCrash, KindANR}

// Limits of one report and of a batch (docs/MOBILE-101.md).
const (
	MaxBatch           = 20
	MaxBodyBytes       = 256 << 10
	maxName            = 200
	maxMessage         = 1000
	maxStack           = 32000
	maxScreen          = 200
	MaxBreadcrumbs     = 30
	maxBreadcrumb      = 100
	maxShortField      = 40
	maxDeviceModel     = 100
	maxUpdateID        = 64
	maxRuntimeVersion  = 64
	minInstallID       = 16
	maxInstallID       = 128
	maxReportAge       = 30 * 24 * time.Hour
	installPerHour     = 120
	installBurst       = 30
	reportsPerAddrPerM = 30
)

// ReportsPerMinute bounds one client address's requests.
const ReportsPerMinute = reportsPerAddrPerM

// Report is one crash or error the app sent.
type Report struct {
	Platform, AppVersion, BuildNumber, UpdateID, RuntimeVersion string
	OSVersion, DeviceModel, Locale                              string
	Kind, Name, Message, Stack, Screen                          string
	Breadcrumbs                                                 []string
	OccurredAt                                                  time.Time
	InstallID                                                   string
	SignedIn                                                    bool
}

func clip(s string, n int) string {
	s = strings.ToValidUTF8(s, "")
	if len(s) <= n {
		return s
	}
	s = s[:n]
	for !utf8.ValidString(s) {
		s = s[:len(s)-1]
	}
	return s
}

var (
	reShort    = regexp.MustCompile(`^[0-9A-Za-z._+(), -]*$`)
	reLocale   = regexp.MustCompile(`^[A-Za-z]{2,3}(?:[-_][0-9A-Za-z]{2,8})*$`)
	reRouteID  = regexp.MustCompile(`(?i)/(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{16,}|\+?\d{3,})(/|$|\?)`)
	reRouteQry = regexp.MustCompile(`\?.*$`)
)

// short keeps a version, model or similar value when it looks like one.
func short(s string, n int) string {
	s = strings.TrimSpace(clip(s, n))
	if !reShort.MatchString(s) {
		return ""
	}
	return s
}

// route cleans a screen or breadcrumb: no query, identifiers as :id, then
// the personal data rules.
func route(s string, n int) string {
	s = strings.TrimSpace(clip(s, 4*n))
	s = reRouteQry.ReplaceAllString(s, "")
	for reRouteID.MatchString(s) {
		s = reRouteID.ReplaceAllString(s, "/:id$1")
	}
	return clip(scrub(s), n)
}

// clean validates and scrubs r; ok is false for a report that cannot be
// stored (unknown platform or kind, no version, name or installation).
func clean(r Report, now time.Time) (Report, bool) {
	r.Platform = strings.ToLower(strings.TrimSpace(r.Platform))
	r.Kind = strings.TrimSpace(r.Kind)
	if r.Platform != PlatformIOS && r.Platform != PlatformAndroid || !slices.Contains(Kinds, r.Kind) {
		return Report{}, false
	}
	r.AppVersion = short(r.AppVersion, maxShortField)
	r.InstallID = strings.TrimSpace(r.InstallID)
	if r.AppVersion == "" || len(r.InstallID) < minInstallID || len(r.InstallID) > maxInstallID {
		return Report{}, false
	}
	r.BuildNumber = short(r.BuildNumber, maxShortField)
	r.UpdateID = short(r.UpdateID, maxUpdateID)
	r.RuntimeVersion = short(r.RuntimeVersion, maxRuntimeVersion)
	r.OSVersion = short(r.OSVersion, maxShortField)
	r.DeviceModel = short(r.DeviceModel, maxDeviceModel)
	if r.Locale = strings.TrimSpace(r.Locale); !reLocale.MatchString(r.Locale) || len(r.Locale) > 20 {
		r.Locale = ""
	}
	r.Name = clip(strings.TrimSpace(scrub(clip(r.Name, 4*maxName))), maxName)
	if r.Name == "" {
		r.Name = "Error"
	}
	r.Message = clip(strings.TrimSpace(scrub(clip(r.Message, 4*maxMessage))), maxMessage)
	r.Stack = cleanStack(clip(r.Stack, 2*maxStack))
	r.Screen = route(r.Screen, maxScreen)
	crumbs := make([]string, 0, min(len(r.Breadcrumbs), MaxBreadcrumbs))
	start := max(len(r.Breadcrumbs)-MaxBreadcrumbs, 0) // the last ones
	for _, b := range r.Breadcrumbs[start:] {
		if b = route(b, maxBreadcrumb); b != "" {
			crumbs = append(crumbs, b)
		}
	}
	r.Breadcrumbs = crumbs
	switch {
	case r.OccurredAt.IsZero(), r.OccurredAt.After(now):
		r.OccurredAt = now
	case r.OccurredAt.Before(now.Add(-maxReportAge)):
		r.OccurredAt = now.Add(-maxReportAge)
	}
	return r, true
}

// cleanStack scrubs and shortens a stack. iOS's call stack tree keeps its
// binaries, their UUIDs and offsets and nothing else, and stays valid JSON.
func cleanStack(s string) string {
	if c, ok := parseCallStacks(s); ok {
		return c.encode(maxStack)
	}
	return clip(scrub(s), maxStack)
}

// installHash identifies an installation without storing its ID.
func installHash(id string) string {
	h := sha256.Sum256([]byte("messora-mobile-install\x00" + id))
	return hex.EncodeToString(h[:16])
}

// Ingest validates a batch, applies the per-installation limit and queues
// the reports. It returns how many were accepted.
func (s *Service) Ingest(ctx context.Context, in []Report) int {
	now := s.now().UTC()
	out := make([]Report, 0, len(in))
	for _, r := range in[:min(len(in), MaxBatch)] {
		c, ok := clean(r, now)
		if !ok {
			continue
		}
		if s.o.Limiter != nil {
			res, err := s.o.Limiter.Allow(ctx, tenant.GlobalRedisKey("rl:mobile-errors:"+installHash(c.InstallID)),
				ratelimit.Limit{Rate: installPerHour, Period: time.Hour, Burst: installBurst})
			if err == nil && !res.Allowed {
				continue
			}
		}
		out = append(out, c)
	}
	if len(out) == 0 {
		return 0
	}
	if s.sync {
		for _, r := range out {
			if _, err := s.Store(ctx, r); err != nil {
				s.log.WarnContext(ctx, "store mobile error report", "err", err)
			}
		}
		return len(out)
	}
	s.once.Do(func() { go s.loop() })
	select {
	case s.queue <- out:
	default: // a storm of crashes: drop rather than slow the API down
		return 0
	}
	return len(out)
}

func (s *Service) loop() {
	for batch := range s.queue {
		for _, r := range batch {
			ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
			if _, err := s.Store(ctx, r); err != nil {
				s.log.Warn("store mobile error report", "err", err)
			}
			cancel()
		}
	}
}

// systemCtx is a context without a tenant for the platform tables.
func systemCtx(ctx context.Context) context.Context { return tenant.System(context.WithoutCancel(ctx)) }

// Stored is what Store did with a report.
type Stored struct {
	IssueID      uuid.UUID
	New          bool // the first report of its issue
	Regressed    bool // a resolved issue came back in a newer version
	Symbolicated bool
}

// Store symbolicates a cleaned report, groups it into its issue and keeps
// it.
func (s *Service) Store(ctx context.Context, r Report) (Stored, error) {
	ctx = systemCtx(ctx)
	var out Stored
	stack, raw := r.Stack, ""
	if m := s.sourceMapFor(ctx, r); m != nil {
		if sym, ok, err := Symbolicate(r.Stack, m); err != nil {
			s.log.WarnContext(ctx, "symbolicate mobile error", "err", err)
		} else if ok {
			stack, raw, out.Symbolicated = clip(sym, maxStack), r.Stack, true
		}
	}
	fp := Fingerprint(r.Kind, r.Name, r.Message, stack)
	culprit := clip(Culprit(r.Kind, r.Message, stack), 300)
	if c, ok := parseCallStacks(stack); ok {
		stack, raw = c.text(maxStack), r.Stack
	}
	now := s.now().UTC()
	hash := installHash(r.InstallID)
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		var (
			id                  uuid.UUID
			status, lastVersion string
			resolvedIn          *string
			platforms           []string
			inserted            bool
		)
		err := tx.QueryRow(ctx, `INSERT INTO mobile_error_issues AS i (fingerprint, kind, name, message, culprit, platforms,
			  first_version, last_version, first_seen, last_seen)
			VALUES ($1, $2, $3, $4, $5, ARRAY[$6::text], $7, $7, $8, $8)
			ON CONFLICT (fingerprint) DO UPDATE SET fingerprint = EXCLUDED.fingerprint
			RETURNING id, status, resolved_in_version, last_version, platforms, (xmax = 0)`,
			fp, r.Kind, r.Name, r.Message, culprit, r.Platform, r.AppVersion, now).
			Scan(&id, &status, &resolvedIn, &lastVersion, &platforms, &inserted)
		if err != nil {
			return err
		}
		out.IssueID, out.New = id, inserted
		if !inserted {
			if status == "resolved" && (resolvedIn == nil || Below(*resolvedIn, r.AppVersion)) {
				status, out.Regressed = "open", true
			}
			if Below(lastVersion, r.AppVersion) || lastVersion == "" {
				lastVersion = r.AppVersion
			}
			if !slices.Contains(platforms, r.Platform) {
				platforms = append(platforms, r.Platform)
			}
			if _, err := tx.Exec(ctx, `UPDATE mobile_error_issues SET count = count + 1, last_seen = greatest(last_seen, $2),
				message = $3, culprit = $4, platforms = $5, last_version = $6, status = $7,
				resolved_in_version = CASE WHEN $8 THEN NULL ELSE resolved_in_version END,
				resolved_at = CASE WHEN $8 THEN NULL ELSE resolved_at END
				WHERE id = $1`, id, now, r.Message, culprit, platforms, lastVersion, status, out.Regressed); err != nil {
				return err
			}
		}
		var newInstall bool
		if err := tx.QueryRow(ctx, `WITH ins AS (INSERT INTO mobile_error_issue_installs (issue_id, install_hash) VALUES ($1, $2)
			ON CONFLICT DO NOTHING RETURNING 1) SELECT EXISTS (SELECT 1 FROM ins)`, id, hash).Scan(&newInstall); err != nil {
			return err
		}
		if newInstall {
			if _, err := tx.Exec(ctx, `UPDATE mobile_error_issues SET installs = installs + 1 WHERE id = $1`, id); err != nil {
				return err
			}
		}
		if _, err := tx.Exec(ctx, `INSERT INTO mobile_error_issue_versions AS v (issue_id, platform, app_version, last_seen)
			VALUES ($1, $2, $3, $4)
			ON CONFLICT (issue_id, platform, app_version) DO UPDATE SET count = v.count + 1, last_seen = greatest(v.last_seen, EXCLUDED.last_seen)`,
			id, r.Platform, r.AppVersion, now); err != nil {
			return err
		}
		var updateID *string
		if r.UpdateID != "" {
			updateID = &r.UpdateID
		}
		_, err = tx.Exec(ctx, `INSERT INTO mobile_error_events (issue_id, received_at, occurred_at, platform, app_version, build_number,
			  update_id, runtime_version, os_version, device_model, locale, kind, name, message, stack, raw_stack, symbolicated, screen,
			  breadcrumbs, install_hash, signed_in)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)`,
			id, now, r.OccurredAt, r.Platform, r.AppVersion, r.BuildNumber, updateID, r.RuntimeVersion, r.OSVersion, r.DeviceModel,
			r.Locale, r.Kind, r.Name, r.Message, stack, clip(raw, maxStack), out.Symbolicated, r.Screen, r.Breadcrumbs, hash, r.SignedIn)
		return err
	})
	if err != nil {
		return Stored{}, err
	}
	if (out.New || out.Regressed) && s.o.Alerts != nil {
		s.raise(ctx, out, r, culprit)
	}
	return out, nil
}

// raise tells the platform admins about a new or regressed issue (the
// error_new rule of Monitoring → Alerts).
func (s *Service) raise(ctx context.Context, st Stored, r Report, culprit string) {
	title := clip(r.Name+": "+r.Message, 120)
	titleTR := title
	if Reason(r.Kind, r.Message) == ReasonBackgroundExit {
		title, titleTR = "Could not close in the background (ended by iOS)", "Arka planda kapanamadı (sistem sonlandırdı)"
	}
	en, tr := "New mobile app error", "Yeni mobil uygulama hatası"
	if st.Regressed {
		en, tr = "Mobile app error is back", "Mobil uygulama hatası yeniden görüldü"
	}
	_, err := s.o.Alerts.Raise(ctx, alerts.Alert{Kind: alerts.ErrorNew, Key: "mobile-error:" + st.IssueID.String(),
		Title: en + ": " + title, TitleTR: tr + ": " + titleTR, PanelPath: "/mobile/errors/" + st.IssueID.String(),
		Fields: []alerts.Field{{Label: "Platform", LabelTR: "Platform", Value: r.Platform},
			{Label: "Kind", LabelTR: "Tür", Value: r.Kind},
			{Label: "Version", LabelTR: "Sürüm", Value: r.AppVersion, Mono: true},
			{Label: "Where", LabelTR: "Yer", Value: culprit, Mono: true}}})
	if err != nil {
		s.log.WarnContext(ctx, "raise mobile error alert", "err", err)
	}
}

// ErrIssueNotFound is an unknown issue.
var ErrIssueNotFound = errors.New("mobileapp: issue not found")
