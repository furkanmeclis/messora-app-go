//go:build integration

package app

import (
	"reflect"
	"strings"
	"testing"
)

// TestSetupIndustryAndSuggestions covers the sector guide: the sector of the
// setup wizard is stored on the tenant (and only that tenant), the sector
// guide's queued selection lives in the settings, template drafts are
// tenant-scoped, and presets install with a sector's starting values.
func TestSetupIndustryAndSuggestions(t *testing.T) {
	h := newHarness(t)
	owner := h.setupOwnerAs("owner@alpha.test")

	r := h.do(call{method: "GET", path: "/api/v1/settings", token: owner})
	h.expect(r, 200, "")
	if r.data()["industry"] != nil {
		t.Fatalf("a fresh workspace has no sector: %s", r.raw)
	}
	r = h.do(call{method: "PATCH", path: "/api/v1/settings", token: owner, body: map[string]any{
		"industry":          "health",
		"setup_steps":       []string{"organization", "industry"},
		"setup_suggestions": map[string]any{"templates": []string{"appointment_reminder", "appointment_reminder"}, "automations": []string{"welcome"}},
	}})
	h.expect(r, 200, "")
	if r.data()["industry"] != "health" {
		t.Fatalf("industry not saved: %s", r.raw)
	}
	sug := r.data()["setup"].(map[string]any)["suggestions"].(map[string]any)
	if len(sug["templates"].([]any)) != 1 || sug["automations"].([]any)[0] != "welcome" {
		t.Fatalf("suggestions (deduplicated): %v", sug)
	}
	// Stored on the tenant row, read back after the cache is gone.
	h.svc.settings.Invalidate()
	r = h.do(call{method: "GET", path: "/api/v1/settings", token: owner})
	if r.data()["industry"] != "health" {
		t.Fatalf("industry after reload: %s", r.raw)
	}
	var stored *string
	if err := h.owner.QueryRow(h.ctx(), `SELECT industry FROM tenants WHERE id = '00000000-0000-0000-0000-000000000001'`).Scan(&stored); err != nil || stored == nil || *stored != "health" {
		t.Fatalf("tenants.industry: %v %v", stored, err)
	}
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings", token: owner, body: map[string]any{"industry": "farming"}}), 422, "")
	r = h.do(call{method: "GET", path: "/api/v1/audit-logs?action=settings.update", token: owner})
	if !strings.Contains(string(r.raw), `"industry"`) {
		t.Fatalf("the sector change is audited: %s", r.raw)
	}

	// Template drafts.
	draft := h.created(owner, "/api/v1/template-drafts", map[string]any{"name": "appointment_reminder", "language": "tr",
		"category": "UTILITY", "source": "sector:health",
		"components": []any{map[string]any{"type": "BODY", "text": "Merhaba {{1}}, randevunuz {{2}}."}}})
	r = h.do(call{method: "GET", path: "/api/v1/template-drafts/" + draft, token: owner})
	h.expect(r, 200, "")
	if r.data()["source"] != "sector:health" || r.data()["category"] != "UTILITY" {
		t.Fatalf("draft: %s", r.raw)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/template-drafts", token: owner, body: map[string]any{"name": "Bad Name",
		"language": "tr", "category": "UTILITY", "components": []any{map[string]any{"type": "BODY", "text": "x"}}}}), 422, "")

	// A change keeps what it leaves out and is audited.
	patch := func(token string, hh *harness, body map[string]any) resp {
		return hh.do(call{method: "PATCH", path: "/api/v1/template-drafts/" + draft, token: token, body: body})
	}
	r = patch(owner, h, map[string]any{"category": "MARKETING"})
	h.expect(r, 200, "")
	if r.data()["category"] != "MARKETING" || r.data()["name"] != "appointment_reminder" || r.data()["source"] != "sector:health" ||
		!strings.Contains(string(r.raw), "randevunuz") {
		t.Fatalf("changed draft: %s", r.raw)
	}
	h.expect(patch(owner, h, map[string]any{}), 422, "")
	h.expect(patch(owner, h, map[string]any{"name": "Bad Name"}), 422, "")
	h.expect(patch(owner, h, map[string]any{"source": "x"}), 422, "")
	// Nothing in a draft can be emptied: null and an empty list are refused,
	// not read as "left out".
	for _, body := range []map[string]any{{"name": nil}, {"language": nil}, {"category": nil}, {"components": nil}, {"components": []any{}}} {
		h.expect(patch(owner, h, body), 422, "VALIDATION_ERROR")
	}
	if r = h.do(call{method: "GET", path: "/api/v1/template-drafts/" + draft, token: owner}); !strings.Contains(string(r.raw), "randevunuz") ||
		r.data()["category"] != "MARKETING" || r.data()["name"] != "appointment_reminder" || r.data()["language"] != "tr" {
		t.Fatalf("a refused change was saved: %s", r.raw)
	}
	// The audit entry names what changed, not what was sent again unchanged.
	fields := func() []any {
		t.Helper()
		r := h.do(call{method: "GET", path: "/api/v1/audit-logs?action=template_draft.update", token: owner})
		c, _ := r.list()[0].(map[string]any)["changes"].(map[string]any)
		f, ok := c["fields"].([]any)
		if !ok {
			t.Fatalf("the entry does not say what changed: %s", r.raw)
		}
		return f
	}
	if f := fields(); !reflect.DeepEqual(f, []any{"category"}) {
		t.Fatalf("changed fields: %v", f)
	}
	h.expect(patch(owner, h, map[string]any{"name": "appointment_reminder", "language": "en", "category": "MARKETING",
		"components": []any{map[string]any{"text": "Hello {{1}}.", "type": "BODY"}}}), 200, "")
	if f := fields(); !reflect.DeepEqual(f, []any{"language", "components"}) {
		t.Fatalf("changed fields: %v", f)
	}
	h.expect(patch(owner, h, map[string]any{"components": []any{map[string]any{"text": "Hello {{1}}.", "type": "BODY"}}}), 200, "")
	if f := fields(); len(f) != 0 {
		t.Fatalf("the same components again: %v", f)
	}
	if r = h.do(call{method: "GET", path: "/api/v1/audit-logs?action=template_draft.update", token: owner}); len(r.list()) != 3 {
		t.Fatalf("each change is audited once: %s", r.raw)
	}

	// Presets with a sector's starting values.
	r = h.do(call{method: "POST", path: "/api/v1/automations/presets/welcome/install?lang=tr", token: owner, body: map[string]any{
		"name": "Hasta karşılama", "values": []any{
			map[string]any{"step_id": "welcome_reply", "field": "text", "value": "Kliniğimize hoş geldiniz {{first_name}}!"},
			map[string]any{"step_id": "welcome_tag", "field": "tag", "value": "yeni-hasta"},
		}}})
	h.expect(r, 201, "")
	if r.data()["name"] != "Hasta karşılama" || r.data()["active"] != false || !strings.Contains(string(r.raw), "yeni-hasta") ||
		!strings.Contains(string(r.raw), "Kliniğimize") {
		t.Fatalf("installed with values: %s", r.raw)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/automations/presets/welcome/install", token: owner, body: map[string]any{
		"values": []any{map[string]any{"step_id": "welcome_tag", "field": "text", "value": "x"}}}}), 422, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/automations/presets/welcome/install", token: owner, body: map[string]any{
		"values": []any{map[string]any{"step_id": "nope", "field": "text", "value": "x"}}}}), 422, "")
	// Without a body the preset installs as before.
	h.expect(h.do(call{method: "POST", path: "/api/v1/automations/presets/welcome/install", token: owner}), 201, "")

	// Another company sees neither the sector nor the drafts.
	hb := h.tenant("beta")
	ownerB := hb.setupOwnerAs("owner@beta.test")
	r = hb.do(call{method: "GET", path: "/api/v1/settings", token: ownerB})
	if r.data()["industry"] != nil {
		t.Fatalf("B inherits A's sector: %s", r.raw)
	}
	r = hb.do(call{method: "GET", path: "/api/v1/template-drafts", token: ownerB})
	hb.expect(r, 200, "")
	if len(r.list()) != 0 || strings.Contains(string(r.raw), draft) {
		t.Fatalf("B sees A's drafts: %s", r.raw)
	}
	hb.expect(hb.do(call{method: "GET", path: "/api/v1/template-drafts/" + draft, token: ownerB}), 404, "")
	hb.expect(hb.do(call{method: "DELETE", path: "/api/v1/template-drafts/" + draft, token: ownerB}), 404, "")
	hb.expect(patch(ownerB, hb, map[string]any{"category": "UTILITY"}), 404, "")
	hb.expect(hb.do(call{method: "PATCH", path: "/api/v1/settings", token: ownerB, body: map[string]any{"industry": "retail"}}), 200, "")
	r = h.do(call{method: "GET", path: "/api/v1/settings", token: owner})
	if r.data()["industry"] != "health" {
		t.Fatalf("B's sector changed A's: %s", r.raw)
	}

	// A deletes its own draft.
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/template-drafts/" + draft, token: owner}), 204, "")
	r = h.do(call{method: "GET", path: "/api/v1/template-drafts", token: owner})
	if len(r.list()) != 0 {
		t.Fatalf("draft not deleted: %s", r.raw)
	}
}
