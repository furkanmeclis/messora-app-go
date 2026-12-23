//go:build integration

package app

import "testing"

// A template of company limits is checked like a company's own limits, has a
// name of its own, and changes no company once it was copied.
func TestLimitTemplates(t *testing.T) {
	h := newHarness(t)
	hb := h.tenant("limits")
	const path = "/limit-templates"
	big := map[string]any{"users": 50, "contacts": 0, "features": map[string]any{"custom_smtp": true}}

	for name, body := range map[string]map[string]any{
		"unknown limit": {"name": "x", "overrides": map[string]any{"seats": 3}},
		"negative":      {"name": "x", "overrides": map[string]any{"users": -1}},
		"empty":         {"name": "x", "overrides": map[string]any{}},
		"no name":       {"name": "  ", "overrides": big},
	} {
		if r := h.adminDo(call{method: "POST", path: path, body: body}); r.status != 422 {
			t.Errorf("%s: %d %s", name, r.status, r.raw)
		}
	}

	r := h.adminDo(call{method: "POST", path: path, body: map[string]any{"name": " Big company ", "overrides": big}})
	h.expect(r, 201, "")
	id := r.data()["id"].(string)
	if r.data()["name"] != "Big company" || r.data()["overrides"].(map[string]any)["users"] != float64(50) {
		t.Fatalf("template: %s", r.raw)
	}
	h.expect(h.adminDo(call{method: "POST", path: path, body: map[string]any{"name": "big COMPANY", "overrides": big}}), 409, "TEMPLATE_EXISTS")

	// A company filled from it keeps its limits when the template changes.
	company := "/tenants/" + hb.tenantID.String() + "/plan"
	h.expect(h.adminDo(call{method: "PUT", path: company, body: map[string]any{"plan_key": "starter", "overrides": r.data()["overrides"]}}), 200, "")
	h.expect(h.adminDo(call{method: "PUT", path: path + "/" + id, body: map[string]any{"name": "Big company", "overrides": map[string]any{"users": 5}}}), 200, "")
	if l := h.adminDo(call{method: "GET", path: path}).list(); len(l) != 1 || l[0].(map[string]any)["overrides"].(map[string]any)["users"] != float64(5) {
		t.Fatalf("list: %v", l)
	}
	h.expect(h.adminDo(call{method: "DELETE", path: path + "/" + id}), 204, "")
	h.expect(h.adminDo(call{method: "DELETE", path: path + "/" + id}), 404, "")
	got := h.adminDo(call{method: "GET", path: company}).data()
	if got["overrides"].(map[string]any)["users"] != float64(50) || got["overview"].(map[string]any)["limits"].(map[string]any)["users"] != float64(50) {
		t.Fatalf("company: %v", got["overrides"])
	}
}
