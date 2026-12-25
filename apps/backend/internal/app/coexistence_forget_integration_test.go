//go:build integration

package app

import (
	"bytes"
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
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + id + "?erase=true", token: token}), 204, "")
}

func (h *harness) bulkDelete(token string, phones ...string) {
	h.t.Helper()
	var ids []string
	for _, p := range phones {
		ids = append(ids, h.str(`SELECT id::text FROM contacts WHERE phone_e164 = $1`, "+"+p))
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/bulk", token: token, body: obj{"action": "delete", "ids": ids, "erase": true}}), 200, "")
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

// A chat that names its customer by the user id only.
func threadByID(user, wamid string, at time.Time) obj {
	return obj{"context": obj{"user_id": user}, "messages": []any{obj{"from_user_id": user, "id": wamid, "timestamp": fmt.Sprint(at.Unix()),
		"type": "text", "text": obj{"body": "gizli"}}}}
}

// Messora knew the deleted person by their phone only, or by their user id
// only, and something says that both are one person: before the deletion
// (kept for the import), or after it. Neither name brings them back.
func TestDeletedPersonIsKnownByTheirOtherIdentity(t *testing.T) {
	phone, user := "905550000061", "US.6101"
	old := time.Now().AddDate(0, 0, -2)
	both := func() obj {
		p := person(phone, "Giden", "add")
		p["contact"].(obj)["user_id"] = user
		return obj{"state_sync": []any{p}}
	}
	inside := func() obj { // only a message of the chat has both
		m := textMsg(phone, "wamid.i1", "gizli", old)
		m["from_user_id"] = user
		return chunk(0, 2, 40, thread(phone, m))
	}
	links := map[string]func(h *harness){
		"address book": func(h *harness) { h.postApp("smb_app_state_sync", both()) },
		"chat":         func(h *harness) { h.postApp("history", inside()) },
		"echo": func(h *harness) {
			e := echo(phone, "wamid.e1", "gizli", time.Now().Add(-time.Hour))
			e["message_echoes"].([]any)[0].(obj)["to_user_id"] = user
			h.postApp("smb_message_echoes", e)
		},
	}
	for _, known := range []string{"phone", "user id"} {
		for link, say := range links {
			for _, when := range []string{"before", "after"} {
				if link == "echo" && when == "before" {
					continue // applied at once: not kept
				}
				t.Run(known+"/"+link+"/"+when, func(t *testing.T) {
					h := newHarness(t)
					token, _ := h.coexConnect()
					first, second := thread(phone, textMsg(phone, "wamid.x1", "gizli", old)), threadByID(user, "wamid.x2", old)
					if known == "user id" {
						first, second = second, first
					}
					h.fromApp("history", chunk(0, 1, 30, first))
					id := h.str(`SELECT id::text FROM contacts`)
					if when == "before" {
						say(h)
					}
					h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + id + "?erase=true", token: token}), 204, "")
					before := h.str(`SELECT min(forgotten_at)::text FROM coexistence_forgotten`)
					if when == "after" {
						say(h)
					}
					h.drain()
					h.want(2, tombstones)
					h.want(2, tombstones+` WHERE forgotten_at = $1::timestamptz`, before)
					h.fromApp("history", chunk(1, 1, 100, second, thread("905550000062", textMsg("905550000062", "wamid.x3", "açık", old))))
					h.want(1, `SELECT count(*) FROM contacts`)
					h.want(0, `SELECT count(*) FROM messages WHERE body = 'gizli'`)
					h.want(0, rawRows)
				})
			}
		}
	}
}

// Who is a contact again after a new message is also found by the name
// only that message gave: the old chats under it still do not return.
func TestOldChatsOfAPersonWhoWroteAgain(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	phone, user := "905550000063", "US.6301"
	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{person(phone, "A", "add")}})
	h.deleteContact(token, phone)
	h.webhookTP(whatsapptest.InboundFrom(testPNID, whatsapptest.Sender{WaID: phone, UserID: user}, "wamid.n1", "Merhaba", time.Now()))
	h.fromApp("history", chunk(0, 1, 100, threadByID(user, "wamid.n2", time.Now().AddDate(0, 0, -2))))
	h.want(1, `SELECT count(*) FROM contacts`)
	h.want(1, `SELECT count(*) FROM messages`)
}

// Taking a person out of what is kept must not take out everybody the
// business wrote to: its own number is in every message.
func TestDeletionDoesNotFollowTheBusinessNumber(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	gone, stays := "905550000064", "905550000065"
	old := time.Now().AddDate(0, 0, -2)
	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{person(gone, "A", "add")}})
	out := func(to, wamid string) obj {
		m := textMsg(bizPhone, wamid, "biz", old)
		m["to"], m["from_user_id"], m["to_user_id"] = to, "US.biz", "US."+to
		return m
	}
	h.postApp("history", chunk(0, 1, 100, thread(gone, out(gone, "wamid.o1")), thread(stays, out(stays, "wamid.o2"))))
	h.deleteContact(token, gone)
	h.want(2, tombstones)
	h.drain()
	h.want(1, `SELECT count(*) FROM messages`)
	h.want(1, `SELECT count(*) FROM contacts WHERE phone_e164 = '+`+stays+`'`)
}

// A reply names whom it quotes: the business in a customer's, the customer
// in the business's. Nobody is taken for the person they quote.
func TestQuotesSayNothingAboutWhoSomebodyIs(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	gone, stays, third := "905550000041", "905550000042", "905550000043"
	old := time.Now().AddDate(0, 0, -2)
	quoting := func(m obj, author string) obj {
		m["context"] = obj{"from": author, "id": "wamid.quoted"}
		return m
	}
	reply := func(from, wamid, body string) {
		b := whatsapptest.InboundReply(testPNID, from, wamid, "wamid.quoted", body, time.Now())
		h.webhookTP(bytes.ReplaceAll(b, []byte("15550000000"), []byte(bizPhone)))
	}
	reply(gone, "wamid.q1", "gizli canlı")
	reply(stays, "wamid.q2", "açık canlı")
	v := chunk(0, 1, 50, thread(gone, quoting(textMsg(gone, "wamid.q3", "gizli", old), bizPhone)),
		thread(stays, quoting(textMsg(stays, "wamid.q4", "açık", old), bizPhone), quoting(textMsg(stays, "wamid.q5", "açık", old), gone)),
		thread(third, quoting(textMsg(third, "wamid.q6", "açık", old), bizPhone)))
	e := echo(stays, "wamid.q7", "açık", old)["message_echoes"].([]any)[0].(obj)
	v["message_echoes"] = []any{quoting(e, stays)}
	h.postApp("history", v)
	h.deleteContact(token, gone)
	h.want(1, tombstones)
	h.want(1, `SELECT count(*) FROM webhook_forget`)
	h.drain()
	h.cleanWebhooks()
	h.want(1, `SELECT count(*) FROM webhook_events WHERE body::text LIKE '%açık canlı%'`)
	h.want(0, `SELECT count(*) FROM webhook_events WHERE body::text LIKE '%gizli%'`)
	live := echo(stays, "wamid.q8", "açık", time.Now().Add(time.Second))
	quoting(live["message_echoes"].([]any)[0].(obj), stays)
	h.fromApp("smb_message_echoes", live)
	h.fromApp("history", chunk(1, 1, 100, thread(gone, quoting(textMsg(gone, "wamid.q9", "gizli", old), bizPhone)),
		thread(stays, quoting(textMsg(stays, "wamid.q10", "açık", old), bizPhone))))
	h.want(6, `SELECT count(*) FROM messages m JOIN contacts c ON c.id = m.contact_id WHERE m.body = 'açık'`)
	h.want(5, `SELECT count(*) FROM messages m JOIN contacts c ON c.id = m.contact_id WHERE m.body = 'açık' AND c.phone_e164 = '+`+stays+`'`)
	h.want(0, `SELECT count(*) FROM messages WHERE body LIKE 'gizli%'`)
	h.want(2, `SELECT count(*) FROM contacts`)
	h.want(0, rawRows)
}

// The business's own number can be in its address book. Deleting that
// contact does not remember the number: every echo comes from it.
func TestDeletedContactWithTheBusinessNumber(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	p := person(bizPhone, "Dükkan", "add")
	p["contact"].(obj)["user_id"] = "US.4401"
	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{p}})
	c := "905550000044"
	old := time.Now().AddDate(0, 0, -2)
	v := chunk(0, 1, 100)
	v["message_echoes"] = echo(c, "wamid.w1", "açık", old)["message_echoes"]
	h.postApp("history", v)
	h.deleteContact(token, bizPhone)
	h.want(1, tombstones) // the user id
	h.drain()
	h.fromApp("smb_message_echoes", echo(c, "wamid.w2", "açık", time.Now().Add(time.Second)))
	h.want(2, `SELECT count(*) FROM messages WHERE body = 'açık'`)
}

// A person has few names. A long chain is a mistake in the data: then only
// the names the contact has are used.
func TestLongChainsOfNamesAreNotFollowed(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	gone := "905550000045"
	h.fromApp("smb_app_state_sync", obj{"state_sync": []any{person(gone, "A", "add")}})
	entry := func(phone, user string) obj {
		p := person(phone, "B", "add")
		p["contact"].(obj)["user_id"] = user
		return p
	}
	items := []any{entry(gone, "US.4500")}
	for i := range 12 {
		phone := fmt.Sprintf("9055500046%02d", i)
		items = append(items, entry(phone, fmt.Sprintf("US.45%02d", i)), entry(phone, fmt.Sprintf("US.45%02d", i+1)))
	}
	h.postApp("smb_app_state_sync", obj{"state_sync": items})
	h.deleteContact(token, gone)
	h.want(1, tombstones)
	h.want(1, rawRows+` WHERE jsonb_array_length(value->'state_sync') = 24`)
}

// A person is remembered for the raw webhooks until a whole pass saw them:
// one deleted, or a webhook processed, while a pass runs waits for the next.
func TestWebhookCleanUpKeepsWhatItDidNotSee(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	a, b := "905550000066", "905550000067"
	h.inbound(a, "wamid.a", "gizli a", time.Now())
	h.inbound(b, "wamid.b", "gizli b", time.Now())
	h.exec(`UPDATE webhook_events SET status = 'pending' WHERE body::text LIKE '%gizli a%'`)
	h.deleteContact(owner, a)
	if _, err := h.owner.Exec(h.ctx(), `CREATE FUNCTION test_meanwhile() RETURNS trigger LANGUAGE plpgsql AS $$
		BEGIN UPDATE webhook_events SET status = 'failed' WHERE status = 'pending'; RETURN NEW; END $$;
		CREATE TRIGGER test_meanwhile AFTER UPDATE OF body ON webhook_events FOR EACH ROW EXECUTE FUNCTION test_meanwhile()`); err != nil {
		t.Fatal(err)
	}
	h.deleteContact(owner, b)
	h.cleanWebhooks() // a's webhook is processed during the pass
	h.want(1, `SELECT count(*) FROM webhook_events WHERE body::text LIKE '%gizli a%'`)
	h.cleanWebhooks()
	h.want(0, `SELECT count(*) FROM webhook_events WHERE body::text LIKE '%gizli%'`)
	h.want(0, `SELECT count(*) FROM webhook_forget`)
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
