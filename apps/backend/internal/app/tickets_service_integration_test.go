//go:build integration

package app

import (
	"context"
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/tickets"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// member is a principal of the harness tenant for calling services.
func (h *harness) member(id string, perms ...string) *principal.Principal {
	slices.Sort(perms)
	return &principal.Principal{Kind: principal.KindUser, TenantID: h.tenantID, ID: uuid.MustParse(id), Name: "Üye", Permissions: perms}
}

// ticketContact inserts a contact into the harness tenant.
func (h *harness) ticketContact(phone string) uuid.UUID {
	h.t.Helper()
	var id uuid.UUID
	if err := h.owner.QueryRow(context.Background(), `INSERT INTO contacts (tenant_id, phone_e164) VALUES ($1, $2) RETURNING id`,
		h.tenantID, phone).Scan(&id); err != nil {
		h.t.Fatal(err)
	}
	return id
}

func (h *harness) ticket(p *principal.Principal, in tickets.CreateInput) uuid.UUID {
	h.t.Helper()
	if in.Subject == "" {
		in.Subject = "Kargo gecikti"
	}
	t, err := h.svc.tickets.Create(h.ctx(), p, in)
	if err != nil {
		h.t.Fatal(err)
	}
	return t.ID
}

// Every company numbers its tickets from #1001.
func TestTicketNumbersPerCompany(t *testing.T) {
	h := newHarness(t)
	other := h.tenant("ikinci")
	a, b := h.ticketContact("+905321234001"), other.ticketContact("+905321234002")
	for i, want := range []int64{1001, 1002} {
		tk, err := h.svc.tickets.Create(h.ctx(), nil, tickets.CreateInput{Subject: "İade", ContactID: a})
		if err != nil || tk.Number != want {
			t.Fatalf("ticket %d: %d %v", i, tk.Number, err)
		}
	}
	tk, err := other.svc.tickets.Create(other.ctx(), nil, tickets.CreateInput{Subject: "İade", ContactID: b})
	if err != nil || tk.Number != 1001 {
		t.Fatalf("second company: %d %v", tk.Number, err)
	}
	// A contact of another company is not found.
	if _, err := h.svc.tickets.Create(h.ctx(), nil, tickets.CreateInput{Subject: "x", ContactID: b}); !isValidation(err, "contact_id") {
		t.Fatalf("foreign contact: %v", err)
	}
}

func isValidation(err error, field string) bool {
	e, ok := apperr.As(err)
	return ok && e.Code == "VALIDATION_ERROR" && e.Field == field
}

// A member sees the tickets of their departments, those assigned to them
// and their own tickets without a department; read_all sees everything.
func TestTicketVisibilityByDepartment(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	_, sellerID := h.invite(owner, "satis@example.com", "agent")
	_, otherID := h.invite(owner, "diger@example.com", "agent")
	sales := uuid.MustParse(h.createDepartment(owner, "Satış", "sales"))
	support := uuid.MustParse(h.createDepartment(owner, "Destek", "support"))
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales.String() + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": sellerID, "role": "member"}}}}), 200, "")
	seller, someone := h.member(sellerID, tickets.PermRead, tickets.PermManage), h.member(otherID, tickets.PermRead, tickets.PermManage)
	admin := h.member(otherID, tickets.PermRead, tickets.PermReadAll)
	c := h.ticketContact("+905321234010")
	inSales := h.ticket(someone, tickets.CreateInput{ContactID: c, DepartmentID: &sales})
	inSupport := h.ticket(someone, tickets.CreateInput{ContactID: c, DepartmentID: &support})
	mine := h.ticket(seller, tickets.CreateInput{ContactID: c})
	theirs := h.ticket(someone, tickets.CreateInput{ContactID: c})

	ids := func(p *principal.Principal) map[uuid.UUID]bool {
		rows, err := h.svc.tickets.List(h.ctx(), p, tickets.Filter{}, nil, 100)
		if err != nil {
			t.Fatal(err)
		}
		out := map[uuid.UUID]bool{}
		for _, r := range rows {
			out[r.ID] = true
		}
		return out
	}
	got := ids(seller)
	if len(got) != 2 || !got[inSales] || !got[mine] {
		t.Fatalf("seller sees %v", got)
	}
	if _, err := h.svc.tickets.Get(h.ctx(), seller, inSupport); err == nil {
		t.Fatal("seller reads a Support ticket")
	}
	if _, err := h.svc.tickets.Get(h.ctx(), seller, theirs); err == nil {
		t.Fatal("seller reads someone's ticket without a department")
	}
	if n := len(ids(admin)); n != 4 {
		t.Fatalf("read_all sees %d", n)
	}
	// Assigned to the seller: they see it.
	sid := uuid.MustParse(sellerID)
	if _, err := h.svc.tickets.Update(h.ctx(), admin, inSupport, tickets.UpdateInput{AssigneeID: &sid}); err != nil {
		t.Fatal(err)
	}
	if !ids(seller)[inSupport] {
		t.Fatal("the assignee does not see the ticket")
	}
	// A closed ticket only opens again.
	closed, open, resolved := "closed", "open", "resolved"
	if _, err := h.svc.tickets.Update(h.ctx(), admin, inSupport, tickets.UpdateInput{Status: &closed}); err != nil {
		t.Fatal(err)
	}
	if _, err := h.svc.tickets.Update(h.ctx(), admin, inSupport, tickets.UpdateInput{Status: &resolved}); !isValidation(err, "status") {
		t.Fatalf("closed → resolved: %v", err)
	}
	tk, err := h.svc.tickets.Update(h.ctx(), admin, inSupport, tickets.UpdateInput{Status: &open})
	if err != nil || tk.ClosedAt != nil {
		t.Fatalf("reopen: %+v %v", tk, err)
	}
	if n := h.count(`SELECT count(*) FROM ticket_events WHERE ticket_id = $1`, inSupport); n != 4 {
		t.Fatalf("events: %d", n)
	}
}

// A conversation may have several tickets; they take its department.
func TestSeveralTicketsPerConversation(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	sales := h.createDepartment(owner, "Satış", "sales")
	h.inbound(testCustomer, "wamid.tk1", "iki sorun var", time.Now())
	conv := uuid.MustParse(h.conversationOf(testCustomer))
	h.placeIn(conv.String(), sales)
	var contact uuid.UUID
	if err := h.pool.QueryRow(h.ctx(), `SELECT contact_id FROM conversations WHERE id = $1`, conv).Scan(&contact); err != nil {
		t.Fatal(err)
	}
	for _, s := range []string{"Fatura", "İade"} {
		h.ticket(nil, tickets.CreateInput{Subject: s, ContactID: contact, ConversationID: &conv})
	}
	rows, err := h.svc.tickets.List(h.ctx(), nil, tickets.Filter{ConversationID: &conv}, nil, 10)
	if err != nil || len(rows) != 2 {
		t.Fatalf("tickets of the conversation: %d %v", len(rows), err)
	}
	for _, r := range rows {
		if r.DepartmentID == nil || r.DepartmentID.String() != sales {
			t.Fatalf("department: %+v", r)
		}
	}
	// A conversation of another contact is refused.
	other := h.ticketContact("+905321234099")
	if _, err := h.svc.tickets.Create(h.ctx(), nil, tickets.CreateInput{Subject: "x", ContactID: other, ConversationID: &conv}); !isValidation(err, "conversation_id") {
		t.Fatalf("foreign conversation: %v", err)
	}
}

// Only messages of the ticket's contact can be linked.
func TestLinkOnlyMessagesOfSameContact(t *testing.T) {
	h := newHarness(t)
	h.connect()
	h.inbound("905321110031", "wamid.lk1", "sipariş", time.Now().Add(-time.Minute))
	h.inbound("905321110032", "wamid.lk2", "başka kişi", time.Now())
	msg := func(wamid string) (id, contact uuid.UUID) {
		if err := h.pool.QueryRow(h.ctx(), `SELECT id, contact_id FROM messages WHERE wamid = $1`, wamid).Scan(&id, &contact); err != nil {
			t.Fatal(err)
		}
		return id, contact
	}
	m1, c1 := msg("wamid.lk1")
	m2, _ := msg("wamid.lk2")
	tk := h.ticket(nil, tickets.CreateInput{ContactID: c1})
	if n, err := h.svc.tickets.LinkMessages(h.ctx(), nil, tk, []uuid.UUID{m1, m1}); err != nil || n != 1 {
		t.Fatalf("link: %d %v", n, err)
	}
	if n, err := h.svc.tickets.LinkMessages(h.ctx(), nil, tk, []uuid.UUID{m1}); err != nil || n != 0 {
		t.Fatalf("link again: %d %v", n, err)
	}
	if _, err := h.svc.tickets.LinkMessages(h.ctx(), nil, tk, []uuid.UUID{m2}); !isValidation(err, "message_ids") {
		t.Fatalf("foreign message: %v", err)
	}
}
