package mobileapp

import (
	"context"
	"encoding/json"
	"errors"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Platforms of the app.
const (
	PlatformIOS     = "ios"
	PlatformAndroid = "android"
)

// SettingVersions is the platform_settings key of the version settings.
const SettingVersions = "mobile_app_versions"

// Default store addresses.
const (
	DefaultAppStoreURL  = "https://apps.apple.com/app/id6842808570"
	DefaultPlayStoreURL = "https://play.google.com/store/apps/details?id=tech.messora.app"
)

// PlatformVersions are one platform's version rules.
type PlatformVersions struct {
	// Latest is the newest version in the store ("" = not announced).
	Latest string `json:"latest_version"`
	// Minimum is the oldest version that may still be used ("" = any).
	Minimum   string `json:"minimum_version"`
	StoreURL  string `json:"store_url"`
	MessageTR string `json:"message_tr"`
	MessageEN string `json:"message_en"`
}

// Versions are the settings of both platforms.
type Versions struct {
	IOS       PlatformVersions `json:"ios"`
	Android   PlatformVersions `json:"android"`
	UpdatedAt *time.Time       `json:"updated_at,omitempty"`
}

// DefaultVersions require nothing and point at the stores.
func DefaultVersions() Versions {
	return Versions{IOS: PlatformVersions{StoreURL: DefaultAppStoreURL}, Android: PlatformVersions{StoreURL: DefaultPlayStoreURL}}
}

// Of returns the platform's rules.
func (v Versions) Of(platform string) PlatformVersions {
	if platform == PlatformAndroid {
		return v.Android
	}
	return v.IOS
}

// maxMessage bounds the optional update message.
const maxUpdateMessage = 300

// normalize trims the values and fills empty store addresses.
func (p PlatformVersions) normalize(defaultStore string) PlatformVersions {
	p.Latest, p.Minimum = strings.TrimSpace(p.Latest), strings.TrimSpace(p.Minimum)
	p.StoreURL = strings.TrimSpace(p.StoreURL)
	p.MessageTR, p.MessageEN = strings.TrimSpace(p.MessageTR), strings.TrimSpace(p.MessageEN)
	if p.StoreURL == "" {
		p.StoreURL = defaultStore
	}
	for _, v := range []*string{&p.Latest, &p.Minimum} {
		if pv, ok := ParseVersion(*v); ok && *v != "" {
			*v = pv.String()
		}
	}
	return p
}

// validate checks one platform's rules; field names are prefixed with the
// platform ("ios.minimum_version").
func (p PlatformVersions) validate(platform string) error {
	var errs []error
	for field, v := range map[string]string{"latest_version": p.Latest, "minimum_version": p.Minimum} {
		if v == "" {
			continue
		}
		if _, ok := ParseVersion(v); !ok || len(v) > 40 {
			errs = append(errs, apperr.Validation(platform+"."+field, "Use a version such as 1.0.1."))
		}
	}
	if u, err := url.Parse(p.StoreURL); err != nil || u.Scheme != "https" || u.Host == "" || len(p.StoreURL) > 500 {
		errs = append(errs, apperr.Validation(platform+".store_url", "Use an https:// address."))
	}
	for field, v := range map[string]string{"message_tr": p.MessageTR, "message_en": p.MessageEN} {
		if utf8.RuneCountInString(v) > maxUpdateMessage {
			errs = append(errs, apperr.Validation(platform+"."+field, "Use at most 300 characters."))
		}
	}
	if len(errs) > 0 {
		return errs[0]
	}
	return nil
}

// decodeVersions reads the stored row over the defaults.
func decodeVersions(raw []byte) Versions {
	v := DefaultVersions()
	if len(raw) == 0 {
		return v
	}
	var stored Versions
	if json.Unmarshal(raw, &stored) != nil {
		return v
	}
	stored.IOS = stored.IOS.normalize(DefaultAppStoreURL)
	stored.Android = stored.Android.normalize(DefaultPlayStoreURL)
	if stored.IOS.validate(PlatformIOS) != nil {
		stored.IOS = v.IOS
	}
	if stored.Android.validate(PlatformAndroid) != nil {
		stored.Android = v.Android
	}
	return stored
}

// versionsTTL is how long a read is reused (the public endpoint is hot).
const versionsTTL = 30 * time.Second

// Versions returns the settings, cached for half a minute (invalidated at
// once on the replica that saved them).
func (s *Service) Versions(ctx context.Context) (Versions, error) {
	now := s.now()
	s.mu.Lock()
	if now.Before(s.versionsUntil) {
		v := s.versions
		s.mu.Unlock()
		return v, nil
	}
	s.mu.Unlock()
	var raw []byte
	err := s.pool.QueryRow(tenant.System(ctx), `SELECT value FROM platform_settings WHERE key = $1`, SettingVersions).Scan(&raw)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return Versions{}, err
	}
	v := decodeVersions(raw)
	s.mu.Lock()
	s.versions, s.versionsUntil = v, now.Add(versionsTTL)
	s.mu.Unlock()
	return v, nil
}

// UpdateVersions validates and stores the settings, auditing every changed
// value (old → new).
func (s *Service) UpdateVersions(ctx context.Context, in Versions) (Versions, error) {
	in.IOS = in.IOS.normalize(DefaultAppStoreURL)
	in.Android = in.Android.normalize(DefaultPlayStoreURL)
	if err := in.IOS.validate(PlatformIOS); err != nil {
		return Versions{}, err
	}
	if err := in.Android.validate(PlatformAndroid); err != nil {
		return Versions{}, err
	}
	pctx := tenant.Platform(ctx)
	var out Versions
	err := database.InTx(pctx, s.pool, func(tx pgx.Tx) error {
		var raw []byte
		err := tx.QueryRow(pctx, `SELECT value FROM platform_settings WHERE key = $1 FOR UPDATE`, SettingVersions).Scan(&raw)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		old := decodeVersions(raw)
		now := s.now().UTC()
		in.UpdatedAt = &now
		b, err := json.Marshal(in)
		if err != nil {
			return err
		}
		if err := db.New(tx).UpsertPlatformSetting(pctx, db.UpsertPlatformSettingParams{Key: SettingVersions, Value: b}); err != nil {
			return err
		}
		changes := versionChanges(old, in)
		out = in
		if len(changes) == 0 {
			return nil
		}
		return audit.Record(pctx, db.New(tx), audit.Entry{Action: "platform.mobile_versions_update", EntityType: "platform_settings",
			Changes: changes})
	})
	if err != nil {
		return Versions{}, err
	}
	s.mu.Lock()
	s.versionsUntil = time.Time{}
	s.mu.Unlock()
	return out, nil
}

// versionChanges lists the changed fields as field → [old, new].
func versionChanges(old, cur Versions) map[string]any {
	out := map[string]any{}
	for _, p := range []struct {
		name     string
		old, cur PlatformVersions
	}{{PlatformIOS, old.IOS, cur.IOS}, {PlatformAndroid, old.Android, cur.Android}} {
		for _, f := range []struct{ field, o, n string }{
			{"latest_version", p.old.Latest, p.cur.Latest},
			{"minimum_version", p.old.Minimum, p.cur.Minimum},
			{"store_url", p.old.StoreURL, p.cur.StoreURL},
			{"message_tr", p.old.MessageTR, p.cur.MessageTR},
			{"message_en", p.old.MessageEN, p.cur.MessageEN},
		} {
			if f.o != f.n {
				out[p.name+"."+f.field] = []string{f.o, f.n}
			}
		}
	}
	return out
}

// VersionCount is how many active devices run one app version.
type VersionCount struct {
	Version string
	Devices int64
}

// Impact is what a minimum version would mean for a platform's active
// devices (signed in, seen in the last ActiveDays days).
type Impact struct {
	Platform string
	Minimum  string
	// Below run an older version than Minimum; Unknown report no version
	// (or one that does not parse); Total is every active device.
	Below, Unknown, Total int64
	Versions              []VersionCount
}

// ActiveDays is the window of an active device.
const ActiveDays = 30

// VersionImpact counts the platform's active devices by app version and
// how many are below minimum (any workspace; read by the platform role).
func (s *Service) VersionImpact(ctx context.Context, platform, minimum string) (Impact, error) {
	if platform != PlatformIOS && platform != PlatformAndroid {
		return Impact{}, apperr.Validation("platform", "Use ios or android.")
	}
	minimum = strings.TrimSpace(minimum)
	if minimum != "" {
		v, ok := ParseVersion(minimum)
		if !ok {
			return Impact{}, apperr.Validation("minimum_version", "Use a version such as 1.0.1.")
		}
		minimum = v.String()
	}
	pctx := tenant.Platform(ctx)
	rows, err := s.pool.Query(pctx, `SELECT d.app_version, count(*) FROM mobile_devices d
		WHERE d.platform = $1 AND d.last_seen_at > now() - make_interval(days => $2)
		  AND EXISTS (SELECT 1 FROM user_sessions us WHERE us.device_id = d.id AND us.revoked_at IS NULL AND us.expires_at > now())
		GROUP BY d.app_version`, platform, ActiveDays)
	if err != nil {
		return Impact{}, err
	}
	counts, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (VersionCount, error) {
		var c VersionCount
		err := r.Scan(&c.Version, &c.Devices)
		return c, err
	})
	if err != nil {
		return Impact{}, err
	}
	out := Impact{Platform: platform, Minimum: minimum, Versions: []VersionCount{}}
	for _, c := range mergeBuilds(counts) {
		out.Total += c.Devices
		if _, ok := ParseVersion(c.Version); !ok {
			out.Unknown += c.Devices
		} else if Below(c.Version, minimum) {
			out.Below += c.Devices
		}
		out.Versions = append(out.Versions, c)
	}
	sortVersionCounts(out.Versions)
	return out, nil
}

// mergeBuilds counts the builds of one version together: the app reports its
// version with the build number, "1.0.1 (1)".
func mergeBuilds(in []VersionCount) []VersionCount {
	var out []VersionCount
	for _, c := range in {
		if v := reBuild.ReplaceAllString(strings.TrimSpace(c.Version), ""); v != c.Version {
			if p, ok := ParseVersion(v); ok {
				c.Version = p.String()
			}
		}
		if i := slices.IndexFunc(out, func(o VersionCount) bool { return o.Version == c.Version }); i >= 0 {
			out[i].Devices += c.Devices
			continue
		}
		out = append(out, c)
	}
	return out
}

// reBuild is the build number after a device's app version.
var reBuild = regexp.MustCompile(`\s*\([0-9A-Za-z.-]{1,40}\)$`)

// sortVersionCounts orders newest version first, unknown ones last.
func sortVersionCounts(v []VersionCount) {
	less := func(a, b VersionCount) bool {
		c, ok := CompareStrings(a.Version, b.Version)
		if !ok {
			_, okA := ParseVersion(a.Version)
			_, okB := ParseVersion(b.Version)
			if okA != okB {
				return okA
			}
			return a.Version < b.Version
		}
		return c > 0
	}
	for i := 1; i < len(v); i++ {
		for j := i; j > 0 && less(v[j], v[j-1]); j-- {
			v[j], v[j-1] = v[j-1], v[j]
		}
	}
}
