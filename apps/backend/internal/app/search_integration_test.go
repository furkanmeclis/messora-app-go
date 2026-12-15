//go:build integration

package app

import (
	"context"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"

	"github.com/furkanmeclis/messora-app-go/internal/modules/search"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// withSearch starts a Meilisearch container and points the harness's
// search service and indexer at it. It returns the engine and a function
// that stops the container.
func (h *harness) withSearch() (*search.Engine, func()) {
	h.t.Helper()
	endpoint, stop := testutil.Meilisearch(h.t)
	e := search.NewEngine(search.EngineOptions{URL: endpoint, MasterKey: testutil.MeiliMasterKey, IndexPrefix: "t_", Logger: testutil.DiscardLogger()})
	if err := e.EnsureIndexes(context.Background()); err != nil {
		h.t.Fatal(err)
	}
	h.svc.search.SetEngine(e)
	h.svc.indexer.SetEngine(e)
	return e, stop
}

// indexPending does what the worker's relay and search:sync tasks do: it
// takes every queued change from search_outbox (system pool) and indexes
// it as its tenant, waiting until the engine applied it.
func (h *harness) indexPending() int {
	h.t.Helper()
	ctx := tenant.System(context.Background())
	rows, err := h.sys.Query(ctx, `DELETE FROM search_outbox RETURNING tenant_id, entity, entity_id`)
	if err != nil {
		h.t.Fatal(err)
	}
	byTenant := map[uuid.UUID][]search.Item{}
	n := 0
	for rows.Next() {
		var t uuid.UUID
		var it search.Item
		if err := rows.Scan(&t, &it.Entity, &it.ID); err != nil {
			h.t.Fatal(err)
		}
		byTenant[t] = append(byTenant[t], it)
		n++
	}
	rows.Close()
	for t, items := range byTenant {
		if err := h.svc.indexer.Sync(tenant.WithID(context.Background(), t), items, true); err != nil {
			h.t.Fatal(err)
		}
	}
	return n
}

// search calls GET /search and returns the data object.
func (h *harness) search(token, q string, extra ...string) map[string]any {
	h.t.Helper()
	path := "/api/v1/search?q=" + url.QueryEscape(q)
	for _, e := range extra {
		path += "&" + e
	}
	r := h.do(call{method: "GET", path: path, token: token})
	h.expect(r, 200, "")
	return r.data()
}

// hitTitles lists "type:title" of every hit.
func hitTitles(d map[string]any) []string {
	var out []string
	groups, _ := d["groups"].([]any)
	for _, g := range groups {
		gm := g.(map[string]any)
		for _, x := range gm["hits"].([]any) {
			out = append(out, gm["type"].(string)+":"+x.(map[string]any)["title"].(string))
		}
	}
	return out
}

func hasHit(d map[string]any, want string) bool {
	for _, h := range hitTitles(d) {
		if h == want {
			return true
		}
	}
	return false
}

func (h *harness) addContact(token, phone, name string) string {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/contacts", token: token, body: map[string]any{"phone": phone, "name": name}})
	h.expect(r, 201, "")
	return r.data()["id"].(string)
}

// Tenant A never finds B's documents, whatever the query; Turkish letters
// match their plain forms; deletes purge; API keys need search.read.
func TestSearchTenantIsolation(t *testing.T) {
	h := newHarness(t)
	e, _ := h.withSearch()
	hb := h.tenant("beta")
	ownerA, _ := h.setupOwner()
	ownerB := hb.ownerSession("owner@beta.test", "Beta Owner")

	idA := h.addContact(ownerA, "+905551110001", "Oğuz Kaya")
	h.addContact(ownerA, "+905551110002", "Işık Demir")
	hb.addContact(ownerB, "+905551110003", "Oğuz Başka")
	if n := h.indexPending(); n < 3 {
		t.Fatalf("queued changes: %d", n)
	}

	a := h.search(ownerA, "oguz")
	if a["engine"] != "meilisearch" || !hasHit(a, "contacts:Oğuz Kaya") || hasHit(a, "contacts:Oğuz Başka") {
		t.Fatalf("A: %v", hitTitles(a))
	}
	hit := a["groups"].([]any)[0].(map[string]any)["hits"].([]any)[0].(map[string]any)
	if hit["url"] != "/contacts/"+idA || hit["subtitle"] != "+905551110001" {
		t.Fatalf("hit: %v", hit)
	}
	if hl := hit["highlights"].(map[string]any)["title"].([]any); len(hl) != 1 || hl[0].(map[string]any)["start"] != float64(0) || hl[0].(map[string]any)["length"] != float64(4) {
		t.Fatalf("highlight: %v", hit["highlights"])
	}
	b := hb.search(ownerB, "oğuz")
	if !hasHit(b, "contacts:Oğuz Başka") || hasHit(b, "contacts:Oğuz Kaya") {
		t.Fatalf("B: %v", hitTitles(b))
	}
	// ı ↔ i (the engine's own normalisation does not fold it).
	if d := h.search(ownerA, "isik"); !hasHit(d, "contacts:Işık Demir") {
		t.Fatalf("isik: %v", hitTitles(d))
	}
	// The query cannot widen the filter: it is search text, never a filter.
	for _, q := range []string{`" OR tenant_id = "` + hb.tenantID.String(), hb.tenantID.String(), "Başka"} {
		if d := h.search(ownerA, q); hasHit(d, "contacts:Oğuz Başka") {
			t.Fatalf("A found B's contact with %q", q)
		}
	}
	// Directly at the engine: the documents carry their tenant.
	if h.count("SELECT count(*) FROM search_outbox") != 0 {
		t.Fatal("drained")
	}

	// Phone prefixes as people type them.
	if d := h.search(ownerA, "0555111000"); !hasHit(d, "contacts:Oğuz Kaya") {
		t.Fatalf("phone: %v", hitTitles(d))
	}

	// API keys: search.read is required; each type needs its own scope.
	h.expect(h.do(call{method: "GET", path: "/api/v1/search?q=oguz", token: h.apiKey(ownerA, "contacts.read"), noBFF: true}), 403, "FORBIDDEN")
	onlySearch := h.apiKey(ownerA, "search.read")
	r := h.do(call{method: "GET", path: "/api/v1/search?q=oguz", token: onlySearch, noBFF: true})
	h.expect(r, 200, "")
	if len(hitTitles(r.data())) != 0 || len(r.data()["quick_actions"].([]any)) != 0 {
		t.Fatalf("a key without contacts.read finds nothing and gets no quick actions: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/search?q=oguz&types=contacts,campaigns", token: h.apiKey(ownerA, "search.read", "contacts.read"), noBFF: true})
	h.expect(r, 200, "")
	if !hasHit(r.data(), "contacts:Oğuz Kaya") {
		t.Fatalf("key: %s", r.raw)
	}

	// Quick actions for a session: matched by keywords, TR or EN.
	qa := h.search(ownerA, "yeni kampanya")["quick_actions"].([]any)
	if len(qa) != 1 || qa[0].(map[string]any)["key"] != "campaign.create" {
		t.Fatalf("quick actions: %v", qa)
	}
	if n := len(h.search(ownerA, "")["quick_actions"].([]any)); n < 5 {
		t.Fatalf("empty query lists the quick actions: %d", n)
	}

	// Deleting purges the document.
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + idA, token: ownerA}), 204, "")
	h.indexPending()
	if d := h.search(ownerA, "oguz"); hasHit(d, "contacts:Oğuz Kaya") {
		t.Fatalf("deleted contact still found: %v", hitTitles(d))
	}

	// A deleted workspace's documents are purged by the platform job.
	if _, err := h.owner.Exec(context.Background(), `UPDATE tenants SET status = 'deleted' WHERE id = $1`, hb.tenantID); err != nil {
		t.Fatal(err)
	}
	if n, err := search.Maintain(context.Background(), e, h.sys); err != nil || n != 1 {
		t.Fatalf("maintain: %d %v", n, err)
	}
	if err := e.EnsureIndexes(context.Background()); err != nil { // waits behind the purge tasks
		t.Fatal(err)
	}
	if _, err := h.owner.Exec(context.Background(), `UPDATE tenants SET status = 'active' WHERE id = $1`, hb.tenantID); err != nil {
		t.Fatal(err)
	}
	if d := hb.search(ownerB, "oguz"); len(hitTitles(d)) != 0 {
		t.Fatalf("purged workspace still has documents: %v", hitTitles(d))
	}
}

// Conversations and messages follow the inbox visibility rules; a new
// assignee rewrites who finds the messages.
func TestSearchInboxVisibility(t *testing.T) {
	h := newHarness(t)
	h.withSearch()
	owner, _ := h.connect()
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	_, otherID := h.invite(owner, "other@example.com", "agent")
	h.inbound(testCustomer, "wamid.s1", "Siparişim nerede kaldı acaba", time.Now())
	h.indexPending()

	d := h.search(agent, "siparisim")
	if !hasHit(d, "messages:Customer 33") || !hasHit(d, "conversations:Customer 33") {
		t.Fatalf("agent sees an unassigned conversation: %v", hitTitles(d))
	}
	conv := h.conversationOf(testCustomer)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: owner, body: map[string]any{"assignee_id": otherID}}), 200, "")
	h.indexPending()
	if d := h.search(agent, "siparisim"); len(hitTitles(d)) != 0 {
		t.Fatalf("assigned to someone else: hidden from the agent: %v", hitTitles(d))
	}
	if d := h.search(owner, "siparisim"); !hasHit(d, "messages:Customer 33") {
		t.Fatalf("read_all sees it: %v", hitTitles(d))
	}
}

// A reindex rebuilds the documents and removes stale ones; with the engine
// down, contacts are answered from the database and nothing fails.
func TestSearchReindexAndFallback(t *testing.T) {
	h := newHarness(t)
	e, stop := h.withSearch()
	owner, _ := h.setupOwner()
	h.addContact(owner, "+905551110009", "Çağrı Öztürk")
	// Not drained: only the reindex indexes it.
	if _, err := h.pool.Exec(h.ctx(), "DELETE FROM search_outbox"); err != nil {
		t.Fatal(err)
	}
	stale := search.Doc{"id": uuid.NewString(), "tenant_id": h.tenantID.String(), "name": "Çağrı Hayalet", "rev": 1}
	if err := e.Upsert(context.Background(), search.KindContacts, []search.Doc{stale}, true); err != nil {
		t.Fatal(err)
	}
	if reindexed, err := h.svc.indexer.Reconcile(h.ctx()); err != nil || !reindexed {
		t.Fatalf("first reconcile reindexes: %v %v", reindexed, err)
	}
	d := h.search(owner, "cagri")
	if !hasHit(d, "contacts:Çağrı Öztürk") || hasHit(d, "contacts:Çağrı Hayalet") {
		t.Fatalf("after reindex: %v", hitTitles(d))
	}
	if h.count("SELECT count(*) FROM search_index_state WHERE version = $1", search.SchemaVersion) != 1 {
		t.Fatal("index state recorded")
	}
	if reindexed, err := h.svc.indexer.Reconcile(h.ctx()); err != nil || reindexed {
		t.Fatalf("second reconcile only expires: %v %v", reindexed, err)
	}

	// The relay hands queued changes to tenant-tagged search:sync tasks.
	h.addContact(owner, "+905551110010", "Relay Kişi")
	client := queue.NewClient(h.rdb)
	defer client.Close()
	if n, err := search.NewRelay(h.sys, client, e, search.RelayOptions{}).Round(context.Background()); err != nil || n < 1 {
		t.Fatalf("relay: %d %v", n, err)
	}
	insp := asynq.NewInspectorFromRedisClient(h.rdb)
	tasks, err := insp.ListPendingTasks(queue.Route(search.TypeSync))
	if err != nil || len(tasks) != 1 || tasks[0].Type != search.TypeSync || !strings.Contains(string(tasks[0].Payload), `"e":"contact"`) {
		t.Fatalf("sync task: %v %v", tasks, err)
	}

	stop()
	time.Sleep(6 * time.Second) // the health answer is cached for 5 s
	d = h.search(owner, "cagri")
	if d["engine"] != "database" || !hasHit(d, "contacts:Çağrı Öztürk") {
		t.Fatalf("fallback: %v %v", d["engine"], hitTitles(d))
	}
	if d := h.search(owner, "555111000"); !hasHit(d, "contacts:Çağrı Öztürk") {
		t.Fatalf("fallback by phone: %v", hitTitles(d))
	}
	if res, ok := ready(h, e); ok {
		t.Fatalf("engine down: %v", res)
	}
}

// ready runs the engine's readiness check: it fails (degraded) while down.
func ready(_ *harness, e *search.Engine) (any, bool) {
	res, err := e.Check(context.Background())
	return res, err == nil
}

// A contact without a phone is found in the engine by their username, also
// when only the username changed, and is shown by it.
func TestSearchFindsUsernames(t *testing.T) {
	h := newHarness(t)
	_, stop := h.withSearch()
	defer stop()
	owner, _ := h.connect()
	h.userIDContact("TR.u1x9", "ayse.demir", "wamid.se1")
	h.indexPending()
	for _, q := range []string{"@ayse", "ayse.demir", "demir"} {
		d := h.search(owner, q)
		if d["engine"] != "meilisearch" || !hasHit(d, "contacts:@ayse.demir") || !hasHit(d, "conversations:@ayse.demir") {
			t.Fatalf("%q: %v", q, hitTitles(d))
		}
	}
	h.userIDContact("TR.u1x9", "zeynep.k", "wamid.se2")
	h.indexPending()
	if d := h.search(owner, "@zeynep"); !hasHit(d, "contacts:@zeynep.k") {
		t.Fatalf("new username: %v", hitTitles(d))
	}
}
