// Package library is the company media library
// (docs/LIBRARY.md): files uploaded once to the private object store and
// reused by campaigns, templates, the inbox, automations and offers.
//
// Visibility: a private file is seen by its uploader only, a team file by
// the whole workspace. Content is stored once per tenant (SHA-256): an
// upload the viewer already sees comes back as it is; content another
// user keeps privately gets a new row that shares the stored object.
//
// Sending: a message or template header names a file by asset_id; the
// sender (messaging.Send) asks MetaMediaID for a Meta media id of the
// sending number, uploaded once and reused until a day before Meta's
// 30-day expiry.
package library

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mediapreview"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Visibility values.
const (
	Private = "private"
	Team    = "team"
)

// Use kinds of where-used records.
const (
	RefCampaign   = "campaign"
	RefAutomation = "automation"
	RefOffer      = "offer"
	RefTemplate   = "template"
)

// Event types published to the observer (search indexing).
const (
	EventCreated = "library.asset.created"
	EventUpdated = "library.asset.updated"
	EventDeleted = "library.asset.deleted"
)

// Event is a change of one asset, after its transaction committed.
type Event struct {
	Type     string
	TenantID uuid.UUID
	Asset    db.MediaAsset
}

// Service is the library.
type Service struct {
	pool     *pgxpool.Pool
	q        *db.Queries
	stores   *storage.Stores
	previews *mediapreview.Maker
	plans    entitlements.Provider
	upload   func(ctx context.Context, pn uuid.UUID, a db.MediaAsset) (messaging.UploadedMedia, error)
	log      *slog.Logger
	observer func(context.Context, Event)
	now      func() time.Time
	// inThread reports (nil) that a template message of a conversation the
	// request's user reads showed the asset; see SetConversationAccess.
	inThread func(ctx context.Context, conversationID, assetID uuid.UUID) error
	// limits reports a refused upload's storage notification after its
	// transaction (nil: not reported).
	limits *notify.Limits
	// images downloads template headers from Meta's CDN.
	images *safehttp.Client
}

// SetLimits installs the plan-limit notification reporter.
func (s *Service) SetLimits(l *notify.Limits) { s.limits = l }

// New returns the library on the private store; send uploads to Meta
// through msg.
func New(pool *pgxpool.Pool, stores *storage.Stores, msg *messaging.Service, plans entitlements.Provider, log *slog.Logger) *Service {
	s := &Service{pool: pool, q: db.New(pool), stores: stores, plans: plans, log: log, now: time.Now, images: metaImages(),
		previews: mediapreview.New(stores.Private, log)}
	s.upload = func(ctx context.Context, pn uuid.UUID, a db.MediaAsset) (messaging.UploadedMedia, error) {
		name, mime, size, rc, err := s.whatsAppFile(ctx, a)
		if err != nil {
			return messaging.UploadedMedia{}, err
		}
		defer func() { _ = rc.Close() }()
		return msg.Upload(ctx, &pn, name, mime, size, rc)
	}
	return s
}

// SetObserver receives every created, changed and deleted asset (after
// commit). The search index subscribes here.
func (s *Service) SetObserver(f func(context.Context, Event)) { s.observer = f }

func (s *Service) emit(ctx context.Context, typ string, a db.MediaAsset) {
	if s.observer != nil {
		s.observer(context.WithoutCancel(ctx), Event{Type: typ, TenantID: a.TenantID, Asset: a})
	}
}

// viewer is the user a request acts for (uuid.Nil for API keys and jobs,
// who see team files only).
func viewer(ctx context.Context) uuid.UUID {
	if p := principal.From(ctx); p != nil && p.Kind == principal.KindUser {
		return p.ID
	}
	return uuid.Nil
}

func notFound() error { return apperr.NotFound("File not found in the library.") }

// Get returns an asset the viewer sees.
func (s *Service) Get(ctx context.Context, id uuid.UUID) (db.MediaAsset, error) {
	a, err := s.q.GetMediaAsset(ctx, db.GetMediaAssetParams{ID: id, Viewer: viewer(ctx)})
	if errors.Is(err, pgx.ErrNoRows) {
		return a, notFound()
	}
	return a, err
}

// Filter narrows a listing.
type Filter struct {
	Q, Kind, Visibility, Folder, Tag *string
	Owner                            *uuid.UUID
	Cursor                           *uuid.UUID
	Limit                            int
}

// List returns a page of the viewer's assets, newest first, and the
// cursor of the next page ("" at the end).
func (s *Service) List(ctx context.Context, f Filter) ([]db.MediaAsset, string, error) {
	if f.Limit <= 0 || f.Limit > 200 {
		f.Limit = 50
	}
	lim := int32(f.Limit + 1) //nolint:gosec // G115: 1…201
	if f.Q != nil && strings.TrimSpace(*f.Q) == "" {
		f.Q = nil
	}
	rows, err := s.q.ListMediaAssets(ctx, db.ListMediaAssetsParams{Viewer: viewer(ctx), Kind: f.Kind, Visibility: f.Visibility,
		Folder: f.Folder, Owner: f.Owner, Tag: f.Tag, Q: f.Q, Cursor: f.Cursor, Lim: lim})
	if err != nil {
		return nil, "", err
	}
	next := ""
	if len(rows) > f.Limit {
		rows = rows[:f.Limit]
		next = rows[len(rows)-1].ID.String()
	}
	return rows, next, nil
}

// OwnerNames maps the owners of assets to their names.
func (s *Service) OwnerNames(ctx context.Context, as []db.MediaAsset) map[uuid.UUID]string {
	var ids []uuid.UUID
	for _, a := range as {
		if a.OwnerID != nil && !slices.Contains(ids, *a.OwnerID) {
			ids = append(ids, *a.OwnerID)
		}
	}
	out := map[uuid.UUID]string{}
	if len(ids) == 0 {
		return out
	}
	rows, err := s.q.MediaOwnerNames(ctx, ids)
	if err != nil {
		s.log.WarnContext(ctx, "library owner names", "err", err)
		return out
	}
	for _, r := range rows {
		out[r.ID] = r.Name
	}
	return out
}

// Uses returns where an asset is used.
func (s *Service) Uses(ctx context.Context, id uuid.UUID) ([]db.MediaAssetUsesRow, error) {
	return s.q.MediaAssetUses(ctx, id)
}

// Settings are the library's workspace settings.
type Settings struct {
	// ShareByDefault shares new uploads with the team unless the uploader
	// keeps them private.
	ShareByDefault bool `json:"share_by_default"`
}

const settingsKey = "library"

// GetSettings returns the settings (default: shared with the team).
func (s *Service) GetSettings(ctx context.Context) (Settings, error) {
	v := Settings{ShareByDefault: true}
	raw, err := s.q.GetSetting(ctx, settingsKey)
	if errors.Is(err, pgx.ErrNoRows) {
		return v, nil
	}
	if err != nil {
		return v, err
	}
	_ = json.Unmarshal(raw, &v)
	return v, nil
}

// SaveSettings stores the settings.
func (s *Service) SaveSettings(ctx context.Context, v Settings) (Settings, error) {
	raw, _ := json.Marshal(v)
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		actor := viewer(ctx)
		var by *uuid.UUID
		if actor != uuid.Nil {
			by = &actor
		}
		if err := q.UpsertSetting(ctx, db.UpsertSettingParams{Key: settingsKey, Value: raw, UpdatedBy: by}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "library.settings_update", EntityType: "settings", Changes: map[string]any{"share_by_default": v.ShareByDefault}})
	})
	return v, err
}

// Summary is what the library page shows at the top.
type Summary struct {
	LibraryBytes, Assets, StorageUsed int64
	StorageLimit                      *int64
	Folders, Tags                     []string
	Settings                          Settings
}

// Summary returns the usage, facets and settings.
func (s *Service) Summary(ctx context.Context) (Summary, error) {
	var out Summary
	u, err := s.q.MediaLibraryUsage(ctx)
	if err != nil {
		return out, err
	}
	out.LibraryBytes, out.Assets = u.Bytes, u.Assets
	if out.StorageUsed, err = s.q.StorageBytesUsed(ctx); err != nil {
		return out, err
	}
	plan, err := entitlements.For(ctx, s.plans)
	if err != nil {
		return out, err
	}
	if plan.Limited(entitlements.Storage) {
		l := plan.StorageBytes
		out.StorageLimit = &l
	}
	f, err := s.q.MediaLibraryFacets(ctx, viewer(ctx))
	if err != nil {
		return out, err
	}
	out.Folders, out.Tags = f.Folders, f.Tags
	out.Settings, err = s.GetSettings(ctx)
	return out, err
}

// Change edits an asset.
type Change struct {
	Name, Folder, Visibility *string
	Tags                     *[]string
}

// mayEdit: the owner edits their files; library.manage edits team files.
func mayEdit(ctx context.Context, a db.MediaAsset) bool {
	p := principal.From(ctx)
	if p == nil {
		return false
	}
	if a.OwnerID != nil && *a.OwnerID == p.ID && p.Kind == principal.KindUser {
		return true
	}
	return a.Visibility == Team && p.Has("library.manage")
}

// Update renames, moves, tags or shares an asset.
func (s *Service) Update(ctx context.Context, id uuid.UUID, c Change) (db.MediaAsset, error) {
	a, err := s.Get(ctx, id)
	if err != nil {
		return a, err
	}
	if !mayEdit(ctx, a) {
		return a, apperr.Forbidden("FORBIDDEN", "Only the uploader or a library manager can change this file.")
	}
	p := db.UpdateMediaAssetParams{ID: id}
	changes := map[string]any{}
	if c.Name != nil {
		n, err := cleanName(*c.Name)
		if err != nil {
			return a, err
		}
		p.Name, changes["name"] = &n, n
	}
	if c.Folder != nil {
		f, err := cleanFolder(*c.Folder)
		if err != nil {
			return a, err
		}
		p.Folder, changes["folder"] = &f, f
	}
	if c.Tags != nil {
		t, err := cleanTags(*c.Tags)
		if err != nil {
			return a, err
		}
		p.Tags, changes["tags"] = t, t
		if p.Tags == nil {
			p.Tags = []string{}
		}
	}
	if c.Visibility != nil {
		v := *c.Visibility
		if v != Private && v != Team {
			return a, apperr.Validation("visibility", "Visibility is private or team.")
		}
		if v == Private && (a.OwnerID == nil || *a.OwnerID != viewer(ctx)) {
			return a, apperr.Forbidden("FORBIDDEN", "Only the uploader can make a file private.")
		}
		p.Visibility, changes["visibility"] = &v, v
	}
	var out db.MediaAsset
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		var err error
		if out, err = q.UpdateMediaAsset(ctx, p); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "library.update", EntityType: "media_asset", EntityID: &id, Changes: changes})
	})
	if err == nil {
		s.emit(ctx, EventUpdated, out)
	}
	return out, err
}

// CodeInUse refuses deleting a file live campaigns, automations or offers
// still send.
const CodeInUse = "ASSET_IN_USE"

// Delete removes an asset (and its stored object when no other row shares
// it). Without force, live uses refuse with 409 ASSET_IN_USE.
func (s *Service) Delete(ctx context.Context, id uuid.UUID, force bool) error {
	a, err := s.Get(ctx, id)
	if err != nil {
		return err
	}
	if !mayEdit(ctx, a) {
		return apperr.Forbidden("FORBIDDEN", "Only the uploader or a library manager can delete this file.")
	}
	if !force {
		uses, err := s.q.MediaAssetUses(ctx, id)
		if err != nil {
			return err
		}
		e := apperr.Conflict(CodeInUse, "This file is used by campaigns, automations or offers that still send it.")
		for _, u := range uses {
			if u.Active {
				e.Details = append(e.Details, apperr.Detail{Field: u.RefKind, Code: u.RefID.String(), Message: u.Label})
			}
		}
		if len(e.Details) > 0 {
			return e
		}
	}
	var orphan bool
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if _, err := q.DeleteMediaAsset(ctx, id); err != nil {
			return err
		}
		shared, err := q.MediaObjectInUse(ctx, db.MediaObjectInUseParams{StorageKey: a.StorageKey, ID: id})
		if err != nil {
			return err
		}
		orphan = !shared
		return audit.Record(ctx, q, audit.Entry{Action: "library.delete", EntityType: "media_asset", EntityID: &id,
			Changes: map[string]any{"name": a.Name, "force": force}})
	})
	if err != nil {
		return err
	}
	if orphan {
		bg := context.WithoutCancel(ctx)
		for _, k := range []string{a.StorageKey, deref(a.ThumbKey)} {
			if k != "" && s.checkKey(ctx, k) == nil {
				if err := storage.DeleteWithPreview(bg, s.stores.Private, k); err != nil {
					s.log.WarnContext(ctx, "library object not deleted", "key", k, "err", err)
				}
			}
		}
	}
	s.emit(ctx, EventDeleted, a)
	return nil
}

// SyncUses replaces what ref (a campaign, automation or offer) uses with
// ids. Unknown ids are skipped. Each newly referenced asset counts a use.
func (s *Service) SyncUses(ctx context.Context, kind string, ref uuid.UUID, label string, ids []uuid.UUID) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		before, err := q.MediaAssetIDsOfRef(ctx, db.MediaAssetIDsOfRefParams{RefKind: kind, RefID: ref})
		if err != nil {
			return err
		}
		if err := q.ClearMediaAssetUses(ctx, db.ClearMediaAssetUsesParams{RefKind: kind, RefID: ref}); err != nil {
			return err
		}
		for _, id := range uniq(ids) {
			n, err := q.InsertMediaAssetUse(ctx, db.InsertMediaAssetUseParams{AssetID: id, RefKind: kind, RefID: ref, Label: truncate(label, 240)})
			if err != nil {
				return err
			}
			if n > 0 && !slices.Contains(before, id) {
				if err := q.MarkMediaAssetUsed(ctx, id); err != nil {
					return err
				}
			}
		}
		return nil
	})
}

// MarkUsed counts one use of an asset (an inbox message, a template
// example), recording the template when ref is set.
func (s *Service) MarkUsed(ctx context.Context, id uuid.UUID, kind string, ref *uuid.UUID, label string) {
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if ref != nil {
			if _, err := q.InsertMediaAssetUse(ctx, db.InsertMediaAssetUseParams{AssetID: id, RefKind: kind, RefID: *ref, Label: truncate(label, 240)}); err != nil {
				return err
			}
		}
		return q.MarkMediaAssetUsed(ctx, id)
	})
	if err != nil {
		s.log.WarnContext(ctx, "library use not counted", "asset_id", id, "err", err)
	}
}

// Link returns a signed download link of an asset, valid for ttl, bound
// to the tenant (it opens only at this workspace's address).
func (s *Service) Link(ctx context.Context, id uuid.UUID, ttl time.Duration) (string, time.Time, error) {
	a, err := s.Get(ctx, id)
	if err != nil {
		return "", time.Time{}, err
	}
	if err := s.checkKey(ctx, a.StorageKey); err != nil {
		return "", time.Time{}, err
	}
	if ttl <= 0 {
		ttl = time.Hour
	}
	u, err := s.stores.Private.PresignGet(ctx, a.StorageKey, ttl, storage.PresignOptions{ContentType: a.MimeType, Disposition: disposition(a), Filename: a.Name})
	return u, s.now().Add(ttl).UTC(), err
}

func disposition(a db.MediaAsset) string {
	if a.Kind == "document" {
		return "attachment"
	}
	return "inline"
}

func (s *Service) checkKey(ctx context.Context, key string) error {
	return storage.CheckTenantKey(storage.TenantKey(ctx), key)
}

func (s *Service) tx(ctx context.Context, fn func(pgx.Tx, *db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx, db.New(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func cleanName(n string) (string, error) {
	n = strings.TrimSpace(strings.Map(func(r rune) rune {
		if r < 0x20 || r == 0x7f || r == '/' || r == '\\' {
			return -1
		}
		return r
	}, n))
	if n == "" || utf8.RuneCountInString(n) > 240 {
		return "", apperr.Validation("name", "A name of 1 to 240 characters is required.")
	}
	return n, nil
}

func cleanFolder(f string) (string, error) {
	parts := strings.Split(f, "/")
	for i := range parts {
		parts[i] = strings.TrimSpace(parts[i])
	}
	f = strings.Join(slices.DeleteFunc(parts, func(p string) bool { return p == "" }), "/")
	if utf8.RuneCountInString(f) > 120 || strings.ContainsAny(f, "\\\x00") {
		return "", apperr.Validation("folder", "A folder name is at most 120 characters.")
	}
	return f, nil
}

func cleanTags(in []string) ([]string, error) {
	var out []string
	for _, t := range in {
		t = strings.ToLower(strings.TrimSpace(t))
		if t == "" || slices.Contains(out, t) {
			continue
		}
		if utf8.RuneCountInString(t) > 40 {
			return nil, apperr.Validation("tags", "A tag is at most 40 characters.")
		}
		out = append(out, t)
	}
	if len(out) > 20 {
		return nil, apperr.Validation("tags", "At most 20 tags.")
	}
	return out, nil
}

func uniq(ids []uuid.UUID) []uuid.UUID {
	var out []uuid.UUID
	for _, id := range ids {
		if id != uuid.Nil && !slices.Contains(out, id) {
			out = append(out, id)
		}
	}
	return out
}

func truncate(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n])
}

func deref(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}
