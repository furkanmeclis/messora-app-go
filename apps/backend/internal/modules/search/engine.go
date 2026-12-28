// Package search is the workspace search: documents
// of every tenant's records in Meilisearch, kept current from
// search_outbox, and GET /search, which always filters by the caller's
// tenant and permissions and answers from PostgreSQL when the engine is
// down.
package search

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/meilisearch/meilisearch-go"
)

// Kind is a searchable record type. An indexed kind has one Meilisearch
// index with the documents of every tenant, each tagged with tenant_id; a
// live kind (liveKinds) is matched when someone searches.
type Kind string

// Kinds, as the API names them (SearchType).
const (
	KindContacts      Kind = "contacts"
	KindConversations Kind = "conversations"
	KindMessages      Kind = "messages"
	KindCampaigns     Kind = "campaigns"
	KindTemplates     Kind = "templates"
	KindAutomations   Kind = "automations"
	KindOffers        Kind = "offers"
	KindAIProfiles    Kind = "ai_profiles"
	KindWebhooks      Kind = "webhooks"
	KindUsers         Kind = "users"
	// KindLibrary is the media library.
	KindLibrary Kind = "library"
	// KindGroups are the contact groups.
	KindGroups   Kind = "groups"
	KindSegments Kind = "segments"
	KindTags     Kind = "tags"
	// KindPhoneNumbers are the company's own WhatsApp numbers.
	KindPhoneNumbers Kind = "phone_numbers"
	KindQuickReplies Kind = "quick_replies"
	// KindSupportTickets are the company's tickets to Messora's support.
	KindSupportTickets Kind = "support_tickets"
	// KindPresets were the ready-made automations, Market content packs now
	// (found as extensions): kept for store app 1.0.1, it finds nothing.
	KindPresets Kind = "automation_presets"
	// KindExtensions is the market, with the installed extensions marked.
	KindExtensions Kind = "extensions"
	// KindHelp are the articles of Messora's help center.
	KindHelp Kind = "help_articles"
)

// AllKinds in the order results are grouped.
var AllKinds = []Kind{KindContacts, KindConversations, KindMessages, KindGroups, KindSegments, KindTags, KindCampaigns, KindTemplates,
	KindQuickReplies, KindAutomations, KindPresets, KindOffers, KindAIProfiles, KindPhoneNumbers, KindWebhooks, KindUsers, KindLibrary,
	KindExtensions, KindSupportTickets, KindHelp}

// liveKinds are the same for every company, or depend on its plan and the
// market's rollout: they are matched in Go when someone searches (live.go)
// and have no index, so they also work while the engine is down.
var liveKinds = []Kind{KindPresets, KindExtensions, KindHelp}

// indexedKinds are the other ones: each has an index.
var indexedKinds = without(AllKinds, liveKinds)

// laterKinds came after mobile app 1.0.1, which has no names for them: the
// app gets them only when it asks (defaultKinds).
var laterKinds = []Kind{KindGroups, KindSegments, KindTags, KindPhoneNumbers, KindQuickReplies, KindPresets, KindExtensions, KindSupportTickets,
	KindHelp}

// rolloutKinds are the indexed kinds a worker of an older release, still
// running during a deploy, does not know: it drops their queued changes,
// and Indexer.Reconcile makes up for it. Add the kinds of a new release;
// remove a kind once no installation updates from a release without it.
var rolloutKinds = []Kind{KindGroups, KindSegments, KindTags, KindPhoneNumbers, KindQuickReplies, KindSupportTickets}

// without is ks without the kinds of drop.
func without(ks, drop []Kind) []Kind {
	out := make([]Kind, 0, len(ks))
	for _, k := range ks {
		if !slices.Contains(drop, k) {
			out = append(out, k)
		}
	}
	return out
}

// SchemaVersion is the version of the documents and index settings. A
// tenant indexed under another version is reindexed by the next
// reconcile run (search:reconcile).
//
// 2: the media library; 3: WhatsApp usernames; 4: groups, segments, tags
// and phone numbers; 5: quick replies and support tickets; 6: department
// and read-only readers of conversations and messages (Departmanlar).
const SchemaVersion = 6

// indexSettings are each index's attributes. Every index filters on
// tenant_id (the isolation filter) and rev (stale documents after a
// reindex); `folded` holds the diacritic-free copy of the texts (Fold).
var indexSettings = map[Kind]struct {
	searchable, filterable, sortable []string
	noTypos                          []string
}{
	KindContacts: {searchable: []string{"name", "profile_name", "phones", "username", "email", "tags", "fields", "folded"},
		sortable: []string{"updated_at"}, noTypos: []string{"phones", "username", "email"}},
	KindConversations: {searchable: []string{"contact_name", "phones", "username", "snippet", "folded"},
		filterable: []string{"assignee", "status", "contact_id", "department", "readers"}, sortable: []string{"at"}, noTypos: []string{"phones", "username"}},
	KindMessages: {searchable: []string{"body", "contact_name", "folded"},
		filterable: []string{"assignee", "conversation_id", "contact_id", "at", "department", "readers"}, sortable: []string{"at"}},
	KindCampaigns:   {searchable: []string{"name", "template_name", "labels", "folded"}, filterable: []string{"status"}, sortable: []string{"updated_at"}},
	KindTemplates:   {searchable: []string{"name", "body", "folded"}, filterable: []string{"status"}},
	KindAutomations: {searchable: []string{"name", "description", "folded"}},
	KindOffers:      {searchable: []string{"title", "product", "coupon_code", "description", "folded"}, filterable: []string{"status"}},
	KindAIProfiles:  {searchable: []string{"name", "folded"}},
	KindWebhooks:    {searchable: []string{"url", "description", "events"}},
	KindUsers:       {searchable: []string{"name", "email", "role", "folded"}, noTypos: []string{"email"}},
	KindLibrary: {searchable: []string{"name", "tags", "folder", "folded"}, filterable: []string{"visibility", "owner", "kind"},
		sortable: []string{"updated_at"}},
	KindGroups:         {searchable: []string{"name", "description", "folded"}},
	KindSegments:       {searchable: []string{"name", "description", "folded"}},
	KindTags:           {searchable: []string{"name", "folded"}},
	KindPhoneNumbers:   {searchable: []string{"name", "phone", "phones", "folded"}, noTypos: []string{"phone", "phones"}},
	KindQuickReplies:   {searchable: []string{"shortcut", "title", "body", "folded"}, noTypos: []string{"shortcut"}},
	KindSupportTickets: {searchable: []string{"subject", "numbers", "folded"}, noTypos: []string{"numbers"}},
}

// ErrDisabled is returned when no search engine is configured.
var ErrDisabled = errors.New("search: engine not configured")

// Engine is the Meilisearch connection. Only the server talks to it: the
// browser and API clients search through GET /search, which always adds
// the caller's tenant filter.
type Engine struct {
	client meilisearch.ServiceManager
	prefix string
	log    *slog.Logger

	mu        sync.Mutex
	healthy   bool
	checkedAt time.Time
	ensured   bool
	// unready are kinds whose index refused a search, until when they are
	// left out (search).
	unready map[Kind]time.Time
}

// EngineOptions configures NewEngine.
type EngineOptions struct {
	URL       string // empty: search disabled (database fallback only)
	MasterKey string
	// IndexPrefix names the indexes (<prefix>contacts …); default messora_.
	IndexPrefix string
	Logger      *slog.Logger
	// Timeout bounds each request; default 3 s.
	Timeout time.Duration
}

// NewEngine returns the engine, or nil when o.URL is empty.
func NewEngine(o EngineOptions) *Engine {
	if strings.TrimSpace(o.URL) == "" {
		return nil
	}
	if o.IndexPrefix == "" {
		o.IndexPrefix = "messora_"
	}
	if o.Timeout <= 0 {
		o.Timeout = 3 * time.Second
	}
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	c := meilisearch.New(strings.TrimRight(o.URL, "/"), meilisearch.WithAPIKey(o.MasterKey),
		meilisearch.WithCustomClient(&http.Client{Timeout: o.Timeout}),
		// Failures are answered from the database at once; the worker's
		// tasks have their own retries.
		meilisearch.DisableRetries())
	return &Engine{client: c, prefix: o.IndexPrefix, log: o.Logger}
}

// Index is the index name of k.
func (e *Engine) Index(k Kind) string { return e.prefix + string(k) }

// healthTTL is how long a health answer is reused.
const healthTTL = 5 * time.Second

// Healthy reports whether the engine answers, cached for a few seconds so
// a down engine costs one probe per interval, not one per search.
func (e *Engine) Healthy(ctx context.Context) bool {
	if e == nil {
		return false
	}
	e.mu.Lock()
	if time.Since(e.checkedAt) < healthTTL {
		h := e.healthy
		e.mu.Unlock()
		return h
	}
	e.mu.Unlock()
	ok := e.probe(ctx) == nil
	e.mu.Lock()
	e.healthy, e.checkedAt = ok, time.Now()
	e.mu.Unlock()
	return ok
}

// markDown records a failed call, so the next searches go to the database
// until the next probe.
func (e *Engine) markDown() {
	e.mu.Lock()
	e.healthy, e.checkedAt = false, time.Now()
	e.mu.Unlock()
}

func (e *Engine) probe(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	h, err := e.client.Health(ctx)
	if err != nil {
		return err
	}
	if h.Status != "available" {
		return fmt.Errorf("search: engine status %q", h.Status)
	}
	return nil
}

// Check is the readiness probe (degraded, never fatal: search falls back
// to the database).
func (e *Engine) Check(ctx context.Context) (any, error) {
	if e == nil {
		return map[string]string{"engine": "disabled"}, nil
	}
	if err := e.probe(ctx); err != nil {
		return nil, err
	}
	return map[string]string{"engine": "meilisearch"}, nil
}

// EnsureIndexes creates every index and applies its settings (idempotent;
// Meilisearch skips unchanged settings). It waits for the tasks so that
// documents are never added before their filterable attributes exist.
func (e *Engine) EnsureIndexes(ctx context.Context) error {
	if e == nil {
		return ErrDisabled
	}
	pk := "id"
	for _, k := range indexedKinds {
		s := indexSettings[k]
		uid := e.Index(k)
		if _, err := e.client.GetIndex(ctx, uid); err != nil {
			t, err := e.client.CreateIndex(ctx, &meilisearch.IndexConfig{Uid: uid, PrimaryKey: pk})
			if err != nil {
				return fmt.Errorf("search: create index %s: %w", uid, err)
			}
			if err := e.wait(ctx, t); err != nil && !strings.Contains(err.Error(), "index_already_exists") {
				return fmt.Errorf("search: create index %s: %w", uid, err)
			}
		}
		filterable := append([]string{"tenant_id", "rev"}, s.filterable...)
		settings := &meilisearch.Settings{
			SearchableAttributes: s.searchable,
			FilterableAttributes: filterable,
			SortableAttributes:   s.sortable,
			// Everything is displayed; the API picks what it returns.
			DisplayedAttributes: []string{"*"},
			TypoTolerance: &meilisearch.TypoTolerance{Enabled: true,
				MinWordSizeForTypos: meilisearch.MinWordSizeForTypos{OneTypo: 4, TwoTypos: 8},
				DisableOnAttributes: s.noTypos, DisableOnWords: []string{}, DisableOnNumbers: true},
			Pagination: &meilisearch.Pagination{MaxTotalHits: 1000},
		}
		t, err := e.client.Index(uid).UpdateSettings(ctx, settings)
		if err != nil {
			return fmt.Errorf("search: settings of %s: %w", uid, err)
		}
		if err := e.wait(ctx, t); err != nil {
			return fmt.Errorf("search: settings of %s: %w", uid, err)
		}
	}
	e.mu.Lock()
	e.ensured, e.unready = true, nil
	e.mu.Unlock()
	return nil
}

// Ensured reports whether EnsureIndexes succeeded in this process.
func (e *Engine) Ensured() bool {
	if e == nil {
		return false
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.ensured
}

// wait blocks until the engine finished t and returns its error, if any.
func (e *Engine) wait(ctx context.Context, t *meilisearch.TaskInfo) error {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()
	task, err := e.client.WaitForTask(ctx, t.TaskUID, 50*time.Millisecond)
	if err != nil {
		return err
	}
	if task.Status == meilisearch.TaskStatusFailed {
		return fmt.Errorf("search: task %d failed: %s (%s)", task.UID, task.Error.Message, task.Error.Code)
	}
	return nil
}

// Upsert adds or replaces documents of kind k and waits until they are
// searchable when sync is set (tests, reindex batches stay asynchronous).
func (e *Engine) Upsert(ctx context.Context, k Kind, docs []Doc, sync bool) error {
	if e == nil {
		return ErrDisabled
	}
	if len(docs) == 0 {
		return nil
	}
	pk := "id"
	t, err := e.client.Index(e.Index(k)).AddDocuments(ctx, docs, &meilisearch.DocumentOptions{PrimaryKey: &pk})
	if err != nil {
		e.markDown()
		return fmt.Errorf("search: add %s: %w", k, err)
	}
	if sync {
		return e.wait(ctx, t)
	}
	return nil
}

// Delete removes documents of kind k by ID.
func (e *Engine) Delete(ctx context.Context, k Kind, ids []string, sync bool) error {
	if e == nil {
		return ErrDisabled
	}
	if len(ids) == 0 {
		return nil
	}
	t, err := e.client.Index(e.Index(k)).DeleteDocuments(ctx, ids, nil)
	if err != nil {
		e.markDown()
		return fmt.Errorf("search: delete %s: %w", k, err)
	}
	if sync {
		return e.wait(ctx, t)
	}
	return nil
}

// DeleteWhere removes the documents of one tenant matching extra filters
// (ANDed with the tenant filter, which is always added here).
func (e *Engine) DeleteWhere(ctx context.Context, k Kind, tenantID uuid.UUID, sync bool, extra ...string) error {
	if e == nil {
		return ErrDisabled
	}
	if tenantID == uuid.Nil {
		return errors.New("search: delete without a tenant")
	}
	filter := append([]string{tenantFilter(tenantID)}, extra...)
	t, err := e.client.Index(e.Index(k)).DeleteDocumentsByFilter(ctx, filter, nil)
	if err != nil {
		e.markDown()
		return fmt.Errorf("search: delete %s by filter: %w", k, err)
	}
	if sync {
		return e.wait(ctx, t)
	}
	return nil
}

// PurgeTenant removes every document of a tenant from every index.
func (e *Engine) PurgeTenant(ctx context.Context, tenantID uuid.UUID, sync bool) error {
	for _, k := range indexedKinds {
		if err := e.DeleteWhere(ctx, k, tenantID, sync); err != nil {
			return err
		}
	}
	return nil
}

// CountTenant counts the documents of a tenant in every index.
func (e *Engine) CountTenant(ctx context.Context, tenantID uuid.UUID) (int64, error) {
	if e == nil {
		return 0, ErrDisabled
	}
	var n int64
	for _, k := range indexedKinds {
		var res meilisearch.DocumentsResult
		if err := e.client.Index(e.Index(k)).GetDocuments(ctx, &meilisearch.DocumentsQuery{
			Filter: tenantFilter(tenantID), Limit: 1, Fields: []string{"id"}}, &res); err != nil {
			return 0, fmt.Errorf("search: count %s: %w", k, err)
		}
		n += res.Total
	}
	return n, nil
}

// unreadyTTL is how long a kind whose index refused a search is left out.
const unreadyTTL = 30 * time.Second

// kindResult is the engine's answer for one kind.
type kindResult struct {
	kind Kind
	res  meilisearch.SearchResponse
}

// errNotReady is returned when no index of the kinds asked for can answer.
var errNotReady = errors.New("search: the indexes are not ready")

// search runs one query per kind in a single request. The engine refuses
// the whole request when one index is missing or not set up yet: a new
// kind, between the API's start and the worker that creates its index.
// Then each kind is asked on its own, and those that fail are left out for
// a while, so the others stay searchable. missing are the kinds left out;
// when that is all of them, search fails and the database answers.
func (e *Engine) search(ctx context.Context, kinds []Kind, query func(Kind) *meilisearch.SearchRequest) (out []kindResult, missing []Kind, err error) {
	ready, missing := e.ready(kinds)
	if len(ready) == 0 {
		return nil, missing, errNotReady
	}
	out, err = e.searchOnce(ctx, ready, query)
	if err == nil {
		return out, missing, nil
	}
	if !refused(err) {
		e.markDown()
		return nil, missing, err
	}
	failed := ready
	if len(ready) > 1 {
		failed = nil
		for _, k := range ready {
			one, oneErr := e.searchOnce(ctx, []Kind{k}, query)
			switch {
			case oneErr == nil:
				out = append(out, one...)
			case refused(oneErr):
				failed = append(failed, k)
			default:
				e.markDown()
				return nil, missing, oneErr
			}
		}
	}
	e.leaveOut(failed)
	missing = append(missing, failed...)
	if len(out) == 0 {
		return nil, missing, err
	}
	e.log.WarnContext(ctx, "search indexes not ready; leaving them out", "kinds", failed, "err", err)
	return out, missing, nil
}

func (e *Engine) searchOnce(ctx context.Context, kinds []Kind, query func(Kind) *meilisearch.SearchRequest) ([]kindResult, error) {
	queries := make([]*meilisearch.SearchRequest, len(kinds))
	for i, k := range kinds {
		queries[i] = query(k)
	}
	res, err := e.client.MultiSearch(ctx, &meilisearch.MultiSearchRequest{Queries: queries})
	if err != nil {
		return nil, err
	}
	out := make([]kindResult, 0, len(kinds))
	for i, r := range res.Results {
		if i < len(kinds) {
			out = append(out, kindResult{kind: kinds[i], res: r})
		}
	}
	return out, nil
}

// ready splits kinds into those to ask for and those whose index refused a
// search a moment ago.
func (e *Engine) ready(kinds []Kind) (ready, missing []Kind) {
	e.mu.Lock()
	defer e.mu.Unlock()
	for _, k := range kinds {
		if time.Now().Before(e.unready[k]) {
			missing = append(missing, k)
		} else {
			ready = append(ready, k)
		}
	}
	return ready, missing
}

// leaveOut remembers for unreadyTTL that the indexes of kinds refused a
// search.
func (e *Engine) leaveOut(kinds []Kind) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.unready == nil {
		e.unready = map[Kind]time.Time{}
	}
	for _, k := range kinds {
		e.unready[k] = time.Now().Add(unreadyTTL)
	}
}

// refused reports whether the engine is up but could not answer a query: a
// missing index, or one without its filterable attributes.
func refused(err error) bool {
	var me *meilisearch.Error
	return errors.As(err, &me) && (me.StatusCode == http.StatusBadRequest || me.StatusCode == http.StatusNotFound)
}

// tenantFilter is the isolation filter every search and filtered delete
// carries. IDs are UUIDs, so quoting cannot be escaped.
func tenantFilter(id uuid.UUID) string { return `tenant_id = "` + id.String() + `"` }

// Doc is one search document.
type Doc map[string]any
