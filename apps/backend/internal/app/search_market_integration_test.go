//go:build integration

package app

import (
	"context"
	"slices"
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
	src := extensionEntries(extensions.New(pool, extensions.Options{Plans: func() entitlements.Provider { return h.svc.plans },
		Flag: h.svc.runtime.Flag}))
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
	// Not offered on the plan: the market lists it locked, so it stays.
	h.ownerExec(`UPDATE extension_versions SET manifest = jsonb_set(manifest, '{plans,visible}', '["nobody"]') WHERE key = 'twenty'`)
	if find("twenty", "tr") == nil {
		t.Fatal("for another plan: not listed")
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

// A connected app finds what it was granted, nothing else of what the
// member sees, also when it asks for a type by name. The older types too:
// search must not be the way around the packs.
func TestMCPSearchFollowsThePacks(t *testing.T) {
	h := newHarness(t)
	h.withSearch()
	owner, _ := h.connect()
	h.publishMarket()
	h.inbound(testCustomer, "wamid.mcp1", "Acme siparişi nerede", time.Now())
	h.addContact(owner, "+905551110032", "Acme Bey")
	h.created(owner, "/api/v1/groups", map[string]any{"name": "Acme grup"})
	h.created(owner, "/api/v1/tags", map[string]any{"name": "Acme etiket"})
	h.created(owner, "/api/v1/segments", map[string]any{"name": "Acme segment",
		"definition": map[string]any{"field": "name", "operator": "contains", "value": "x"}})
	h.quickReply(owner, map[string]any{"shortcut": "acme", "title": "Acme hazır", "body": "Acme"}, 201, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/support/tickets", token: owner, body: map[string]any{"category": "bug", "subject": "Acme bilet", "description": "x"}}), 201, "")
	h.ownerExec(`UPDATE users SET name = 'Acme Sahibi'`)
	h.indexPending()

	// asked are the types the calls ask for; nil asks for none.
	kinds := func(asked []string, do func(args map[string]any) map[string]any) string {
		t.Helper()
		found := map[string]bool{}
		for _, q := range []string{"acme", "welcome", "ecommerce", "api keys"} {
			args := map[string]any{"q": q}
			if asked != nil {
				args["types"] = asked
			}
			for _, hit := range hitTitles(do(args)) {
				kind, _, _ := strings.Cut(hit, ":")
				found[kind] = true
			}
		}
		var list []string
		for _, k := range search.AllKinds {
			if found[string(k)] {
				list = append(list, string(k))
			}
		}
		return strings.Join(list, " ")
	}
	var every []string
	for _, k := range search.AllKinds {
		every = append(every, string(k))
	}
	const redirect = "https://claude.ai/api/mcp/auth_callback"
	for scope, want := range map[string]string{
		"insights":                            "help_articles",
		"insights contacts":                   "contacts groups segments tags help_articles",
		"insights inbox":                      "conversations messages quick_replies help_articles",
		"insights messaging":                  "phone_numbers help_articles",
		"insights automations":                "automation_presets help_articles",
		"insights market support ai_profiles": "extensions support_tickets help_articles",
	} {
		s := h.mcpSession(h.mcpConnect(owner, h.mcpClient("App "+scope, redirect), redirect, scope)["access_token"].(string))
		var last map[string]any
		ask := func(args map[string]any) map[string]any {
			t.Helper()
			out, isErr := callTool(t, s, "search", args)
			if isErr {
				t.Fatalf("%s, %v: %v", scope, args, out)
			}
			if d, ok := out["data"].(map[string]any); ok {
				out = d
			}
			last = out
			return out
		}
		if got := kinds(nil, ask); got != want {
			t.Errorf("%s: %q, want %q", scope, got, want)
		}
		if got := kinds(every, ask); got != want {
			t.Errorf("%s, by name: %q, want %q", scope, got, want)
		}
		// The answer names what was left out, so that nothing found is not
		// read as nothing there. Members are in no pack, so never named.
		out := strs(last["not_granted"])
		if slices.Contains(out, "users") {
			t.Errorf("%s: not granted names members: %v", scope, out)
		}
		for k, pack := range map[string]string{"contacts": "contacts", "support_tickets": "support", "extensions": "market", "ai_profiles": "ai_profiles"} {
			if slices.Contains(out, k) == slices.Contains(strings.Fields(scope), pack) {
				t.Errorf("%s: not granted: %v (%s)", scope, out, k)
			}
		}
		if slices.Contains(out, "help_articles") {
			t.Errorf("%s: not granted: %v", scope, out)
		}
	}
	// The member finds them all, with nothing to explain.
	var member map[string]any
	if got := kinds(nil, func(args map[string]any) map[string]any {
		member = h.search(owner, args["q"].(string))
		return member
	}); got != "contacts conversations messages groups segments tags quick_replies automation_presets phone_numbers users extensions support_tickets help_articles" {
		t.Errorf("the member: %q", got)
	}
	if member["not_granted"] != nil {
		t.Errorf("the member: %v", member["not_granted"])
	}
}
