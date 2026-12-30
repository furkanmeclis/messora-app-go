package woocommerce

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/woocommerce/wctest"
)

// fakeHost is sdk.Host in memory.
type fakeHost struct {
	sdk.Host  // what the store runtime does not use
	contacts  map[string]uuid.UUID
	events    []sdk.Event
	records   map[string][]byte
	scheduled []map[string]string
}

func newHost() *fakeHost {
	return &fakeHost{contacts: map[string]uuid.UUID{}, records: map[string][]byte{}}
}

func (h *fakeHost) Contact(_ context.Context, in sdk.ContactInput) (uuid.UUID, bool, error) {
	p, ok := sdk.PhoneE164(in.Phone, in.Country)
	if !ok {
		return uuid.Nil, false, sdk.Errorf(sdk.CodeInvalid, true, "bad phone")
	}
	if id, ok := h.contacts[p]; ok {
		return id, false, nil
	}
	h.contacts[p] = uuid.New()
	return h.contacts[p], true, nil
}

func (h *fakeHost) Emit(_ context.Context, e sdk.Event) error {
	h.events = append(h.events, e)
	return nil
}

func (h *fakeHost) Record(_ context.Context, kind, id string, into any) (bool, error) {
	b, ok := h.records[kind+"/"+id]
	if !ok {
		return false, nil
	}
	return true, json.Unmarshal(b, into)
}

func (h *fakeHost) SetRecord(_ context.Context, kind, id string, data any) error {
	b, _ := json.Marshal(data)
	h.records[kind+"/"+id] = b
	return nil
}

func (h *fakeHost) Schedule(_ context.Context, name string, data map[string]string, _ time.Duration) error {
	d := map[string]string{"_name": name}
	for k, v := range data {
		d[k] = v
	}
	h.scheduled = append(h.scheduled, d)
	return nil
}

func conn(s *wctest.Store) *sdk.Conn {
	id := uuid.New()
	return &sdk.Conn{ID: id, Extension: Key, Name: "Main shop", ExternalURL: "https://shop.example.com",
		Creds:   map[string]string{fieldStoreURL: "https://shop.example.com", fieldConsumerKey: s.Key, fieldConsumerSecret: s.Secret},
		Remote:  json.RawMessage(`{}`),
		HookURL: func(p string) string { return "https://extensions.messora.test/hooks/" + id.String() + "/" + p },
		HTTP:    &http.Client{Transport: s.Transport(), Timeout: 5 * time.Second}}
}

func orderJSON(status, phone string) map[string]any {
	return map[string]any{"status": status, "currency": "TRY", "total": "1249.90", "payment_method_title": "Havale/EFT",
		"payment_url": "https://shop.example.com/checkout/order-pay/1/?pay_for_order=true&key=wc_order_x",
		"billing":     map[string]any{"first_name": "Ayşe", "last_name": "Yılmaz", "email": "ayse@example.com", "phone": phone, "country": "TR"},
		"line_items":  []any{map[string]any{"name": "Kupa", "quantity": 2}, map[string]any{"name": "Tişört", "quantity": 1}},
		"meta_data": []any{map[string]any{"key": "_wc_shipment_tracking_items",
			"value": []any{map[string]any{"tracking_number": "TR123", "custom_tracking_link": "https://kargo.example.com/TR123"}}}},
		"customer_note": "secret note that must not be kept"}
}

func TestConnectRegistersWebhooks(t *testing.T) {
	ctx := context.Background()
	s := wctest.New()
	defer s.Close()
	r := New()
	c := conn(s)

	setup, err := r.Connect(ctx, c, nil)
	if err != nil {
		t.Fatal(err)
	}
	secret := setup.Credentials[credWebhookSecret]
	if len(secret) < 32 {
		t.Fatalf("webhook secret %q", secret)
	}
	hooks := s.Webhooks()
	if len(hooks) != len(Topics) {
		t.Fatalf("%d webhooks", len(hooks))
	}
	for _, h := range hooks {
		if h.DeliveryURL != c.HookURL(hookPath) || h.Status != "active" || !strings.HasPrefix(h.Name, "Messora") {
			t.Fatalf("webhook %+v", h)
		}
	}
	rem := readRemote(setup.Remote)
	if len(rem.Webhooks) != len(Topics) {
		t.Fatalf("remote %s", setup.Remote)
	}

	// Connecting again keeps them; a disabled one is replaced.
	c.Creds[credWebhookSecret] = secret
	c.Remote = setup.Remote
	s.Disable(rem.Webhooks["order.updated"])
	again, err := r.Connect(ctx, c, nil)
	if err != nil {
		t.Fatal(err)
	}
	if again.Credentials != nil {
		t.Fatal("a new secret for a connection that has one")
	}
	rem2 := readRemote(again.Remote)
	if rem2.Webhooks["order.created"] != rem.Webhooks["order.created"] || rem2.Webhooks["order.updated"] == rem.Webhooks["order.updated"] {
		t.Fatalf("remote %v → %v", rem.Webhooks, rem2.Webhooks)
	}
	if n := len(s.Webhooks()); n != len(Topics) {
		t.Fatalf("%d webhooks after reconnect", n)
	}

	// Disconnect deletes them.
	c.Remote = again.Remote
	if err := r.Disconnect(ctx, c); err != nil {
		t.Fatal(err)
	}
	if n := len(s.Webhooks()); n != 0 {
		t.Fatalf("%d webhooks left", n)
	}
}

func TestProbeErrors(t *testing.T) {
	ctx := context.Background()
	s := wctest.New()
	defer s.Close()
	r := New()
	c := conn(s)
	if err := r.Probe(ctx, c); err != nil {
		t.Fatal(err)
	}
	s.StripAuth = true // the key in the query still works
	if err := r.Probe(ctx, c); err != nil {
		t.Fatalf("stripped auth: %v", err)
	}
	s.StripAuth = false
	c.Creds[fieldConsumerSecret] = "cs_wrong"
	if err := r.Probe(ctx, c); sdk.CodeOf(err) != sdk.CodeAuth || !sdk.IsPermanent(err) {
		t.Fatalf("wrong key: %v", err)
	}
	c = conn(s)
	s.Fail = http.StatusServiceUnavailable
	if err := r.Probe(ctx, c); sdk.CodeOf(err) != sdk.CodeRemote || sdk.IsPermanent(err) {
		t.Fatalf("503: %v", err)
	}
	s.Fail = http.StatusTooManyRequests
	var e *sdk.Error
	if err := r.Probe(ctx, c); sdk.CodeOf(err) != sdk.CodeRateLimited || !asErr(err, &e) || e.RetryAfter <= 0 {
		t.Fatalf("429: %v", err)
	}
	s.Fail = 0
	c.ExternalURL = s.URL + "/not-wordpress" // HTML instead of the API
	c.HTTP = http.DefaultClient
	if err := r.Probe(ctx, c); sdk.CodeOf(err) == "" || err == nil {
		t.Fatalf("not an API: %v", err)
	}
}

func asErr(err error, e **sdk.Error) bool {
	return errors.As(err, e)
}

func TestWebhookAndProcess(t *testing.T) {
	ctx := context.Background()
	s := wctest.New()
	defer s.Close()
	r := New()
	c := conn(s)
	c.Creds[credWebhookSecret] = "s3cret-s3cret-s3cret-s3cret-s3cret"
	h := newHost()

	sign := func(body []byte) http.Header {
		hd := http.Header{}
		hd.Set("X-WC-Webhook-Topic", "order.created")
		hd.Set("X-WC-Webhook-Signature", Sign(c.Creds[credWebhookSecret], body))
		return hd
	}
	// The creation ping is ignored.
	if _, err := r.Webhook(ctx, c, hookPath, http.Header{}, []byte("webhook_id=12")); !errors.Is(err, sdk.ErrIgnore) {
		t.Fatalf("ping: %v", err)
	}
	o := orderJSON("pending", "0532 111 22 33")
	id := s.AddOrder(o)
	body, _ := json.Marshal(s.Order(id))
	bad := sign(body)
	bad.Set("X-WC-Webhook-Signature", Sign("other", body))
	if _, err := r.Webhook(ctx, c, hookPath, bad, body); !errors.Is(err, sdk.ErrUnauthorized) {
		t.Fatalf("bad signature: %v", err)
	}
	d, err := r.Webhook(ctx, c, hookPath, sign(body), body)
	if err != nil {
		t.Fatal(err)
	}
	if d.Topic != "order.created" || !strings.Contains(d.DedupKey, ":pending:") {
		t.Fatalf("delivery %+v", d)
	}
	if strings.Contains(string(d.Payload), "secret note") || !strings.Contains(string(d.Payload), "TR123") {
		t.Fatalf("payload keeps too much or too little: %s", d.Payload)
	}
	again, _ := r.Webhook(ctx, c, hookPath, sign(body), body)
	if again.DedupKey != d.DedupKey {
		t.Fatal("a redelivery has another key")
	}

	if err := r.Process(ctx, c, h, d); err != nil {
		t.Fatal(err)
	}
	if len(h.events) != 1 || h.events[0].Event != "order_created" || h.events[0].Data["total"] != "1249.90" ||
		h.events[0].Data["items"] != "Kupa ×2, Tişört" || h.events[0].Data["item_count"] != "3" ||
		h.events[0].Data["store_name"] != "Main shop" || h.events[0].Data["tracking_url"] != "https://kargo.example.com/TR123" {
		t.Fatalf("events %+v", h.events)
	}
	if _, ok := h.contacts["+905321112233"]; !ok {
		t.Fatalf("contacts %v", h.contacts)
	}
	if len(h.scheduled) != 1 || h.scheduled[0]["order_id"] == "" {
		t.Fatalf("payment check not scheduled: %v", h.scheduled)
	}

	// The same status again (another update) starts nothing; a new status
	// is a status change with the previous one.
	upd := func(status string) {
		t.Helper()
		b, _ := json.Marshal(s.SetStatus(id, status))
		hd := sign(b)
		hd.Set("X-WC-Webhook-Topic", "order.updated")
		d, err := r.Webhook(ctx, c, hookPath, hd, b)
		if err != nil {
			t.Fatal(err)
		}
		if err := r.Process(ctx, c, h, d); err != nil {
			t.Fatal(err)
		}
	}
	upd("pending")
	if len(h.events) != 1 || len(h.scheduled) != 1 {
		t.Fatalf("same status: %+v %v", h.events, h.scheduled)
	}
	upd("processing")
	if len(h.events) != 2 || h.events[1].Event != "order_status_changed" || h.events[1].Data["status"] != "processing" ||
		h.events[1].Data["previous_status"] != "pending" {
		t.Fatalf("status change: %+v", h.events)
	}

	// The payment check: paid by now, nothing; an unpaid order emits once.
	if err := r.Task(ctx, c, h, taskPaymentCheck, map[string]string{"order_id": h.scheduled[0]["order_id"]}); err != nil {
		t.Fatal(err)
	}
	if len(h.events) != 2 {
		t.Fatalf("paid order: %+v", h.events)
	}
	unpaidID := s.AddOrder(orderJSON("on-hold", "+49 30 1234567"))
	for range 2 {
		if err := r.Task(ctx, c, h, taskPaymentCheck, map[string]string{"order_id": jsonID(unpaidID)}); err != nil {
			t.Fatal(err)
		}
	}
	if len(h.events) != 3 || h.events[2].Event != "payment_pending" || h.events[2].Data["payment_url"] == "" {
		t.Fatalf("payment pending: %+v", h.events)
	}

	// No phone: the order reaches no automation.
	nophone := s.AddOrder(orderJSON("processing", ""))
	b, _ := json.Marshal(s.Order(nophone))
	d, _ = r.Webhook(ctx, c, hookPath, sign(b), b)
	if err := r.Process(ctx, c, h, d); err != nil || len(h.events) != 3 {
		t.Fatalf("no phone: %v %+v", err, h.events)
	}

	// Customers.
	cb := []byte(`{"id":7,"email":"m@example.com","first_name":"Mehmet","last_name":"K","billing":{"phone":"05551234567","country":"TR"}}`)
	hd := http.Header{}
	hd.Set("X-WC-Webhook-Topic", "customer.created")
	hd.Set("X-WC-Webhook-Signature", Sign(c.Creds[credWebhookSecret], cb))
	d, err = r.Webhook(ctx, c, hookPath, hd, cb)
	if err != nil {
		t.Fatal(err)
	}
	if err := r.Process(ctx, c, h, d); err != nil || h.events[len(h.events)-1].Event != "customer_created" {
		t.Fatalf("customer: %v %+v", err, h.events)
	}
}

func jsonID(id int64) string { b, _ := json.Marshal(id); return string(b) }

func TestActions(t *testing.T) {
	ctx := context.Background()
	s := wctest.New()
	defer s.Close()
	r := New()
	c := conn(s)
	id := s.AddOrder(orderJSON("processing", "05321112233"))
	ev := map[string]string{"order_id": jsonID(id)}

	res, err := r.Action(ctx, c, nil, sdk.Action{ID: "add_order_note", Params: map[string]string{"note": "WhatsApp: kargoya verildi", "customer_note": "true"}, Event: ev})
	if err != nil || res["note_id"] == nil {
		t.Fatalf("note: %v %v", res, err)
	}
	if n := s.Notes(id); len(n) != 1 || n[0]["note"] != "WhatsApp: kargoya verildi" || n[0]["customer_note"] != true {
		t.Fatalf("notes %v", n)
	}
	if _, err := r.Action(ctx, c, nil, sdk.Action{ID: "update_order_status", Params: map[string]string{"status": "completed"}, Event: ev}); err != nil {
		t.Fatal(err)
	}
	if s.Order(id)["status"] != "completed" {
		t.Fatal("status not updated")
	}
	if _, err := r.Action(ctx, c, nil, sdk.Action{ID: "update_order_status", Params: map[string]string{"status": "lost"}, Event: ev}); !sdk.IsPermanent(err) {
		t.Fatalf("bad status: %v", err)
	}
	if _, err := r.Action(ctx, c, nil, sdk.Action{ID: "add_order_note", Params: map[string]string{"note": "x"}}); !sdk.IsPermanent(err) {
		t.Fatalf("no order: %v", err)
	}
	if _, err := r.Action(ctx, c, nil, sdk.Action{ID: "add_order_note", Params: map[string]string{"note": "x"}, Event: map[string]string{"order_id": "99999"}}); !sdk.IsPermanent(err) {
		t.Fatalf("deleted order: %v", err)
	}
}

func TestCallback(t *testing.T) {
	r := New()
	creds, err := r.Callback(context.Background(), nil, nil, []byte(`{"key_id":3,"user_id":"state","consumer_key":"ck_abc","consumer_secret":"cs_def","key_permissions":"read_write"}`))
	if err != nil || creds[fieldConsumerKey] != "ck_abc" || creds[fieldConsumerSecret] != "cs_def" {
		t.Fatalf("%v %v", creds, err)
	}
	for _, bad := range []string{`{}`, `{"consumer_key":"x","consumer_secret":"y"}`, `{"consumer_key":"ck_a","consumer_secret":"cs_b","key_permissions":"read"}`, `nope`} {
		if _, err := r.Callback(context.Background(), nil, nil, []byte(bad)); err == nil {
			t.Errorf("%s accepted", bad)
		}
	}
}
