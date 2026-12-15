//go:build integration

package app

import (
	"encoding/json"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// What Messora keeps of raw webhooks, and that a deleted person stays
// deleted while their number's import is still running.

func (h *harness) deleteContact(token, phone string) {
	h.t.Helper()
	id := h.str(`SELECT id::text FROM contacts WHERE phone_e164 = $1`, "+"+phone)
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + id, token: token}), 204, "")
}

func (h *harness) bulkDelete(token string, phones ...string) {
	h.t.Helper()
	var ids []string
	for _, p := range phones {
		ids = append(ids, h.str(`SELECT id::text FROM contacts WHERE phone_e164 = $1`, "+"+p))
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/bulk", token: token, body: obj{"action": "delete", "ids": ids}}), 200, "")
}

func (h *harness) cleanWebhooks() {
	h.t.Helper()
	if err := errors.Join(h.svc.messaging.CleanWebhookEvents(h.ctx()), cleanPeople(h)); err != nil {
		h.t.Fatal(err)
	}
}

func cleanPeople(h *harness) error {
	_, err := h.svc.contacts.CleanWebhooks(h.ctx())
	return err
}

const tombstones = `SELECT count(*) FROM coexistence_forgotten`

// ── Raw webhook bodies ─────────────────────────────────────────────────────

// The address book, the history and the echoes do not stay in the stored
// webhook; the rest of its body does, and a repeated delivery is still
// recognised.
func TestPhoneDataLeavesTheWebhookBody(t *testing.T) {
	h := newHarness(t)
	h.coexConnect()
	c, now := "905550000071", time.Now()
	bodies := `SELECT count(*) FROM webhook_events WHERE body::text LIKE '%gizli%' OR body::text LIKE '%Gizli%'`

	// One body with an echo, the history, the address book, a message and a
	// status that has to wait for its message.
	var changes []any
	add := func(field string, value obj) {
		var n struct {
			Entry []struct {
				Changes []any `json:"changes"`
			} `json:"entry"`
		}
		_ = json.Unmarshal(appEvent(testPNID, field, value), &n)
		changes = append(changes, n.Entry[0].Changes...)
	}
	old := now.AddDate(0, 0, -2)
	add("smb_message_echoes", echo(c, "wamid.b1", "gizli echo", now))
	add("history", chunk(0, 1, 100, thread(c, textMsg(c, "wamid.b2", "gizli eski", old))))
	add("smb_app_state_sync", obj{"state_sync": []any{person(c, "Gizli Kişi", "add")}})
	add("messages", obj{"contacts": []any{obj{"wa_id": testCustomer}}, "messages": []any{textMsg(testCustomer, "wamid.b3", "kalır", now)},
		"statuses": []any{obj{"id": "wamid.unknown", "status": "sent", "timestamp": fmt.Sprint(now.Unix()), "recipient_id": testCustomer}}})
	body, _ := json.Marshal(obj{"object": "whatsapp_business_account", "entry": []any{obj{"id": testWABA, "changes": changes}}})
	for range 2 {
		if code := h.tpPost(tpAppSecret, body); code != 200 {
			t.Fatal(code)
		}
	}
	h.want(1, `SELECT count(*) FROM webhook_events WHERE status = 'pending'`)
	id := h.str(`SELECT id::text FROM webhook_events WHERE status = 'pending'`)
	process := func() error { return h.svc.messaging.ProcessWebhook(h.ctx(), uuid.MustParse(id), 0, 10) }
	if err := process(); err == nil {
		t.Fatal("the status was not left for another try")
	}
	h.want(0, bodies)
	h.want(1, `SELECT count(*) FROM webhook_events WHERE body::text LIKE '%kalır%'`)
	h.exec(`UPDATE webhook_events SET received_at = now() - interval '1 day' WHERE id = '` + id + `'`)
	if err := process(); err != nil {
		t.Fatal(err)
	}
	h.want(2, rawRows)
	h.drain()
	h.want(3, `SELECT count(*) FROM messages`)
	h.want(1, `SELECT count(*) FROM contacts WHERE address_book_name = 'Gizli Kişi'`)
	// Meta sends it again.
	n := h.count(`SELECT count(*) FROM webhook_events`)
	if code := h.tpPost(tpAppSecret, body); code != 200 {
		t.Fatal(code)
	}
	h.want(n, `SELECT count(*) FROM webhook_events`)

	// Nobody agreed to have the chats of another number here.
	if code := h.tpPost(tpAppSecret, appEvent("999", "history", chunk(0, 1, 100, thread(c, textMsg(c, "wamid.b4", "gizli başka", old))))); code != 200 {
		t.Fatal(code)
	}
	h.exec(`UPDATE meta_onboardings SET phone_number_id = '` + testPNID + `'`)
	h.processWebhooks()
	h.want(0, bodies)
}

func TestWebhookRetention(t *testing.T) {
	h := newHarness(t)
	h.connect()
	row := func(hash, status string, days int) {
		h.exec(fmt.Sprintf(`INSERT INTO webhook_events (payload_sha256, body, status, received_at) VALUES ('%s', '{}', '%s', now() - interval '%d days')`, hash, status, days))
	}
	row("p29", "processed", 29)
	row("p31", "processed", 31)
	row("f31", "failed", 31)
	row("f91", "failed", 91)
	row("w31", "pending", 31)
	row("w91", "pending", 91)
	h.cleanWebhooks()
	left := h.str(`SELECT string_agg(convert_from(payload_sha256, 'UTF8'), ' ' ORDER BY payload_sha256) FROM webhook_events`)
	if left != "f31 p29 w31" {
		t.Fatalf("left: %s", left)
	}
}

// Deleting people also takes them out of the raw webhooks that are kept:
// what came before, not what they write afterwards, and nobody else's.
func TestDeletedContactLeavesWebhookBodies(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	a, b, stays := "905550000081", "905550000082", "905550000083"
	now := time.Now()
	h.webhook(whatsapptest.InboundFrom(testPNID, whatsapptest.Sender{WaID: a, UserID: "US.a1"}, "wamid.a", "gizli a", now))
	h.webhook(whatsapptest.InboundFrom(testPNID, whatsapptest.Sender{UserID: "US.a1", Username: "a_kisi"}, "wamid.a2", "gizli numarasız", now))
	h.inbound(b, "wamid.b", "gizli b", now)
	h.inbound(stays, "wamid.s", "kalır", now)
	h.exec(`UPDATE webhook_events SET status = 'failed' WHERE body::text LIKE '%gizli b%'`)
	h.deleteContact(owner, a)
	h.bulkDelete(owner, b)
	h.want(0, `SELECT count(*) FROM webhook_forget WHERE position('`+a+`' in encode(identity_hash, 'escape')) > 0`)
	h.inbound(a, "wamid.a3", "yeni mesaj", now)
	h.cleanWebhooks()
	h.want(0, `SELECT count(*) FROM webhook_events WHERE body::text LIKE '%gizli%' OR body::text LIKE '%US.a1%' OR body::text LIKE '%`+b+`%'`)
	h.want(1, `SELECT count(*) FROM webhook_events WHERE body::text LIKE '%kalır%'`)
	h.want(1, `SELECT count(*) FROM webhook_events WHERE body::text LIKE '%yeni mesaj%' AND body::text LIKE '%`+a+`%'`)
	h.want(0, `SELECT count(*) FROM webhook_forget`)
	h.want(0, tombstones) // no import here
}

// ── Deleted during an import ───────────────────────────────────────────────

// Deleted between two parts of the history, one by one or together: the
// parts that are kept and the ones that come later bring nobody back, and
// the other people in them are imported.
func TestDeletedBetweenTwoChunks(t *testing.T) {
	for _, way := range []string{"single", "bulk"} {
		t.Run(way, func(t *testing.T) {
			h := newHarness(t)
			token, _ := h.coexConnect()
			gone, stays := "905550000091", "905550000092"
			old := time.Now().AddDate(0, 0, -2)
			h.fromApp("smb_app_state_sync", obj{"state_sync": []any{person(gone, "Giden", "add"), person(stays, "Kalan", "add")}})
			h.fromApp("history", chunk(0, 1, 30, thread(gone, textMsg(gone, "wamid.c1", "gizli", old)), thread(stays, textMsg(stays, "wamid.c2", "açık", old))))
			h.postApp("history", chunk(0, 2, 60, thread(gone, textMsg(gone, "wamid.c3", "gizli kalan", old)), thread(stays, textMsg(stays, "wamid.c4", "açık", old))))
			if way == "single" {
				h.deleteContact(token, gone)
			} else {
				h.bulkDelete(token, gone)
			}
			h.want(0, rawRows+` WHERE value::text LIKE '%`+gone+`%'`)
			h.want(0, `SELECT count(*) FROM messages WHERE body LIKE 'gizli%'`)
			// Nothing here names them.
			h.want(1, tombstones)
			h.want(0, tombstones+` f WHERE f::text LIKE '%`+gone+`%' OR f.identity_hash = sha256('`+gone+`') OR f.identity_hash = sha256('+`+gone+`')`)
			h.drain()
			h.fromApp("history", chunk(1, 1, 100, thread(gone, textMsg(gone, "wamid.c5", "gizli yeni", old), textMsg(gone, "wamid.c6", "gizli yeni", old)),
				thread(stays, textMsg(stays, "wamid.c7", "açık", old))))
			h.fromApp("smb_app_state_sync", obj{"state_sync": []any{person("+"+gone, "Giden", "edit")}})
			h.want(0, `SELECT count(*) FROM contacts WHERE phone_e164 = '+`+gone+`'`)
			h.want(0, `SELECT count(*) FROM messages WHERE body LIKE 'gizli%'`)
			h.want(3, `SELECT count(*) FROM messages WHERE body = 'açık'`)
			h.want(0, rawRows)
			h.want(1, `SELECT count(*) FROM coexistence_imports WHERE skipped = 2 AND history = 'done'`)
		})
	}
}

// Deleted after the address book and before the history, with a user id.
func TestDeletedBetweenAddressBookAndHistory(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	gone := "905550000093"
	p := person(gone, "Giden", "add")
	p["contact"].(obj)["user_id"] = "US.9301"
	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{p}})
	h.deleteContact(token, gone)
	old := time.Now().AddDate(0, 0, -2)
	byID := obj{"context": obj{"user_id": "US.9301"}, "messages": []any{obj{"from_user_id": "US.9301", "id": "wamid.k3", "timestamp": fmt.Sprint(old.Unix()), "type": "text", "text": obj{"body": "gizli"}}}}
	h.fromApp("history", chunk(0, 1, 100, byID, thread(gone, textMsg(gone, "wamid.k4", "gizli", old))))
	h.want(0, `SELECT count(*) FROM contacts`)
	h.want(0, `SELECT count(*) FROM messages`)
}

// A part that failed is tried again after the deletion. It was written
// down by a delete that did not see it.
func TestDeletedBeforeAFailedChunkIsRetried(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	gone := "905550000094"
	old := time.Now().AddDate(0, 0, -2)
	h.fromApp("history", chunk(0, 1, 50, thread(gone, textMsg(gone, "wamid.f1", "gizli", old), obj{"from": gone, "id": obj{"bad": true}})))
	h.fromApp("smb_message_echoes", obj{"message_echoes": []any{obj{"from": bizPhone, "to": gone, "id": "wamid.f9", "timestamp": fmt.Sprint(time.Now().Unix()), "type": "edit",
		"edit": obj{"original_message_id": "wamid.unknown", "message": obj{"type": "text", "text": obj{"body": "gizli"}}}}}})
	h.want(2, rawRows+` WHERE attempts > 0`)
	kept := h.str(`SELECT jsonb_agg(to_jsonb(e))::text FROM coexistence_events e`)
	h.deleteContact(token, gone)
	h.exec(`DELETE FROM coexistence_events`)
	h.exec(`INSERT INTO coexistence_events SELECT * FROM jsonb_populate_recordset(NULL::coexistence_events, $1::jsonb)`, kept)
	h.exec(`UPDATE coexistence_events SET value = replace(value::text, '{"bad": true}', '"wamid.f2"')::jsonb`)
	h.importAgain()
	h.want(0, `SELECT count(*) FROM contacts`)
	h.want(0, `SELECT count(*) FROM messages`)
	h.want(0, rawRows)
}

// A person who writes, or is written to, after the deletion is a contact
// again; their old chats still do not return.
func TestLiveMessageAfterTheDeletion(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	a, b := "905550000095", "905550000096"
	old := time.Now().AddDate(0, 0, -2)
	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{person(a, "A", "add"), person(b, "B", "add")}})
	h.bulkDelete(token, a, b)
	// An echo written before the deletion that comes late.
	h.fromApp("smb_message_echoes", echo(a, "wamid.late", "gizli", time.Now().Add(-time.Hour)))
	h.want(0, `SELECT count(*) FROM contacts`)
	h.want(0, rawRows)

	h.webhookTP(whatsapptest.InboundText(testPNID, a, "wamid.l1", "Merhaba", "A", time.Now()))
	h.fromApp("smb_message_echoes", echo(b, "wamid.l2", "Selam", time.Now().Add(time.Second)))
	h.want(2, `SELECT count(*) FROM contacts`)
	h.fromApp("history", chunk(0, 1, 100, thread(a, textMsg(a, "wamid.l3", "gizli", old)), thread(b, textMsg(b, "wamid.l4", "gizli", old))))
	h.want(2, `SELECT count(*) FROM messages`)
	h.want(0, `SELECT count(*) FROM messages WHERE body = 'gizli'`)
}

// What is remembered about deleted people goes when no part of the import
// can come or be tried again, and 38 days after the deletion at the latest.
func TestForgottenPeopleAreForgotten(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	c := "905550000097"
	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{person(c, "C", "add")}})
	h.deleteContact(token, c)
	h.importAgain()
	h.want(1, tombstones)
	// Meta can send nothing more, but a part still waits for another try.
	h.fromApp("history", obj{"history": "yarın"})
	h.exec(`UPDATE meta_onboardings SET created_at = now() - interval '9 days', contacts_sync_requested_at = now() - interval '9 days', history_sync_requested_at = now() - interval '9 days'`)
	h.importAgain()
	h.want(1, tombstones)
	h.exec(`UPDATE coexistence_forgotten SET forgotten_at = now() - interval '39 days'`)
	h.importAgain()
	h.want(0, tombstones)

	h.exec(`UPDATE meta_onboardings SET created_at = now()`)
	h.fromApp("smb_message_echoes", echo(c, "wamid.1", "Selam", time.Now().Add(time.Second)))
	h.deleteContact(token, c)
	h.want(1, tombstones)
	h.exec(`DELETE FROM coexistence_events`)
	h.exec(`UPDATE meta_onboardings SET created_at = now() - interval '9 days'`)
	h.importAgain()
	h.want(0, tombstones)

	// After the import a deletion writes nothing.
	h.fromApp("smb_message_echoes", echo(c, "wamid.2", "Selam", time.Now().Add(2*time.Second)))
	h.deleteContact(token, c)
	h.want(0, tombstones)
}

// A merge is no deletion: the person goes on as the other contact.
func TestMergeLeavesNoTombstone(t *testing.T) {
	h := newHarness(t)
	h.coexConnect()
	a, b := "905550000098", "905550000099"
	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{person(a, "A", "add"), person(b, "B", "add")}})
	id := func(p string) string { return h.str(`SELECT id::text FROM contacts WHERE phone_e164 = $1`, "+"+p) }
	h.mergeContacts(id(a), id(b))
	h.want(0, tombstones)
	old := time.Now().AddDate(0, 0, -2)
	h.fromApp("history", chunk(0, 1, 100, thread(b, textMsg(b, "wamid.m1", "Eski", old))))
	h.want(1, `SELECT count(*) FROM contacts`)
	h.want(1, `SELECT count(*) FROM messages`)
}
