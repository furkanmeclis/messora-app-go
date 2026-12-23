//go:build integration

package app

import (
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/departments"
)

// noteIDs are the ids of the conversation's notes token sees.
func (h *harness) noteIDs(token, conv string) []string {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/conversations/" + conv + "/notes", token: token})
	h.expect(r, 200, "")
	var out []string
	for _, n := range r.list() {
		out = append(out, n.(map[string]any)["id"].(string))
	}
	return out
}

// addNote adds an internal note as token and returns it.
func (h *harness) addNote(token, conv string, body map[string]any) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/notes", token: token, body: body})
	h.expect(r, 201, "")
	return r.data()
}

// "@support" tells the Support members who can read the conversation;
// the note's author and members of other departments are not told.
func TestDepartmentMentionNotifiesMembers(t *testing.T) {
	s := newTransferSetup(t)
	h := s.h
	// The conversation is in Sales; the Support lead cannot read it until
	// it is theirs, so they are not told while it is in Sales.
	h.addNote(s.agentToken, s.conv, map[string]any{"body": "@support fatura sorusu var"})
	told := func() int {
		return h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:deliver'
			AND payload->>'kind' = 'note.department_mention' AND payload->'users' ? $1`, s.supportMember.String())
	}
	if n := told(); n != 0 {
		t.Fatalf("told a member who cannot read the conversation (%d)", n)
	}
	if n := h.count(`SELECT count(*) FROM note_mentions WHERE note_kind = 'conversation' AND department_id = $1`, s.support); n != 1 {
		t.Fatalf("mention rows: %d", n)
	}
	h.placeIn(s.conv, s.support)
	n := h.addNote(s.agentToken, s.conv, map[string]any{"body": "@Support lütfen bakın"})
	if n["audience"] != "company" || n["department"] != nil {
		t.Fatalf("note: %v", n)
	}
	if c := told(); c != 1 {
		t.Fatalf("support member told %d times", c)
	}
}

// A department note is shown to its department, to members who read every
// conversation and to its author; others who can read the conversation do
// not see it.
func TestDepartmentNoteHiddenFromOthers(t *testing.T) {
	s := newTransferSetup(t)
	h := s.h
	seller, sellerID := h.invite(s.owner, "satis@example.com", "agent")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + s.sales + "/members", token: s.owner,
		body: map[string]any{"members": []map[string]any{{"user_id": sellerID, "role": "member"}}}}), 200, "")
	// The Support lead reads the Sales conversation through a grant.
	h.ownerExec(`UPDATE conversations SET assignee_id = NULL WHERE id = $1`, s.conv)
	note := h.addNote(seller, s.conv, map[string]any{"body": "sadece satış görür", "audience": "department"})
	if note["audience"] != "department" || note["department"].(map[string]any)["code"] != "sales" {
		t.Fatalf("note: %v", note)
	}
	open := h.addNote(seller, s.conv, map[string]any{"body": "herkes görür"})
	id, openID := note["id"].(string), open["id"].(string)
	has := func(ids []string, x string) bool {
		for _, i := range ids {
			if i == x {
				return true
			}
		}
		return false
	}
	if ids := h.noteIDs(seller, s.conv); !has(ids, id) || !has(ids, openID) {
		t.Fatalf("member of sales: %v", ids)
	}
	if ids := h.noteIDs(s.owner, s.conv); !has(ids, id) {
		t.Fatalf("owner: %v", ids)
	}
	// Move it to Support: the Support lead reads it now, but not the Sales
	// note.
	h.placeIn(s.conv, s.support)
	if ids := h.noteIDs(s.otherTok, s.conv); has(ids, id) || !has(ids, openID) {
		t.Fatalf("support lead: %v", ids)
	}
	// A conversation without a department takes no department note.
	h.ownerExec(`UPDATE conversations SET department_id = NULL WHERE id = $1`, s.conv)
	r := h.do(call{method: "POST", path: "/api/v1/conversations/" + s.conv + "/notes", token: s.owner,
		body: map[string]any{"body": "x", "audience": "department"}})
	h.expect(r, 422, "VALIDATION_ERROR")
}

// A transfer's note is for the receiving department.
func TestTransferNoteForReceivingDepartment(t *testing.T) {
	s := newTransferSetup(t)
	if _, err := s.transfer(departments.TransferInput{DepartmentID: uuid.MustParse(s.support), Note: "iade talebi"}); err != nil {
		t.Fatal(err)
	}
	if n := s.h.count(`SELECT count(*) FROM conversation_notes WHERE conversation_id = $1 AND body = 'iade talebi'
		AND audience = 'department' AND department_id = $2`, s.conv, s.support); n != 1 {
		t.Fatal("the transfer note is not the receiving department's")
	}
}

// Without departments-notes nothing changes: the audience is ignored,
// department notes stored earlier are shown to everyone who can read the
// conversation, and "@code" tells nobody.
func TestNotesWithoutExtensionUnchanged(t *testing.T) {
	s := newTransferSetup(t)
	h := s.h
	h.placeIn(s.conv, s.support)
	// A note of Sales, from before the conversation moved to Support: the
	// Support lead does not see it while the extension is active.
	hidden := h.addNote(s.agentToken, s.conv, map[string]any{"body": "eski departman notu", "audience": "department"})
	h.ownerExec(`UPDATE conversation_notes SET department_id = $2 WHERE id = $1`, hidden["id"], s.sales)
	seen := func() bool {
		for _, id := range h.noteIDs(s.otherTok, s.conv) {
			if id == hidden["id"] {
				return true
			}
		}
		return false
	}
	if seen() {
		t.Fatal("the support lead sees a Sales note")
	}
	h.uninstall("departments-notes")
	n := h.addNote(s.agentToken, s.conv, map[string]any{"body": "@support bakar mısınız", "audience": "department"})
	if n["audience"] != "company" || n["department"] != nil {
		t.Fatalf("audience not ignored: %v", n)
	}
	if c := h.count(`SELECT count(*) FROM note_mentions`); c != 0 {
		t.Fatalf("mentions recorded: %d", c)
	}
	if c := h.countRows(`SELECT count(*) FROM outbox_events WHERE payload->>'kind' = 'note.department_mention'`); c != 0 {
		t.Fatalf("department told: %d", c)
	}
	if !seen() {
		t.Fatal("a department note is hidden without the extension")
	}
}
