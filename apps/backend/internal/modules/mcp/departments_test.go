package mcp

import (
	"slices"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

func TestDepartmentPackTools(t *testing.T) {
	c := catalogue(t)
	var got []string
	for _, tool := range c.Tools() {
		if tool.Category == "departments" {
			got = append(got, tool.Name)
		}
	}
	slices.Sort(got)
	want := []string{"create_department", "get_conversation_sla", "get_department", "get_department_routing", "get_department_settings",
		"get_my_status", "get_presence_report", "get_sla_report", "list_conversation_transfers", "list_department_member_candidates",
		"list_department_presence", "list_departments", "list_sla_policies", "set_department_members", "set_my_status", "set_sla_policies",
		"set_template_departments", "take_conversation",
		"transfer_conversation", "update_department"}
	if !slices.Equal(got, want) {
		t.Fatalf("departments pack:\n got %v\nwant %v", got, want)
	}
	if tool, _ := c.Tool("update_department"); tool != nil {
		raw := string(tool.Schema())
		for _, field := range []string{"ai_profile_id", "status", "code", "clear_ai_profile"} {
			if containsKey(raw, field) {
				t.Errorf("update_department exposes %s", field)
			}
		}
	}
}

func TestSensitiveDepartmentOpsNeverTools(t *testing.T) {
	c := catalogue(t)
	never := []string{"updateDepartmentClassifier", "rotateDepartmentClassifierSecret", "testDepartmentClassifier", "updateDepartmentRouting",
		"completeDepartmentSetup", "archiveDepartment", "deleteDepartment", "decideApprovalRequest", "updateDepartmentSettings",
		"setDefaultDepartment", "getDepartmentClassifier", "listDepartmentClassifierCalls"}
	for _, tool := range c.Tools() {
		if slices.Contains(never, tool.Op) {
			t.Errorf("%s is a tool (%s)", tool.Op, tool.Name)
		}
	}
}

func TestPackNeedsExtension(t *testing.T) {
	c := catalogue(t)
	tool, ok := c.Tool("list_departments")
	if !ok {
		t.Fatal("no list_departments")
	}
	owner := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"departments.manage", "departments.read"}}
	plan := entitlements.Plan{Features: map[entitlements.Feature]bool{entitlements.MCPServer: true},
		Extensions: map[string]entitlements.ExtState{"mcp": entitlements.ExtActive, "departments": entitlements.ExtActive,
			"mcp-departments": entitlements.ExtNotInstalled}}
	if tool.Usable(owner, &plan) {
		t.Fatal("usable without the mcp-departments extension")
	}
	plan.Extensions["mcp-departments"] = entitlements.ExtActive
	if !tool.Usable(owner, &plan) {
		t.Fatal("not usable with the extension active")
	}
}

func containsKey(schema, key string) bool { return strings.Contains(schema, `"`+key+`":`) }

func TestTicketPackTools(t *testing.T) {
	c := catalogue(t)
	var got []string
	for _, tool := range c.Tools() {
		if tool.Category == "tickets" {
			got = append(got, tool.Name)
		}
	}
	slices.Sort(got)
	want := []string{"add_ticket_note", "create_ticket", "get_ticket", "get_ticket_sla", "link_ticket_messages", "list_conversation_tickets", "list_ticket_events",
		"list_ticket_notes", "list_tickets", "send_ticket_message", "update_ticket"}
	if !slices.Equal(got, want) {
		t.Fatalf("tickets pack:\n got %v\nwant %v", got, want)
	}
}
