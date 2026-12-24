//go:build integration

package app

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/runtime"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk/storetest"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/woocommerce"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/woocommerce/wctest"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/commerce"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// storeEnv is a store connection with the extensions service that reads it.
type storeEnv struct {
	*testStore
	mux    *asynq.ServeMux
	rt     *runtime.Service
	conn   uuid.UUID
	public *http.Client
}

// connectStore installs an extension with manifest (the registry's own for
// "") and connects a store of rt.
func (h *harness) connectStore(rt sdk.Runtime, manifest json.RawMessage, creds map[string]string, client *http.Client) *storeEnv {
	h.t.Helper()
	ctx := h.ctx()
	if _, err := h.owner.Exec(context.Background(), `INSERT INTO extension_versions (key, version, kind, runtime, content_hash, manifest, privacy, privacy_version, locales, state)
		VALUES ($1, '1.0.0', 'integration', 'service', repeat('0', 64), $2, '{}', 1, '{}', 'live') ON CONFLICT DO NOTHING`, rt.Key(), manifest); err != nil {
		h.t.Fatal(err)
	}
	var inst uuid.UUID
	if err := h.pool.QueryRow(ctx, `INSERT INTO extension_installations (extension_key, version, language) VALUES ($1, '1.0.0', 'tr') RETURNING id`,
		rt.Key()).Scan(&inst); err != nil {
		h.t.Fatal(err)
	}
	row, err := dbQueries(h).InsertExtensionConnection(ctx, db.InsertExtensionConnectionParams{InstallationID: &inst, ExtensionKey: rt.Key(),
		Name: "Main shop", ExternalUrl: "https://shop.example.com", Method: "api_key", Status: connect.StatusConnecting})
	if err != nil {
		h.t.Fatal(err)
	}
	sealer, _ := crypto.NewSealer(bytes.Repeat([]byte{7}, 32), nil)
	if err := connect.StoreCredentials(ctx, dbQueries(h), sealer, row, creds, nil); err != nil {
		h.t.Fatal(err)
	}
	e := &storeEnv{testStore: &testStore{h: h, svc: commerce.New(h.pool, testutil.DiscardLogger())}, mux: asynq.NewServeMux(), conn: row.ID}
	e.rt = runtime.New(runtime.Options{Pool: h.pool, Sealer: sealer, Runtimes: []sdk.Runtime{rt}, PublicURL: "https://extensions.messora.test", HTTP: client,
		Contacts: extensionContacts{svc: contacts.New(h.pool, &storage.Stores{}, testutil.DiscardLogger()), q: dbQueries(h)}, Logger: testutil.DiscardLogger()})
	e.rt.Register(e.mux)
	public := httptest.NewServer(e.rt.Handler())
	h.t.Cleanup(public.Close)
	e.public = &http.Client{Transport: to{public.URL}, Timeout: 10 * time.Second}
	e.task(connect.TypeConnect, connect.ConnectionTask{ConnectionID: row.ID})
	if e.store, err = dbQueries(h).GetStoreByConnection(ctx, row.ID); err != nil {
		h.t.Fatalf("no store after connecting: %v", err)
	}
	return e
}

func (e *storeEnv) task(typ string, payload any) {
	e.h.t.Helper()
	raw, _ := json.Marshal(payload)
	if err := e.mux.ProcessTask(e.h.ctx(), asynq.NewTask(typ, raw)); err != nil {
		e.h.t.Fatalf("%s: %v", typ, err)
	}
}

// page reads the store's next page now, whatever the rate limit says.
func (e *storeEnv) page() {
	e.h.t.Helper()
	e.exec(`UPDATE store_syncs SET next_run_at = now() WHERE run_started_at IS NOT NULL OR last_success_at IS NULL OR next_run_at < now() + interval '5 minutes'`)
	e.task(connect.TypeStoreSync, connect.ConnectionTask{ConnectionID: e.conn})
}

func (e *storeEnv) exec(sql string, args ...any) {
	e.h.t.Helper()
	if _, err := e.h.pool.Exec(e.h.ctx(), sql, args...); err != nil {
		e.h.t.Fatal(err)
	}
}

func (e *storeEnv) sync(resource string) db.StoreSync {
	e.h.t.Helper()
	var y db.StoreSync
	if err := e.h.pool.QueryRow(e.h.ctx(), `SELECT mode, run_started_at, cursor, items, skipped, last_success_at, failures, error_code, full_requested,
		next_run_at FROM store_syncs WHERE resource = $1`, resource).Scan(&y.Mode, &y.RunStartedAt, &y.Cursor, &y.Items, &y.Skipped, &y.LastSuccessAt,
		&y.Failures, &y.ErrorCode, &y.FullRequested, &y.NextRunAt); err != nil {
		e.h.t.Fatal(err)
	}
	return y
}

// importAll reads pages until both resources are done.
func (e *storeEnv) importAll() int {
	e.h.t.Helper()
	for n := 1; n < 100; n++ {
		e.page()
		if e.h.count(`SELECT count(*) FROM store_syncs WHERE last_success_at IS NULL OR run_started_at IS NOT NULL`) == 0 {
			return n
		}
	}
	e.h.t.Fatal("the import does not end")
	return 0
}

// due makes the next catch-up of both resources due.
func (e *storeEnv) due() { e.exec(`UPDATE store_syncs SET next_run_at = now()`) }

const storePhone = "+905551112233"

// TestStoreSyncOtherStore: a store that is nothing like WooCommerce and
// has no webhooks is imported, resumed after errors, kept up to date and
// read live through the same contract.
func TestStoreSyncOtherStore(t *testing.T) {
	h := newHarness(t)
	h.setupOwner()
	shop := &storetest.Shop{}
	var items []string
	for i := range 120 {
		items = append(items, shop.AddItem(fmt.Sprintf("Mug %d", i), 1999, 3, "S", "M"))
	}
	id, code := shop.Buy("0555 111 22 33", "Mug 1", 1999, time.Now().Add(-48*time.Hour))
	shop.Buy("0555 999 88 77", "Mug 2", 2999, time.Now().Add(-24*time.Hour))
	shop.Buy("0555 111 22 33", "Very old", 100, time.Now().Add(-300*24*time.Hour))
	e := h.connectStore(shop, storetest.ShopManifest(), map[string]string{"token": "t"}, nil)
	if e.store.Currency != "EUR" || e.store.Name != "Token shop" || !e.store.AiLookups {
		t.Fatalf("store %+v", e.store)
	}

	// Orders come first; then the products page by page, over an error.
	e.page()
	if n := h.count(`SELECT count(*) FROM store_orders`); n != 2 {
		t.Fatalf("%d orders imported", n)
	}
	e.page()
	y := e.sync("products")
	if y.Cursor == "" || y.Items != 50 || y.RunStartedAt == nil || y.FullRequested {
		t.Fatalf("after a page: %+v", y)
	}
	shop.Limit(true)
	e.page()
	y2 := e.sync("products")
	if y2.Cursor != y.Cursor || y2.Failures != 1 || y2.ErrorCode != sdk.CodeRateLimited || time.Until(y2.NextRunAt) < time.Minute {
		t.Fatalf("after the rate limit: %+v", y2)
	}
	// Not before its time: nothing is asked of the store.
	reads := shop.Reads
	e.task(connect.TypeStoreSync, connect.ConnectionTask{ConnectionID: e.conn})
	if shop.Reads != reads {
		t.Fatal("the store's wait is ignored")
	}
	shop.Limit(false)
	e.importAll()
	if y = e.sync("products"); y.Items != 120 || y.Failures != 0 || y.ErrorCode != "" || y.Cursor != "" || shop.Reads-reads != 2 {
		t.Fatalf("after the import: %+v, %d more reads", y, shop.Reads-reads)
	}
	if p, v := h.count(`SELECT count(*) FROM store_products`), h.count(`SELECT count(*) FROM store_variants`); p != 120 || v != 240 {
		t.Fatalf("%d products, %d variants", p, v)
	}

	// Two tasks for one store: only one reads.
	e.due()
	e.exec(`UPDATE store_syncs SET locked_until = now() + interval '1 minute' WHERE resource = 'orders'`)
	reads = shop.Reads
	e.task(connect.TypeStoreSync, connect.ConnectionTask{ConnectionID: e.conn})
	if shop.Reads != reads {
		t.Fatal("two workers read one store")
	}
	e.exec(`UPDATE store_syncs SET locked_until = NULL`)

	// The catch-up brings changes only; a full run removes what is gone.
	e.exec(`UPDATE store_syncs SET synced_to = now() + interval '5 minutes'`) // less the overlap: now
	shop.Send(id, "TK1")
	shop.Remove(items[5])
	shop.AddItem("New mug", 2599, 1)
	e.due()
	e.page()
	e.page()
	if y = e.sync("products"); y.Mode != "changes" || y.Items != 1 {
		t.Fatalf("catch-up: %+v", y)
	}
	if n := h.count(`SELECT count(*) FROM store_products`); n != 121 {
		t.Fatalf("%d products after the catch-up", n)
	}
	e.exec(`UPDATE store_products SET synced_at = now() - interval '1 day'`)
	e.exec(`UPDATE store_syncs SET last_full_at = now() - interval '8 days' WHERE resource = 'products'`)
	e.due()
	e.page()
	e.importAll()
	if n := h.count(`SELECT count(*) FROM store_products`); n != 120 {
		t.Fatalf("%d products after the weekly run", n)
	}
	if n := h.count(`SELECT count(*) FROM store_products WHERE external_id = $1`, items[5]); n != 0 {
		t.Fatal("a product the store no longer has is still there")
	}

	// The tick queues what is due and nothing else.
	e.exec(`UPDATE store_syncs SET next_run_at = now() + interval '10 minutes'`)
	queued := func() int {
		return h.count(`SELECT count(*) FROM outbox_events WHERE topic = 'task:extensions:store_sync'`)
	}
	n := queued()
	if err := e.rt.Tick(context.Background()); err != nil {
		t.Fatal(err)
	}
	if queued() != n {
		t.Fatal("the tick queued a store that is not due")
	}
	e.due()
	if err := e.rt.Tick(context.Background()); err != nil {
		t.Fatal(err)
	}
	if queued() != n+1 {
		t.Fatal("the tick queued no task for a due store")
	}

	// Live lookup: the AI asks while the extensions service answers.
	stop := e.serve()
	e.exec(`UPDATE store_orders SET synced_at = now() - interval '1 hour', status = 'processing'`)
	st, data := e.ask(storePhone, "get_order", `{"order_number":"`+code+`"}`)
	if st != ai.LookupFound || !strings.Contains(data, `"status":"shipped"`) || !strings.Contains(data, "TK1") {
		t.Fatalf("live order: %s %s", st, data)
	}
	// A new order nobody imported yet, and one of somebody else.
	_, fresh := shop.Buy("0555 111 22 33", "Fresh mug", 4999, time.Now())
	_, foreign := shop.Buy("0555 999 88 77", "Foreign mug", 4999, time.Now())
	if st, data = e.ask(storePhone, "get_order", `{"order_number":"`+fresh+`"}`); st != ai.LookupFound || !strings.Contains(data, "Fresh mug") {
		t.Fatalf("new order: %s %s", st, data)
	}
	if st, data = e.ask(storePhone, "get_order", `{"order_number":"`+foreign+`"}`); st != ai.LookupRefused || strings.Contains(data, "Foreign") {
		t.Fatalf("somebody else's order: %s %s", st, data)
	}
	if st, _ = e.ask(storePhone, "get_order", `{"order_number":"TR1"}`); st != ai.LookupRefused {
		t.Fatalf("missing order: %s", st)
	}
	// The store fails: the stored order is given with its age.
	shop.SetFail(sdk.Errorf(sdk.CodeRemote, false, "broken"))
	e.exec(`UPDATE store_orders SET synced_at = now() - interval '2 hours'`)
	e.exec(`UPDATE store_lookups SET requested_at = now() - interval '2 minutes'`)
	if st, data = e.ask(storePhone, "get_order", `{"order_number":"`+code+`"}`); st != ai.LookupFound ||
		!strings.Contains(data, `"as_of":"`+time.Now().Add(-2*time.Hour).UTC().Format("2006-01-02T15:")) {
		t.Fatalf("store down: %s %s", st, data)
	}
	stop()
	// Nobody answers: the AI waits a few seconds, not longer.
	e.exec(`UPDATE store_lookups SET requested_at = now() - interval '2 minutes'`)
	begin := time.Now()
	if st, _ = e.ask(storePhone, "get_order", `{"order_number":"`+code+`"}`); st != ai.LookupFound || time.Since(begin) > 7*time.Second {
		t.Fatalf("no answer: %s after %s", st, time.Since(begin))
	}

	// Another workspace has none of it.
	other := h.tenant("sync-other")
	if n := other.count(`SELECT (SELECT count(*) FROM store_syncs) + (SELECT count(*) FROM store_lookups) + (SELECT count(*) FROM stores)`); n != 0 {
		t.Fatalf("another workspace sees %d rows", n)
	}
	// Removing the connection removes the store.
	e.exec(`DELETE FROM extension_connections WHERE id = $1`, e.conn)
	if n := h.count(`SELECT (SELECT count(*) FROM store_syncs) + (SELECT count(*) FROM store_lookups) + (SELECT count(*) FROM store_products)
		+ (SELECT count(*) FROM store_orders)`); n != 0 {
		t.Fatalf("%d rows left", n)
	}
}

// serve answers live lookups as the running service does, until stopped.
func (e *storeEnv) serve() (stop func()) {
	done, ended := make(chan struct{}), make(chan struct{})
	go func() {
		defer close(ended)
		for {
			select {
			case <-done:
				return
			case <-time.After(50 * time.Millisecond):
			}
			rows, err := e.h.owner.Query(context.Background(), `UPDATE outbox_events SET published_at = now()
				WHERE published_at IS NULL AND topic = 'task:extensions:store_lookup' RETURNING payload`)
			if err != nil {
				e.h.t.Error(err)
				return
			}
			var tasks [][]byte
			for rows.Next() {
				var p []byte
				if err := rows.Scan(&p); err != nil {
					e.h.t.Error(err)
				}
				tasks = append(tasks, p)
			}
			rows.Close()
			for _, p := range tasks {
				if err := e.mux.ProcessTask(e.h.ctx(), asynq.NewTask(connect.TypeStoreLookup, p)); err != nil {
					e.h.t.Error(err)
				}
			}
		}
	}()
	return func() { close(done); <-ended }
}

// TestStoreSyncNeedsPermission: without stores.write nothing is stored,
// whatever the code can do.
func TestStoreSyncNeedsPermission(t *testing.T) {
	h := newHarness(t)
	h.setupOwner()
	shop := &storetest.Shop{}
	shop.AddItem("Mug", 100, 1)
	e := h.connectStore(shop, storetest.ShopManifest(), map[string]string{"token": "t"}, nil)
	if _, err := h.owner.Exec(context.Background(), `UPDATE extension_versions SET manifest = manifest || '{"permissions":[]}' WHERE key = $1`, storetest.ShopKey); err != nil {
		t.Fatal(err)
	}
	reads := shop.Reads
	e.page()
	if n := h.count(`SELECT count(*) FROM store_products`); n != 0 || shop.Reads != reads {
		t.Fatalf("%d products without the permission", n)
	}
}

// TestStoreSyncWooCommerce: the import and the webhooks of a WooCommerce
// store: late, repeated and missed ones.
func TestStoreSyncWooCommerce(t *testing.T) {
	h := newHarness(t)
	h.setupOwner()
	ctx := context.Background()
	s := wctest.New()
	t.Cleanup(s.Close)
	mug := s.AddProduct(map[string]any{"name": "Kırmızı Kupa", "price": "79.90", "regular_price": "99.90", "permalink": "https://shop.example.com/kupa"})
	s.AddProduct(map[string]any{"name": "Tişört", "price": "199.90"},
		map[string]any{"price": "199.90", "stock_status": "instock", "attributes": []any{map[string]any{"option": "M"}}},
		map[string]any{"price": "209.90", "stock_status": "outofstock", "attributes": []any{map[string]any{"option": "L"}}})
	s.AddProduct(map[string]any{"name": "Broken price", "price": "abc"})
	order := func(phone string) map[string]any {
		return map[string]any{"status": "processing", "currency": "TRY", "total": "99.00", "customer_note": "secret note", "payment_method": "cod",
			"billing":    map[string]any{"first_name": "Gizli", "last_name": "Kişi", "email": "gizli@example.com", "phone": phone, "country": "TR"},
			"line_items": []any{map[string]any{"name": "Kupa", "quantity": 1, "total": "99.00", "price": 99}}}
	}
	oid := s.AddOrder(order("0555 111 22 33"))
	// The registry's manifest, as published.
	manifest := json.RawMessage(`{"key":"woocommerce","permissions":["contacts.write","automations.extend","stores.write"],"webhooks_in":[{"path":"events"}],
		"contributes":{"store":{"resources":["products","orders"],"ai_lookups":true},"automation_triggers":[{"id":"order_created"},{"id":"order_status_changed"},
		{"id":"payment_pending"},{"id":"customer_created"}]}}`)
	e := h.connectStore(woocommerce.New(), manifest, map[string]string{"store_url": "https://shop.example.com", "consumer_key": s.Key, "consumer_secret": s.Secret},
		&http.Client{Transport: s.Transport(), Timeout: 10 * time.Second})
	if e.store.Currency != "TRY" {
		t.Fatalf("store %+v", e.store)
	}
	e.importAll()
	if y := e.sync("products"); y.Items != 3 || y.Skipped != 1 {
		t.Fatalf("products: %+v", y)
	}
	if st, data := e.ask(storePhone, "search_products", `{"query":"kirmizi kupa"}`); st != ai.LookupFound || !strings.Contains(data, `"price":"79.9"`) {
		t.Fatalf("search: %s %s", st, data)
	}
	// Nothing of the person but the phone number is stored, and importing
	// made no contact.
	var dump string
	if err := h.pool.QueryRow(h.ctx(), `SELECT (SELECT json_agg(o) FROM store_orders o)::text || (SELECT json_agg(c) FROM store_customers c)::text`).Scan(&dump); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(dump, "Gizli") || strings.Contains(dump, "gizli@") || strings.Contains(dump, "secret") || !strings.Contains(dump, storePhone) {
		t.Fatalf("stored: %s", dump)
	}
	if n := h.count(`SELECT count(*) FROM contacts`); n != 0 {
		t.Fatalf("the import made %d contacts", n)
	}

	deliver := func(topic string, body map[string]any) {
		t.Helper()
		for _, c := range s.Deliver(ctx, e.public, topic, body) {
			if c != 200 {
				t.Fatalf("%s: %d", topic, c)
			}
		}
		runTasks(t, h, e.mux)
	}
	status := func() (v string) {
		t.Helper()
		if err := h.pool.QueryRow(h.ctx(), `SELECT original_status FROM store_orders WHERE external_id = $1`, fmt.Sprint(oid)).Scan(&v); err != nil {
			t.Fatal(err)
		}
		return v
	}
	// Out of order and twice: the newest version stays.
	first := s.SetStatus(oid, "on-hold")
	second := s.SetStatus(oid, "completed")
	deliver("order.updated", second)
	deliver("order.updated", first)
	deliver("order.updated", second)
	if got := status(); got != "completed" {
		t.Fatalf("status %q", got)
	}
	if n := h.count(`SELECT count(*) FROM store_order_lines`); n != 1 {
		t.Fatalf("%d lines", n)
	}
	// The webhook still starts automations (a contact is made for them).
	if n := h.count(`SELECT count(*) FROM contacts WHERE phone_e164 = $1`, storePhone); n != 1 {
		t.Fatalf("%d contacts", n)
	}
	// A product webhook, then a store that does not answer: the delivery
	// ends and the catch-up is asked for.
	deliver("product.updated", s.ChangeProduct(mug, map[string]any{"price": "69.90"}))
	if n := h.count(`SELECT count(*) FROM store_products WHERE external_id = $1 AND price = 69.90`, fmt.Sprint(mug)); n != 1 {
		t.Fatal("the product's new price is not stored")
	}
	s.Fail = 503
	deliver("product.updated", map[string]any{"id": mug, "type": "variable"})
	s.Fail = 0
	if n := h.count(`SELECT count(*) FROM extension_deliveries WHERE status IN ('received', 'failed')`); n != 0 {
		t.Fatalf("%d deliveries are not done", n)
	}
	if y := e.sync("products"); time.Until(y.NextRunAt) > 2*time.Minute {
		t.Fatalf("no early catch-up: %s", time.Until(y.NextRunAt))
	}
	// A change whose webhook got lost comes with the catch-up.
	s.SetStatus(oid, "refunded")
	e.due()
	e.page()
	e.page()
	if got := status(); got != "refunded" {
		t.Fatalf("after the catch-up: %q", got)
	}
	// Deletions.
	s.Delete(mug)
	deliver("product.deleted", map[string]any{"id": mug})
	s.Delete(oid)
	deliver("order.deleted", map[string]any{"id": oid})
	if n := h.count(`SELECT (SELECT count(*) FROM store_products) + (SELECT count(*) FROM store_orders)`); n != 1 {
		t.Fatalf("%d rows after the deletions", n)
	}
}
