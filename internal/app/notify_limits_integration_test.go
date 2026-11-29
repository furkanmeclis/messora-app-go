//go:build integration

package app

import (
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/apiguard"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// notificationsOf lists the session's notifications of kind.
func (h *harness) notificationsOf(token, kind string) []map[string]any {
	h.t.Helper()
	items, _ := h.notifications(token, "?limit=100")
	var out []map[string]any
	for _, it := range items {
		if it["kind"] == kind {
			out = append(out, it)
		}
	}
	return out
}

// kindTotal is how many events of kind the session's notifications
// gather (coalesced ones count each).
func (h *harness) kindTotal(token, kind string) int {
	h.t.Helper()
	n := 0
	for _, it := range h.notificationsOf(token, kind) {
		n += int(it["count"].(float64))
	}
	return n
}

// limitNotices counts the plan-limit notifications of resource at level
// (approaching, reached) the session got.
func (h *harness) limitNotices(token, resource, level string) int {
	h.t.Helper()
	h.notifyPump()
	n := 0
	for _, it := range h.notificationsOf(token, "plan.limit_"+level) {
		if strings.Contains(it["title"].(string), map[string]string{"contacts": "kişi", "storage_bytes": "depolama",
			"api_calls_per_month": "API", "ai_credits_per_month": "kredi"}[resource]) ||
			strings.Contains(strings.ToLower(it["title"].(string)), map[string]string{"contacts": "contacts", "storage_bytes": "storage",
				"api_calls_per_month": "api calls", "ai_credits_per_month": "ai credits"}[resource]) {
			n += int(it["count"].(float64))
		}
	}
	return n
}

// Plan-limit notifications (docs/NOTIFICATIONS.md): approaching at 80 %
// and reached on the first refusal, once per limit and period, to the
// billing people only, for contacts (panel, API send, import), storage,
// AI credits and API calls.
func TestPlanLimitNotifications(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, _ := h.invite(owner, "agent@limits.test", "agent")
	plan := entitlements.Default()
	plan.Contacts = 5
	h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: plan})

	t.Run("contacts: approaching at 4 of 5, reached on the first refusal, once each", func(t *testing.T) {
		for i := 1; i <= 3; i++ {
			h.created(owner, "/api/v1/contacts", map[string]any{"phone": "+90555100000" + itoa(int64(i))})
		}
		if n := h.limitNotices(owner, "contacts", "approaching"); n != 0 {
			t.Fatalf("approaching at 60 %%: %d", n)
		}
		h.created(owner, "/api/v1/contacts", map[string]any{"phone": "+905551000004"})
		h.created(owner, "/api/v1/contacts", map[string]any{"phone": "+905551000005"})
		if n := h.limitNotices(owner, "contacts", "approaching"); n != 1 {
			t.Fatalf("approaching: %d", n)
		}
		for _, p := range []string{"+905551000006", "+905551000007"} {
			limitErr(t, h.do(call{method: "POST", path: "/api/v1/contacts", token: owner, body: map[string]any{"phone": p}}), "contacts", "5", "5")
		}
		// A send to a new number is refused the same way (its transaction
		// rolls back; the notice was sent already).
		r := h.do(call{method: "POST", path: "/api/v1/messages", token: owner, body: map[string]any{"to": "+905551000008", "type": "template",
			"template": map[string]any{"name": "order_update", "language": "en"}}})
		limitErr(t, r, "contacts", "5", "5")
		if n := h.limitNotices(owner, "contacts", "reached"); n != 1 {
			t.Fatalf("reached: %d", n)
		}
		if n := h.limitNotices(owner, "contacts", "approaching"); n != 1 {
			t.Fatalf("approaching repeated: %d", n)
		}
		got := h.notificationsOf(owner, "plan.limit_reached")[0]
		if got["link"] != "/settings/plan" || !strings.Contains(got["body"].(string), "5 / 5") {
			t.Fatalf("reached: %v", got)
		}
		// Agents do not manage the plan.
		if items, _ := h.notifications(agent, ""); len(items) != 0 {
			t.Fatalf("agent notified: %v", items)
		}
		// Retried delivery tasks deliver nothing twice.
		if _, err := h.pool.Exec(h.ctx(), "UPDATE outbox_events SET published_at = NULL WHERE topic = 'task:notify:deliver'"); err != nil {
			t.Fatal(err)
		}
		if h.limitNotices(owner, "contacts", "reached") != 1 || h.limitNotices(owner, "contacts", "approaching") != 1 {
			t.Fatal("a retried delivery duplicated the notices")
		}
		// One marker per level and period.
		if n := h.count("SELECT count(*) FROM plan_limit_notices WHERE resource = 'contacts'"); n != 2 {
			t.Fatalf("%d markers", n)
		}
	})

	t.Run("contacts: an import past the limit sends reached in the batch's transaction", func(t *testing.T) {
		hi := h.tenant("importlimits")
		io := hi.setupOwnerAs("owner@importlimits.test")
		p := entitlements.Default()
		p.Contacts = 3
		h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: plan, hi.tenantID: p})
		code, raw, _ := hi.uploadAt(hi.host, io, "POST", "/api/v1/contact-imports?filename=people.csv", "text/csv",
			[]byte("phone\n+905553000001\n+905553000002\n+905553000003\n+905553000004\n+905553000005\n"))
		if code != 201 {
			t.Fatalf("upload: %d %s", code, raw)
		}
		var up resp
		_ = jsonUnmarshal(raw, &up.body)
		imp := up.data()["id"].(string)
		hi.expect(hi.do(call{method: "POST", path: "/api/v1/contact-imports/" + imp + "/start", token: io,
			body: map[string]any{"mapping": map[string]string{"phone": "phone"}, "duplicate_policy": "update"}}), 202, "")
		if err := h.svc.contacts.Run(hi.ctx(), uuid.MustParse(imp)); err != nil {
			t.Fatal(err)
		}
		if d := hi.do(call{method: "GET", path: "/api/v1/contact-imports/" + imp, token: io}).data(); d["created_count"] != float64(3) || d["failed_count"] != float64(2) {
			t.Fatalf("import: %v", d)
		}
		if n := hi.limitNotices(io, "contacts", "reached"); n != 1 {
			t.Fatalf("import reached: %d", n)
		}
		// The other workspace's notices are its own.
		if n := h.limitNotices(owner, "contacts", "reached"); n != 1 {
			t.Fatalf("first workspace: %d", n)
		}
	})

	t.Run("storage: approaching and a refused upload", func(t *testing.T) {
		// The stored size of the file (with its preview), measured in
		// another workspace.
		png := testPNG(t, 8, 8, 1)
		hp := h.tenant("storageprobe")
		hp.expect(hp.libUpload(hp.setupOwnerAs("owner@storageprobe.test"), "a.png", "image/png", png, ""), 201, "")
		var size int64
		if err := h.pool.QueryRow(hp.ctx(), "SELECT size_bytes + thumb_bytes FROM media_assets").Scan(&size); err != nil {
			t.Fatal(err)
		}
		used, err := db.New(h.pool).StorageBytesUsed(h.ctx())
		if err != nil {
			t.Fatal(err)
		}
		p := plan
		p.StorageBytes = used + size*5/4 // the file passes 80 %, a second one does not fit
		h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: p})
		h.expect(h.libUpload(owner, "a.png", "image/png", png, ""), 201, "")
		if n := h.limitNotices(owner, "storage_bytes", "approaching"); n != 1 {
			t.Fatalf("storage approaching: %d", n)
		}
		for _, seed := range []uint8{2, 3} {
			if r := h.libUpload(owner, "b.png", "image/png", testPNG(t, 8, 8, seed), ""); r.status != 409 {
				t.Fatalf("upload past the storage: %d %s", r.status, r.raw)
			}
		}
		if n := h.limitNotices(owner, "storage_bytes", "reached"); n != 1 {
			t.Fatalf("storage reached: %d", n)
		}
		h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: plan})
	})

	t.Run("AI credits: approaching at 80 % of the month's allowance, reached when none are left", func(t *testing.T) {
		p := plan
		p.AICreditsPerMonth = 10
		h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: p})
		consume := func(milli int64) {
			t.Helper()
			if err := pgx.BeginFunc(h.ctx(), h.pool, func(tx pgx.Tx) error { return h.svc.credits.Consume(h.ctx(), tx, milli) }); err != nil {
				t.Fatal(err)
			}
		}
		consume(7000)
		if n := h.limitNotices(owner, "ai_credits_per_month", "approaching"); n != 0 {
			t.Fatalf("approaching at 70 %%: %d", n)
		}
		consume(1500)
		if n := h.limitNotices(owner, "ai_credits_per_month", "approaching"); n != 1 {
			t.Fatalf("approaching: %d", n)
		}
		consume(1500) // exactly used up
		consume(500)  // booked past the end (a call that started with credits)
		if n := h.limitNotices(owner, "ai_credits_per_month", "reached"); n != 1 {
			t.Fatalf("reached: %d", n)
		}
		if b, _ := h.svc.credits.Balance(h.ctx()); !b.Exhausted() {
			t.Fatalf("balance %+v", b)
		}
		h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: plan})
	})

	t.Run("API calls: approaching at 80 % of the month's quota, reached on the first refusal", func(t *testing.T) {
		if err := h.rdb.Del(h.ctx(), apiguard.QuotaKey(h.tenantID, time.Now())).Err(); err != nil {
			t.Fatal(err)
		}
		p := plan
		p.APICallsPerMonth = 5
		h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: p})
		key := h.apiKey(owner, "contacts.read")
		for i := 1; i <= 5; i++ {
			h.expect(h.do(call{method: "GET", path: "/api/v1/contacts", token: key, noBFF: true}), 200, "")
			if want := map[bool]int{true: 1, false: 0}[i >= 4]; h.limitNotices(owner, "api_calls_per_month", "approaching") != want {
				t.Fatalf("call %d: approaching notices, want %d", i, want)
			}
		}
		for range 3 {
			h.expect(h.do(call{method: "GET", path: "/api/v1/contacts", token: key, noBFF: true}), 429, entitlements.CodeQuotaExceeded)
		}
		if n := h.limitNotices(owner, "api_calls_per_month", "reached"); n != 1 {
			t.Fatalf("reached: %d", n)
		}
		if n := h.limitNotices(owner, "api_calls_per_month", "approaching"); n != 1 {
			t.Fatalf("approaching repeated: %d", n)
		}
	})
}
