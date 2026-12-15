//go:build integration

package app

import (
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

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
