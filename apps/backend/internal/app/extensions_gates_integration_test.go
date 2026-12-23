//go:build integration

package app

import (
	"context"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/builtin"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// Task 1.5: the gates, the AI reply loop, the webhook fan-out, the plan
// catalogue and partner approvals read extension activity.

// planRule sets plan's matrix cell for key and drops every cached plan.
func (h *harness) planRule(plan, key, state string) {
	h.t.Helper()
	h.ownerExec(`INSERT INTO extension_plan_rules (plan_key, extension_key, state) VALUES ($1, $2, $3)
		ON CONFLICT (plan_key, extension_key) DO UPDATE SET state = EXCLUDED.state`, plan, key, state)
	h.svc.planDB.InvalidateAll()
}

// uninstall deletes the harness tenant's installations of keys behind the
// API's back (a workspace that never installed them).
func (h *harness) uninstall(keys ...string) {
	h.t.Helper()
	h.ownerExec(`DELETE FROM extension_installations WHERE tenant_id = $1 AND extension_key = ANY($2)`, h.tenantID, keys)
	h.svc.planDB.Invalidate(h.tenantID)
}

// reinstall gives the harness tenant its built-ins back.
func (h *harness) reinstall() {
	h.t.Helper()
	installBuiltins(h.t, h.owner, h.tenantID)
	h.svc.planDB.Invalidate(h.tenantID)
}

// Every gate of a moved feature answers 403 EXTENSION_NOT_ACTIVE with the
// state not_installed once the company has not installed it (Task 1.3
// M-5): API keys (public-api), a webhooks operation and the assistant.
func TestGatesWithoutInstallation(t *testing.T) {
	h := newHarness(t)
	h.setPlan(h.tenantID, "growth", "")
	for _, k := range []string{"public-api", "webhooks", "mcp", "ai-assistant"} {
		h.planRule("growth", k, entitlements.OfferIncluded)
	}
	owner, _ := h.setupOwner()
	key := h.apiKey(owner, "contacts.read")
	h.expect(h.do(call{method: "GET", path: "/api/v1/contacts", token: key}), 200, "")
	hook := map[string]any{"url": "https://crm.example.com/hooks/messora", "event_types": []string{"contact.created"}}

	h.uninstall("public-api")
	extensionErr(t, h.do(call{method: "GET", path: "/api/v1/contacts", token: key}), "public_api", "public-api", "not_installed")
	// Sessions do not need the public API.
	h.expect(h.do(call{method: "GET", path: "/api/v1/contacts", token: owner}), 200, "")

	h.uninstall("webhooks")
	extensionErr(t, h.do(call{method: "POST", path: "/api/v1/webhook-endpoints", token: owner, body: hook}), "webhooks", "webhooks", "not_installed")

	h.uninstall("ai-assistant")
	_, _, rr := h.assistantRun(owner, "/assistant/threads/"+uuid.NewString()+"/messages", map[string]any{"text": "Merhaba"})
	extensionErr(t, rr, "ai_assistant", "ai-assistant", "not_installed")
	// The assistant requires mcp: with mcp gone the assistant's state is
	// requires_inactive.
	h.reinstall()
	h.uninstall("mcp")
	r := h.do(call{method: "GET", path: "/api/v1/assistant/info", token: owner})
	h.expect(r, 200, "")
	if r.data()["in_plan"] != false {
		t.Fatalf("assistant without mcp: %s", r.raw)
	}

	// /me tells the panel each extension's state (its locks point to the
	// Market).
	me := h.do(call{method: "GET", path: "/api/v1/me", token: owner})
	h.expect(me, 200, "")
	ext, _ := me.data()["tenant"].(map[string]any)["plan"].(map[string]any)["extensions"].(map[string]any)
	if ext["mcp"] != "not_installed" || ext["ai-assistant"] != "requires_inactive" || ext["public-api"] != "active" {
		t.Fatalf("/me extensions: %v", ext)
	}
	// Built-ins that never were a plan feature are there too: the menus of
	// their pages depend on it.
	for _, k := range builtin.Keys() {
		if _, ok := ext[k]; !ok {
			t.Errorf("/me extensions: %s missing", k)
		}
	}
	if ext["departments"] != "active" || ext["departments-tickets"] != "active" {
		t.Fatalf("/me extensions: %v", ext)
	}

	// A feature that did not move keeps FEATURE_NOT_IN_PLAN.
	h.setPlan(h.tenantID, "growth", `{"features": {"custom_smtp": false}}`)
	h.reinstall()
	h.expect(h.do(call{method: "GET", path: "/api/v1/contacts", token: key}), 200, "")
	featureErr(t, h.do(call{method: "PUT", path: "/api/v1/settings/smtp", token: owner, body: map[string]any{}}), "custom_smtp")
}

// With the ai-agents extension inactive an AI-owned conversation goes to
// a person with the reason extension_inactive (the privacy texts promise
// it), no model is asked, not even for the summary; the AI test call
// answers EXTENSION_NOT_ACTIVE.
func TestAIInactiveHandsOff(t *testing.T) {
	h := newHarness(t)
	// The fake provider is the company's own key (byo_ai_keys).
	h.setPlan(h.tenantID, "growth", `{"features": {"byo_ai_keys": true}}`)
	h.planRule("growth", "ai-agents", entitlements.OfferIncluded)
	env := h.setupAI(nil)
	h.say("wamid.x1", "Merhaba")
	id := h.conversationOf(testCustomer)
	if n := len(env.script.turns()); n != 1 {
		t.Fatalf("first turn: %d", n)
	}
	// The monthly budget is used up too: the inactive extension decides
	// first, so no budget notice goes out and no "thinking" shows.
	today := time.Now().UTC().Format(time.DateOnly)
	h.expect(h.adminDo(call{method: "POST", path: "/ai-prices", body: map[string]any{"provider_kind": "fake",
		"model_pattern": "fake-*", "input": "1", "output": "2", "effective_from": today}}), 201, "")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/ai/settings", token: env.owner, body: map[string]any{
		"enabled": true, "default_provider_id": env.providerID, "default_model": "fake-small", "monthly_budget": "0.000001",
		"disclosure":          map[string]any{"tr": "Yapay zekâ asistanı yanıtlıyor.", "en": "An AI assistant is answering."},
		"data_sharing_notice": map[string]any{"tr": "", "en": ""}}}), 200, "")
	h.say("wamid.x1b", "Bir sorum var") // spends over the budget
	h.uninstall("ai-agents")
	before := len(env.script.requests)
	events := len(h.rtEvents())
	h.say("wamid.x2", "Orada mısınız?")
	for _, e := range h.rtEvents()[events:] {
		if e.body["type"] == "ai.status" && e.body["status"] == "thinking" {
			t.Fatalf("thinking shown: %v", e.body)
		}
	}
	if n := h.count("SELECT count(*) FROM audit_logs WHERE action = 'ai.budget_exceeded'"); n != 0 {
		t.Fatalf("budget notices = %d", n)
	}
	c := h.conversation(env.owner, id)
	if c["owner_type"] != "human" || c["pending_handoff_id"] == nil {
		t.Fatalf("conversation: %v", c)
	}
	x := h.handoffs(env.owner, id)[0]
	if x["reason"] != "extension_inactive" || x["reason_detail"] != "not_installed" || x["summary_source"] != "fallback" ||
		!strings.Contains(fmt.Sprint(x["summary"]), "Orada mısınız?") {
		t.Fatalf("handoff: %v", x)
	}
	if len(env.script.requests) != before {
		t.Fatalf("the model was asked %d times", len(env.script.requests)-before)
	}
	extensionErr(t, h.do(call{method: "POST", path: "/api/v1/ai/profiles/" + env.profileID + "/test", token: env.owner,
		body: map[string]any{"messages": []map[string]any{{"role": "user", "text": "Merhaba"}}}}), "ai_agents", "ai-agents", "not_installed")
	// A plan matrix that no longer includes it: not_entitled.
	h.reinstall()
	h.planRule("growth", "ai-agents", entitlements.OfferPurchasable)
	extensionErr(t, h.do(call{method: "POST", path: "/api/v1/ai/profiles/" + env.profileID + "/test", token: env.owner,
		body: map[string]any{"messages": []map[string]any{{"role": "user", "text": "Merhaba"}}}}), "ai_agents", "ai-agents", "not_entitled")
}

// While the webhooks extension is inactive no delivery is queued; the
// endpoints and their history stay, and installing it again resumes
// deliveries for new events.
func TestWebhooksInactiveQueuesNothing(t *testing.T) {
	h := newHarness(t)
	h.setPlan(h.tenantID, "growth", "")
	h.planRule("growth", "webhooks", entitlements.OfferIncluded)
	owner, _ := h.setupOwner()
	h.allowLocalReceivers()
	rc := newHookReceiver(t)
	h.createEndpoint(owner, rc, "contact.created")

	h.uninstall("webhooks")
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts", token: owner, body: map[string]any{"phone": "+905550001201"}}), 201, "")
	var eventID uuid.UUID
	if err := h.pool.QueryRow(h.ctx(), "SELECT id FROM outgoing_webhook_events WHERE type = 'contact.created'").Scan(&eventID); err != nil {
		t.Fatal(err)
	}
	if n, err := h.svc.webhooks.FanOut(h.ctx(), eventID); err != nil || n != 0 {
		t.Fatalf("fan-out: %d %v", n, err)
	}
	h.pumpWebhooks()
	if n := h.count("SELECT count(*) FROM webhook_deliveries"); n != 0 || len(rc.requests()) != 0 {
		t.Fatalf("deliveries %d, requests %d", n, len(rc.requests()))
	}
	if n := h.count("SELECT count(*) FROM webhook_endpoints"); n != 1 {
		t.Fatalf("endpoints: %d", n)
	}

	h.reinstall()
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts", token: owner, body: map[string]any{"phone": "+905550001202"}}), 201, "")
	h.pumpWebhooks()
	if n := h.count("SELECT count(*) FROM webhook_deliveries"); n != 1 || len(rc.requests()) != 1 {
		t.Fatalf("after reinstall: deliveries %d, requests %d", n, len(rc.requests()))
	}
}

// The public catalogue, the workspace's comparison and the platform plan
// list show the moved features from the matrix (the migration seeded it
// from the features, so nothing changes until an admin edits a cell);
// saving a plan's moved switches changes nothing, and a new plan gets
// matrix rows (preflight F-05, F-10).
func TestPublicPlansKeepMovedFeatures(t *testing.T) {
	h := newHarness(t)
	feature := func(r resp, plan, f string) any {
		t.Helper()
		for _, p := range r.list() {
			if m := p.(map[string]any); m["key"] == plan {
				return m["features"].(map[string]any)[f]
			}
		}
		t.Fatalf("no plan %s: %s", plan, r.raw)
		return nil
	}
	var frozen bool
	if err := h.owner.QueryRow(context.Background(), `SELECT (features->>'webhooks')::boolean FROM plans WHERE key = 'growth'`).Scan(&frozen); err != nil {
		t.Fatal(err)
	}
	if got := feature(h.do(call{method: "GET", path: "/api/v1/plans"}), "growth", "webhooks"); got != frozen {
		t.Fatalf("seeded matrix: %v, features %v", got, frozen)
	}
	h.planRule("growth", "webhooks", entitlements.OfferPurchasable)
	h.planRule("growth", "public-api", entitlements.OfferIncluded)
	pub := h.do(call{method: "GET", path: "/api/v1/plans"})
	if feature(pub, "growth", "webhooks") != false || feature(pub, "growth", "public_api") != true {
		t.Fatalf("public: %s", pub.raw)
	}
	// The same cells in the plan's extensions list (no prices).
	for _, p := range pub.list() {
		m := p.(map[string]any)
		if m["key"] != "growth" {
			continue
		}
		cells := map[string]any{}
		for _, e := range m["extensions"].([]any) {
			cells[e.(map[string]any)["key"].(string)] = e.(map[string]any)["state"]
		}
		if cells["webhooks"] != "purchasable" || cells["public-api"] != "included" {
			t.Fatalf("public extensions: %v", cells)
		}
		// Add-ons only: the content packs (the ready automations) are
		// not in the website's "included extensions" table.
		var packs []string
		rows, err := h.owner.Query(context.Background(), `SELECT DISTINCT key FROM extension_versions WHERE kind = 'content' AND state = 'live'`)
		if err != nil {
			t.Fatal(err)
		}
		for rows.Next() {
			var k string
			if err := rows.Scan(&k); err != nil {
				t.Fatal(err)
			}
			packs = append(packs, k)
		}
		rows.Close()
		if len(packs) == 0 {
			t.Fatal("no live content pack to leave out")
		}
		for _, k := range packs {
			if _, ok := cells[k]; ok {
				t.Fatalf("content pack %s in the public extensions: %v", k, cells)
			}
		}
	}
	plat := h.adminDo(call{method: "GET", path: "/plans"})
	h.expect(plat, 200, "")
	if feature(plat, "growth", "webhooks") != false || feature(plat, "growth", "public_api") != true {
		t.Fatalf("platform: %s", plat.raw)
	}
	// The editor's moved switches are ignored.
	r := h.adminDo(call{method: "PATCH", path: "/plans/growth", body: map[string]any{"features": map[string]any{"webhooks": true, "custom_smtp": true}}})
	h.expect(r, 200, "")
	if f := r.data()["features"].(map[string]any); f["webhooks"] != false || f["custom_smtp"] != true {
		t.Fatalf("patch: %s", r.raw)
	}
	// A new plan seeds its matrix rows from the moved features it names.
	r = h.adminDo(call{method: "POST", path: "/plans", body: map[string]any{"key": "seeded", "name_tr": "Seeded", "name_en": "Seeded",
		"limits": map[string]any{}, "features": map[string]any{"public_api": true}}})
	h.expect(r, 201, "")
	if n := h.ownerCount(`SELECT count(*) FROM extension_plan_rules WHERE plan_key = 'seeded'`); n != len(entitlements.MatrixKeys()) {
		t.Fatalf("rows: %d", n)
	}
	if n := h.ownerCount(`SELECT count(*) FROM extension_plan_rules WHERE plan_key = 'seeded' AND state = 'included'`); n != 1 {
		t.Fatalf("included rows: %d", n)
	}
	if f := r.data()["features"].(map[string]any); f["public_api"] != true || f["webhooks"] != false {
		t.Fatalf("created: %s", r.raw)
	}
}

// Approving a provider checks the matrix for public-api, not the frozen
// features, and installs public-api in the workspace it opens, recorded
// in the platform audit log (preflight F-11).
func TestPartnerApprovalInstallsPublicAPI(t *testing.T) {
	h := newHarness(t)
	h.platformSession()
	h.providerPlan("provider", true)
	h.planRule("provider", "public-api", entitlements.OfferPurchasable)
	h.expect(h.apply(providerApplication("ayse@easytrade.com.tr", "EasyTrade")), 202, "")
	r := h.adminDo(call{method: "GET", path: "/partner-applications?status=pending"})
	id := r.data()["applications"].([]any)[0].(map[string]any)["id"].(string)
	approve := func() resp {
		return h.adminDo(call{method: "POST", path: "/partner-applications/" + id + "/approve",
			body: map[string]any{"plan_key": "provider", "workspace": map[string]any{"mode": "new"}}})
	}
	h.expect(approve(), 422, "VALIDATION_ERROR")
	h.planRule("provider", "public-api", entitlements.OfferIncluded)
	r = approve()
	h.expect(r, 200, "")
	ws := uuid.MustParse(r.data()["application"].(map[string]any)["workspace"].(map[string]any)["id"].(string))
	if n := h.ownerCount(`SELECT count(*) FROM extension_installations WHERE tenant_id = $1 AND extension_key = 'public-api'`, ws); n != 1 {
		t.Fatalf("installations: %d", n)
	}
	h.svc.planDB.Invalidate(ws)
	pl, err := h.svc.plans.Limits(context.Background(), ws)
	if err != nil || !pl.Has(entitlements.PublicAPI) {
		t.Fatalf("public api: %v %v", pl.Extensions, err)
	}
	if n := h.platformCount(`SELECT count(*) FROM platform_audit_logs WHERE action = 'extension.install' AND tenant_id = $1`, ws); n != 1 {
		t.Fatalf("audit: %d", n)
	}
}

// A provider plan whose matrix rows were written straight into the table
// (a seed, or SQL until the matrix has an editor) while the plans were
// cached: the approval reads the matrix fresh, and so must the install
// it does (the e2e partners.spec approval failed with a 30-second-old
// matrix).
func TestPartnerApprovalReadsAFreshMatrix(t *testing.T) {
	h := newHarness(t)
	h.platformSession()
	// Warm the shared matrix cache before the seed writes the rows.
	if _, err := h.svc.plans.Limits(context.Background(), h.tenantID); err != nil {
		t.Fatal(err)
	}
	h.ownerExec(`INSERT INTO plans (key, name_tr, name_en, limits, features, price_monthly_cents, public)
		VALUES ('seeded', 'seeded', 'seeded', '{}', '{"partner": true, "public_api": true}', 6900, false)`)
	h.ownerExec(`INSERT INTO extension_plan_rules (plan_key, extension_key, state) VALUES ('seeded', 'public-api', 'included')`)
	h.expect(h.apply(providerApplication("ayse@seeded.com.tr", "Seeded")), 202, "")
	r := h.adminDo(call{method: "GET", path: "/partner-applications?status=pending"})
	id := r.data()["applications"].([]any)[0].(map[string]any)["id"].(string)
	r = h.adminDo(call{method: "POST", path: "/partner-applications/" + id + "/approve",
		body: map[string]any{"plan_key": "seeded", "workspace": map[string]any{"mode": "new"}}})
	h.expect(r, 200, "")
	ws := uuid.MustParse(r.data()["application"].(map[string]any)["workspace"].(map[string]any)["id"].(string))
	if n := h.ownerCount(`SELECT count(*) FROM extension_installations WHERE tenant_id = $1 AND extension_key = 'public-api'`, ws); n != 1 {
		t.Fatalf("installations: %d", n)
	}
}
