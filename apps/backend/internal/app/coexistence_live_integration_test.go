//go:build integration

package app

import (
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
)

// A message that comes both with the chat history and live, and automatic
// answers that waited while a person answered from the phone.

// The history had it first: it is a new message all the same, once.
func TestLiveMessageAfterItsHistoryCopy(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	h.automation(token, map[string]any{"name": "Hepsi", "active": true, "trigger_type": "message_received", "trigger": map[string]any{"match": "any"},
		"steps": []any{map[string]any{"type": "add_tag", "tag": "yazdi"}}})
	h.exec(`INSERT INTO contacts (phone_e164, marketing_consent, marketing_consent_source, service_consent) VALUES ('+` + testCustomer + `', 'opted_in', 'manual', 'opted_in')`)
	now := time.Now()
	h.fromApp("history", chunk(0, 1, 100, thread(testCustomer, textMsg(testCustomer, "wamid.s0", "Eski", now.Add(-48*time.Hour)), textMsg(testCustomer, "wamid.s1", "STOP", now))))
	h.want(1, `SELECT count(*) FROM conversations WHERE status = 'closed' AND unread_count = 0`)
	h.want(1, `SELECT count(*) FROM contacts WHERE marketing_consent = 'opted_in'`)
	for _, name := range []string{"Ayşe", "Ayşe again"} { // two bodies, one message
		h.webhookTP(whatsapptest.InboundText(testPNID, testCustomer, "wamid.s1", "STOP", name, now))
		h.drain()
	}
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.s1' AND source = 'webhook' AND direction = 'inbound'`)
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.s0' AND source = 'history'`)
	// The last message is the confirmation of the opt-out.
	h.want(1, `SELECT count(*) FROM conversations v JOIN messages m ON m.id = v.last_message_id
		WHERE v.status <> 'closed' AND v.unread_count = 1 AND m.source = 'automation' AND v.last_inbound_at > now() - interval '1 hour'`)
	h.want(1, `SELECT count(*) FROM contacts WHERE marketing_consent = 'opted_out'`)
	h.want(1, `SELECT count(*) FROM automation_runs`)
	if !h.hasTag(testCustomer, "yazdi") {
		t.Fatal("the automation did not run")
	}
	// The history sent once more changes nothing.
	h.fromApp("history", chunk(0, 2, 100, thread(testCustomer, textMsg(testCustomer, "wamid.s1", "STOP", now))))
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.s1' AND source = 'webhook'`)
}

// An echo the history had first is the person's answer: the AI steps back.
func TestEchoAfterItsHistoryCopy(t *testing.T) {
	h := newHarness(t)
	e := h.setupAI(nil)
	h.coexOwnApp()
	at := time.Now()
	h.inbound(testCustomer, "wamid.q1", "Kargom nerede?", at)
	ev := echo(testCustomer, "wamid.e1", "Ben bakıyorum", at.Add(time.Second))
	h.ownAppEvent("history", chunk(0, 1, 100, thread(testCustomer, ev["message_echoes"].([]any)[0].(obj))))
	if err := h.svc.messaging.ImportCoexistence(h.ctx(), testPNID); err != nil {
		t.Fatal(err)
	}
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.e1' AND source = 'history'`)
	h.ownAppEvent("smb_message_echoes", ev)
	h.drain()
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.e1' AND source = 'phone' AND sent_by = 'phone'`)
	if h.aiMessages() != 0 || len(h.meta.Sent()) != 0 {
		t.Fatalf("answered over the person: %v", h.metaTexts())
	}
	if c := h.conversation(e.owner, h.conversationOf(testCustomer)); c["owner_type"] == "ai" {
		t.Fatalf("the AI still owns the conversation: %v", c)
	}
}

// Answers that were held while the account was disconnected, or that wait
// for another try, are not sent after a person answered from the phone;
// what a person wrote always is.
func TestHeldAutoRepliesAfterAPhoneReply(t *testing.T) {
	h := newHarness(t)
	h.setupAI(nil)
	h.coexOwnApp()
	at := time.Now().Add(-time.Minute)
	h.inbound(testCustomer, "wamid.q1", "Kargom nerede?", at)
	h.exec(`DELETE FROM outbox_events`)
	queue := func(body, status, source, by string) string {
		return h.str(`INSERT INTO messages (phone_number_id, contact_id, direction, type, body, payload, status, source, sent_by)
			SELECT phone_number_id, contact_id, 'outbound', 'text', $1, jsonb_build_object('messaging_product', 'whatsapp', 'type', 'text', 'text', jsonb_build_object('body', $1::text)), $2, $3, $4 FROM conversations RETURNING id::text`, body, status, source, by)
	}
	queue("AI tutulan", "held", "ai", "ai")
	queue("Kişi tutulan", "held", "panel", "user")
	h.ownAppEvent("smb_message_echoes", echo(testCustomer, "wamid.e1", "Ben bakıyorum", at.Add(5*time.Second)))
	h.want(1, `SELECT count(*) FROM messages WHERE body = 'AI tutulan' AND status = 'skipped' AND error_code = 'replied_from_phone'`)
	h.want(1, `SELECT count(*) FROM messages WHERE body = 'Kişi tutulan' AND status = 'held'`)

	// One that nobody dropped in time is checked again when it is sent.
	ai, person := queue("AI bekleyen", "pending", "ai", "ai"), queue("Kişi bekleyen", "pending", "panel", "user")
	for _, id := range []string{ai, person} {
		if err := h.deliver(id); err != nil {
			t.Fatal(err)
		}
	}
	h.want(1, `SELECT count(*) FROM messages WHERE id = $1 AND status = 'skipped' AND error_code = 'replied_from_phone'`, ai)
	if sent := h.metaTexts(); len(sent) != 1 || !strings.Contains(sent[0], "Kişi bekleyen") {
		t.Fatalf("sent: %v", sent)
	}
	// The customer wrote again: the next answer goes out.
	h.inbound(testCustomer, "wamid.q2", "Peki ne zaman?", time.Now())
	if err := h.deliver(queue("AI yeni", "pending", "ai", "ai")); err != nil {
		t.Fatal(err)
	}
	if sent := h.metaTexts(); len(sent) != 2 {
		t.Fatalf("sent: %v", sent)
	}
}

// A message deleted on the phone takes its file along, also while that is
// being downloaded.
func TestRevokeLeavesNoFile(t *testing.T) {
	h := newHarness(t)
	h.coexConnect()
	photo := func(wamid, media string) uuid.UUID {
		h.meta.AddMedia(media, "image/jpeg", []byte("\xff\xd8\xff fake"))
		h.fromApp("smb_message_echoes", obj{"message_echoes": []any{obj{"from": bizPhone, "to": testCustomer, "id": wamid, "timestamp": fmt.Sprint(time.Now().Unix()),
			"type": "image", "image": obj{"mime_type": "image/jpeg", "id": media}}}})
		return uuid.MustParse(h.str(`SELECT id::text FROM media_files WHERE meta_media_id = $1`, media))
	}
	gone := func(key string) {
		t.Helper()
		if f, _, err := h.svc.stores.Private.Get(h.ctx(), key); !errors.Is(err, storage.ErrNotFound) {
			if f != nil {
				_ = f.Close()
			}
			t.Fatalf("the file %s is still there: %v", key, err)
		}
	}
	id := photo("wamid.p1", "media-p1")
	if err := h.svc.messaging.DownloadMedia(h.ctx(), id); err != nil {
		t.Fatal(err)
	}
	h.want(1, `SELECT count(*) FROM media_files WHERE id = $1 AND status = 'stored' AND last_error IS NULL`, id)
	key := h.str(`SELECT storage_key FROM media_files WHERE id = $1`, id)
	h.fromApp("smb_message_echoes", obj{"message_echoes": []any{obj{"from": bizPhone, "to": testCustomer, "id": "wamid.r1", "timestamp": fmt.Sprint(time.Now().Unix()),
		"type": "revoke", "revoke": obj{"original_message_id": "wamid.p1"}}}})
	h.want(0, `SELECT count(*) FROM media_files`)
	h.drain()
	gone(key)

	id = photo("wamid.p2", "media-p2")
	tx, err := h.pool.Begin(h.ctx())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(h.ctx(), `DELETE FROM media_files WHERE id = $1`, id); err != nil {
		t.Fatal(err)
	}
	done := make(chan error)
	go func() { done <- h.svc.messaging.DownloadMedia(h.ctx(), id) }()
	time.Sleep(500 * time.Millisecond) // it waits for the row now
	if err := tx.Commit(h.ctx()); err != nil {
		t.Fatal(err)
	}
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	key = h.str(`SELECT payload->>'storage_key' FROM outbox_events WHERE topic = 'task:whatsapp:media_delete' AND published_at IS NULL`)
	h.drain()
	gone(key)
}

// An echo that comes after its history copy was deleted on the phone fetches
// no file.
func TestRevokedHistoryMessageGetsNoFile(t *testing.T) {
	h := newHarness(t)
	h.coexConnect()
	at := time.Now().Add(-time.Minute)
	m := obj{"from": bizPhone, "to": testCustomer, "id": "wamid.r1", "timestamp": fmt.Sprint(at.Unix()), "type": "media_placeholder"}
	h.fromApp("history", chunk(0, 1, 100, thread(testCustomer, m)))
	h.fromApp("smb_message_echoes", obj{"message_echoes": []any{obj{"from": bizPhone, "to": testCustomer, "id": "wamid.r2", "timestamp": fmt.Sprint(time.Now().Unix()),
		"type": "revoke", "revoke": obj{"original_message_id": "wamid.r1"}}}})
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.r1' AND revoked_at IS NOT NULL`)
	h.meta.AddMedia("media-r1", "image/jpeg", []byte("\xff\xd8\xff fake"))
	h.fromApp("smb_message_echoes", obj{"message_echoes": []any{obj{"from": bizPhone, "to": testCustomer, "id": "wamid.r1", "timestamp": fmt.Sprint(at.Unix()),
		"type": "image", "image": obj{"mime_type": "image/jpeg", "id": "media-r1"}}}})
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.r1' AND source = 'phone'`)
	h.want(0, `SELECT count(*) FROM media_files`)
}

// In a chat known by the user id, the customer's messages are theirs from
// whatever phone they wrote.
func TestHistoryOfACustomerWithTwoPhones(t *testing.T) {
	h := newHarness(t)
	h.coexConnect()
	at := time.Now().AddDate(0, 0, -3)
	msg := func(from, wamid string) obj {
		m := textMsg(from, wamid, "Merhaba", at)
		m["from_user_id"] = "US.7701"
		return m
	}
	h.fromApp("history", chunk(0, 1, 100, obj{"context": obj{"user_id": "US.7701"}, "messages": []any{msg("905550000077", "wamid.t1"), msg("905550000078", "wamid.t2"),
		textMsg(bizPhone, "wamid.t3", "Buyurun", at)}}))
	h.want(1, `SELECT count(*) FROM contacts`)
	h.want(2, `SELECT count(*) FROM messages WHERE direction = 'inbound'`)
	h.want(1, `SELECT count(*) FROM messages WHERE direction = 'outbound'`)
}

// ── What holds up an import ────────────────────────────────────────────────

// An error that is not about the data and keeps coming back for one part
// puts that part off: the number's other parts are imported.
func TestRepeatingErrorDoesNotBlockTheImport(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	bad, good := "905550000071", "905550000072"
	if _, err := h.owner.Exec(h.ctx(), `CREATE FUNCTION test_refuse() RETURNS trigger LANGUAGE plpgsql AS $$
		BEGIN IF NEW.phone_e164 = '+`+bad+`' THEN RAISE EXCEPTION 'not now' USING ERRCODE = '55006'; END IF; RETURN NEW; END $$;
		CREATE TRIGGER test_refuse BEFORE INSERT ON contacts FOR EACH ROW EXECUTE FUNCTION test_refuse()`); err != nil {
		t.Fatal(err)
	}
	at := time.Now().AddDate(0, 0, -3)
	h.postApp("history", chunk(0, 1, 50, thread(bad, textMsg(bad, "wamid.b1", "Eski", at))))
	h.postApp("history", chunk(0, 2, 100, thread(good, textMsg(good, "wamid.g1", "Eski", at))))
	failed := 0
	for range 10 { // the queue's retries
		if err := h.svc.messaging.ImportCoexistence(h.ctx(), testPNID); err == nil {
			break
		}
		failed++
		h.want(0, `SELECT count(*) FROM messages`)
		if st := h.importState(token); st["status"] == "done" {
			t.Fatal("done before every part was tried")
		}
	}
	if failed != 4 {
		t.Fatalf("%d errors before the part was put off", failed)
	}
	h.want(1, `SELECT count(*) FROM messages WHERE wamid = 'wamid.g1'`)
	h.want(1, `SELECT count(*) FROM coexistence_events WHERE attempts = 5 AND retry_at > now() AND last_error LIKE '%not now%'`)
	if _, err := h.owner.Exec(h.ctx(), `DROP TRIGGER test_refuse ON contacts; DROP FUNCTION test_refuse()`); err != nil {
		t.Fatal(err)
	}
	h.exec(`UPDATE coexistence_events SET retry_at = now()`)
	if err := h.svc.messaging.ImportCoexistence(h.ctx(), testPNID); err != nil {
		t.Fatal(err)
	}
	h.want(2, `SELECT count(*) FROM messages`)
	h.want(0, rawRows)
}

// An echo whose time has come does not wait for the whole history.
func TestDueEchoRunsBetweenHistoryParts(t *testing.T) {
	h := newHarness(t)
	h.coexConnect()
	add := func(field, retry string) {
		h.exec(`INSERT INTO coexistence_events (waba_id, phone_number_id, field, value, value_sha256, retry_at)
			VALUES ('1', $1, $2, '{}', sha256(uuidv7()::text::bytea), now() + $3::interval)`, testPNID, field, retry)
	}
	next := func() string {
		ev, err := db.New(h.pool).NextCoexistenceEvent(h.ctx(), testPNID)
		if err != nil {
			t.Fatal(err)
		}
		return ev.Field
	}
	add("history", "-1 second")
	add("smb_message_echoes", "1 hour")
	if f := next(); f != "history" {
		t.Fatalf("next: %s", f)
	}
	add("smb_message_echoes", "-1 second")
	if f := next(); f != "smb_message_echoes" {
		t.Fatalf("next: %s", f)
	}
}

// ── History that was declined ──────────────────────────────────────────────

// Meta tells a company that declined to share its history to disconnect and
// sign up again: the new onboarding asks for the history once more, and
// only for that.
func TestDeclinedHistoryIsAskedForAgain(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	h.wantSyncs(kindContacts, kindHistory)
	decline := obj{"history": []any{obj{"errors": []any{obj{"code": 2593109, "title": "History sync is turned off"}}}}}
	h.fromApp("history", decline)
	// The onboarding that was declined does not ask again by itself.
	h.later()
	h.watchdog()
	h.wantSyncs(kindContacts, kindHistory)

	h.meta.SignUpAgain(testPNID)
	again := h.onboard(token, coexBody(h.bizSignup(testWABA, testPNID), testWABA))
	wantOnboarding(t, again, "completed", "done", "")
	h.wantSyncs(kindContacts, kindHistory, kindHistory)
	wantSyncState(t, again, "transferred_earlier", "requested")
	if st := h.importState(token); st["status"] != "waiting" {
		t.Fatalf("import: %v", st)
	}
	c := "905550000081"
	h.fromApp("history", chunk(0, 1, 100, thread(c, textMsg(c, "wamid.h1", "Eski", time.Now().AddDate(0, 0, -3)))))
	if st := h.importState(token); st["status"] != "done" || st["messages"] != float64(1) {
		t.Fatalf("import: %v", st)
	}
	// Accepted and not declined: never again.
	third := h.onboard(token, coexBody(h.bizSignup(testWABA, testPNID), testWABA))
	wantSyncState(t, third, "transferred_earlier", "transferred_earlier")
	h.wantSyncs(kindContacts, kindHistory, kindHistory)
}

// Meta may say that the one request was made: that is shown, and the number
// works.
func TestDeclinedHistoryRefusedTheSecondTime(t *testing.T) {
	h := newHarness(t)
	token, _ := h.coexConnect()
	h.fromApp("history", obj{"history": []any{obj{"errors": []any{obj{"code": 2593109, "title": "History sync is turned off"}}}}})
	h.meta.SetSMBSyncError(whatsapp.SMBSyncHistory, 2593107)
	again := h.onboard(token, coexBody(h.bizSignup(testWABA, testPNID), testWABA))
	wantOnboarding(t, again, "completed", "done", "")
	wantSyncState(t, again, "transferred_earlier", "requested_elsewhere")
	h.later()
	h.watchdog()
	h.wantSyncs(kindContacts, kindHistory, kindHistory)
	if h.syncNotices() != 0 {
		t.Fatal("a notice about a history nobody can send")
	}
	if st := h.importState(token); st["status"] != "declined" {
		t.Fatalf("import: %v", st)
	}
}
