//go:build integration

package app

import (
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/departments"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// transferSetup is a workspace in Departments mode with Sales and Support,
// an agent who transfers (sees everything), and a conversation in Sales
// assigned to the agent.
type transferSetup struct {
	h                    *harness
	owner                string
	sales, support, conv string
	agent, supportMember uuid.UUID
	agentToken, otherTok string
}

func newTransferSetup(t *testing.T) transferSetup {
	h := newHarness(t)
	owner, _ := h.connect()
	s := transferSetup{h: h, owner: owner}
	s.sales = h.createDepartment(owner, "Satış", "sales")
	s.support = h.createDepartment(owner, "Destek", "support")
	h.enterDepartmentsMode(owner)
	var agentID, memberID string
	s.agentToken, agentID = h.invite(owner, "agent@example.com", "admin")
	s.otherTok, memberID = h.invite(owner, "support@example.com", "agent")
	s.agent, s.supportMember = uuid.MustParse(agentID), uuid.MustParse(memberID)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + s.support + "/members", token: owner, body: map[string]any{
		"members": []map[string]any{{"user_id": memberID, "role": "lead"}}}}), 200, "")
	h.inbound(testCustomer, "wamid.tr1", "merhaba", time.Now())
	s.conv = h.conversationOf(testCustomer)
	h.placeIn(s.conv, s.sales)
	h.ownerExec(`UPDATE conversations SET assignee_id = $2 WHERE id = $1`, s.conv, agentID)
	return s
}

func (s transferSetup) principal() *principal.Principal {
	perms := []string{"conversations.read", "conversations.read_all", "conversations.transfer"}
	slices.Sort(perms)
	return &principal.Principal{Kind: principal.KindUser, TenantID: s.h.tenantID, ID: s.agent, Name: "Ayşe", Permissions: perms}
}

func (s transferSetup) transfer(in departments.TransferInput) (departments.TransferResult, error) {
	p := s.principal()
	return s.h.svc.departments.Transfer(s.h.ctx(), p, uuid.MustParse(s.conv), in, departments.ActorOf(p))
}

func (s transferSetup) visibility(v string) {
	s.h.expect(s.h.do(call{method: "PATCH", path: "/api/v1/departments/settings", token: s.owner, body: map[string]any{"transfer_visibility": v}}), 200, "")
}

func TestTransferMovesAndLogs(t *testing.T) {
	s := newTransferSetup(t)
	res, err := s.transfer(departments.TransferInput{DepartmentID: uuid.MustParse(s.support), Note: "fatura sorusu"})
	if err != nil {
		t.Fatal(err)
	}
	if res.Conversation.DepartmentID == nil || res.Conversation.DepartmentID.String() != s.support || res.Conversation.AssigneeID != nil ||
		*res.Conversation.RoutingReason != "transfer" || res.Transfer.Result != "done" {
		t.Fatalf("result: %+v", res)
	}
	h := s.h
	if n := h.count(`SELECT count(*) FROM conversation_transfers WHERE conversation_id = $1 AND kind = 'transfer' AND result = 'done'
		AND from_department_id = $2 AND to_department_id = $3 AND note = 'fatura sorusu'`, s.conv, s.sales, s.support); n != 1 {
		t.Fatal("no done transfer row")
	}
	if n := h.count(`SELECT count(*) FROM conversation_activity WHERE conversation_id = $1 AND kind = 'transferred'`, s.conv); n != 1 {
		t.Fatal("no timeline item")
	}
	if n := h.count(`SELECT count(*) FROM conversation_notes WHERE conversation_id = $1 AND body = 'fatura sorusu'`, s.conv); n != 1 {
		t.Fatal("the note is not stored")
	}
	if n := h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:deliver' AND payload->>'kind' = 'conversation.transferred_in'
		AND payload->'users' ? $1`, s.supportMember.String()); n != 1 {
		t.Fatal("the support lead was not told")
	}
}

func TestTransferGrantPolicies(t *testing.T) {
	for _, c := range []struct {
		visibility string
		users      int
		depts      int
	}{{"nobody", 0, 0}, {"transferrer", 1, 0}, {"old_department", 0, 1}} {
		t.Run(c.visibility, func(t *testing.T) {
			s := newTransferSetup(t)
			s.visibility(c.visibility)
			if _, err := s.transfer(departments.TransferInput{DepartmentID: uuid.MustParse(s.support)}); err != nil {
				t.Fatal(err)
			}
			h := s.h
			if n := h.count(`SELECT count(*) FROM conversation_access_grants WHERE conversation_id = $1 AND user_id = $2 AND revoked_at IS NULL`,
				s.conv, s.agent); n != c.users {
				t.Fatalf("user grants %d", n)
			}
			if n := h.count(`SELECT count(*) FROM conversation_access_grants WHERE conversation_id = $1 AND department_id = $2 AND revoked_at IS NULL`,
				s.conv, s.sales); n != c.depts {
				t.Fatalf("department grants %d", n)
			}
			h.ownerExec(`UPDATE conversations SET status = 'closed' WHERE id = $1`, s.conv)
			if n := h.count(`SELECT count(*) FROM conversation_access_grants WHERE conversation_id = $1 AND department_id IS NOT NULL AND revoked_at IS NULL`,
				s.conv); n != 0 {
				t.Fatal("the department grant outlived the close")
			}
		})
	}
}

func TestTransferSwitchesAIProfile(t *testing.T) {
	s := newTransferSetup(t)
	h := s.h
	var profile string
	if err := h.pool.QueryRow(h.ctx(), `INSERT INTO ai_profiles (name, system_prompt) VALUES ('Destek', 'Yardım et') RETURNING id::text`).Scan(&profile); err != nil {
		t.Fatal(err)
	}
	h.ownerExec(`UPDATE departments SET ai_profile_id = $2 WHERE id = $1`, s.support, profile)
	res, err := s.transfer(departments.TransferInput{DepartmentID: uuid.MustParse(s.support)})
	if err != nil {
		t.Fatal(err)
	}
	if res.Conversation.AiProfileID == nil || res.Conversation.AiProfileID.String() != profile {
		t.Fatalf("profile %v", res.Conversation.AiProfileID)
	}
	if n := h.count(`SELECT count(*) FROM conversation_activity WHERE conversation_id = $1 AND kind = 'ai_profile_changed'`, s.conv); n != 1 {
		t.Fatal("no ai_profile_changed item")
	}
}

func TestTransferNonMemberAssigneeRefused(t *testing.T) {
	s := newTransferSetup(t)
	_, err := s.transfer(departments.TransferInput{DepartmentID: uuid.MustParse(s.support), AssigneeID: &s.agent})
	e, ok := apperr.As(err)
	if !ok || e.Status != 422 || len(e.Details) == 0 || e.Details[0].Code != "assignee_not_member" {
		t.Fatalf("err %v", err)
	}
	h := s.h
	if n := h.count(`SELECT count(*) FROM conversation_transfers WHERE conversation_id = $1 AND result = 'failed' AND error_code = 'assignee_not_member'`,
		s.conv); n != 1 {
		t.Fatal("no failed row")
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND department_id = $2`, s.conv, s.sales); n != 1 {
		t.Fatal("the department changed")
	}
	res, err := s.transfer(departments.TransferInput{DepartmentID: uuid.MustParse(s.support), AssigneeID: &s.supportMember})
	if err != nil || res.Conversation.AssigneeID == nil || *res.Conversation.AssigneeID != s.supportMember {
		t.Fatalf("member assignee: %+v %v", res, err)
	}
}
