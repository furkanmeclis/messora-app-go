//go:build integration

package app

import (
	"context"
	"testing"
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
