//go:build integration

package app

import (
	"context"
	"strings"
	"testing"
	"time"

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
	h.expect(h.send(api, tpl("+905320000001", "spring_sale")), 409, "IYS_EXTENSION_REQUIRED")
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
	h.expect(h.partnerSend(key, "iys-send-000001", invoice(map[string]any{"external_id": "acc-iys"}, "+905320000002")), 409, "IYS_EXTENSION_REQUIRED")

	// Automations: the step is skipped with the code.
	h.automation(owner, map[string]any{"name": "Sale", "active": true, "trigger_type": "message_received",
		"steps": []any{map[string]any{"type": "send_template", "template": map[string]any{"name": "spring_sale", "language": "en"}}}})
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
