//go:build integration

package app

import (
	"context"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/modules/extensions"
	"github.com/furkanmeclis/messora-app-go/internal/modules/search"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// queryCounter counts the statements of a pool by their sqlc name.
type queryCounter struct {
	mu sync.Mutex
	n  map[string]int
}

func (c *queryCounter) TraceQueryStart(ctx context.Context, _ *pgx.Conn, d pgx.TraceQueryStartData) context.Context {
	if name, ok := strings.CutPrefix(d.SQL, "-- name: "); ok {
		c.mu.Lock()
		c.n[strings.Fields(name)[0]]++
		c.mu.Unlock()
	}
	return ctx
}

func (c *queryCounter) TraceQueryEnd(context.Context, *pgx.Conn, pgx.TraceQueryEndData) {}

// take returns the counts since the last call.
func (c *queryCounter) take() map[string]int {
	c.mu.Lock()
	defer c.mu.Unlock()
	out := c.n
	c.n = map[string]int{}
	return out
}

// Every keystroke searches the market: the texts of the whole catalogue
// are read once, what the company may see is read every time.
func TestSearchReadsTheCatalogueOnce(t *testing.T) {
	h := newHarness(t)
	h.setupOwner()
	h.publishMarket()
	cfg := h.pool.Config()
	count := &queryCounter{n: map[string]int{}}
	cfg.ConnConfig.Tracer = count
	pool, err := pgxpool.NewWithConfig(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	src := extensionEntries(extensions.New(pool, extensions.Options{Plans: func() entitlements.Provider { return h.svc.plans }}))
	find := func(key, lang string) *search.Entry {
		t.Helper()
		list, err := src(h.ctx(), &principal.Principal{}, lang)
		if err != nil {
			t.Fatal(err)
		}
		for _, e := range list {
			if e.Key == key {
				return &e
			}
		}
		return nil
	}
	const full, light = "ListLiveExtensionVersions", "ListLiveExtensionKeys"
	tr := find("ecommerce-starter", "tr")
	if tr == nil || !strings.Contains(strings.Join(tr.Also, " "), "E-ticaret") {
		t.Fatalf("Turkish: %+v", tr)
	}
	if n := count.take(); n[full] != 1 || n[light] != 1 {
		t.Fatalf("the first search: %v", n)
	}
	// The other language, again and again: from memory.
	if en := find("ecommerce-starter", "en"); en == nil || en.Title == tr.Title || !strings.Contains(strings.Join(tr.Also, "|"), en.Title) {
		t.Fatalf("English: %+v, Turkish: %+v", en, tr)
	}
	find("ecommerce-starter", "tr")
	if n := count.take(); n[full] != 0 || n[light] != 2 {
		t.Fatalf("the next searches: %v", n)
	}

	// What decides who sees it is never from memory.
	h.ownerExec(`INSERT INTO extension_settings (key, rollout, workspace_ids) VALUES ('twenty', 'workspaces', '{}')
		ON CONFLICT (key) DO UPDATE SET rollout = 'workspaces', workspace_ids = '{}'`)
	if e := find("twenty", "tr"); e != nil {
		t.Fatalf("rolled out to others: %+v", e)
	}
	h.ownerExec(`UPDATE extension_settings SET rollout = 'all' WHERE key = 'twenty'`)
	if find("twenty", "tr") == nil {
		t.Fatal("rolled out to everybody")
	}
	h.ownerExec(`UPDATE extension_versions SET manifest = jsonb_set(manifest, '{plans,visible}', '["nobody"]') WHERE key = 'twenty'`)
	if e := find("twenty", "tr"); e != nil {
		t.Fatalf("for another plan: %+v", e)
	}
	h.ownerExec(`UPDATE extension_versions SET state = 'disabled' WHERE key = 'woocommerce'`)
	if e := find("woocommerce", "tr"); e != nil {
		t.Fatalf("disabled: %+v", e)
	}
	if n := count.take(); n[full] != 0 {
		t.Fatalf("the texts did not change: %v", n)
	}
	// A new version brings its own texts.
	h.ownerExec(`INSERT INTO extension_versions (key, version, kind, runtime, categories, content_hash, manifest, privacy, privacy_version, content, locales, guides, icon, state)
		SELECT key, '99.0.0', kind, runtime, categories, repeat('a', 64), jsonb_set(manifest, '{name}', '"Yepyeni"'), privacy, privacy_version, content, locales, guides, icon, 'live'
		FROM extension_versions WHERE key = 'ecommerce-starter' LIMIT 1`)
	if e := find("ecommerce-starter", "tr"); e == nil || e.Title != "Yepyeni" {
		t.Fatalf("the new version: %+v", e)
	}
	if n := count.take(); n[full] != 1 {
		t.Fatalf("the new version is read once: %v", n)
	}
	// The search lists what the market lists, in its order.
	list, err := h.svc.market.List(h.ctx(), "tr")
	if err != nil {
		t.Fatal(err)
	}
	entries, err := src(h.ctx(), &principal.Principal{}, "tr")
	if err != nil || len(entries) != len(list) {
		t.Fatalf("%d entries for %d extensions: %v", len(entries), len(list), err)
	}
	for i, e := range list {
		if entries[i].Key != e.Key || entries[i].Title != e.Name || entries[i].Subtitle != e.Summary {
			t.Errorf("%d: %+v, the market has %s %q", i, entries[i], e.Key, e.Name)
		}
	}
}

// A market that does not answer neither delays nor fails the contacts.
func TestSearchSlowLiveKind(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.addContact(owner, "+905551110031", "Armut Bey")
	release := make(chan struct{})
	t.Cleanup(func() { close(release) })
	h.svc.search.SetSource(search.KindExtensions, func(context.Context, *principal.Principal, string) ([]search.Entry, error) {
		select { // deaf to its context, too
		case <-release:
		case <-time.After(15 * time.Second):
		}
		return nil, nil
	})
	start := time.Now()
	if d := h.search(owner, "armut"); !hasHit(d, "contacts:Armut Bey") {
		t.Fatalf("contacts: %v", hitTitles(d))
	}
	if took := time.Since(start); took > 8*time.Second {
		t.Fatalf("took %s", took)
	}
}
