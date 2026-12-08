//go:build integration

package app

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"

	"github.com/hibiken/asynq"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/runtime"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/woocommerce"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/woocommerce/wctest"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// to sends every request to one server, whatever its host.
type to struct{ url string }

func (t to) RoundTrip(r *http.Request) (*http.Response, error) {
	u, _ := url.Parse(t.url)
	r = r.Clone(r.Context())
	r.URL.Scheme, r.URL.Host = u.Scheme, u.Host
	return http.DefaultTransport.RoundTrip(r)
}

// TestWooCommerce connects a fake store through wc-auth, receives its
// webhooks, starts automations and cleans the store up on uninstall.
func TestWooCommerce(t *testing.T) {
	h := newHarness(t)
	tok, _ := h.setupOwner()
	ctx := context.Background()

	exts, err := registry.LoadDir(repoRegistryDir)
	if err != nil {
		t.Fatal(err)
	}
	registry.Runtimes[woocommerce.Key] = true
	t.Cleanup(func() { delete(registry.Runtimes, woocommerce.Key) })
	if _, err := registry.Publish(ctx, h.pool, exts, registry.StateLive); err != nil {
		t.Fatal(err)
	}

	store := wctest.New()
	t.Cleanup(store.Close)
	sealer, _ := crypto.NewSealer(bytes.Repeat([]byte{7}, 32), nil)
	rt := runtime.New(runtime.Options{Pool: h.pool, Sealer: sealer, Runtimes: []sdk.Runtime{woocommerce.New()},
		PublicURL: "https://extensions.messora.test", HTTP: &http.Client{Transport: store.Transport(), Timeout: 10 * time.Second},
		Contacts: extensionContacts{svc: contacts.New(h.pool, &storage.Stores{}, testutil.DiscardLogger()), q: dbQueries(h)},
		Logger:   testutil.DiscardLogger()})
	mux := asynq.NewServeMux()
	rt.Register(mux)
	public := httptest.NewServer(rt.Handler())
	t.Cleanup(public.Close)
	toPublic := &http.Client{Transport: to{public.URL}, Timeout: 10 * time.Second}

	d := h.do(call{method: "GET", path: "/api/v1/extensions/woocommerce", token: tok})
	h.expect(d, 200, "")
	pv := d.data()["privacy"].(map[string]any)["version"]
	h.expect(h.do(call{method: "POST", path: "/api/v1/extensions/woocommerce/installation", token: tok,
		body: map[string]any{"accept_privacy": true, "privacy_version": pv}}), 201, "")

	// The pack: order message drafts (never sent to Meta) and disabled
	// automations on the store's events; switching one on passes the
	// editor's check of extension triggers and actions.
	if n := h.count(`SELECT count(*) FROM template_drafts WHERE name LIKE 'woo\_%'`); n != 4 {
		t.Fatalf("%d template drafts", n)
	}
	if n := h.count(`SELECT count(*) FROM automations WHERE trigger_type = 'extension_event' AND NOT active`); n != 4 {
		t.Fatalf("%d disabled automations", n)
	}
	var packAutomation string
	if err := h.pool.QueryRow(h.ctx(), `SELECT id::text FROM automations WHERE trigger->>'event' = 'order_created'`).Scan(&packAutomation); err != nil {
		t.Fatal(err)
	}
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/automations/" + packAutomation, token: tok,
		body: map[string]any{"active": true}}), 200, "")

	// wc-auth: the member is sent to the store's approval page.
	r := h.do(call{method: "POST", path: "/api/v1/extensions/woocommerce/connections", token: tok,
		body: map[string]any{"name": "Main shop", "method": "oauth2", "fields": map[string]string{"store_url": "https://Shop.Example.com/"}}})
	h.expect(r, 201, "")
	id := r.data()["id"].(string)
	au, err := url.Parse(r.data()["authorize_url"].(string))
	if err != nil || au.Host != "shop.example.com" || au.Path != "/wc-auth/v1/authorize" || r.data()["status"] != "pending" {
		t.Fatalf("authorize: %s", r.raw)
	}
	q := au.Query()
	if q.Get("callback_url") != "https://extensions.messora.tech/oauth/callback" || q.Get("scope") != "read_write" {
		t.Fatalf("authorize url %s", au)
	}
	// A workspace may connect several stores.
	h.expect(h.do(call{method: "POST", path: "/api/v1/extensions/woocommerce/connections", token: tok,
		body: map[string]any{"method": "oauth2", "fields": map[string]string{"store_url": "https://second.example.com"}}}), 201, "")

	// The store posts the approved keys to the callback.
	cb, _ := json.Marshal(map[string]any{"key_id": 1, "user_id": q.Get("user_id"), "consumer_key": store.Key,
		"consumer_secret": store.Secret, "key_permissions": "read_write"})
	res, err := http.Post(public.URL+"/oauth/callback", "application/json", bytes.NewReader(cb))
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(res.Body)
	res.Body.Close()
	if res.StatusCode != 200 {
		t.Fatalf("callback %d %s", res.StatusCode, body)
	}
	// The state is used once.
	res, _ = http.Post(public.URL+"/oauth/callback", "application/json", bytes.NewReader(cb))
	res.Body.Close()
	if res.StatusCode != 400 {
		t.Fatalf("replayed callback %d", res.StatusCode)
	}

	runTasks(t, h, mux)
	r = h.do(call{method: "GET", path: "/api/v1/extensions/woocommerce/connections/" + id, token: tok})
	if r.data()["status"] != "active" || r.data()["external_url"] != "https://shop.example.com" {
		t.Fatalf("after connect: %s", r.raw)
	}
	if n := len(store.Webhooks()); n != len(woocommerce.Topics) {
		t.Fatalf("%d webhooks in the store", n)
	}

	// An automation on a status change of this store, writing a note back.
	h.expect(h.do(call{method: "POST", path: "/api/v1/automations", token: tok, body: map[string]any{
		"name": "Shipped", "active": true, "trigger_type": "extension_event",
		"trigger": map[string]any{"extension": "woocommerce", "event": "order_status_changed", "connection_id": id,
			"params": map[string]string{"status": "completed"}},
		"steps": []any{map[string]any{"id": "note", "type": "extension_action", "extension": "woocommerce", "action": "add_order_note",
			"params": map[string]string{"note": "WhatsApp sent for {{event:order_number}}"}}},
	}}), 201, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/automations", token: tok, body: map[string]any{
		"name": "Bad status", "trigger_type": "extension_event",
		"trigger": map[string]any{"extension": "woocommerce", "event": "order_status_changed", "params": map[string]string{"status": "lost"}},
		"steps":   []any{map[string]any{"id": "s", "type": "add_tag", "tag": "x"}},
	}}), 422, "")

	// The store's webhooks.
	oid := store.AddOrder(map[string]any{"status": "processing", "currency": "TRY", "total": "99.00",
		"billing": map[string]any{"first_name": "Ayşe", "phone": "0532 111 22 33", "country": "TR"}})
	for _, c := range store.Deliver(ctx, toPublic, "order.created", store.Order(oid)) {
		if c != 200 {
			t.Fatalf("delivery %d", c)
		}
	}
	store.Deliver(ctx, toPublic, "order.created", store.Order(oid)) // redelivery
	runTasks(t, h, mux)
	if n := h.count(`SELECT count(*) FROM extension_deliveries WHERE connection_id = $1 AND status = 'processed'`, id); n != 1 {
		t.Fatalf("%d processed deliveries", n)
	}
	if n := h.count(`SELECT count(*) FROM contacts WHERE phone_e164 = '+905321112233'`); n != 1 {
		t.Fatal("no contact")
	}
	store.Deliver(ctx, toPublic, "order.updated", store.SetStatus(oid, "completed"))
	runTasks(t, h, mux)
	if n := h.count(`SELECT count(*) FROM outbox_events WHERE topic = $1 AND payload->>'event' = 'order_status_changed'
		AND payload->'data'->>'previous_status' = 'processing'`, outbox.TaskTopic(trigger.TypeEvaluate)); n != 1 {
		t.Fatalf("%d status events", n)
	}

	// A forged delivery is refused.
	forged, _ := json.Marshal(store.Order(oid))
	if c := wctest.Post(ctx, toPublic, "https://extensions.messora.test/hooks/"+id+"/events", "order.updated", "wrong", forged, 1); c != 401 {
		t.Fatalf("forged: %d", c)
	}

	// Uninstalling removes the store's webhooks and the keys.
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/extensions/woocommerce/installation", token: tok}), 200, "")
	runTasks(t, h, mux)
	if n := len(store.Webhooks()); n != 0 {
		t.Fatalf("%d webhooks left in the store", n)
	}
	if n := h.count(`SELECT count(*) FROM extension_credentials`); n != 0 {
		t.Fatalf("%d credentials left", n)
	}
}
