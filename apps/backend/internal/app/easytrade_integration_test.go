//go:build integration

package app

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/hibiken/asynq"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/easytrade"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/easytrade/easytradetest"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/runtime"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// crmEnv is a workspace with the EasyTrade CRM extension and a fake CRM.
type crmEnv struct {
	*harness
	crm    *easytradetest.CRM
	tok    string
	mux    *asynq.ServeMux
	public *httptest.Server
	hc     *http.Client // reaches the extensions service at its public address
}

const crmPath = "/api/v1/extensions/easytrade-crm"

// crmEnvOf publishes the extension, opens it for tenant A and installs it.
func crmEnvOf(t *testing.T) *crmEnv {
	t.Helper()
	const publicURL = "https://extensions.messora.test"
	h := newHarnessWith(t, func(c *config.Config) { c.ExtensionsPublicURL = publicURL })
	tok, _ := h.connect()
	exts, err := registry.LoadDir(repoRegistryDir)
	if err != nil {
		t.Fatal(err)
	}
	registry.Runtimes[easytrade.Key] = true
	t.Cleanup(func() { delete(registry.Runtimes, easytrade.Key) })
	if _, err := registry.Publish(context.Background(), h.pool, exts, registry.StateLive); err != nil {
		t.Fatal(err)
	}
	e := &crmEnv{harness: h, crm: easytradetest.New(), tok: tok, mux: asynq.NewServeMux()}
	t.Cleanup(e.crm.Close)
	sealer, _ := crypto.NewSealer(bytes.Repeat([]byte{7}, 32), nil)
	rt := runtime.New(runtime.Options{Pool: h.pool, Sealer: sealer, Runtimes: []sdk.Runtime{easytrade.New()}, PublicURL: publicURL,
		HTTP:     &http.Client{Transport: e.crm.Transport(), Timeout: 5 * time.Second},
		Contacts: extensionContacts{svc: contacts.New(h.pool, &storage.Stores{}, testutil.DiscardLogger()), q: dbQueries(h)},
		Assigner: h.svc.departments,
		TimeZone: func(context.Context) string { return "Europe/Istanbul" }, Logger: testutil.DiscardLogger()})
	rt.Register(e.mux)
	e.public = httptest.NewServer(rt.Handler())
	t.Cleanup(e.public.Close)
	e.hc = &http.Client{Transport: to{e.public.URL}, Timeout: 10 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	return e
}

func (e *crmEnv) open() {
	e.t.Helper()
	if _, err := e.owner.Exec(context.Background(), `UPDATE extension_settings SET rollout = 'workspaces', workspace_ids = ARRAY[$1::uuid] WHERE key = $2`,
		e.tenantID, easytrade.Key); err != nil {
		e.t.Fatal(err)
	}
	d := e.do(call{method: "GET", path: crmPath, token: e.tok})
	e.expect(d, 200, "")
	pv := d.data()["privacy"].(map[string]any)["version"]
	e.expect(e.do(call{method: "POST", path: crmPath + "/installation", token: e.tok, body: map[string]any{"accept_privacy": true, "privacy_version": pv}}), 201, "")
}

// authorize begins a connection and returns its id and the consent address.
func (e *crmEnv) authorize() (id, authorizeURL string) {
	e.t.Helper()
	r := e.do(call{method: "POST", path: crmPath + "/connections", token: e.tok,
		body: map[string]any{"method": "oauth2", "fields": map[string]string{"crm_url": "https://" + easytradetest.Host + "/"}}})
	e.expect(r, 201, "")
	return r.data()["id"].(string), r.data()["authorize_url"].(string)
}

// browse follows a redirect to the callback; it answers where the member is
// sent next.
func (e *crmEnv) browse(to string) *url.URL {
	e.t.Helper()
	res, err := e.hc.Get(to)
	if err != nil {
		e.t.Fatal(err)
	}
	res.Body.Close()
	u, err := res.Location()
	if err != nil {
		e.t.Fatalf("callback %d: %v", res.StatusCode, err)
	}
	return u
}

func (e *crmEnv) connectCRM() string {
	e.t.Helper()
	id, au := e.authorize()
	back, err := e.crm.Approve(au, time.Minute)
	if err != nil {
		e.t.Fatal(err)
	}
	if u := e.browse(back); u.Query().Get("connect_error") != "" {
		e.t.Fatalf("not connected: %s", u)
	}
	e.work()
	if s := e.connection(id)["status"]; s != "active" {
		e.t.Fatalf("status %v: %v", s, e.connection(id))
	}
	return id
}

func (e *crmEnv) connection(id string) map[string]any {
	e.t.Helper()
	r := e.do(call{method: "GET", path: crmPath + "/connections/" + id, token: e.tok})
	e.expect(r, 200, "")
	return r.data()
}

// work runs the extension tasks until none is left. Failures that are
// tried again are answered to the queue, so they are not fatal here.
func (e *crmEnv) work() {
	e.t.Helper()
	for range 20 {
		// RETURNING has no order; the queue gets the tasks oldest first.
		rows, err := e.owner.Query(context.Background(), `WITH due AS (UPDATE outbox_events SET published_at = now()
			WHERE published_at IS NULL AND topic LIKE 'task:extensions:%' AND topic <> 'task:extensions:runtime' RETURNING id, topic, payload)
			SELECT topic, payload FROM due ORDER BY id`)
		if err != nil {
			e.t.Fatal(err)
		}
		type task struct {
			topic   string
			payload []byte
		}
		var tasks []task
		for rows.Next() {
			var tk task
			if err := rows.Scan(&tk.topic, &tk.payload); err != nil {
				e.t.Fatal(err)
			}
			tasks = append(tasks, tk)
		}
		rows.Close()
		if len(tasks) == 0 {
			return
		}
		for _, tk := range tasks {
			if err := e.mux.ProcessTask(e.ctx(), asynq.NewTask(strings.TrimPrefix(tk.topic, "task:"), tk.payload)); err != nil {
				e.t.Logf("%s: %v", tk.topic, err)
			}
		}
	}
	e.t.Fatal("tasks keep coming")
}

// settle runs the application's tasks and the extension's until none is left.
func (e *crmEnv) settle() {
	e.t.Helper()
	for range 50 {
		e.work()
		if e.pump(e.ctx(), 2) == 0 {
			return
		}
	}
	e.t.Fatal("tasks keep coming")
}

// background runs the tasks beside a request that waits for them.
func (e *crmEnv) background(f func() resp) resp {
	e.t.Helper()
	done := make(chan resp, 1)
	go func() { done <- f() }()
	for {
		select {
		case r := <-done:
			return r
		case <-time.After(50 * time.Millisecond):
			e.work()
		}
	}
}

func (e *crmEnv) send(want int, event map[string]any) {
	e.t.Helper()
	got, err := e.crm.Send(e.ctx(), e.hc, event, time.Now(), "")
	if err != nil || got != want {
		e.t.Fatalf("event %v answered %d, want %d (%v)", event["type"], got, want, err)
	}
}

// started counts the events that were handed to the automations.
func (e *crmEnv) started(event string) int {
	return e.count(`SELECT count(*) FROM outbox_events WHERE topic = $1 AND payload->>'event' = $2`, outbox.TaskTopic(trigger.TypeEvaluate), event)
}

func (e *crmEnv) set(values map[string]any) {
	e.t.Helper()
	e.expect(e.do(call{method: "PATCH", path: crmPath + "/settings", token: e.tok, body: map[string]any{"values": values}}), 200, "")
}

// TestEasyTradeOnlyForItsWorkspaces: the extension is published closed; only
// the workspaces it is opened for see, find or install it.
func TestEasyTradeOnlyForItsWorkspaces(t *testing.T) {
	e := crmEnvOf(t)
	hidden := func(h *harness, tok string) {
		t.Helper()
		h.expect(h.do(call{method: "GET", path: crmPath, token: tok}), 404, "")
		for _, p := range []string{"/api/v1/extensions", "/api/v1/extensions?q=easytrade", "/api/v1/extensions?category=crm"} {
			if r := h.do(call{method: "GET", path: p, token: tok}); strings.Contains(string(r.raw), "easytrade") {
				t.Fatalf("%s shows it: %s", p, r.raw)
			}
		}
		h.expect(h.do(call{method: "POST", path: crmPath + "/installation", token: tok, body: map[string]any{"accept_privacy": true, "privacy_version": 1}}), 404, "")
	}
	hidden(e.harness, e.tok)
	e.open()
	if r := e.do(call{method: "GET", path: "/api/v1/extensions?category=crm", token: e.tok}); !strings.Contains(string(r.raw), "easytrade") {
		t.Fatalf("the workspace it is opened for does not see it: %s", r.raw)
	}
	other := e.tenant("other")
	otherTok := other.ownerSession("owner@other.example", "Other")
	hidden(other, otherTok)
	// A new publication keeps the choice.
	exts, err := registry.LoadDir(repoRegistryDir)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := registry.Publish(context.Background(), e.pool, exts, registry.StateLive); err != nil {
		t.Fatal(err)
	}
	hidden(other, otherTok)
	e.expect(e.do(call{method: "GET", path: crmPath, token: e.tok}), 200, "")
}

// TestEasyTradeConnection: consent, refusals, the handed-over key and the
// end of the connection from both sides.
func TestEasyTradeConnection(t *testing.T) {
	e := crmEnvOf(t)
	e.open()

	// The consent address: PKCE, the public client and the workspace.
	id, au := e.authorize()
	u, _ := url.Parse(au)
	q := u.Query()
	if u.Host != easytradetest.Host || q.Get("client_id") != "messora" || q.Get("code_challenge_method") != "S256" ||
		q.Get("workspace") != "https://messora.test" || q.Get("redirect_uri") != "https://extensions.messora.test/oauth/callback" {
		t.Fatalf("authorize %s", au)
	}

	// Declined: back in the panel with the reason, nothing connected.
	if b := e.browse(e.crm.Decline(au)); b.Host != "messora.test" || b.Query().Get("connect_error") != "denied" || b.Query().Get("connection") != "" {
		t.Fatalf("declined: %s", b)
	}
	e.expect(e.do(call{method: "GET", path: crmPath + "/connections/" + id, token: e.tok}), 404, "")

	// An expired code.
	_, au = e.authorize()
	back, err := e.crm.Approve(au, -time.Second)
	if err != nil {
		t.Fatal(err)
	}
	if b := e.browse(back); b.Query().Get("connect_error") != "expired" {
		t.Fatalf("expired: %s", b)
	}
	// Its state is used up.
	res, err := e.hc.Get(back)
	if err == nil {
		_ = res.Body.Close()
	}
	if err != nil || res.StatusCode != 400 {
		t.Fatalf("replayed state: %v %v", res, err)
	}
	// The CRM is down while the member approves.
	_, au = e.authorize()
	back, _ = e.crm.Approve(au, time.Minute)
	e.crm.SetDown(true)
	if b := e.browse(back); b.Query().Get("connect_error") != "unreachable" {
		t.Fatalf("unreachable: %s", b)
	}
	e.crm.SetDown(false)
	if n := e.count(`SELECT count(*) FROM extension_connections`); n != 0 {
		t.Fatalf("%d connections left", n)
	}

	// Approved.
	id = e.connectCRM()
	conn := e.crm.Connection()
	if conn == nil || conn.ID != id || conn.Workspace.URL != "https://messora.test" || conn.APIBase != "https://messora.test/api/v1" ||
		!strings.HasPrefix(conn.HookURL, "https://extensions.messora.test/") {
		t.Fatalf("handed over: %+v", conn)
	}
	// One CRM at a time.
	e.expect(e.do(call{method: "POST", path: crmPath + "/connections", token: e.tok,
		body: map[string]any{"method": "oauth2", "fields": map[string]string{"crm_url": "https://second.example.com"}}}), 409, "SINGLE_CONNECTION")

	// The key works, has the contract's scopes and never campaigns.start.
	key := conn.APIKey
	e.expect(e.do(call{method: "GET", path: "/api/v1/contacts", token: key}), 200, "")
	e.expect(e.do(call{method: "GET", path: "/api/v1/webhook-endpoints", token: key}), 200, "")
	e.expect(e.do(call{method: "POST", path: "/api/v1/campaigns/" + uuid.NewString() + "/start", token: key, body: map[string]any{}}), 403, "")
	var scopes []string
	if err := e.owner.QueryRow(context.Background(), `SELECT scopes FROM api_keys WHERE connection_id = $1 AND revoked_at IS NULL`, id).Scan(&scopes); err != nil {
		t.Fatal(err)
	}
	if len(scopes) != 11 || strings.Contains(strings.Join(scopes, " "), "campaigns.start") {
		t.Fatalf("scopes %v", scopes)
	}
	// Not even by hand.
	if _, err := e.owner.Exec(context.Background(), `UPDATE api_keys SET scopes = scopes || '{campaigns.start}' WHERE connection_id = $1`, id); err == nil {
		t.Fatal("a connection's key took campaigns.start")
	}
	// Checking again hands the same key over.
	e.expect(e.do(call{method: "POST", path: crmPath + "/connections/" + id + "/check", token: e.tok}), 202, "")
	e.work()
	if got := e.crm.Connection(); got.APIKey != key || got.HookSecret != conn.HookSecret {
		t.Fatal("a check made another key")
	}
	if n := e.count(`SELECT count(*) FROM api_keys WHERE connection_id = $1`, id); n != 1 {
		t.Fatalf("%d keys", n)
	}
	// Neither secret is in what the panel, the audit log or the outbox say.
	for _, secret := range []string{key, conn.HookSecret} {
		if n := e.count(`SELECT (SELECT count(*) FROM audit_logs WHERE changes::text LIKE '%' || $1 || '%')
			+ (SELECT count(*) FROM outbox_events WHERE payload::text LIKE '%' || $1 || '%')`, secret); n != 0 {
			t.Fatal("a secret was written down")
		}
		if r := e.do(call{method: "GET", path: crmPath + "/connections/" + id, token: e.tok}); strings.Contains(string(r.raw), secret) {
			t.Fatal("the panel is told a secret")
		}
	}

	// The CRM down: failing, then active again.
	e.crm.SetDown(true)
	e.expect(e.do(call{method: "POST", path: crmPath + "/connections/" + id + "/check", token: e.tok}), 202, "")
	e.work()
	if s := e.connection(id)["status"]; s != "failing" {
		t.Fatalf("CRM down: %v", s)
	}
	e.crm.SetDown(false)
	e.expect(e.do(call{method: "POST", path: crmPath + "/connections/" + id + "/check", token: e.tok}), 202, "")
	e.work()
	if s := e.connection(id)["status"]; s != "active" {
		t.Fatalf("CRM back: %v", s)
	}

	// Removed in Messora: the key ends at once, the token in the CRM too.
	e.expect(e.do(call{method: "DELETE", path: crmPath + "/connections/" + id, token: e.tok}), 200, "")
	e.expect(e.do(call{method: "GET", path: "/api/v1/contacts", token: key}), 401, "")
	e.work()
	if e.crm.Token() || e.count(`SELECT count(*) FROM extension_connections`) != 0 {
		t.Fatal("the connection was not ended")
	}

	// Ended in the CRM: the key ends, the panel says it.
	id = e.connectCRM()
	key = e.crm.Connection().APIKey
	e.send(200, e.crm.Event("connection.revoked", "", nil))
	e.work()
	e.expect(e.do(call{method: "GET", path: "/api/v1/contacts", token: key}), 401, "")
	if c := e.connection(id); c["status"] != "failing" || c["error_code"] != "revoked" {
		t.Fatalf("revoked: %v", c)
	}
}

// TestEasyTradeEvents: what the CRM reports, signatures, repeats, loops,
// bulk imports, consent, assignment and other workspaces.
func TestEasyTradeEvents(t *testing.T) {
	e := crmEnvOf(t)
	e.open()
	member, memberID := e.invite(e.tok, "rep.one@example.com", "agent")
	_ = member
	id := e.connectCRM()
	e.set(map[string]any{"field_mapping": map[string]string{"stage": "attr:crm_stage"}, "assign_representative": true})

	// The representatives are matched by e-mail address.
	r := e.do(call{method: "GET", path: crmPath + "/people", token: e.tok})
	e.expect(r, 200, "")
	people := r.data()["people"].([]any)
	if len(people) != 2 || people[0].(map[string]any)["user_id"] != memberID || people[1].(map[string]any)["user_id"] != nil {
		t.Fatalf("people %s", r.raw)
	}

	// Only events an active automation waits for reach the engine.
	for _, ev := range []string{"customer_created", "customer_updated", "stage_changed", "consent_changed", "quotation_waiting"} {
		params := map[string]string{}
		if ev == "quotation_waiting" {
			params["days"] = "1"
		}
		e.automation(e.tok, map[string]any{"name": ev, "active": true, "trigger_type": "extension_event",
			"trigger": map[string]any{"extension": easytrade.Key, "event": ev, "params": params},
			"steps":   []any{map[string]any{"id": "tag", "type": "add_tag", "tag": "crm " + ev}}})
	}

	const phone = "+905321112233"
	c1 := e.crm.Add("Ayşe Yılmaz", phone, nil)
	created := e.crm.Event("customer.created", c1, nil)
	// Forged, stale and unsigned events are refused.
	if s, _ := e.crm.Send(e.ctx(), e.hc, created, time.Now(), "wrong"); s != 401 {
		t.Fatalf("forged: %d", s)
	}
	if s, _ := e.crm.Send(e.ctx(), e.hc, created, time.Now().Add(-6*time.Minute), ""); s != 401 {
		t.Fatalf("stale: %d", s)
	}
	if n := e.count(`SELECT count(*) FROM extension_deliveries`); n != 0 {
		t.Fatalf("%d refused deliveries stored", n)
	}
	// Sent twice, done once.
	e.send(200, created)
	e.send(200, created)
	e.work()
	if e.count(`SELECT count(*) FROM contacts WHERE phone_e164 = $1`, phone) != 1 || e.started("customer_created") != 1 {
		t.Fatalf("created %d times: %s", e.started("customer_created"), e.str(`SELECT json_agg(d)::text FROM (SELECT topic, status, error FROM extension_deliveries) d`))
	}
	if n := e.count(`SELECT count(*) FROM contacts WHERE phone_e164 = $1 AND attributes->>'crm_stage' = 'Yeni'`, phone); n != 1 {
		t.Fatal("the mapped field is empty")
	}
	if e.crm.Customer(c1)["messora_contact_id"] == nil {
		t.Fatal("the customer is not linked")
	}

	// A change Messora made comes back: the copy changes, nothing starts.
	e.crm.Set(c1, map[string]any{"stage": map[string]any{"value": "meeting", "label": "Görüşme"}})
	loop := e.crm.Event("meeting.stage_changed", c1, map[string]any{"stage": map[string]any{"value": "meeting", "label": "Görüşme"}})
	loop["origin"] = "messora"
	e.send(200, loop)
	e.work()
	if e.started("stage_changed") != 0 || e.count(`SELECT count(*) FROM contacts WHERE attributes->>'crm_stage' = 'Görüşme'`) != 1 {
		t.Fatal("a loop started an automation, or the copy is old")
	}
	// An older event does not undo a newer state.
	old := e.crm.Event("customer.updated", c1, nil)
	cust := old["data"].(map[string]any)["customer"].(map[string]any)
	cust["updated_at"], cust["stage"] = "2020-01-01T00:00:00Z", map[string]any{"value": "new", "label": "Yeni"}
	e.send(200, old)
	e.work()
	if e.count(`SELECT count(*) FROM contacts WHERE attributes->>'crm_stage' = 'Görüşme'`) != 1 {
		t.Fatal("an old event won")
	}

	// A bulk import neither starts anything nor makes contacts.
	c2 := e.crm.Add("Toplu Kayıt", "+905321112244", nil)
	bulk := e.crm.Event("customer.created", c2, nil)
	bulk["bulk"] = true
	e.send(200, bulk)
	e.work()
	if e.started("customer_created") != 1 || e.count(`SELECT count(*) FROM contacts WHERE phone_e164 = '+905321112244'`) != 0 {
		t.Fatal("a bulk import did something")
	}
	// Without a number there is nobody to write to.
	c3 := e.crm.Add("Numarasız", "", map[string]any{"phone": nil})
	e.send(200, e.crm.Event("customer.created", c3, nil))
	e.work()
	if e.started("customer_created") != 1 {
		t.Fatal("a customer without a number started something")
	}

	// Consent: denied opts out here, allowed never opts in.
	e.crm.Set(c1, map[string]any{"marketing": "denied"})
	e.send(200, e.crm.Event("customer.consent_changed", c1, nil))
	e.work()
	optedOut := func() int {
		return e.count(`SELECT count(*) FROM contacts WHERE phone_e164 = $1 AND marketing_consent = 'opted_out'`, phone)
	}
	if optedOut() != 1 {
		t.Fatal("not opted out")
	}
	e.crm.Set(c1, map[string]any{"marketing": "allowed"})
	e.send(200, e.crm.Event("customer.consent_changed", c1, nil))
	e.work()
	if optedOut() != 1 || e.started("consent_changed") != 2 {
		t.Fatalf("opted in again, or %d events", e.started("consent_changed"))
	}

	// A quotation still open after a day asks the CRM first.
	quote := map[string]any{"id": "q1", "number": "T-1", "total": "12500.00", "currency": "TRY", "status": "sent", "sent_at": nil}
	e.crm.Set(c1, map[string]any{"open_quotation": quote})
	e.send(200, e.crm.Event("quotation.sent", c1, map[string]any{"quotation": quote}))
	e.work()
	if n := e.count(`SELECT count(*) FROM outbox_events WHERE topic = 'task:extensions:runtime' AND payload::text LIKE '%quotation_waiting%'`); n != 3 {
		t.Fatalf("%d waits", n)
	}
	waiting := func(days string) {
		t.Helper()
		var payload []byte
		if err := e.owner.QueryRow(context.Background(), `SELECT payload FROM outbox_events WHERE topic = 'task:extensions:runtime'
			AND payload->'data'->>'days' = $1`, days).Scan(&payload); err != nil {
			t.Fatal(err)
		}
		if err := e.mux.ProcessTask(e.ctx(), asynq.NewTask("extensions:runtime", payload)); err != nil {
			t.Fatal(err)
		}
	}
	waiting("1")
	e.crm.Set(c1, map[string]any{"open_quotation": nil})
	waiting("3")
	if n := e.started("quotation_waiting"); n != 1 {
		t.Fatalf("%d reminders", n)
	}

	// The conversation of the customer goes to the representative; another
	// representative takes the open one over.
	e.inbound(strings.TrimPrefix(phone, "+"), "wamid.crm1", "Merhaba", time.Now())
	assignee := func() any {
		c := e.conversations(e.tok, "")[0]
		a, _ := c["assignee"].(map[string]any)
		return a["id"]
	}
	if assignee() != memberID {
		t.Fatalf("assignee %v", assignee())
	}
	_, second := e.invite(e.tok, "another@example.com", "agent")
	e.expect(e.do(call{method: "PATCH", path: crmPath + "/people", token: e.tok, body: map[string]any{"connection_id": id, "external_id": "8", "user_id": second}}), 200, "")
	e.crm.Set(c1, map[string]any{"representative": map[string]any{"id": "8", "name": "Rep Two", "email": "rep.two@example.com"}})
	e.send(200, e.crm.Event("customer.representative_changed", c1, map[string]any{"previous_representative": map[string]any{"id": "7", "name": "Rep One"}}))
	e.work()
	if assignee() != second {
		t.Fatalf("after the transfer: %v", assignee())
	}
	// A check of the lists keeps the choice made by hand.
	e.expect(e.do(call{method: "POST", path: crmPath + "/connections/" + id + "/check", token: e.tok}), 202, "")
	e.work()
	r = e.do(call{method: "GET", path: crmPath + "/people", token: e.tok})
	if p := r.data()["people"].([]any)[1].(map[string]any); p["user_id"] != second || p["manual"] != true {
		t.Fatalf("the choice was lost: %v", p)
	}

	// Another workspace sees none of it.
	other := e.tenant("other")
	otherTok := other.ownerSession("owner@other.example", "Other")
	for _, table := range []string{"extension_contacts", "extension_people", "extension_options", "extension_operations", "extension_connections"} {
		if n := other.count(`SELECT count(*) FROM ` + table); n != 0 {
			t.Fatalf("%s: another workspace sees %d rows", table, n)
		}
	}
	other.expect(other.do(call{method: "PATCH", path: crmPath + "/people", token: otherTok, body: map[string]any{"connection_id": id, "external_id": "7"}}), 404, "")
	other.expect(other.do(call{method: "GET", path: crmPath + "/connections/" + id, token: otherTok}), 404, "")
}

// TestEasyTradeCardAndActions: the card beside the conversation, writing
// from it and from automations, the CRM down and trying again.
func TestEasyTradeCardAndActions(t *testing.T) {
	e := crmEnvOf(t)
	e.open()
	id := e.connectCRM()
	const phone = "905321112233"
	e.inbound(phone, "wamid.crm1", "Merhaba", time.Now())
	e.work()
	conv := e.conversationOf(phone)
	cards := "/api/v1/conversations/" + conv + "/contact-cards"
	card := func(tok string) map[string]any {
		t.Helper()
		r := e.do(call{method: "GET", path: cards, token: tok})
		e.expect(r, 200, "")
		if len(r.list()) != 1 {
			t.Fatalf("cards %s", r.raw)
		}
		return r.list()[0].(map[string]any)
	}
	act := func(tok, action string, params map[string]string) resp {
		t.Helper()
		return e.background(func() resp {
			return e.do(call{method: "POST", path: cards + "/" + id + "/actions", token: tok, body: map[string]any{"action": action, "params": params}})
		})
	}

	// Not a customer yet: added from the card.
	if c := card(e.tok); c["found"] != false || c["create"] == nil || c["synced_at"] == nil {
		t.Fatalf("unknown contact: %v", c)
	}
	if r := act(e.tok, "add_note", map[string]string{"text": "x"}); r.data()["status"] != "failed" {
		t.Fatalf("a note about nobody: %s", r.raw)
	}
	r := act(e.tok, "find_or_create_customer", map[string]string{"company": "Örnek Ltd"})
	if r.data()["status"] != "done" || e.crm.Count() != 1 {
		t.Fatalf("create: %s", r.raw)
	}
	c := card(e.tok)
	if c["found"] != true || c["url"] == "" || c["refresh_error"] != nil {
		t.Fatalf("created: %v", c)
	}
	// Note, task and appointment.
	for action, params := range map[string]map[string]string{"add_note": {"text": "Aradı"}, "create_task": {"title": "Ara"},
		"add_meeting": {"note": "Randevu", "appointment_at": "31.12.2026 14:30"}} {
		if r := act(e.tok, action, params); r.data()["status"] != "done" {
			t.Fatalf("%s: %s", action, r.raw)
		}
	}
	fields := map[string]map[string]any{}
	for _, f := range card(e.tok)["fields"].([]any) {
		fields[f.(map[string]any)["key"].(string)] = f.(map[string]any)
	}
	if fields["last_note"]["value"] != "Aradı" || fields["open_tasks"]["value"] != "1" || fields["next_appointment"]["at"] != "2026-12-31T11:30:00Z" {
		t.Fatalf("card %v", fields)
	}
	// Not on the card, not a value of the CRM, not a date.
	e.expect(act(e.tok, "change_status", map[string]string{"status": "inactive"}), 422, "")
	if r := act(e.tok, "create_task", map[string]string{"title": "Ara", "due_at": "yarın"}); r.status == 200 && r.data()["status"] != "failed" {
		t.Fatalf("a date nobody can read: %s", r.raw)
	}

	// Permissions are the API's: without contact_cards.write nothing is
	// written, and who may not read the conversation sees nothing.
	agent, agentID := e.invite(e.tok, "agent@example.com", "agent")
	if c := card(agent); len(c["actions"].([]any)) != 3 {
		t.Fatalf("an agent's card: %v", c)
	}
	note := map[string]any{"action": "add_note", "params": map[string]string{"text": "x"}}
	e.ownerExec(`DELETE FROM role_permissions rp USING roles r WHERE r.id = rp.role_id AND r.key = 'agent' AND rp.permission_key = 'contact_cards.write'`)
	again, _ := e.invite(e.tok, "agent2@example.com", "agent")
	if c := card(again); len(c["actions"].([]any)) != 0 || c["create"] != nil {
		t.Fatalf("actions without the permission: %v", c)
	}
	e.expect(e.do(call{method: "POST", path: cards + "/" + id + "/actions", token: again, body: note}), 403, "")
	e.expect(e.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: e.tok, body: map[string]any{"assignee_id": agentID}}), 200, "")
	e.expect(e.do(call{method: "GET", path: cards, token: again}), 404, "")
	other := e.tenant("other")
	otherTok := other.ownerSession("owner@other.example", "Other")
	other.expect(other.do(call{method: "GET", path: cards, token: otherTok}), 404, "")
	other.expect(other.do(call{method: "POST", path: cards + "/" + id + "/actions", token: otherTok, body: map[string]any{"action": "add_note", "params": map[string]string{"text": "x"}}}), 404, "")

	// Live options, kept while the CRM is down.
	options := func() string {
		t.Helper()
		r := e.do(call{method: "GET", path: "/api/v1/extension-automation-points", token: e.tok})
		e.expect(r, 200, "")
		return string(r.raw)
	}
	if !strings.Contains(options(), "Ulaşılamadı") {
		t.Fatal("no live options")
	}
	e.crm.SetDown(true)
	writes := len(e.crm.Writes())
	r = act(e.tok, "add_note", map[string]string{"text": "CRM kapalıyken"})
	if r.data()["status"] != "pending" {
		t.Fatalf("CRM down: %s", r.raw)
	}
	op := r.data()["id"].(string)
	if !strings.Contains(options(), "Ulaşılamadı") || card(e.tok)["found"] != true {
		t.Fatal("the last lists or the card are gone")
	}
	// Given up: it stands in the log and can be tried again, once.
	e.exec(`UPDATE extension_operations SET status = 'failed', error_code = 'unreachable', finished_at = now() WHERE id = $1`, op)
	r = e.do(call{method: "GET", path: crmPath + "/log?status=failed&direction=out", token: e.tok})
	e.expect(r, 200, "")
	var retryable bool
	for _, x := range r.data()["entries"].([]any) {
		if m := x.(map[string]any); m["id"] == op {
			retryable = m["retryable"] == true
		}
	}
	if !retryable || strings.Contains(string(r.raw), "CRM kapalıyken") {
		t.Fatalf("log %s", r.raw)
	}
	e.crm.SetDown(false)
	e.expect(e.do(call{method: "POST", path: crmPath + "/log/" + op + "/retry", token: e.tok}), 204, "")
	e.work()
	e.expect(e.do(call{method: "POST", path: crmPath + "/log/" + op + "/retry", token: e.tok}), 409, "ENTRY_NOT_RETRYABLE")
	other.expect(other.do(call{method: "POST", path: crmPath + "/log/" + op + "/retry", token: otherTok}), 404, "")
	if n := len(e.crm.Writes()); n != writes+1 {
		t.Fatalf("%d writes, want %d", n, writes+1)
	}
}

// TestEasyTradePack: the ready automations come switched off, the ones that
// lack a choice cannot be switched on without it, and they write to the CRM.
func TestEasyTradePack(t *testing.T) {
	e := crmEnvOf(t)
	e.open()
	e.connectCRM()
	if n := e.count(`SELECT count(*) FROM automations WHERE NOT active`); n != 8 {
		t.Fatalf("%d automations", n)
	}
	if n := e.count(`SELECT count(*) FROM template_drafts WHERE name LIKE 'easytrade\_%'`); n != 4 {
		t.Fatalf("%d drafts", n)
	}
	of := func(where string) string { return e.str(`SELECT id::text FROM automations WHERE ` + where) }
	on := func(id string, body map[string]any) resp {
		return e.do(call{method: "PATCH", path: "/api/v1/automations/" + id, token: e.tok, body: body})
	}
	reach := of(`trigger->>'event' = 'call_outcome'`)
	e.expect(on(reach, map[string]any{"active": true}), 422, "")
	r := on(reach, map[string]any{"active": true, "trigger_type": "extension_event", "trigger": map[string]any{"extension": easytrade.Key, "event": "call_outcome",
		"params": map[string]string{"outcome": "not_reached"}}})
	if r.status != 200 && !strings.Contains(string(r.raw), "template") {
		t.Fatalf("with the outcome: %s", r.raw)
	}
	stop := of(`trigger_type = 'subscription_request'`)
	e.expect(on(stop, map[string]any{"active": true}), 200, "")

	const phone = "905321112233"
	c1 := e.crm.Add("Ayşe Yılmaz", "+"+phone, nil)
	e.inbound(phone, "wamid.crm1", "Merhaba", time.Now())
	e.settle()
	e.inbound(phone, "wamid.crm2", "DUR", time.Now())
	e.settle()
	if e.crm.Customer(c1)["marketing"] != "denied" {
		t.Fatalf("the CRM was not told: %v, runs %d, %s", e.crm.Writes(), e.runs(stop), e.str(`SELECT json_agg(o)::text FROM extension_operations o`))
	}
	var paths []string
	for _, w := range e.crm.Writes() {
		paths = append(paths, w.Method+" "+w.Path)
	}
	if len(paths) != 2 || !strings.HasSuffix(paths[0], "/messaging-consent") || !strings.HasSuffix(paths[1], "/notes") {
		t.Fatalf("writes %v", paths)
	}
}

// TestEasyTradeTwoCustomersOnePhone: only notes and tasks are written, and
// the AI is told nothing.
func TestEasyTradeTwoCustomersOnePhone(t *testing.T) {
	e := crmEnvOf(t)
	e.open()
	id := e.connectCRM()
	const phone = "905321112233"
	e.crm.Add("Pasif Kayıt", "+"+phone, map[string]any{"status": map[string]any{"value": "active", "label": "Aktif"}})
	newest := e.crm.Add("Güncel Kayıt", "+"+phone, map[string]any{"next_appointment_at": "2026-12-31T11:30:00Z"})
	e.inbound(phone, "wamid.crm1", "Merhaba", time.Now())
	e.work()
	cards := "/api/v1/conversations/" + e.conversationOf(phone) + "/contact-cards"
	r := e.do(call{method: "GET", path: cards, token: e.tok})
	e.expect(r, 200, "")
	c := r.list()[0].(map[string]any)
	if c["ambiguous"] != true || !strings.HasSuffix(c["url"].(string), newest) {
		t.Fatalf("card %v", c)
	}
	act := func(action string, params map[string]string) any {
		return e.background(func() resp {
			return e.do(call{method: "POST", path: cards + "/" + id + "/actions", token: e.tok, body: map[string]any{"action": action, "params": params}})
		}).data()["status"]
	}
	if s := act("add_note", map[string]string{"text": "Not"}); s != "done" {
		t.Fatalf("note: %v", s)
	}
	if s := act("add_meeting", map[string]string{"note": "Randevu", "appointment_at": "31.12.2026 14:30"}); s != "failed" {
		t.Fatalf("meeting: %v", s)
	}
	contact, _ := uuid.Parse(e.str(`SELECT id::text FROM contacts WHERE phone_e164 = $1`, "+"+phone))
	tool := e.svc.market.Lookups().Tools[0]
	ans, err := tool.Run(e.ctx(), ai.LookupScope{ContactID: &contact, Phone: "+" + phone, Language: "tr"}, nil)
	if err != nil || ans.Status != ai.LookupRefused || ans.Data != nil {
		t.Fatalf("lookup %+v %v", ans, err)
	}
}

// TestEasyTradeAI: the AI reads only the conversation's own contact and only
// the fields the manifest gives it.
func TestEasyTradeAI(t *testing.T) {
	e := crmEnvOf(t)
	group := e.svc.market.Lookups()
	if ok, err := group.Available(e.ctx()); ok || err != nil {
		t.Fatalf("available without a CRM: %v %v", ok, err)
	}
	e.open()
	e.connectCRM()
	if ok, err := group.Available(e.ctx()); !ok || err != nil {
		t.Fatalf("not available: %v %v", ok, err)
	}
	const phone, stranger = "905321112233", "905321112244"
	e.crm.Add("Ayşe Yılmaz", "+"+phone, map[string]any{"next_appointment_at": "2026-12-31T11:30:00Z", "last_note": map[string]any{"text": "GIZLI NOT", "at": nil}})
	e.crm.Add("Mehmet Demir", "+"+stranger, map[string]any{"next_appointment_at": "2027-01-05T08:00:00Z"})
	e.inbound(phone, "wamid.crm1", "Randevum ne zaman?", time.Now())
	e.work()
	contact, _ := uuid.Parse(e.str(`SELECT id::text FROM contacts WHERE phone_e164 = $1`, "+"+phone))
	ans, err := group.Tools[0].Run(e.ctx(), ai.LookupScope{ContactID: &contact, Phone: "+" + phone, Language: "tr"}, []byte(`{"phone":"+`+stranger+`"}`))
	if err != nil || ans.Status != ai.LookupFound {
		t.Fatalf("lookup %+v %v", ans, err)
	}
	raw, _ := json.Marshal(ans.Data)
	said := string(raw)
	if !strings.Contains(said, "2026-12-31 11:30") || strings.Contains(said, "GIZLI") || strings.Contains(said, "Yeni") || strings.Contains(said, "2027-01-05") {
		t.Fatalf("the AI was told %s", said)
	}
}
