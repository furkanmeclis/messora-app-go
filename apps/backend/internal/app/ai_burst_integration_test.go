//go:build integration

package app

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// strictEnd refuses a request that ends with the business's own message, as
// providers do.
func strictEnd(next func(ai.Request) (ai.Response, error)) func(ai.Request) (ai.Response, error) {
	return func(req ai.Request) (ai.Response, error) {
		for i := len(req.Messages) - 1; i >= 0; i-- {
			switch req.Messages[i].Role {
			case ai.RoleOperatorNote:
				continue
			case ai.RoleUser:
				return next(req)
			}
			break
		}
		return ai.Response{}, &ai.Error{Kind: ai.KindBadRequest, Status: 400, Message: "the conversation must end with a user message"}
	}
}

func lastCustomerText(req ai.Request) string {
	out := ""
	for _, m := range req.Messages {
		if m.Role == ai.RoleUser {
			out = m.Text
		}
	}
	return out
}

// The customer writes again while the AI composes: one reply to both.
func TestAICustomerWritesWhileTheAIComposes(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	wrote := false
	env.script.answer(strictEnd(func(req ai.Request) (ai.Response, error) {
		if !wrote {
			wrote = true
			h.inbound(testCustomer, "wamid.w2", "Bir de renk seçeneği var mı?", time.Now())
			return aiReply("Evet, stokta var.", 0.9, "stock")(req)
		}
		return aiReply("Stokta var, üç rengi bulunuyor.", 0.9, "stock")(req)
	}))
	h.say("wamid.w1", "Bu ürün stokta var mı?")
	turns := env.script.turns()
	if len(turns) != 2 || lastCustomerText(turns[1]) != "Bir de renk seçeneği var mı?" {
		t.Fatalf("turns: %d", len(turns))
	}
	if sent := h.metaTexts(); len(sent) != 1 || !strings.Contains(sent[0], "üç rengi") {
		t.Fatalf("sent: %v", sent)
	}
	if n := len(h.handoffs(env.owner, h.conversationOf(testCustomer))); n != 0 {
		t.Fatalf("handed over %d times", n)
	}
}

// A customer who has been waiting for long gets the reply although they keep
// writing. It is stored after a message it does not know; that message is
// answered too, once.
func TestAIReplyStoredAfterANewerMessage(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	wrote := false
	env.script.answer(strictEnd(func(req ai.Request) (ai.Response, error) {
		if !wrote {
			wrote = true
			h.inbound(testCustomer, "wamid.l2", "Kargo kaç gün sürer?", time.Now())
			return aiReply("Evet, stokta var.", 0.9, "stock")(req)
		}
		return aiReply("Kargo iki gün sürer.", 0.9, "shipping")(req)
	}))
	h.inbound(testCustomer, "wamid.l1", "Bu ürün stokta var mı?", time.Now())
	if _, err := h.pool.Exec(h.ctx(), "UPDATE messages SET created_at = now() - interval '2 minutes' WHERE wamid = 'wamid.l1'"); err != nil {
		t.Fatal(err)
	}
	h.drain()
	turns := env.script.turns()
	if len(turns) != 2 {
		t.Fatalf("turns: %d", len(turns))
	}
	var thread []string
	for _, m := range turns[1].Messages {
		thread = append(thread, string(m.Role)+":"+m.Text)
	}
	if len(thread) != 3 || !strings.HasPrefix(thread[1], "assistant:") || thread[2] != "user:Kargo kaç gün sürer?" {
		t.Fatalf("second turn: %q", thread)
	}
	if sent := h.metaTexts(); len(sent) != 2 || !strings.Contains(sent[0], "stokta") || !strings.Contains(sent[1], "iki gün") {
		t.Fatalf("sent: %v", sent)
	}
	if n := len(h.handoffs(env.owner, h.conversationOf(testCustomer))); n != 0 {
		t.Fatalf("handed over %d times", n)
	}
}

// A reaction right after a question starts no turn: the question keeps its own.
func TestAIAnswersAQuestionFollowedByAReaction(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	h.inbound(testCustomer, "wamid.q1", "Kargom nerede?", time.Now())
	if _, err := h.pool.Exec(h.ctx(), `INSERT INTO messages (tenant_id, phone_number_id, contact_id, direction, wamid, type, body, status, source)
		SELECT tenant_id, phone_number_id, contact_id, 'inbound', 'wamid.q2', 'reaction', '👍', 'received', 'webhook' FROM messages WHERE wamid = 'wamid.q1'`); err != nil {
		t.Fatal(err)
	}
	h.drain()
	if n := len(env.script.turns()); n != 1 || len(h.metaTexts()) != 1 {
		t.Fatalf("turns %d, sent %d", n, len(h.metaTexts()))
	}
}

// CancelPendingReply drops a turn that waits and one being composed; the
// next message is answered again.
func TestAICancelPendingReply(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	cancel := func() {
		if err := pgx.BeginFunc(h.ctx(), h.pool, func(tx pgx.Tx) error {
			return h.svc.inbox.CancelPendingReply(context.WithoutCancel(h.ctx()), tx, db.New(tx), uuid.MustParse(h.conversationOf(testCustomer)))
		}); err != nil {
			t.Error(err)
		}
	}
	h.inbound(testCustomer, "wamid.c1", "Merhaba", time.Now())
	cancel()
	h.drain()
	if len(env.script.turns()) != 0 || len(h.metaTexts()) != 0 {
		t.Fatal("a cancelled turn ran")
	}
	env.script.answer(func(req ai.Request) (ai.Response, error) {
		cancel()
		return aiReply("Geç kaldı.", 0.9, "x")(req)
	})
	h.say("wamid.c2", "Orada mısınız?")
	if len(env.script.turns()) != 1 || len(h.metaTexts()) != 0 {
		t.Fatalf("sent %v", h.metaTexts())
	}
	if c := h.conversation(env.owner, h.conversationOf(testCustomer)); c["owner_type"] != "ai" || c["ai_status"] == "thinking" {
		t.Fatalf("conversation: %v %v", c["owner_type"], c["ai_status"])
	}
	env.script.answer(aiReply("Buradayım.", 0.9, "x"))
	h.say("wamid.c3", "Alo?")
	if sent := h.metaTexts(); len(sent) != 1 || !strings.Contains(sent[0], "Buradayım") {
		t.Fatalf("sent %v", sent)
	}

	// All conversations of a number at once; another number's stay.
	ofNumber := func(id string) {
		if err := pgx.BeginFunc(h.ctx(), h.pool, func(tx pgx.Tx) error {
			return h.svc.inbox.CancelPendingRepliesOfNumber(h.ctx(), tx, db.New(tx), uuid.MustParse(id))
		}); err != nil {
			t.Fatal(err)
		}
	}
	h.inbound(testCustomer, "wamid.c4", "Bir soru", time.Now())
	h.inbound("905551112244", "wamid.c5", "Bir soru daha", time.Now())
	ofNumber(env.phoneID)
	h.drain()
	if n := len(h.metaTexts()); n != 1 {
		t.Fatalf("cancelled replies were sent: %d", n)
	}
	h.inbound(testCustomer, "wamid.c6", "Hâlâ bekliyorum", time.Now())
	ofNumber(uuid.NewString())
	h.drain()
	if n := len(h.metaTexts()); n != 2 {
		t.Fatalf("sent %d", n)
	}
}
