//go:build integration

package app

import (
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

func (h *harness) trashList(token string) []map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/contacts/trash", token: token})
	h.expect(r, 200, "")
	var out []map[string]any
	for _, c := range r.list() {
		out = append(out, c.(map[string]any))
	}
	return out
}

func (h *harness) trashDo(token, action string, ids ...string) resp {
	h.t.Helper()
	return h.do(call{method: "POST", path: "/api/v1/contacts/trash/" + action, token: token, body: map[string]any{"ids": ids}})
}

// existsAtAll looks past the policy that hides the trash.
func (h *harness) existsAtAll(contact string) bool {
	h.t.Helper()
	tx, err := h.pool.Begin(h.ctx())
	if err != nil {
		h.t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(h.ctx()) }()
	var n int
	if _, err = tx.Exec(h.ctx(), "SELECT set_config('app.trash', 'on', true)"); err == nil {
		err = tx.QueryRow(h.ctx(), "SELECT count(*) FROM contacts WHERE id = $1", contact).Scan(&n)
	}
	if err != nil {
		h.t.Fatal(err)
	}
	return n == 1
}

// trashContacts deletes contacts by phone, the usual way: into the trash.
func (h *harness) trashContacts(token string, phones ...string) {
	h.t.Helper()
	var ids []string
	for _, p := range phones {
		ids = append(ids, h.str(`SELECT id::text FROM contacts WHERE phone_e164 = '+' || $1`, p))
	}
	if len(ids) == 1 {
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + ids[0], token: token}), 204, "")
		return
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/bulk", token: token, body: map[string]any{"action": "delete", "ids": ids}}), 200, "")
}

// A deleted contact is nowhere but in the trash, and comes back as it was.
func TestTrashHidesAndRestores(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, _ := h.invite(owner, "ali@example.com", "agent")
	h.inbound(testCustomer, "wamid.tr1", "Merhaba", time.Now())
	conv := h.conversationOf(testCustomer)
	id := h.str(`SELECT contact_id::text FROM conversations WHERE id = $1`, conv)
	msg := h.str(`SELECT id::text FROM messages WHERE contact_id = $1`, id)
	keep := h.contact(owner, map[string]any{"phone": "+905550000001", "name": "Kalan"})
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/" + id + "/notes", token: owner, body: map[string]any{"body": "VIP"}}), 201, "")
	everybody := map[string]any{"field": "phone", "operator": "is_set"}
	before := h.matching(owner, everybody)

	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + id, token: owner}), 204, "")
	for _, p := range []string{"/contacts/" + id, "/conversations/" + conv, "/conversations/" + conv + "/messages", "/messages/" + msg, "/contacts/" + id + "/notes", "/contacts/" + id + "/consent-events", "/conversations/" + conv + "/notes", "/conversations/" + conv + "/events"} {
		if r := h.do(call{method: "GET", path: "/api/v1" + p, token: owner}); r.status != 404 {
			t.Errorf("GET %s: %d %s", p, r.status, r.raw)
		}
	}
	if got := h.phones(owner, ""); got != "+905550000001" {
		t.Errorf("list: %s", got)
	}
	if len(h.conversations(owner, "")) != 0 {
		t.Error("the conversation is still in the inbox")
	}
	if n := h.matching(owner, everybody); n != before-1 {
		t.Errorf("segment: %v of %v", n, before)
	}
	if n, err := h.countedContacts(); err != nil || n > 2 {
		t.Errorf("counted: %d %v", n, err)
	}
	status, csv, _ := h.raw("GET", "/api/v1/contact-exports", owner, "", nil)
	if status != 200 || strings.Contains(string(csv), testCustomer) || !strings.Contains(string(csv), "Kalan") {
		t.Errorf("export %d: %s", status, csv)
	}

	list := h.trashList(owner)
	if len(list) != 1 || list[0]["id"] != id || list[0]["deleted_at"] == nil {
		t.Fatalf("trash: %v", list)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/contacts/trash", token: agent}), 403, "FORBIDDEN")
	h.expect(h.trashDo(agent, "restore", id), 403, "FORBIDDEN")
	h.expect(h.trashDo(owner, "restore", keep), 404, "NOT_FOUND")

	r := h.trashDo(owner, "restore", id)
	h.expect(r, 200, "")
	if r.data()["affected"] != float64(1) || len(h.trashList(owner)) != 0 {
		t.Fatalf("restore: %s", r.raw)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/contacts/" + id, token: owner}), 200, "")
	if len(h.conversations(owner, "")) != 1 {
		t.Fatal("the conversation did not come back")
	}
	r = h.do(call{method: "GET", path: "/api/v1/contacts/" + id + "/notes", token: owner})
	if h.expect(r, 200, ""); !strings.Contains(string(r.raw), "VIP") {
		t.Fatalf("notes: %s", r.raw)
	}
	h.want(1, `SELECT count(*) FROM audit_logs WHERE action = 'contact.restore' AND entity_id = $1`, id)
}

// Who writes again while in the trash is back with their history; their
// refusal stays one.
func TestTrashedContactWritesAgain(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.inbound(testCustomer, "wamid.ag1", "Merhaba", time.Now().Add(-time.Minute))
	conv := h.conversationOf(testCustomer)
	id := h.str(`SELECT contact_id::text FROM conversations WHERE id = $1`, conv)
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/" + id + "/consent", token: owner,
		body: map[string]any{"category": "marketing", "status": "opted_out"}}), 200, "")
	h.trashContacts(owner, testCustomer)

	h.inbound(testCustomer, "wamid.ag2", "Yine ben", time.Now())
	if got := h.conversationOf(testCustomer); got != conv {
		t.Fatalf("conversation %s, want the old one", got)
	}
	h.want(1, `SELECT count(*) FROM contacts WHERE id = $1 AND marketing_consent = 'opted_out'`, id)
	h.want(2, `SELECT count(*) FROM messages WHERE contact_id = $1`, id)
	if len(h.trashList(owner)) != 0 {
		t.Fatal("still in the trash")
	}
	h.want(1, `SELECT count(*) FROM audit_logs WHERE action = 'contact.restore' AND changes->>'reason' = 'wrote_again'`)
}

// Adding the number again brings the contact back instead of a second one;
// another contact cannot take the number meanwhile.
func TestTrashedNumberAgain(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	id := h.contact(owner, map[string]any{"phone": "+905550000001", "name": "Eski"})
	other := h.contact(owner, map[string]any{"phone": "+905550000002"})
	h.trashContacts(owner, "905550000001")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/contacts/" + other, token: owner, body: map[string]any{"phone": "+905550000001"}}), 409, "CONTACT_IN_TRASH")
	if again := h.contact(owner, map[string]any{"phone": "+905550000001", "name": "Yeni"}); again != id {
		t.Fatalf("a second contact: %s", again)
	}
	h.want(1, `SELECT count(*) FROM contacts WHERE id = $1 AND name = 'Yeni'`, id)
}

// Asked to erase, or after 30 days, a contact is gone for good.
func TestTrashEraseAndPurge(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	var id []string
	for _, p := range []string{"+905550000001", "+905550000002", "+905550000003", "+905550000004", "+905550000005"} {
		id = append(id, h.contact(owner, map[string]any{"phone": p}))
	}
	// At once, never through the trash.
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + id[0] + "?erase=true", token: owner}), 204, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/bulk", token: owner, body: map[string]any{"action": "delete", "ids": []string{id[1]}, "erase": true}}), 200, "")
	if h.existsAtAll(id[0]) || h.existsAtAll(id[1]) || len(h.trashList(owner)) != 0 {
		t.Fatal("erased contacts are still there")
	}
	// From the trash.
	h.trashContacts(owner, "905550000003", "905550000004", "905550000005")
	if len(h.trashList(owner)) != 3 {
		t.Fatalf("trash: %v", h.trashList(owner))
	}
	h.expect(h.trashDo(owner, "erase", id[2]), 200, "")
	if h.existsAtAll(id[2]) {
		t.Fatal("erased from the trash, still there")
	}
	// The job: only what is older than 30 days.
	h.trashedAt(id[3], time.Now().AddDate(0, 0, -31))
	h.trashedAt(id[4], time.Now().AddDate(0, 0, -29))
	n, err := h.svc.contacts.PurgeTrash(h.ctx(), 30*24*time.Hour)
	if err != nil || n != 1 || h.existsAtAll(id[3]) || !h.existsAtAll(id[4]) {
		t.Fatalf("purged %d, %v", n, err)
	}
	h.want(1, `SELECT count(*) FROM audit_logs WHERE action = 'contact.trash_purge'`)
}

func (h *harness) trashedAt(contact string, at time.Time) {
	h.t.Helper()
	tx, err := h.pool.Begin(h.ctx())
	if err != nil {
		h.t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(h.ctx()) }()
	if _, err = tx.Exec(h.ctx(), "SELECT set_config('app.trash', 'on', true)"); err == nil {
		_, err = tx.Exec(h.ctx(), "UPDATE contacts SET deleted_at = $2 WHERE id = $1", uuid.MustParse(contact), at)
	}
	if err == nil {
		err = tx.Commit(h.ctx())
	}
	if err != nil {
		h.t.Fatal(err)
	}
}
