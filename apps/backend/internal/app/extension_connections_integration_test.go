//go:build integration

package app

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/runtime"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// fakeRuntime stands in for an extension's code (the repository's twenty
// folder: api_key connection, webhooks_in "events", a person_created
// trigger and an add_note action).
type fakeRuntime struct {
	mu          sync.Mutex
	connects    int
	disconnects []json.RawMessage
	actions     []sdk.Action
	fail        error
}

func (f *fakeRuntime) Key() string { return "twenty" }

func (f *fakeRuntime) Connect(_ context.Context, c *sdk.Conn, _ sdk.Host) (sdk.Setup, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.connects++
	if f.fail != nil {
		return sdk.Setup{}, f.fail
	}
	if c.Creds["api_key"] == "" || c.Creds["base_url"] == "" {
		return sdk.Setup{}, sdk.Errorf(sdk.CodeAuth, true, "no credentials")
	}
	return sdk.Setup{Remote: json.RawMessage(fmt.Sprintf(`{"webhook_id":%d,"hook":%q}`, f.connects, c.HookURL("events")))}, nil
}

func (f *fakeRuntime) Probe(context.Context, *sdk.Conn) error { return nil }

func (f *fakeRuntime) Disconnect(_ context.Context, c *sdk.Conn) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.disconnects = append(f.disconnects, c.Remote)
	return nil
}

func (f *fakeRuntime) Callback(context.Context, *sdk.Conn, *http.Request, []byte) (map[string]string, error) {
	return nil, sdk.Errorf(sdk.CodeInvalid, true, "no callback")
}

func (f *fakeRuntime) Webhook(_ context.Context, _ *sdk.Conn, _ string, h http.Header, body []byte) (sdk.Delivery, error) {
	if h.Get("X-Twenty-Webhook-Signature") != "good" {
		return sdk.Delivery{}, sdk.ErrUnauthorized
	}
	var p struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(body, &p); err != nil || p.ID == "" {
		return sdk.Delivery{}, sdk.ErrIgnore
	}
	return sdk.Delivery{Topic: "person.created", DedupKey: "person:" + p.ID, Payload: body}, nil
}

func (f *fakeRuntime) Process(ctx context.Context, _ *sdk.Conn, h sdk.Host, d sdk.Delivery) error {
	var p struct {
		ID, Phone, Name string
	}
	if err := json.Unmarshal(d.Payload, &p); err != nil {
		return err
	}
	cid, _, err := h.Contact(ctx, sdk.ContactInput{Phone: p.Phone, Country: "TR", Name: p.Name})
	if err != nil {
		return err
	}
	return h.Emit(ctx, sdk.Event{Event: "person_created", Key: "person:" + p.ID, ContactID: cid, Data: map[string]string{"name": p.Name}})
}

func (f *fakeRuntime) Action(_ context.Context, _ *sdk.Conn, _ sdk.Host, a sdk.Action) (map[string]any, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.actions = append(f.actions, a)
	return map[string]any{"ok": true}, nil
}

func (f *fakeRuntime) Task(context.Context, *sdk.Conn, sdk.Host, string, map[string]string) error {
	return nil
}

// runTasks processes the outbox tasks of the extensions queue as the
// harness tenant, the way messora-extensions does.
func runTasks(t *testing.T, h *harness, mux *asynq.ServeMux) int {
	t.Helper()
	rows, err := h.owner.Query(context.Background(), `UPDATE outbox_events SET published_at = now()
		WHERE published_at IS NULL AND topic LIKE 'task:extensions:%' RETURNING topic, payload`)
	if err != nil {
		t.Fatal(err)
	}
	type task struct {
		topic   string
		payload []byte
	}
	var tasks []task
	for rows.Next() {
		var tk task
		if err := rows.Scan(&tk.topic, &tk.payload); err != nil {
			t.Fatal(err)
		}
		tasks = append(tasks, tk)
	}
	rows.Close()
	for _, tk := range tasks {
		typ := tk.topic[len("task:"):]
		if err := mux.ProcessTask(h.ctx(), asynq.NewTask(typ, tk.payload)); err != nil {
			t.Fatalf("%s: %v", typ, err)
		}
	}
	return len(tasks)
}

func TestExtensionConnections(t *testing.T) {
	h := newHarness(t)
	tok, _ := h.setupOwner()
	ctx := context.Background()

	exts, err := registry.LoadDir(repoRegistryDir)
	if err != nil {
		t.Fatal(err)
	}
	registry.Runtimes["twenty"] = true
	t.Cleanup(func() { delete(registry.Runtimes, "twenty") })
	if _, err := registry.Publish(ctx, h.pool, exts, registry.StateLive); err != nil {
		t.Fatal(err)
	}

	fake := &fakeRuntime{}
	sealer, err := crypto.NewSealer(bytes.Repeat([]byte{7}, 32), nil)
	if err != nil {
		t.Fatal(err)
	}
	rt := runtime.New(runtime.Options{Pool: h.pool, Sealer: sealer, Runtimes: []sdk.Runtime{fake}, PublicURL: "https://extensions.messora.test",
		Contacts: extensionContacts{svc: contacts.New(h.pool, &storage.Stores{}, testutil.DiscardLogger()), q: dbQueries(h)},
		Logger:   testutil.DiscardLogger()})
	mux := asynq.NewServeMux()
	rt.Register(mux)
	public := httptest.NewServer(rt.Handler())
	t.Cleanup(public.Close)

	// Connecting before installing is refused.
	r := h.do(call{method: "POST", path: "/api/v1/extensions/twenty/connections", token: tok,
		body: map[string]any{"method": "api_key", "fields": map[string]string{"base_url": "https://crm.example.com", "api_key": "key-1234567890abcdef"}}}) // gitleaks:allow (made-up test key)
	h.expect(r, 409, "NOT_INSTALLED")

	d := h.do(call{method: "GET", path: "/api/v1/extensions/twenty", token: tok})
	h.expect(d, 200, "")
	if d.data()["connection"] == nil {
		t.Fatalf("detail has no connection spec: %s", d.raw)
	}
	pv := d.data()["privacy"].(map[string]any)["version"]
	h.expect(h.do(call{method: "POST", path: "/api/v1/extensions/twenty/installation", token: tok,
		body: map[string]any{"accept_privacy": true, "privacy_version": pv}}), 201, "")

	// Validation: an http address and a missing secret are refused.
	h.expect(h.do(call{method: "POST", path: "/api/v1/extensions/twenty/connections", token: tok,
		body: map[string]any{"method": "api_key", "fields": map[string]string{"base_url": "http://crm.example.com", "api_key": "key-1234567890abcdef"}}}), 422, "VALIDATION_ERROR") // gitleaks:allow (made-up test key)
	h.expect(h.do(call{method: "POST", path: "/api/v1/extensions/twenty/connections", token: tok,
		body: map[string]any{"method": "api_key", "fields": map[string]string{"base_url": "https://crm.example.com"}}}), 422, "VALIDATION_ERROR")

	r = h.do(call{method: "POST", path: "/api/v1/extensions/twenty/connections", token: tok,
		body: map[string]any{"name": "CRM", "method": "api_key", "fields": map[string]string{"base_url": "https://crm.example.com/", "api_key": "key-1234567890abcdef"}}}) // gitleaks:allow (made-up test key)
	h.expect(r, 201, "")
	conn := r.data()
	id := conn["id"].(string)
	if conn["status"] != "connecting" {
		t.Fatalf("status %v", conn["status"])
	}
	if bytes.Contains(r.raw, []byte("key-1234567890abcdef")) {
		t.Fatal("the secret is in the response")
	}
	var sealed []byte
	if err := h.pool.QueryRow(h.ctx(), `SELECT sealed FROM extension_credentials WHERE connection_id = $1 AND field = 'api_key'`, id).Scan(&sealed); err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(sealed, []byte("key-1234567890abcdef")) {
		t.Fatal("the secret is stored in the clear")
	}
	// A second connection is refused (twenty connects one account).
	h.expect(h.do(call{method: "POST", path: "/api/v1/extensions/twenty/connections", token: tok,
		body: map[string]any{"method": "api_key", "fields": map[string]string{"base_url": "https://crm.example.com", "api_key": "key-1234567890abcdef"}}}), 409, "SINGLE_CONNECTION") // gitleaks:allow (made-up test key)

	if n := runTasks(t, h, mux); n != 1 {
		t.Fatalf("%d tasks, want the connect task", n)
	}
	r = h.do(call{method: "GET", path: "/api/v1/extensions/twenty/connections/" + id, token: tok})
	h.expect(r, 200, "")
	if r.data()["status"] != "active" {
		t.Fatalf("after connect: %s", r.raw)
	}

	// Another workspace sees nothing of it.
	other := h.tenant("other-shop")
	otok := other.ownerSession("other@example.com", "Other Owner")
	other.enrolTOTP(otok)
	other.expect(other.do(call{method: "GET", path: "/api/v1/extensions/twenty/connections/" + id, token: otok}), 404, "")

	// Rename and check.
	r = h.do(call{method: "PATCH", path: "/api/v1/extensions/twenty/connections/" + id, token: tok, body: map[string]any{"name": "Main CRM"}})
	h.expect(r, 200, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/extensions/twenty/connections/" + id + "/check", token: tok}), 202, "")
	runTasks(t, h, mux)

	// The automation catalogue has the extension's points and its store.
	r = h.do(call{method: "GET", path: "/api/v1/extension-automation-points", token: tok})
	h.expect(r, 200, "")
	if !bytes.Contains(r.raw, []byte(`"person_created"`)) || !bytes.Contains(r.raw, []byte(id)) {
		t.Fatalf("points: %s", r.raw)
	}

	// A newer version in the market brings its logo to the workspace that
	// still runs the installed one (the logo is branding, not behaviour).
	if _, err := h.owner.Exec(ctx, `INSERT INTO extension_versions (key, version, kind, runtime, categories, content_hash, manifest,
		privacy, privacy_version, content, locales, guides, icon, state, published_at)
		SELECT key, '99.0.0', kind, runtime, categories, content_hash, manifest, privacy, privacy_version, content, locales, guides,
			'<svg data-logo="current"/>', state, now() + interval '1 minute' FROM extension_versions WHERE key = 'twenty'
		ORDER BY published_at DESC LIMIT 1`); err != nil {
		t.Fatal(err)
	}
	r = h.do(call{method: "GET", path: "/api/v1/extension-automation-points", token: tok})
	h.expect(r, 200, "")
	if !bytes.Contains(r.raw, []byte(`data-logo=\"current\"`)) {
		t.Fatalf("points keep the old logo: %s", r.raw)
	}
	if _, err := h.owner.Exec(ctx, `DELETE FROM extension_versions WHERE key = 'twenty' AND version = '99.0.0'`); err != nil {
		t.Fatal(err)
	}

	// An automation on the extension's event, with an extension action.
	auto := h.do(call{method: "POST", path: "/api/v1/automations", token: tok, body: map[string]any{
		"name":         "New CRM person",
		"active":       true,
		"trigger_type": "extension_event",
		"trigger":      map[string]any{"extension": "twenty", "event": "person_created", "connection_id": id},
		"steps": []any{map[string]any{"id": "note", "type": "extension_action", "extension": "twenty", "action": "add_note",
			"params": map[string]string{"text": "Welcome"}}},
	}})
	h.expect(auto, 201, "")
	// An unknown event is refused.
	h.expect(h.do(call{method: "POST", path: "/api/v1/automations", token: tok, body: map[string]any{
		"name": "Bad", "trigger_type": "extension_event", "trigger": map[string]any{"extension": "twenty", "event": "nope"},
		"steps": []any{map[string]any{"id": "s", "type": "add_tag", "tag": "x"}},
	}}), 422, "")

	// Webhooks: a bad signature, then a delivery and its redelivery.
	hook := public.URL + "/hooks/" + id + "/events"
	post := func(sig, body string) int {
		req, _ := http.NewRequest("POST", hook, bytes.NewBufferString(body))
		req.Header.Set("X-Twenty-Webhook-Signature", sig)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		_, _ = io.Copy(io.Discard, res.Body)
		res.Body.Close()
		return res.StatusCode
	}
	body := `{"id":"p1","phone":"0532 111 22 33","name":"Ayşe"}`
	if s := post("bad", body); s != 401 {
		t.Fatalf("bad signature: %d", s)
	}
	if s := post("good", body); s != 200 {
		t.Fatalf("delivery: %d", s)
	}
	if s := post("good", body); s != 200 {
		t.Fatalf("redelivery: %d", s)
	}
	if s := post("good", `{"ping":true}`); s != 200 {
		t.Fatalf("ignored: %d", s)
	}
	if n := h.count(`SELECT count(*) FROM extension_deliveries WHERE connection_id = $1`, id); n != 1 {
		t.Fatalf("%d deliveries, want 1 (deduplicated)", n)
	}
	if s := post("good", ""); s != 200 && s != 400 {
		t.Fatalf("empty body: %d", s)
	}
	runTasks(t, h, mux)
	if n := h.count(`SELECT count(*) FROM extension_deliveries WHERE connection_id = $1 AND status = 'processed' AND payload IS NULL`, id); n != 1 {
		t.Fatal("delivery not processed")
	}
	if n := h.count(`SELECT count(*) FROM contacts WHERE phone_e164 = '+905321112233'`); n != 1 {
		t.Fatal("contact not created")
	}
	// The event goes to the automations (the worker evaluates it).
	if n := h.count(`SELECT count(*) FROM outbox_events WHERE topic = $1 AND payload->>'event' = 'person_created'`,
		outbox.TaskTopic(trigger.TypeEvaluate)); n != 1 {
		t.Fatalf("%d trigger events, want 1", n)
	}

	// Unknown and removed connections.
	if s := func() int {
		res, err := http.Post(public.URL+"/hooks/"+uuid.NewString()+"/events", "application/json", bytes.NewBufferString(body))
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		return res.StatusCode
	}(); s != 404 {
		t.Fatalf("unknown connection: %d", s)
	}

	// Uninstalling removes the connection: its webhooks are deregistered
	// and it is deleted with its credentials.
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/extensions/twenty/installation", token: tok}), 200, "")
	if s := post("good", `{"id":"p2","phone":"05321112244"}`); s != 410 {
		t.Fatalf("after uninstall: %d", s)
	}
	runTasks(t, h, mux)
	if len(fake.disconnects) != 1 || !bytes.Contains(fake.disconnects[0], []byte("webhook_id")) {
		t.Fatalf("disconnects: %s", fake.disconnects)
	}
	if n := h.count(`SELECT count(*) FROM extension_connections`); n != 0 {
		t.Fatalf("%d connections left", n)
	}
	if n := h.count(`SELECT count(*) FROM extension_credentials`); n != 0 {
		t.Fatalf("%d credentials left", n)
	}
}

// repoRegistryDir is the repository's extensions/ folder.
const repoRegistryDir = "../../../../extensions"

func dbQueries(h *harness) *db.Queries { return db.New(h.pool) }
