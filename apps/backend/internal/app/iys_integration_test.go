//go:build integration

package app

import (
	"context"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/iys"
	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider/iysfake"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// iysAudits counts the audit rows of an İYS action: the platform log and
// the company's own log.
func (h *harness) iysAudits(action string) (platform, company int) {
	h.t.Helper()
	ctx := context.Background()
	if err := h.owner.QueryRow(ctx, `SELECT count(*) FROM platform_audit_logs WHERE action = $1`, action).Scan(&platform); err != nil {
		h.t.Fatal(err)
	}
	if err := h.owner.QueryRow(ctx, `SELECT count(*) FROM audit_logs WHERE action = $1 AND tenant_id = $2`, action, h.tenantID).Scan(&company); err != nil {
		h.t.Fatal(err)
	}
	return platform, company
}

// iysRequire turns the platform's İYS requirement on or off.
func (h *harness) iysRequire(on bool) {
	h.t.Helper()
	h.expect(h.adminDo(call{method: "PUT", path: "/iys", body: map[string]any{"required": on, "reason": "test"}}), 200, "")
}

// Only platform admins change the requirement; every change is in the
// platform audit log with its reason.
func TestOnlyPlatformAdminChangesRequirement(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	r := h.do(call{method: "PUT", path: "/api/v1/platform/iys", token: owner, body: map[string]any{"required": true, "reason": "x"}})
	if r.status != 401 && r.status != 403 && r.status != 404 {
		t.Fatalf("owner changed the requirement: %d %s", r.status, r.raw)
	}
	r = h.adminDo(call{method: "GET", path: "/iys"})
	h.expect(r, 200, "")
	if r.data()["required"] != false {
		t.Fatalf("default: %s", r.raw)
	}
	r = h.adminDo(call{method: "PUT", path: "/iys", body: map[string]any{"required": true, "reason": "Turkish marketing rules"}})
	h.expect(r, 200, "")
	if r.data()["required"] != true {
		t.Fatalf("after: %s", r.raw)
	}
	if p, _ := h.iysAudits("iys.requirement_update"); p != 1 {
		t.Fatalf("%d platform audit rows", p)
	}
	h.expect(h.adminDo(call{method: "PUT", path: "/iys", body: map[string]any{"required": false}}), 422, "")
}

// Adding and removing an exemption writes both logs; the company page
// follows.
func TestExemptionAudited(t *testing.T) {
	h := newHarness(t)
	h.iysRequire(true)
	id := h.tenantID.String()
	r := h.adminDo(call{method: "GET", path: "/tenants/" + id})
	h.expect(r, 200, "")
	iys := r.data()["iys"].(map[string]any)
	if iys["required"] != true || iys["exempt"] != false {
		t.Fatalf("before: %v", iys)
	}
	r = h.adminDo(call{method: "PUT", path: "/tenants/" + id + "/iys-exemption", body: map[string]any{"reason": "pilot customer"}})
	h.expect(r, 200, "")
	if r.data()["exempt"] != true || r.data()["required"] != false {
		t.Fatalf("exempt: %s", r.raw)
	}
	r = h.adminDo(call{method: "GET", path: "/iys/exemptions"})
	h.expect(r, 200, "")
	if len(r.list()) != 1 {
		t.Fatalf("exemptions: %s", r.raw)
	}
	r = h.adminDo(call{method: "DELETE", path: "/tenants/" + id + "/iys-exemption?reason=pilot%20ended"})
	h.expect(r, 200, "")
	if r.data()["exempt"] != false || r.data()["required"] != true {
		t.Fatalf("removed: %s", r.raw)
	}
	for _, a := range []string{"iys.exemption_add", "iys.exemption_remove"} {
		if p, c := h.iysAudits(a); p != 1 || c != 1 {
			t.Errorf("%s: platform %d company %d", a, p, c)
		}
	}
	h.expect(h.adminDo(call{method: "DELETE", path: "/tenants/" + id + "/iys-exemption?reason=again"}), 409, "IYS_NOT_EXEMPT")
}

// iysFake points the İYS module at a fake integrator.
func (h *harness) iysFake() *iysfake.Server {
	h.t.Helper()
	f := iysfake.New()
	h.t.Cleanup(f.Close)
	h.svc.iys.UseEndpoints(f.Client(), map[string]string{"iletimerkezi": f.URL, "netgsm": f.URL, "direct": f.URL})
	return f
}

// iysConfigure saves İleti Merkezi settings against the fake and tests the
// connection.
func (h *harness) iysConfigure(token string) {
	h.t.Helper()
	h.expect(h.do(call{method: "PUT", path: "/api/v1/iys/settings", token: token, body: map[string]any{
		"provider": "iletimerkezi", "brand_code": "1234", "trade_name": "Acme Ticaret A.Ş.",
		"credentials": map[string]any{"api_key": iysfake.IletiKey, "api_hash": iysfake.IletiHash}}}), 200, "")
	r := h.do(call{method: "POST", path: "/api/v1/iys/settings/test", token: token})
	h.expect(r, 200, "")
	if r.data()["ok"] != true {
		h.t.Fatalf("connection test: %s", r.raw)
	}
}

func TestSettingsNeedActiveExtension(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.uninstall("iys")
	r := h.do(call{method: "GET", path: "/api/v1/iys/settings", token: owner})
	h.expect(r, 403, "EXTENSION_NOT_ACTIVE")
	if !strings.Contains(string(r.raw), "not_installed") {
		t.Fatalf("state missing: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/iys/status", token: owner})
	h.expect(r, 200, "")
	if ext := r.data()["extension"].(map[string]any); ext["state"] != "not_installed" || ext["configured"] != false {
		t.Fatalf("status: %s", r.raw)
	}
}

func TestIysSettingsRoundTrip(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	f := h.iysFake()
	r := h.do(call{method: "GET", path: "/api/v1/iys/settings", token: owner})
	h.expect(r, 200, "")
	if r.data()["configured"] != false || len(r.data()["providers"].([]any)) != 3 {
		t.Fatalf("empty: %s", r.raw)
	}
	h.iysConfigure(owner)
	if f.Requests("/v1/consent/show/json") != 1 {
		t.Fatal("the test did not call the integrator")
	}
	r = h.do(call{method: "GET", path: "/api/v1/iys/settings", token: owner})
	h.expect(r, 200, "")
	if strings.Contains(string(r.raw), iysfake.IletiKey) || strings.Contains(string(r.raw), iysfake.IletiHash) {
		t.Fatalf("secret returned: %s", r.raw)
	}
	if r.data()["configured"] != true || r.data()["credentials"].(map[string]any)["set"] != true {
		t.Fatalf("configured: %s", r.raw)
	}
	var changes string
	if err := h.owner.QueryRow(context.Background(), `SELECT string_agg(changes::text, ' ') FROM audit_logs WHERE tenant_id = $1 AND action LIKE 'iys.%'`, h.tenantID).Scan(&changes); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(changes, iysfake.IletiKey) || strings.Contains(changes, iysfake.IletiHash) || !strings.Contains(changes, "replaced") {
		t.Fatalf("audit: %s", changes)
	}
	r = h.do(call{method: "GET", path: "/api/v1/iys/status", token: owner})
	if r.data()["extension"].(map[string]any)["configured"] != true {
		t.Fatalf("status: %s", r.raw)
	}
	// Wrong credentials: the test fails and the settings are no longer verified.
	h.expect(h.do(call{method: "PUT", path: "/api/v1/iys/settings", token: owner, body: map[string]any{
		"provider": "iletimerkezi", "credentials": map[string]any{"api_key": "nope-nope", "api_hash": "nope"}}}), 200, "")
	r = h.do(call{method: "POST", path: "/api/v1/iys/settings/test", token: owner})
	if r.data()["ok"] != false || r.data()["error_code"] != "auth" {
		t.Fatalf("bad credentials: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/iys/settings", token: owner})
	if r.data()["configured"] != false {
		t.Fatalf("still configured: %s", r.raw)
	}
}

// With the requirement on and the extension not installed, a marketing
// template to a +90 contact without recorded consent is refused on every
// send path; other categories, other countries and phoneless contacts are
// unchanged.
func TestEverySendPathApplies(t *testing.T) {
	h := newHarness(t)
	owner, key := h.partnerSetup()
	h.addMarketingTemplate()
	h.iysRequire(true)
	h.uninstall("iys")

	// Session and API key.
	h.expect(h.send(owner, tpl("+905320000001", "spring_sale")), 409, "IYS_EXTENSION_REQUIRED")
	api := h.apiKey(owner, "messages.send")
	unknown := tpl("+905320000001", "spring_sale")
	unknown["include_unknown_consent"] = true
	h.expect(h.send(api, unknown), 409, "IYS_EXTENSION_REQUIRED")
	h.expect(h.send(owner, tpl("+905320000001", "order_update")), 202, "")
	h.expect(h.send(owner, tpl("+4915112345678", "spring_sale")), 202, "")

	// Recorded consent is enough without the extension.
	ok := h.contactID("+905320000001")
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/" + ok + "/consent", token: owner,
		body: map[string]any{"status": "opted_in", "category": "marketing", "note": "signed the form"}}), 200, "")
	h.expect(h.send(owner, tpl("+905320000001", "spring_sale")), 202, "")

	// Partner API: the same refusal.
	h.ownerExec(`UPDATE message_templates SET category = 'MARKETING' WHERE name = 'invoice_ready'`)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/cost", token: key, body: map[string]any{"credits": 1}}), 200, "")
	h.partnerCustomer("acc-iys", partnerGrant{10, time.Now().Add(24 * time.Hour)})
	h.expect(h.partnerSend(key, "iys-send-000001", invoice(map[string]any{"external_id": "acc-iys", "include_unknown_consent": true}, "+905320000002")), 409, "IYS_EXTENSION_REQUIRED")

	// Automations: the step is skipped with the code.
	h.automation(owner, map[string]any{"name": "Sale", "active": true, "trigger_type": "message_received",
		"steps": []any{map[string]any{"type": "send_template", "include_unknown_consent": true, "template": map[string]any{"name": "spring_sale", "language": "en"}}}})
	h.webhook(whatsapptest.InboundText(testPNID, "905320000003", "wamid.iys-auto", "merhaba", "", time.Now()))
	h.drain()
	if h.count("SELECT count(*) FROM automation_run_steps WHERE outcome = 'skipped' AND detail->>'reason' = 'IYS_EXTENSION_REQUIRED'") != 1 {
		t.Fatal("automation step not refused")
	}
}

// With the extension configured, İYS's answer decides: RET is refused,
// no record is sent with a warning, an outage is never consent, and a RET
// recorded after queueing stops the message before Meta.
func TestIysStatusDecidesSends(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.addMarketingTemplate()
	f := h.iysFake()
	h.iysConfigure(owner)
	f.SetStatus("+905320000011", "RET")
	f.SetStatus("+905320000012", "ONAY")

	h.expect(h.send(owner, tpl("+905320000011", "spring_sale")), 422, "IYS_REFUSED")
	r := h.send(owner, tpl("+905320000012", "spring_sale"))
	h.expect(r, 202, "")
	h.expect(h.send(owner, tpl("+905320000013", "spring_sale")), 202, "") // no record: warn
	f.SetDown(true)
	h.expect(h.send(owner, tpl("+905320000014", "spring_sale")), 503, "IYS_UNAVAILABLE")
	// The cached ONAY is used within a day, outage or not.
	h.expect(h.send(owner, tpl("+905320000012", "spring_sale")), 202, "")
	f.SetDown(false)

	// Queued while ONAY; a RET arrives in the cache before sending.
	id := r.data()["id"].(string)
	h.ownerExec(`UPDATE iys_statuses SET message_status = 'RET' WHERE phone_e164 = '+905320000012'`)
	if err := h.deliver(id); err != nil {
		t.Fatal(err)
	}
	if m := h.message(owner, id); m["status"] != "skipped" || m["error_code"] != "iys_ret" {
		t.Fatalf("recheck: %v", m)
	}
}

// iysAudience seeds 3 +90 contacts with unknown consent, 2 +90 contacts
// with recorded marketing consent and 1 +49 contact, all tagged; it
// returns the tag.
func (h *harness) iysAudience() string {
	h.t.Helper()
	tag := h.seedContacts(3, "+9053")
	h.seedContacts(2, "+9054")
	h.seedContacts(1, "+49151")
	h.ownerExec(`UPDATE contacts SET marketing_consent = 'opted_in' WHERE phone_e164 LIKE '+9054%'`)
	return tag
}

func (h *harness) marketingCampaign(token, tag string, consentedOnly bool) string {
	h.t.Helper()
	aud := map[string]any{"tag_id": tag, "include_unknown_consent": !consentedOnly}
	if consentedOnly {
		aud["consented_only"] = true
	}
	r := h.do(call{method: "POST", path: "/api/v1/campaigns", token: token, body: map[string]any{"name": "Sale " + uuid.NewString()[:8],
		"template_name": "spring_sale", "template_language": "en", "audience": aud, "window_size": 10}})
	h.expect(r, 201, "")
	return r.data()["id"].(string)
}

func (h *harness) preflightIYS(token, tag string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/campaigns/preflight", token: token, body: map[string]any{
		"template_name": "spring_sale", "template_language": "en", "audience": map[string]any{"tag_id": tag, "include_unknown_consent": true}}})
	h.expect(r, 200, "")
	return r.data()["iys"].(map[string]any)
}

func (h *harness) recipientsBy(campaign string) map[string]int {
	h.t.Helper()
	rows, err := h.pool.Query(h.ctx(), `SELECT state || ':' || coalesce(skip_reason, ''), count(*) FROM campaign_recipients WHERE campaign_id = $1 GROUP BY 1`, campaign)
	if err != nil {
		h.t.Fatal(err)
	}
	defer rows.Close()
	out := map[string]int{}
	for rows.Next() {
		var k string
		var n int
		if err := rows.Scan(&k, &n); err != nil {
			h.t.Fatal(err)
		}
		out[k] = n
	}
	return out
}

func TestCampaignStartNeedsIYS(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.addMarketingTemplate()
	h.svc.campaigns.TickInterval = 0
	h.iysRequire(true)
	h.uninstall("iys")
	tag := h.iysAudience()

	p := h.preflightIYS(owner, tag)
	if p["in_scope"] != float64(5) || p["unconsented"] != float64(3) || p["required"] != true || p["suggested"] != true || p["text_version"] == "" {
		t.Fatalf("preflight: %v", p)
	}
	id := h.marketingCampaign(owner, tag, false)
	r := h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: owner})
	h.expect(r, 409, "IYS_EXTENSION_REQUIRED")
	if !strings.Contains(string(r.raw), `"unconsented"`) || !strings.Contains(string(r.raw), "iys-gate-2026-12") {
		t.Fatalf("details: %s", r.raw)
	}

	// Recorded consent only: everywhere, or (with unknown consent included)
	// where the İYS rule applies.
	start := func(id string) map[string]int {
		h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: owner}), 200, "")
		h.pump(h.ctx(), 1) // materialise
		return h.recipientsBy(id)
	}
	got := start(h.marketingCampaign(owner, tag, true))
	if got["skipped:consent_unknown"] != 4 || got["pending:"]+got["queued:"]+got["sent:"] != 2 {
		t.Fatalf("recipients: %v", got)
	}
	got = start(h.newCampaign(owner, map[string]any{"template_name": "spring_sale",
		"audience": map[string]any{"tag_id": tag, "consented_only": true, "include_unknown_consent": true}}))
	if got["skipped:iys_no_consent"] != 3 || got["pending:"]+got["queued:"]+got["sent:"] != 3 {
		t.Fatalf("recipients with unknown consent outside Türkiye: %v", got)
	}
}

func TestCampaignWithExtension(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.addMarketingTemplate()
	h.svc.campaigns.TickInterval = 0
	f := h.iysFake()
	h.iysConfigure(owner)
	tag := h.seedContacts(3, "+9055")
	f.SetStatus("+905500000001", "RET")
	f.SetStatus("+905500000003", "ONAY")

	p := h.preflightIYS(owner, tag)
	if p["extension_active"] != true || p["ret"] != float64(1) || p["unknown"] != float64(1) || p["unavailable"] != float64(0) {
		t.Fatalf("preflight: %v", p)
	}
	id := h.marketingCampaign(owner, tag, false)
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: owner}), 200, "")
	h.pump(h.ctx(), 1)
	got := h.recipientsBy(id)
	if got["skipped:iys_ret"] != 1 || got["pending:"] != 2 {
		t.Fatalf("recipients: %v", got)
	}
}

func TestCampaignPausesOnIYSOutage(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.addMarketingTemplate()
	h.svc.campaigns.TickInterval = 0
	f := h.iysFake()
	h.iysConfigure(owner)
	tag := h.seedContacts(3, "+9056")
	id := h.marketingCampaign(owner, tag, false)
	f.SetDown(true)
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: owner}), 200, "")
	h.pump(h.ctx(), 1)
	var status, reason string
	if err := h.pool.QueryRow(h.ctx(), `SELECT status, coalesce(paused_reason, '') FROM campaigns WHERE id = $1`, id).Scan(&status, &reason); err != nil {
		t.Fatal(err)
	}
	if status != "paused" || reason != "iys_unavailable" {
		t.Fatalf("%s %s", status, reason)
	}
	f.SetDown(false)
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: owner}), 200, "")
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("campaign %s", st)
	}
	h.assertExactlyOnce(id, 3)
}

func TestGateChoiceAudited(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.addMarketingTemplate()
	tag := h.seedContacts(1, "+9057")
	id := h.marketingCampaign(owner, tag, false)
	h.expect(h.do(call{method: "POST", path: "/api/v1/iys/gate-choices", token: owner, body: map[string]any{
		"campaign_id": id, "choice": "consented_only", "text_version": "iys-gate-2026-12", "unconsented": 1}}), 204, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/iys/gate-choices", token: owner, body: map[string]any{
		"choice": "maybe", "text_version": "iys-gate-2026-12"}}), 422, "")
	if _, c := h.iysAudits("iys.gate_choice"); c != 1 {
		t.Fatalf("%d audit rows", c)
	}
	var changes string
	if err := h.owner.QueryRow(h.ctx(), `SELECT changes::text FROM audit_logs WHERE action = 'iys.gate_choice'`).Scan(&changes); err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"consented_only", id, "iys-gate-2026-12", `"unconsented": 1`} {
		if !strings.Contains(changes, want) {
			t.Fatalf("audit %s lacks %s", changes, want)
		}
	}
}

// outboxCount counts unpublished outbox rows of a topic whose payload
// contains needle.
func (h *harness) outboxCount(topic, needle string) int {
	h.t.Helper()
	return h.count(`SELECT count(*) FROM outbox_events WHERE topic = $1 AND payload::text LIKE '%' || $2 || '%'`, topic, needle)
}

func (h *harness) optOut(token, contactID string) {
	h.t.Helper()
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/" + contactID + "/consent", token: token,
		body: map[string]any{"status": "opted_out", "category": "marketing", "note": "asked to stop"}}), 200, "")
}

func (h *harness) iysMode(token, mode string) {
	h.t.Helper()
	h.expect(h.do(call{method: "PUT", path: "/api/v1/iys/settings", token: token, body: map[string]any{"provider": "iletimerkezi", "report_mode": mode}}), 200, "")
}

func TestOptOutQueuedWithDueDate(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.iysFake()
	h.iysConfigure(owner)
	h.seedContacts(4, "+9058")
	h.seedContacts(1, "+49152")

	// Approval mode (the default): awaiting approval, due three business days later.
	h.optOut(owner, h.contactID("+905800000001"))
	var state string
	var consentAt, dueAt time.Time
	if err := h.pool.QueryRow(h.ctx(), `SELECT state, consent_at, due_at FROM iys_reports WHERE phone_e164 = '+905800000001'`).Scan(&state, &consentAt, &dueAt); err != nil {
		t.Fatal(err)
	}
	if state != "awaiting_approval" || !dueAt.Equal(iys.BusinessDaysAfter(consentAt, 3)) {
		t.Fatalf("%s due %s (consent %s)", state, dueAt, consentAt)
	}
	if h.outboxCount("task:notify:deliver", "iys.opt_out") != 1 || h.outboxCount("task:iys:report", "") != 0 {
		t.Fatal("approval mode: notification or task")
	}
	r := h.do(call{method: "GET", path: "/api/v1/iys/reports?state=awaiting_approval", token: owner})
	h.expect(r, 200, "")
	if len(r.list()) != 1 {
		t.Fatalf("list: %s", r.raw)
	}

	// Automatic: queued with a send task.
	h.iysMode(owner, "automatic")
	h.optOut(owner, h.contactID("+905800000002"))
	if h.count(`SELECT count(*) FROM iys_reports WHERE phone_e164 = '+905800000002' AND state = 'queued'`) != 1 ||
		h.outboxCount("task:iys:report", "") != 1 {
		t.Fatal("automatic mode")
	}
	// Not Turkish: nothing.
	h.optOut(owner, h.contactID("+4915200000001"))
	// Off: no report, the company is still told.
	h.iysMode(owner, "off")
	h.optOut(owner, h.contactID("+905800000003"))
	if h.count(`SELECT count(*) FROM iys_reports`) != 2 || h.outboxCount("task:notify:deliver", "iys.opt_out") != 3 {
		t.Fatalf("reports %d, notifications %d", h.count(`SELECT count(*) FROM iys_reports`), h.outboxCount("task:notify:deliver", "iys.opt_out"))
	}
}

func TestObserverIdempotent(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.iysFake()
	h.iysConfigure(owner)
	h.seedContacts(1, "+9059")
	id := mustUUID(h.contactID("+905900000001"))
	at := time.Now()
	q := db.New(h.pool)
	for range 2 {
		if err := h.svc.iys.OnOptOut(h.ctx(), nil, q, id, at); err != nil {
			t.Fatal(err)
		}
	}
	if n := h.count(`SELECT count(*) FROM iys_reports`); n != 1 {
		t.Fatalf("%d reports", n)
	}
}

func TestDueSoonEscalates(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.iysFake()
	h.iysConfigure(owner)
	h.ownerExec(`INSERT INTO iys_reports (tenant_id, phone_e164, status, recipient_type, consent_at, source, due_at, state)
		VALUES ($1, '+905300000001', 'RET', 'BIREYSEL', now() - interval '3 days', 'keyword', now() + interval '2 hours', 'awaiting_approval'),
		       ($1, '+905300000002', 'RET', 'BIREYSEL', now(), 'keyword', now() + interval '20 days', 'awaiting_approval')`, h.tenantID)
	for i, want := range []int{1, 0} {
		n, err := h.svc.iys.EscalateDue(h.ctx())
		if err != nil || n != want {
			t.Fatalf("run %d: %d %v", i, n, err)
		}
	}
	if h.outboxCount("task:notify:deliver", "iys.report_due") != 1 {
		t.Fatal("escalation not sent once")
	}
}

func TestReportRetriesThenNotifies(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	f := h.iysFake()
	h.iysConfigure(owner)
	h.iysMode(owner, "automatic")
	h.seedContacts(1, "+9051")
	h.optOut(owner, h.contactID("+905100000001"))
	f.SetDown(true)
	for i := range 3 {
		if _, err := h.svc.iys.SendReports(h.ctx()); err != nil {
			t.Fatalf("run %d: %v", i, err)
		}
		h.ownerExec(`UPDATE iys_reports SET next_try_at = now() - interval '1 second' WHERE next_try_at IS NOT NULL`)
	}
	var state string
	var attempts int
	if err := h.pool.QueryRow(h.ctx(), `SELECT state, attempts FROM iys_reports`).Scan(&state, &attempts); err != nil {
		t.Fatal(err)
	}
	if state != "failed" || attempts != 3 || h.outboxCount("task:notify:deliver", "iys.report_failed") != 1 {
		t.Fatalf("%s after %d", state, attempts)
	}
	// Back up: approving the failed report sends it.
	f.SetDown(false)
	var id string
	if err := h.pool.QueryRow(h.ctx(), `SELECT id::text FROM iys_reports`).Scan(&id); err != nil {
		t.Fatal(err)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/iys/reports/" + id + "/approve", token: owner}), 200, "")
	if n, err := h.svc.iys.SendReports(h.ctx()); err != nil || n != 1 || len(f.Reported()) != 1 {
		t.Fatalf("sent %d %v, fake %d", n, err, len(f.Reported()))
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/iys/reports/" + id + "/cancel", token: owner, body: map[string]any{"reason": "x"}}), 409, "IYS_REPORT_STATE")
	if _, c := h.iysAudits("iys.report_approve"); c != 1 {
		t.Fatal("approval not audited")
	}
}

func TestNetgsmWebhookUpdatesStatusOnly(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.iysFake()
	h.expect(h.do(call{method: "PUT", path: "/api/v1/iys/settings", token: owner, body: map[string]any{
		"provider": "netgsm", "brand_code": "1234", "trade_name": "Acme",
		"credentials": map[string]any{"user_code": iysfake.NetgsmUser, "password": iysfake.NetgsmPass}}}), 200, "")
	r := h.do(call{method: "POST", path: "/api/v1/iys/settings/test", token: owner})
	if r.data()["ok"] != true {
		t.Fatalf("test: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/iys/settings", token: owner})
	hook, _ := r.data()["webhook_url"].(string)
	path := strings.TrimPrefix(hook, "https://hooks.messora.test")
	if !strings.HasPrefix(path, iys.NetgsmWebhookPath) {
		t.Fatalf("webhook url %q", hook)
	}
	h.seedContacts(1, "+9052")
	body := `{"recipient":"+905200000001","type":"MESAJ","status":"RET","recipientType":"BIREYSEL","consentDate":"2026-12-22 10:00:00"}`
	post := func(p string) int {
		res, err := http.Post(h.srv.URL+p, "application/json", strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		return res.StatusCode
	}
	if code := post(path + "x"); code != 404 {
		t.Fatalf("bad token: %d", code)
	}
	if code := post(path); code != 200 {
		t.Fatalf("webhook: %d", code)
	}
	var st, src string
	if err := h.pool.QueryRow(h.ctx(), `SELECT message_status, source FROM iys_statuses WHERE phone_e164 = '+905200000001'`).Scan(&st, &src); err != nil {
		t.Fatal(err)
	}
	var consent string
	if err := h.pool.QueryRow(h.ctx(), `SELECT marketing_consent FROM contacts WHERE phone_e164 = '+905200000001'`).Scan(&consent); err != nil {
		t.Fatal(err)
	}
	if st != "RET" || src != "webhook" || consent != "unknown" {
		t.Fatalf("%s %s %s", st, src, consent)
	}
}

func TestIysEvidenceAndTemplates(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.addMarketingTemplate()
	h.iysFake()
	h.iysConfigure(owner)
	h.seedContacts(2, "+9050")
	h.optOut(owner, h.contactID("+905000000001"))

	now := time.Now().In(time.FixedZone("TRT", 3*3600))
	code, raw, _ := h.raw("GET", "/api/v1/iys/evidence?from="+now.AddDate(0, -1, 0).Format(time.DateOnly)+"&to="+now.Format(time.DateOnly), owner, "", nil)
	if code != 200 {
		t.Fatalf("evidence %d: %s", code, raw)
	}
	lines := strings.Split(strings.TrimSpace(string(raw)), "\n")
	if len(lines) != 2 || !strings.HasPrefix(lines[0], "phone,name,marketing_consent") || !strings.Contains(lines[1], "+905000000001") ||
		!strings.Contains(lines[1], "whatsapp") || !strings.Contains(lines[1], "awaiting_approval") {
		t.Fatalf("csv:\n%s", raw)
	}
	if strings.Contains(string(raw), iysfake.IletiKey) {
		t.Fatal("credentials in the export")
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/iys/evidence?from=2025-01-01&to=2026-02-05", token: owner}), 422, "VALIDATION_ERROR")
	if _, c := h.iysAudits("iys.evidence_export"); c != 1 {
		t.Fatal("export not audited")
	}

	r := h.do(call{method: "GET", path: "/api/v1/iys/templates", token: owner})
	h.expect(r, 200, "")
	if len(r.list()) == 0 || len(r.list()[0].(map[string]any)["findings"].([]any)) == 0 {
		t.Fatalf("templates: %s", r.raw)
	}
	r = h.do(call{method: "POST", path: "/api/v1/campaigns/preflight", token: owner, body: map[string]any{
		"template_name": "spring_sale", "template_language": "en", "audience": map[string]any{"all": true}}})
	h.expect(r, 200, "")
	if f, _ := r.data()["iys"].(map[string]any)["template_findings"].([]any); len(f) == 0 {
		t.Fatalf("preflight findings: %s", r.raw)
	}
}

// The console shows a company's own İYS state, not another company's.
func TestPlatformIysStateIsPerCompany(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.iysFake()
	h.iysConfigure(owner)
	other := h.tenant("iys-other")
	admin := h.platformAdmin("ops@messora.test")
	for id, want := range map[uuid.UUID]bool{h.tenantID: true, other.tenantID: false} {
		r := h.admin(admin, "GET", "/tenants/"+id.String(), nil)
		h.expect(r, 200, "")
		if state, _ := r.data()["iys"].(map[string]any); state["configured"] != want {
			t.Fatalf("%s: configured, want %v: %s", id, want, r.raw)
		}
	}
}
