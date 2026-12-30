//go:build integration

package app

import (
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// paced is setupAI with a profile that answers after 30 to 60 seconds, and
// a clock for the replies that wait.
func (h *harness) paced(typing bool) (aiEnv, func(time.Duration)) {
	h.t.Helper()
	env := h.setupAI(map[string]any{"reply_pace": map[string]any{"enabled": true, "min_seconds": 30, "max_seconds": 60, "by_length": false, "typing": typing}})
	var skip time.Duration
	h.svc.inbox.SetClock(func() time.Time { return time.Now().Add(skip) })
	return env, func(d time.Duration) {
		h.t.Helper()
		skip += d
		h.due()
	}
}

// due runs everything that waits in the outbox.
func (h *harness) due() {
	h.t.Helper()
	if _, err := h.pool.Exec(h.ctx(), "UPDATE outbox_events SET available_at = now() WHERE available_at > now()"); err != nil {
		h.t.Fatal(err)
	}
	h.drain()
}

func (h *harness) heldReplies() int { return h.count("SELECT count(*) FROM ai_held_replies") }

func TestAIReplyWaitsForItsTime(t *testing.T) {
	h := newHarness(t)
	env, pass := h.paced(false)
	h.inbound(testCustomer, "wamid.p1", "Kargom nerede?", time.Now())
	if n := h.count("SELECT count(*) FROM outbox_events WHERE topic = 'task:ai:reply' AND available_at > now() + interval '10 seconds'"); n != 1 {
		t.Fatal("the AI does not wait for the customer to finish")
	}
	h.due()
	if len(env.script.turns()) != 1 || len(h.metaTexts()) != 0 || h.heldReplies() != 1 {
		t.Fatalf("turns %d, sent %d, held %d", len(env.script.turns()), len(h.metaTexts()), h.heldReplies())
	}
	id := h.conversationOf(testCustomer)
	if c := h.conversation(env.owner, id); c["ai_status"] != "thinking" {
		t.Fatalf("status %v", c["ai_status"])
	}
	var msg uuid.UUID
	if err := h.pool.QueryRow(h.ctx(), "SELECT message_id FROM ai_held_replies").Scan(&msg); err != nil {
		t.Fatal(err)
	}
	// Too early, and the turn's task comes again: nothing is sent or composed twice.
	if err := h.svc.inbox.HandleHeldReply(h.ctx(), msg); err != nil {
		t.Fatal(err)
	}
	if err := h.svc.inbox.HandleAIReply(h.ctx(), uuid.MustParse(id), msg); err != nil {
		t.Fatal(err)
	}
	if len(env.script.turns()) != 1 || len(h.metaTexts()) != 0 {
		t.Fatal("sent early or composed again")
	}
	pass(61 * time.Second)
	sent := h.metaTexts()
	if len(sent) != 1 || !strings.Contains(sent[0], "yarın yola") || !hasDisclosure(sent[0]) || h.heldReplies() != 0 {
		t.Fatalf("sent %v, held %d", sent, h.heldReplies())
	}
	if c := h.conversation(env.owner, id); c["ai_status"] != "idle" {
		t.Fatalf("status %v", c["ai_status"])
	}
	if err := h.svc.inbox.HandleHeldReply(h.ctx(), msg); err != nil {
		t.Fatal(err)
	}
	h.due()
	if len(h.metaTexts()) != 1 {
		t.Fatal("sent twice")
	}
}

func TestAIReplyShowsTypingWhileItWaits(t *testing.T) {
	h := newHarness(t)
	_, pass := h.paced(true)
	h.inbound(testCustomer, "wamid.t1", "Kargom nerede?", time.Now())
	h.due()
	if _, typing := h.markReads(); len(typing) == 0 || typing[0] != "wamid.t1" {
		t.Fatalf("typing indicators: %v", typing)
	}
	if len(h.metaTexts()) != 0 {
		t.Fatal("sent early")
	}
	pass(61 * time.Second)
	if len(h.metaTexts()) != 1 {
		t.Fatalf("sent %d", len(h.metaTexts()))
	}
}

func TestAIHeldReplyIsDropped(t *testing.T) {
	for name, c := range map[string]struct {
		do    func(h *harness, env aiEnv, id string)
		sent  int // messages that reach the customer afterwards
		turns int
		owner string
	}{
		"the customer writes again": {func(h *harness, env aiEnv, _ string) {
			env.script.answer(aiReply("İki soruya tek cevap.", 0.9, "x"))
			h.inbound(testCustomer, "wamid.d2", "Bir de iade var mı?", time.Now())
		}, 1, 2, "ai"},
		"a person takes over": {func(h *harness, env aiEnv, id string) {
			h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + id + "/takeover", token: env.owner, body: map[string]any{}}), 200, "")
		}, 0, 1, "human"},
		"the conversation is closed": {func(h *harness, env aiEnv, id string) {
			h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + id + "/close", token: env.owner}), 200, "")
		}, 0, 1, ""},
		"cancelled": {func(h *harness, _ aiEnv, id string) {
			if err := pgx.BeginFunc(h.ctx(), h.pool, func(tx pgx.Tx) error {
				return h.svc.inbox.CancelPendingReply(h.ctx(), tx, db.New(tx), uuid.MustParse(id))
			}); err != nil {
				h.t.Fatal(err)
			}
		}, 0, 1, "ai"},
		"the AI is switched off": {func(h *harness, env aiEnv, _ string) {
			h.expect(h.do(call{method: "PUT", path: "/api/v1/ai/settings", token: env.owner, body: aiSettings(false, nil)}), 200, "")
		}, 0, 1, "human"},
		"the window closed": {func(h *harness, _ aiEnv, id string) {
			if _, err := h.pool.Exec(h.ctx(), "UPDATE conversations SET last_inbound_at = now() - interval '25 hours' WHERE id = $1", id); err != nil {
				h.t.Fatal(err)
			}
		}, 0, 1, "human"},
	} {
		t.Run(name, func(t *testing.T) {
			h := newHarness(t)
			env, pass := h.paced(false)
			h.inbound(testCustomer, "wamid.d1", "Kargom nerede?", time.Now())
			h.due()
			id := h.conversationOf(testCustomer)
			if h.heldReplies() != 1 {
				t.Fatal("nothing waits")
			}
			c.do(h, env, id)
			pass(61 * time.Second)
			pass(61 * time.Second)
			if n := len(h.metaTexts()); n != c.sent || h.heldReplies() != 0 || len(env.script.turns()) != c.turns {
				t.Fatalf("sent %d, held %d, turns %d", n, h.heldReplies(), len(env.script.turns()))
			}
			conv := h.conversation(env.owner, id)
			if (c.owner != "" && conv["owner_type"] != c.owner) || conv["ai_status"] == "thinking" {
				t.Fatalf("owner %v, status %v", conv["owner_type"], conv["ai_status"])
			}
			if name == "the customer writes again" {
				if last := env.script.turns()[1]; last.Messages[len(last.Messages)-1].Role != ai.RoleUser || !strings.Contains(h.metaTexts()[0], "tek cevap") {
					t.Fatalf("answer %v", h.metaTexts())
				}
			}
		})
	}
}

func TestAIReplyPaceSettings(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	path := "/api/v1/ai/profiles/" + env.profileID
	get := func() map[string]any {
		r := h.do(call{method: "GET", path: path, token: env.owner})
		h.expect(r, 200, "")
		return r.data()["reply_pace"].(map[string]any)
	}
	if get()["enabled"] != false {
		t.Fatalf("on by default: %v", get())
	}
	put := func(pace any) resp {
		body := map[string]any{"name": "Destek", "phone_number_id": env.phoneID, "auto_reply": true}
		if pace != nil {
			body["reply_pace"] = pace
		}
		return h.do(call{method: "PUT", path: path, token: env.owner, body: body})
	}
	h.expect(put(map[string]any{"enabled": true, "min_seconds": 8, "max_seconds": 25, "by_length": true, "typing": false}), 200, "")
	h.expect(put(nil), 200, "") // a client that does not know the setting keeps it
	if p := get(); p["enabled"] != true || p["min_seconds"] != float64(8) || p["max_seconds"] != float64(25) || p["typing"] != false {
		t.Fatalf("stored: %v", p)
	}
	for _, bad := range []map[string]any{
		{"enabled": true, "min_seconds": 30, "max_seconds": 10, "by_length": true, "typing": true},
		{"enabled": true, "min_seconds": 0, "max_seconds": 600, "by_length": true, "typing": true},
	} {
		if r := put(bad); r.status != 422 && r.status != 400 {
			t.Fatalf("%v accepted: %d", bad, r.status)
		}
	}
}
