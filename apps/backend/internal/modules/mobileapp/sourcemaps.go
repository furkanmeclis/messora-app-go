package mobileapp

import (
	"container/list"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// MaxSourceMapBytes bounds one uploaded source map.
const MaxSourceMapBytes = 64 << 20

// mapCacheBytes is the memory the parsed maps may hold.
const mapCacheBytes = 96 << 20

// missTTL is how long "no map for this build" is remembered.
const missTTL = 5 * time.Minute

// mapCache keeps recently used parsed maps (least recently used out).
type mapCache struct {
	mu     sync.Mutex
	budget int
	used   int
	ll     *list.List
	items  map[string]*list.Element
	misses map[string]time.Time
}

type cacheEntry struct {
	key  string
	m    *SourceMap
	size int
}

func newMapCache(budget int) *mapCache {
	return &mapCache{budget: budget, ll: list.New(), items: map[string]*list.Element{}, misses: map[string]time.Time{}}
}

func (c *mapCache) get(key string) *SourceMap {
	c.mu.Lock()
	defer c.mu.Unlock()
	if e, ok := c.items[key]; ok {
		c.ll.MoveToFront(e)
		return e.Value.(*cacheEntry).m //nolint:forcetypeassert // only entries are stored
	}
	return nil
}

func (c *mapCache) put(key string, m *SourceMap) {
	size := m.Size()
	if size > c.budget {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if _, ok := c.items[key]; ok {
		return
	}
	c.items[key] = c.ll.PushFront(&cacheEntry{key: key, m: m, size: size})
	c.used += size
	for c.used > c.budget {
		e := c.ll.Back()
		ent := e.Value.(*cacheEntry) //nolint:forcetypeassert // only entries are stored
		c.ll.Remove(e)
		delete(c.items, ent.key)
		c.used -= ent.size
	}
}

func (c *mapCache) missed(key string, now time.Time) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	t, ok := c.misses[key]
	return ok && now.Before(t)
}

func (c *mapCache) miss(key string, now time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if len(c.misses) > 10000 {
		c.misses = map[string]time.Time{}
	}
	c.misses[key] = now.Add(missTTL)
}

func (c *mapCache) forget() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.misses = map[string]time.Time{}
}

// sourceMapFor finds the map of the bundle that produced r: an
// over-the-air update's by its update ID, the embedded bundle's by version
// and build number (or the version alone). nil when there is none.
func (s *Service) sourceMapFor(ctx context.Context, r Report) *SourceMap {
	if s.o.Store == nil || r.Stack == "" {
		return nil
	}
	lookup := strings.Join([]string{r.Platform, r.AppVersion, r.BuildNumber, r.UpdateID}, "\x00")
	now := s.now()
	if s.maps.missed(lookup, now) {
		return nil
	}
	var key string
	err := s.pool.QueryRow(ctx, `SELECT storage_key FROM mobile_source_maps
		WHERE platform = $1 AND (($4 <> '' AND update_id = $4)
		   OR ($4 = '' AND update_id = '' AND app_version = $2 AND (build_number = $3 OR build_number = '')))
		ORDER BY build_number DESC, uploaded_at DESC LIMIT 1`, r.Platform, r.AppVersion, r.BuildNumber, r.UpdateID).Scan(&key)
	if errors.Is(err, pgx.ErrNoRows) {
		s.maps.miss(lookup, now)
		return nil
	}
	if err != nil {
		s.log.WarnContext(ctx, "find source map", "err", err)
		return nil
	}
	if m := s.maps.get(key); m != nil {
		return m
	}
	rc, _, err := s.o.Store.Get(ctx, key)
	if err != nil {
		s.log.WarnContext(ctx, "read source map", "err", err)
		s.maps.miss(lookup, now)
		return nil
	}
	defer rc.Close()
	m, err := ParseSourceMap(io.LimitReader(rc, MaxSourceMapBytes+1))
	if err != nil {
		s.log.WarnContext(ctx, "parse source map", "err", err)
		s.maps.miss(lookup, now)
		return nil
	}
	s.maps.put(key, m)
	return m
}

// SourceMapKey says which bundle a map belongs to.
type SourceMapKey struct {
	Platform, AppVersion, BuildNumber, UpdateID string
}

func (k SourceMapKey) validate() error {
	switch {
	case k.Platform != PlatformIOS && k.Platform != PlatformAndroid:
		return apperr.Validation("platform", "Use ios or android.")
	case k.AppVersion == "" || short(k.AppVersion, maxShortField) != k.AppVersion:
		return apperr.Validation("app_version", "Give the app version (1.0.1).")
	case short(k.BuildNumber, maxShortField) != k.BuildNumber:
		return apperr.Validation("build_number", "Use at most 40 letters, digits and dots.")
	case short(k.UpdateID, maxUpdateID) != k.UpdateID:
		return apperr.Validation("update_id", "Use the update's ID.")
	}
	return nil
}

// SourceMapInfo is a stored map.
type SourceMapInfo struct {
	ID uuid.UUID
	SourceMapKey
	Size       int64
	UploadedAt time.Time
}

// UploadSourceMap checks and stores a map (replacing one of the same
// bundle). body is read to MaxSourceMapBytes.
func (s *Service) UploadSourceMap(ctx context.Context, k SourceMapKey, body io.Reader) (SourceMapInfo, error) {
	if err := k.validate(); err != nil {
		return SourceMapInfo{}, err
	}
	if s.o.Store == nil {
		return SourceMapInfo{}, apperr.Unavailable("STORAGE_UNAVAILABLE", "The file store is not configured.")
	}
	tmp, err := os.CreateTemp(s.o.TempDir, "messora-sourcemap-*")
	if err != nil {
		return SourceMapInfo{}, err
	}
	defer func() { _ = tmp.Close(); _ = os.Remove(tmp.Name()) }()
	n, err := io.Copy(tmp, io.LimitReader(body, MaxSourceMapBytes+1))
	if err != nil {
		return SourceMapInfo{}, err
	}
	if n > MaxSourceMapBytes {
		return SourceMapInfo{}, &apperr.Error{Status: 413, Code: "SOURCE_MAP_TOO_LARGE", Message: "The source map is larger than 64 MB."}
	}
	if n == 0 {
		return SourceMapInfo{}, apperr.Validation("", "The body is empty: send the source map.")
	}
	if _, err := tmp.Seek(0, io.SeekStart); err != nil {
		return SourceMapInfo{}, err
	}
	if _, err := ParseSourceMap(tmp); err != nil {
		return SourceMapInfo{}, apperr.Validation("", "This is not a source map (version 3 with mappings).")
	}
	if _, err := tmp.Seek(0, io.SeekStart); err != nil {
		return SourceMapInfo{}, err
	}
	key := fmt.Sprintf("mobile/sourcemaps/%s/%s.map", k.Platform, uuid.New())
	ctx = systemCtx(ctx)
	if err := s.o.Store.Put(ctx, key, tmp, n, "application/json", storage.PutOptions{}); err != nil {
		return SourceMapInfo{}, err
	}
	var info SourceMapInfo
	var oldKey *string
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		_ = tx.QueryRow(ctx, `SELECT storage_key FROM mobile_source_maps WHERE platform = $1 AND app_version = $2 AND build_number = $3
			AND update_id = $4 FOR UPDATE`, k.Platform, k.AppVersion, k.BuildNumber, k.UpdateID).Scan(&oldKey)
		return tx.QueryRow(ctx, `INSERT INTO mobile_source_maps AS m (platform, app_version, build_number, update_id, storage_key, size)
			VALUES ($1, $2, $3, $4, $5, $6)
			ON CONFLICT (platform, app_version, build_number, update_id) DO UPDATE SET storage_key = EXCLUDED.storage_key,
			  size = EXCLUDED.size, uploaded_at = now()
			RETURNING id, size, uploaded_at`, k.Platform, k.AppVersion, k.BuildNumber, k.UpdateID, key, n).
			Scan(&info.ID, &info.Size, &info.UploadedAt)
	})
	if err != nil {
		_ = s.o.Store.Delete(ctx, key)
		return SourceMapInfo{}, err
	}
	if oldKey != nil && *oldKey != key {
		_ = s.o.Store.Delete(ctx, *oldKey)
	}
	s.maps.forget()
	info.SourceMapKey = k
	return info, nil
}

// ListSourceMaps returns the newest maps first.
func (s *Service) ListSourceMaps(ctx context.Context, limit int) ([]SourceMapInfo, error) {
	rows, err := s.pool.Query(tenant.Platform(ctx), `SELECT id, platform, app_version, build_number, update_id, size, uploaded_at
		FROM mobile_source_maps ORDER BY uploaded_at DESC, id DESC LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (SourceMapInfo, error) {
		var m SourceMapInfo
		err := r.Scan(&m.ID, &m.Platform, &m.AppVersion, &m.BuildNumber, &m.UpdateID, &m.Size, &m.UploadedAt)
		return m, err
	})
}

// SettingUploadToken is the platform_settings key of the upload token's
// hash.
const SettingUploadToken = "mobile_sourcemap_token"

// UploadTokenPrefix marks the build pipeline's upload token.
const UploadTokenPrefix = "msm_"

type uploadToken struct {
	Hash      string    `json:"hash"`
	Hint      string    `json:"hint"`
	CreatedAt time.Time `json:"created_at"`
}

// UploadTokenInfo describes the current token (never the token).
type UploadTokenInfo struct {
	Set       bool
	Hint      string
	CreatedAt *time.Time
}

func hashToken(t string) string {
	h := sha256.Sum256([]byte(t))
	return hex.EncodeToString(h[:])
}

func (s *Service) loadUploadToken(ctx context.Context) (uploadToken, error) {
	var raw []byte
	err := s.pool.QueryRow(systemCtx(ctx), `SELECT value FROM platform_settings WHERE key = $1`, SettingUploadToken).Scan(&raw)
	if errors.Is(err, pgx.ErrNoRows) {
		return uploadToken{}, nil
	}
	if err != nil {
		return uploadToken{}, err
	}
	var t uploadToken
	if json.Unmarshal(raw, &t) != nil {
		return uploadToken{}, nil
	}
	return t, nil
}

// UploadToken describes the token.
func (s *Service) UploadToken(ctx context.Context) (UploadTokenInfo, error) {
	t, err := s.loadUploadToken(ctx)
	if err != nil || t.Hash == "" {
		return UploadTokenInfo{}, err
	}
	c := t.CreatedAt
	return UploadTokenInfo{Set: true, Hint: t.Hint, CreatedAt: &c}, nil
}

// RotateUploadToken makes a new token (the old one stops working) and
// returns it: it is shown once.
func (s *Service) RotateUploadToken(ctx context.Context) (string, UploadTokenInfo, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", UploadTokenInfo{}, err
	}
	token := UploadTokenPrefix + base64.RawURLEncoding.EncodeToString(b)
	now := s.now().UTC()
	t := uploadToken{Hash: hashToken(token), Hint: token[len(token)-4:], CreatedAt: now}
	raw, err := json.Marshal(t)
	if err != nil {
		return "", UploadTokenInfo{}, err
	}
	pctx := tenant.Platform(ctx)
	err = database.InTx(pctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		if err := q.UpsertPlatformSetting(pctx, db.UpsertPlatformSettingParams{Key: SettingUploadToken, Value: raw}); err != nil {
			return err
		}
		return audit.Record(pctx, q, audit.Entry{Action: "platform.mobile_sourcemap_token_rotate", EntityType: "platform_settings",
			Changes: map[string]any{"hint": t.Hint}})
	})
	if err != nil {
		return "", UploadTokenInfo{}, err
	}
	return token, UploadTokenInfo{Set: true, Hint: t.Hint, CreatedAt: &now}, nil
}

// CheckUploadToken reports whether token is the current upload token.
func (s *Service) CheckUploadToken(ctx context.Context, token string) (bool, error) {
	if !strings.HasPrefix(token, UploadTokenPrefix) {
		return false, nil
	}
	t, err := s.loadUploadToken(ctx)
	if err != nil || t.Hash == "" {
		return false, err
	}
	return subtle.ConstantTimeCompare([]byte(hashToken(token)), []byte(t.Hash)) == 1, nil
}
