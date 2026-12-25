package search

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Task types (queue policies in internal/platform/queue).
const (
	// TypeSync indexes a batch of changed records of one tenant.
	TypeSync = "search:sync"
	// TypeReindex rebuilds one tenant's documents.
	TypeReindex = "search:reindex"
	// TypeReconcile is the per-tenant periodic job: reindex when the
	// documents are of an old version or a week old, else expire old
	// messages and refresh the member documents.
	TypeReconcile = "search:reconcile"
)

// Entities as the triggers name them in search_outbox.
var entityKinds = map[string]Kind{
	"contact": KindContacts, "conversation": KindConversations, "message": KindMessages, "campaign": KindCampaigns,
	"template": KindTemplates, "automation": KindAutomations, "offer": KindOffers, "ai_profile": KindAIProfiles,
	"webhook": KindWebhooks, "user": KindUsers, "media_asset": KindLibrary,
	"contact_group": KindGroups, "segment": KindSegments, "tag": KindTags, "phone_number": KindPhoneNumbers,
	"quick_reply": KindQuickReplies, "support_ticket": KindSupportTickets,
}

// entityACL is the trigger's note that a conversation's assignee changed:
// its messages' visibility documents are rewritten.
const entityACL = "conversation_acl"

// Item is one changed record.
type Item struct {
	Entity string    `json:"e"`
	ID     uuid.UUID `json:"id"`
}

// SyncPayload is the payload of TypeSync.
type SyncPayload struct {
	Items []Item `json:"items"`
}

// SettingKey is the platform_settings key of the search settings.
const SettingKey = "search"

// Settings are the platform's search settings (platform_settings
// "search"; the admin panel edits the row).
type Settings struct {
	// MessageMonths: messages of the last N months are searchable.
	MessageMonths int `json:"message_months"`
}

// DefaultSettings index six months of messages.
var DefaultSettings = Settings{MessageMonths: 6}

// Indexer writes documents. It runs in the worker (and `messora search
// reindex`) with the application pool: every load is limited to the
// context's tenant by row-level security, and every document is tagged
// with that tenant.
type Indexer struct {
	pool   *pgxpool.Pool
	engine *Engine
	log    *slog.Logger
	now    func() time.Time

	mu         sync.Mutex
	settings   Settings
	settingsAt time.Time
}

// NewIndexer returns the indexer.
func NewIndexer(pool *pgxpool.Pool, engine *Engine, log *slog.Logger) *Indexer {
	if log == nil {
		log = slog.Default()
	}
	return &Indexer{pool: pool, engine: engine, log: log, now: time.Now}
}

// Engine returns the engine (nil when disabled).
func (x *Indexer) Engine() *Engine { return x.engine }

// Settings returns the platform's search settings (cached half a minute).
func (x *Indexer) Settings(ctx context.Context) Settings {
	x.mu.Lock()
	defer x.mu.Unlock()
	if time.Since(x.settingsAt) < 30*time.Second {
		return x.settings
	}
	s := DefaultSettings
	var raw []byte
	err := x.pool.QueryRow(tenant.System(ctx), `SELECT value FROM platform_settings WHERE key = $1`, SettingKey).Scan(&raw)
	if err == nil {
		_ = json.Unmarshal(raw, &s)
	} else if !errors.Is(err, pgx.ErrNoRows) {
		x.log.WarnContext(ctx, "search settings", "err", err)
	}
	if s.MessageMonths < 1 || s.MessageMonths > 60 {
		s.MessageMonths = DefaultSettings.MessageMonths
	}
	x.settings, x.settingsAt = s, time.Now()
	return s
}

func (x *Indexer) options(ctx context.Context) (loadOptions, error) {
	id, ok := tenant.FromCtx(ctx)
	if !ok || id == uuid.Nil || tenant.IsSystem(ctx) {
		return loadOptions{}, errors.New("search: indexing needs a tenant")
	}
	months := x.Settings(ctx).MessageMonths
	return loadOptions{tenantID: id, messagesSince: x.now().AddDate(0, -months, 0)}, nil
}

// rev stamps documents: a reindex removes what it did not write (rev older
// than its start).
func (x *Indexer) rev() int64 { return x.now().UnixMilli() }

func stamp(docs []Doc, rev int64) {
	for _, d := range docs {
		d["rev"] = rev
	}
}

// Sync indexes the changed records: present records are upserted, missing
// ones deleted. A changed contact also rewrites its conversations; a new
// assignee rewrites the conversation's messages (their visibility).
func (x *Indexer) Sync(ctx context.Context, items []Item, wait bool) error {
	if x.engine == nil {
		return ErrDisabled
	}
	o, err := x.options(ctx)
	if err != nil {
		return err
	}
	byKind := map[Kind][]uuid.UUID{}
	var acl []uuid.UUID
	for _, it := range items {
		if it.Entity == entityACL {
			acl = append(acl, it.ID)
			continue
		}
		if k, ok := entityKinds[it.Entity]; ok {
			byKind[k] = append(byKind[k], it.ID)
		}
	}
	if ids := byKind[KindContacts]; len(ids) > 0 {
		convs, err := x.idsWithTrash(ctx, `SELECT id FROM conversations WHERE contact_id = ANY($1)`, ids)
		if err != nil {
			return err
		}
		byKind[KindConversations] = append(byKind[KindConversations], convs...)
	}
	if len(acl) > 0 {
		msgs, err := x.idsWithTrash(ctx, `SELECT m.id FROM messages m JOIN conversations cv ON cv.contact_id = m.contact_id AND cv.phone_number_id = m.phone_number_id
			WHERE cv.id = ANY($1) AND m.campaign_id IS NULL AND m.occurred_at >= $2`, acl, o.messagesSince)
		if err != nil {
			return err
		}
		byKind[KindMessages] = append(byKind[KindMessages], msgs...)
	}
	rev := x.rev()
	for _, k := range indexedKinds {
		ids := unique(byKind[k])
		for len(ids) > 0 {
			n := min(len(ids), 500)
			if err := x.syncKind(ctx, o, k, ids[:n], rev, wait); err != nil {
				return err
			}
			ids = ids[n:]
		}
	}
	return nil
}

func (x *Indexer) syncKind(ctx context.Context, o loadOptions, k Kind, ids []uuid.UUID, rev int64, wait bool) error {
	docs, _, err := load(ctx, x.pool, k, o, ids, uuid.Nil, len(ids))
	if err != nil {
		return err
	}
	stamp(docs, rev)
	present := map[string]bool{}
	for _, d := range docs {
		present[d["id"].(string)] = true
	}
	var gone []string
	for _, id := range ids {
		if did := docID(k, o.tenantID, id); !present[did] {
			gone = append(gone, did)
		}
	}
	if err := x.engine.Upsert(ctx, k, docs, wait); err != nil {
		return err
	}
	return x.engine.Delete(ctx, k, gone, wait)
}

// idsWithTrash runs a query for ids that also finds what belongs to a deleted
// contact in the trash: its documents have to go.
func (x *Indexer) idsWithTrash(ctx context.Context, sql string, args ...any) ([]uuid.UUID, error) {
	tx, err := x.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := db.New(tx).ShowTrash(ctx, true); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, sql, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
}

func unique(ids []uuid.UUID) []uuid.UUID {
	seen := make(map[uuid.UUID]bool, len(ids))
	out := ids[:0:0]
	for _, id := range ids {
		if !seen[id] {
			seen[id] = true
			out = append(out, id)
		}
	}
	return out
}

// reindexBatch is how many records a reindex reads and sends at a time.
const reindexBatch = 500

// Reindex rewrites every document of the context's tenant and removes the
// ones it did not write (deleted records, messages past the window). It
// returns the number of documents written.
func (x *Indexer) Reindex(ctx context.Context) (int64, error) {
	n, err := x.reindexKinds(ctx, indexedKinds)
	if err != nil {
		return n, err
	}
	o, _ := x.options(ctx)
	_, err = x.pool.Exec(ctx, `INSERT INTO search_index_state (tenant_id, version, reindexed_at, documents, updated_at)
		VALUES ($1, $2, now(), $3, now())
		ON CONFLICT (tenant_id) DO UPDATE SET version = $2, reindexed_at = now(), documents = $3, updated_at = now()`,
		o.tenantID, SchemaVersion, n)
	return n, err
}

func (x *Indexer) reindexKinds(ctx context.Context, kinds []Kind) (int64, error) {
	if x.engine == nil {
		return 0, ErrDisabled
	}
	if !x.engine.Ensured() {
		if err := x.engine.EnsureIndexes(ctx); err != nil {
			return 0, err
		}
	}
	o, err := x.options(ctx)
	if err != nil {
		return 0, err
	}
	rev := x.rev()
	var total int64
	for _, k := range kinds {
		cursor := uuid.Nil
		for {
			docs, found, err := load(ctx, x.pool, k, o, nil, cursor, reindexBatch)
			if err != nil {
				return total, err
			}
			stamp(docs, rev)
			if err := x.engine.Upsert(ctx, k, docs, false); err != nil {
				return total, err
			}
			total += int64(len(docs))
			if len(found) < reindexBatch {
				break
			}
			cursor = found[len(found)-1]
		}
		// Tasks of one index run in order: this delete sees every upsert
		// above. Waiting makes the reindex complete when it returns.
		if err := x.engine.DeleteWhere(ctx, k, o.tenantID, true, fmt.Sprintf("rev < %d", rev)); err != nil {
			return total, err
		}
	}
	return total, nil
}

// reindexEvery is the age at which reconcile rebuilds a tenant's documents.
const reindexEvery = 7 * 24 * time.Hour

// rolloutWindow is how long after a rebuild rolloutKinds are written again
// by every reconcile run. Only the rebuild after a schema version change
// needs it, but search_index_state does not say why a rebuild ran, so the
// weekly ones have it too. It goes away with the last of rolloutKinds.
const rolloutWindow = 3 * time.Hour

// Reconcile is the periodic job of a tenant: a reindex when its documents
// are missing, of an old version or older than a week; otherwise messages
// past the window are removed and the member documents rewritten (a person
// renamed in another company). For some hours after a rebuild rolloutKinds
// are rewritten as well: a worker of the version before, still running while
// the new one rebuilt, takes their changes from the queue and drops them.
func (x *Indexer) Reconcile(ctx context.Context) (reindexed bool, err error) {
	if x.engine == nil {
		return false, nil
	}
	o, err := x.options(ctx)
	if err != nil {
		return false, err
	}
	var version int64
	var at time.Time
	err = x.pool.QueryRow(ctx, `SELECT version, reindexed_at FROM search_index_state`).Scan(&version, &at)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && (version != SchemaVersion || x.now().Sub(at) > reindexEvery)) {
		_, err = x.Reindex(ctx)
		return err == nil, err
	}
	if err != nil {
		return false, err
	}
	if err := x.engine.DeleteWhere(ctx, KindMessages, o.tenantID, false, fmt.Sprintf("at < %d", o.messagesSince.Unix())); err != nil {
		return false, err
	}
	kinds := []Kind{KindUsers}
	if x.now().Sub(at) < rolloutWindow {
		kinds = append(kinds, rolloutKinds...)
	}
	_, err = x.reindexKinds(ctx, kinds)
	return false, err
}

// SetEngine replaces the engine (tests).
func (x *Indexer) SetEngine(e *Engine) { x.engine = e }
