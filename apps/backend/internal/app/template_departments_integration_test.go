//go:build integration

package app

import (
	"strings"
	"testing"
	"time"
)

type tplEnv struct {
	h                        *harness
	owner, agent, lead, conv string
	sales, support           string
	salesTpl, bothTpl, none  string
}

// newTplEnv: Departments mode with Sales and Support, an agent in Support,
// a Support lead, a Support conversation and three templates (opened to
// Sales, to both, to none).
func newTplEnv(t *testing.T) tplEnv {
	h := newHarness(t)
	owner, _ := h.connect()
	e := tplEnv{h: h, owner: owner}
	e.sales = h.createDepartment(owner, "Satış", "sales")
	e.support = h.createDepartment(owner, "Destek", "support")
	h.enterDepartmentsMode(owner)
	var agentID, leadID string
	e.agent, agentID = h.invite(owner, "agent@example.com", "agent")
	e.lead, leadID = h.invite(owner, "lead@example.com", "agent")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + e.support + "/members", token: owner, body: map[string]any{
		"members": []map[string]any{{"user_id": agentID, "role": "member"}, {"user_id": leadID, "role": "lead"}}}}), 200, "")
	for i, name := range []string{"dept_sales", "dept_both", "dept_none"} {
		var id string
		if err := h.pool.QueryRow(h.ctx(), `INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components)
			SELECT id, $1, $2, 'en', 'UTILITY', 'APPROVED', '[{"type":"BODY","text":"Merhaba"}]' FROM whatsapp_accounts RETURNING id::text`,
			"88"+string(rune('0'+i)), name).Scan(&id); err != nil {
			t.Fatal(err)
		}
		switch i {
		case 0:
			e.salesTpl = id
		case 1:
			e.bothTpl = id
		case 2:
			e.none = id
		}
	}
	h.metaHasTemplates()
	e.set(owner, e.salesTpl, 200, e.sales)
	e.set(owner, e.bothTpl, 200, e.sales, e.support)
	h.inbound(testCustomer, "wamid.tp1", "merhaba", time.Now())
	e.conv = h.conversationOf(testCustomer)
	h.placeIn(e.conv, e.support)
	return e
}

func (e tplEnv) set(token, tpl string, status int, depts ...string) resp {
	if depts == nil {
		depts = []string{}
	}
	r := e.h.do(call{method: "PUT", path: "/api/v1/templates/" + tpl + "/departments", token: token, body: map[string]any{"department_ids": depts}})
	e.h.expect(r, status, "")
	return r
}

func (e tplEnv) names(token string) map[string][]any {
	r := e.h.do(call{method: "GET", path: "/api/v1/templates?conversation_id=" + e.conv, token: token})
	e.h.expect(r, 200, "")
	out := map[string][]any{}
	for _, t := range r.list() {
		m := t.(map[string]any)
		ds, _ := m["departments"].([]any)
		out[m["name"].(string)] = ds
	}
	return out
}

func TestUnassignedTemplateHiddenInDepartment(t *testing.T) {
	e := newTplEnv(t)
	got := e.names(e.agent)
	if _, ok := got["dept_none"]; ok {
		t.Fatalf("an unassigned template is listed: %v", got)
	}
	if _, ok := got["dept_sales"]; ok {
		t.Fatalf("a Sales template is listed in Support: %v", got)
	}
}

func TestAssignedToTwoDepartments(t *testing.T) {
	e := newTplEnv(t)
	got := e.names(e.agent)
	if ds, ok := got["dept_both"]; !ok || len(ds) != 2 {
		t.Fatalf("dept_both: %v", got)
	}
	// A lead changes only their own department: removing Support keeps Sales.
	r := e.set(e.lead, e.bothTpl, 200)
	if len(r.list()) != 1 || r.list()[0].(map[string]any)["code"] != "sales" {
		t.Fatalf("lead update: %s", r.raw)
	}
	// and cannot add a department they do not lead.
	e.set(e.lead, e.none, 403, e.sales)
	e.set(e.agent, e.none, 403, e.support)
}

func TestAdminSeesAllTemplates(t *testing.T) {
	e := newTplEnv(t)
	got := e.names(e.owner)
	for _, n := range []string{"dept_sales", "dept_both", "dept_none"} {
		if _, ok := got[n]; !ok {
			t.Fatalf("owner misses %s: %v", n, got)
		}
	}
}

func TestReplyWithUnassignedTemplateRefused(t *testing.T) {
	e := newTplEnv(t)
	reply := func(token, name string) resp {
		return e.h.do(call{method: "POST", path: "/api/v1/conversations/" + e.conv + "/messages", token: token,
			body: map[string]any{"type": "template", "template": map[string]any{"name": name, "language": "en"}}})
	}
	r := reply(e.agent, "dept_none")
	e.h.expect(r, 422, "VALIDATION_ERROR")
	if !strings.Contains(string(r.raw), `"code":"template_not_in_department"`) {
		t.Fatalf("refusal: %s", r.raw)
	}
	e.h.expect(reply(e.agent, "dept_both"), 202, "")
	e.h.expect(reply(e.owner, "dept_none"), 202, "")
}
