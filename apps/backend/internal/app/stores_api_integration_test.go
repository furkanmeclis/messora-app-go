//go:build integration

package app

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk/storetest"
)

// TestStoresAPI: the store page's data and "sync again", with the state a
// store has while it is imported, read, failing and paused.
func TestStoresAPI(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	agent, _ := h.inviteAgent(owner)
	shop := &storetest.Shop{}
	shop.AddItem("Mug", 1999, 3)
	shop.Buy("0555 111 22 33", "Mug", 1999, time.Now().Add(-time.Hour))
	e := h.connectStore(shop, storetest.ShopManifest(), map[string]string{"token": "t"}, nil)
	path := "/api/v1/stores/" + e.store.ID.String()
	get := func(token string) map[string]any {
		t.Helper()
		r := h.do(call{method: "GET", path: path, token: token})
		h.expect(r, 200, "")
		return r.data()
	}
	if s := get(agent); s["state"] != "importing" || s["product_count"].(float64) != 0 || len(s["syncs"].([]any)) != 2 {
		t.Fatalf("before the import: %v", s)
	}
	e.importAll()
	if s := get(owner); s["state"] != "ok" || s["product_count"].(float64) != 1 || s["order_count"].(float64) != 1 || s["currency"] != "EUR" {
		t.Fatalf("after the import: %v", s)
	}

	// Only who manages extensions may ask for another reading.
	h.expect(h.do(call{method: "POST", path: path + "/sync", token: agent}), 403, "FORBIDDEN")
	r := h.do(call{method: "POST", path: path + "/sync", token: owner})
	h.expect(r, 202, "")
	if r.data()["state"] != "syncing" {
		t.Fatalf("after the request: %s", r.raw)
	}
	e.task(connect.TypeStoreSync, connect.ConnectionTask{ConnectionID: e.conn})
	if y := e.sync("orders"); y.Mode != "full" || y.FullRequested || y.Items != 1 {
		t.Fatalf("the requested run: %+v", y)
	}

	// Asked for while a catch-up runs: the full run follows at once.
	e.importAll()
	e.exec(`UPDATE store_syncs SET run_started_at = now(), mode = 'changes', changes_since = now() - interval '1 hour', next_run_at = now() WHERE resource = 'orders'`)
	h.expect(h.do(call{method: "POST", path: path + "/sync", token: owner}), 202, "")
	e.exec(`UPDATE store_syncs SET next_run_at = now() + interval '1 hour' WHERE resource = 'products'`)
	e.task(connect.TypeStoreSync, connect.ConnectionTask{ConnectionID: e.conn})
	if y := e.sync("orders"); y.Mode != "changes" || !y.FullRequested || time.Until(y.NextRunAt) > time.Minute {
		t.Fatalf("after the catch-up: %+v", y)
	}

	shop.Limit(true)
	e.page()
	s := get(owner)
	if s["state"] != "failing" || s["syncs"].([]any)[0].(map[string]any)["error_code"] != sdk.CodeRateLimited {
		t.Fatalf("while the store refuses: %v", s)
	}
	e.exec(`UPDATE extension_installations SET status = 'paused'`)
	if s := get(owner); s["state"] != "paused" {
		t.Fatalf("paused: %v", s)
	}
	h.expect(h.do(call{method: "POST", path: path + "/sync", token: owner}), 409, "STORE_NOT_CONNECTED")

	// Another tenant sees nothing.
	o := h.tenant("other")
	other := o.ownerSession("other@example.com", "Other Owner")
	o.expect(o.do(call{method: "GET", path: path, token: other}), 404, "NOT_FOUND")
	o.expect(o.do(call{method: "POST", path: path + "/sync", token: other}), 404, "NOT_FOUND")
	r = o.do(call{method: "GET", path: "/api/v1/stores", token: other})
	o.expect(r, 200, "")
	if len(r.list()) != 0 {
		t.Fatalf("another tenant's stores: %s", r.raw)
	}
}

// TestConversationOrders: the orders beside a conversation are its
// customer's, for people who may read the conversation.
func TestConversationOrders(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	seller, sellerID := h.invite(owner, "satis@example.com", "agent")
	sales, support := h.createDepartment(owner, "Satış", "sales"), h.createDepartment(owner, "Destek", "support")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": sellerID, "role": "member"}}}}), 200, "")
	h.inbound("905321110011", "wamid.o1", "Merhaba", time.Now().Add(-time.Minute))
	h.inbound("905321110022", "wamid.o2", "Merhaba", time.Now())
	hidden, own := h.conversationOf("905321110011"), h.conversationOf("905321110022")
	orders := func(token, conv string) map[string]any {
		t.Helper()
		r := h.do(call{method: "GET", path: "/api/v1/conversations/" + conv + "/orders", token: token})
		h.expect(r, 200, "")
		return r.data()
	}
	if d := orders(owner, own); d["connected"] != false || len(d["orders"].([]any)) != 0 {
		t.Fatalf("without a store: %v", d)
	}
	s := h.testStore("shop")
	s.order(sdk.Order{ExternalID: "1", Number: "1001", Status: sdk.OrderShipped, Total: "49.90", Phone: "+905321110022", PlacedAt: time.Now().Add(-48 * time.Hour),
		Lines:     []sdk.OrderLine{{Name: "Mug", Options: "Red", Quantity: "2", Total: "49.90"}},
		Shipments: []sdk.Shipment{{ExternalID: "s1", Carrier: "Cargo", TrackingNumber: "TK1", Status: sdk.ShipmentShipped}}})
	s.order(sdk.Order{ExternalID: "2", Number: "1002", Phone: "+905321110022"})
	s.order(sdk.Order{ExternalID: "3", Number: "1003", Phone: "+905321110011"})
	list := orders(owner, own)["orders"].([]any)
	if len(list) != 2 || list[0].(map[string]any)["number"] != "1002" {
		t.Fatalf("orders: %v", list)
	}
	o := list[1].(map[string]any)
	if o["total"] != "49.9" || o["status"] != "shipped" || o["lines"].([]any)[0].(map[string]any)["options"] != "Red" ||
		o["shipments"].([]any)[0].(map[string]any)["tracking_number"] != "TK1" {
		t.Fatalf("order: %v", o)
	}

	h.placeIn(hidden, support)
	h.placeIn(own, sales)
	h.enterDepartmentsMode(owner)
	if n := len(orders(seller, own)["orders"].([]any)); n != 2 {
		t.Fatalf("the seller's own conversation: %d orders", n)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/conversations/" + hidden + "/orders", token: seller}), 404, "NOT_FOUND")
}
