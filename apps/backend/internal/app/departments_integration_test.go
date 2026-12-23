//go:build integration

package app

import (
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// departmentErr checks a 403 EXTENSION_NOT_ACTIVE naming extension key in
// state st.
func departmentErr(t *testing.T, r resp, key, st string) {
	t.Helper()
	for _, part := range []string{`"code":"` + key + `"`, `"code":"` + st + `"`} {
		if r.status != 403 || r.errCode() != entitlements.CodeExtensionNotActive || !strings.Contains(string(r.raw), part) {
			t.Fatalf("want 403 EXTENSION_NOT_ACTIVE %s %s, got %d %s", key, st, r.status, r.raw)
		}
	}
}

// createDepartment creates a department as token and returns its id.
func (h *harness) createDepartment(token, name, code string) string {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/departments", token: token, body: map[string]any{"name": name, "code": code}})
	h.expect(r, 201, "")
	return r.data()["id"].(string)
}

// permissionsOf are the session's permissions (GET /me).
func (h *harness) permissionsOf(token string) []string {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/me", token: token})
	h.expect(r, 200, "")
	var out []string
	for _, p := range r.data()["permissions"].([]any) {
		out = append(out, p.(string))
	}
	return out
}

// The departments endpoints answer only while the extension is active.
func TestDepartmentsRequireExtension(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.uninstall("departments")
	departmentErr(t, h.do(call{method: "GET", path: "/api/v1/departments", token: owner}), "departments", "not_installed")
	departmentErr(t, h.do(call{method: "POST", path: "/api/v1/departments", token: owner,
		body: map[string]any{"name": "Sales", "code": "sales"}}), "departments", "not_installed")
	h.reinstall()
	r := h.do(call{method: "GET", path: "/api/v1/departments", token: owner})
	h.expect(r, 200, "")
	if n := len(r.list()); n != 0 {
		t.Fatalf("departments: %s", r.raw)
	}
	// The first department becomes the default; codes are unique.
	sales := h.createDepartment(owner, "Satış", "sales")
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments", token: owner,
		body: map[string]any{"name": "Other", "code": "sales"}}), 409, "DEPARTMENT_CODE_TAKEN")
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments", token: owner,
		body: map[string]any{"name": "Bad", "code": "Sales"}}), 422, "")
	support := h.createDepartment(owner, "Destek", "support")
	r = h.do(call{method: "GET", path: "/api/v1/departments", token: owner})
	h.expect(r, 200, "")
	list := r.list()
	if len(list) != 2 || list[0].(map[string]any)["id"] != sales || list[0].(map[string]any)["is_default"] != true ||
		list[1].(map[string]any)["is_default"] != false {
		t.Fatalf("list: %s", r.raw)
	}
	// The default moves; the default cannot be archived.
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments/" + support + "/default", token: owner}), 200, "")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/departments/" + support, token: owner,
		body: map[string]any{"status": "archived"}}), 409, "DEPARTMENT_IS_DEFAULT")
	r = h.do(call{method: "PATCH", path: "/api/v1/departments/" + sales, token: owner, body: map[string]any{"status": "archived"}})
	h.expect(r, 200, "")
	if r.data()["status"] != "archived" {
		t.Fatalf("archive: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/departments", token: owner})
	if n := len(r.list()); n != 1 {
		t.Fatalf("archived listed: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/departments?include_archived=true", token: owner})
	if n := len(r.list()); n != 2 {
		t.Fatalf("archived not listed: %s", r.raw)
	}
	// The audit log and the webhooks outbox record the changes.
	if n := h.count(`SELECT count(*) FROM audit_logs WHERE action LIKE 'department.%'`); n < 4 {
		t.Fatalf("audit entries: %d", n)
	}
}

// A lead of a department gets templates.create while Departments mode
// runs, and edits only the department's day-to-day fields.
func TestLeadGetsTemplateCreate(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, agentID := h.invite(owner, "lead@example.com", "agent")
	member, _ := h.invite(owner, "member@example.com", "agent")
	sales := h.createDepartment(owner, "Satış", "sales")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": agentID, "role": "lead"}}}}), 200, "")
	if slices.Contains(h.permissionsOf(agent), "templates.create") {
		t.Fatal("lead creates templates before the setup is finished")
	}
	r := h.do(call{method: "PATCH", path: "/api/v1/departments/settings", token: owner, body: map[string]any{"setup_completed": true}})
	h.expect(r, 200, "")
	if r.data()["mode"] != true || r.data()["default_department_id"] != sales {
		t.Fatalf("settings: %s", r.raw)
	}
	if !slices.Contains(h.permissionsOf(agent), "templates.create") {
		t.Fatal("lead lacks templates.create in Departments mode")
	}
	if slices.Contains(h.permissionsOf(member), "templates.create") {
		t.Fatal("an agent outside the departments got templates.create")
	}

	// The lead renames the department; archiving, the code and the
	// default stay with owners and admins; a member changes nothing.
	r = h.do(call{method: "PATCH", path: "/api/v1/departments/" + sales, token: agent, body: map[string]any{"name": "Sales TR", "member_cap": 5}})
	h.expect(r, 200, "")
	if r.data()["name"] != "Sales TR" || r.data()["member_cap"] != float64(5) || r.data()["my_role"] != "lead" {
		t.Fatalf("lead update: %s", r.raw)
	}
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/departments/" + sales, token: agent, body: map[string]any{"status": "archived"}}),
		403, "DEPARTMENT_LEAD_NOT_ALLOWED")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/departments/" + sales, token: agent, body: map[string]any{"code": "x1"}}),
		403, "DEPARTMENT_LEAD_NOT_ALLOWED")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/departments/" + sales, token: member, body: map[string]any{"name": "x"}}),
		403, "FORBIDDEN")
	// The lead cannot remove the last lead.
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: agent,
		body: map[string]any{"members": []map[string]any{{"user_id": agentID, "role": "member"}}}}), 409, "DEPARTMENT_LAST_LEAD")

	// Uninstalling the extension takes the right away; nothing is deleted.
	h.uninstall("departments")
	if slices.Contains(h.permissionsOf(agent), "templates.create") {
		t.Fatal("lead keeps templates.create after uninstall")
	}
	if n := h.count(`SELECT count(*) FROM department_members`); n != 1 {
		t.Fatalf("members after uninstall: %d", n)
	}
}

// API keys reach the departments endpoints with their scopes and need the
// public API.
func TestDepartmentEndpointsWithAPIKey(t *testing.T) {
	h := newHarness(t)
	h.setPlan(h.tenantID, "growth", "")
	h.planRule("growth", "public-api", entitlements.OfferIncluded)
	owner, _ := h.setupOwner()
	read := h.apiKey(owner, "departments.read")
	manage := h.apiKey(owner, "departments.manage")
	h.expect(h.do(call{method: "GET", path: "/api/v1/departments", token: read}), 200, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/departments", token: read, body: map[string]any{"name": "Sales", "code": "sales"}}), 403, "")
	r := h.do(call{method: "POST", path: "/api/v1/departments", token: manage, body: map[string]any{"name": "Sales", "code": "sales"}})
	h.expect(r, 201, "")
	if r.data()["is_default"] != true {
		t.Fatalf("created: %s", r.raw)
	}
	h.uninstall("public-api")
	extensionErr(t, h.do(call{method: "GET", path: "/api/v1/departments", token: read}), "public_api", "public-api", "not_installed")
}

// A message takes the department its conversation is in when it is
// written (D25); earlier messages keep theirs.
func TestMessagesTakeTheConversationsDepartment(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	sales := h.createDepartment(owner, "Satış", "sales")
	now := time.Now()
	h.inbound("905321110001", "wamid.dept1", "Merhaba", now.Add(-time.Minute))
	h.ownerExec(`UPDATE conversations SET department_id = $1, routing_state = 'placed', routing_reason = 'manual'`, sales)
	h.inbound("905321110001", "wamid.dept2", "Fiyat?", now)
	if n := h.count(`SELECT count(*) FROM messages WHERE wamid = 'wamid.dept1' AND department_id IS NULL`); n != 1 {
		t.Fatalf("first message: %d", n)
	}
	if n := h.count(`SELECT count(*) FROM messages WHERE wamid = 'wamid.dept2' AND department_id = $1`, sales); n != 1 {
		t.Fatalf("second message: %d", n)
	}
}
