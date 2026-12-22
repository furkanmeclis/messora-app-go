//go:build integration

package app

import (
	"context"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
)

// routingEnv is a workspace with an active message_received automation
// and the AI's inbound hook replaced by a counter.
type routingEnv struct {
	h        *harness
	owner    string
	aiCalls  int
	inputs   []messaging.RoutingInput
	deferred bool
}

func newRoutingEnv(t *testing.T) *routingEnv {
	h := newHarness(t)
	owner, _ := h.connect()
	env := &routingEnv{h: h, owner: owner}
	h.automation(owner, map[string]any{"name": "Price", "active": true, "trigger_type": "message_received",
		"trigger": map[string]any{"match": "contains", "keywords": []string{"fiyat"}},
		"steps":   []any{map[string]any{"type": "add_tag", "tag": "asked-price"}}})
	h.svc.messaging.SetInboundHook(func(context.Context, pgx.Tx, *db.Queries, db.Conversation, db.Message) error {
		env.aiCalls++
		return nil
	})
	h.svc.messaging.SetRoutingHook(func(_ context.Context, _ pgx.Tx, _ *db.Queries, _ db.Conversation, _ db.Message, in messaging.RoutingInput) (bool, error) {
		env.inputs = append(env.inputs, in)
		return env.deferred, nil
	})
	t.Cleanup(func() { h.svc.messaging.SetRoutingHook(nil) })
	return env
}

func (e *routingEnv) evaluations() int {
	return e.h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:automation:evaluate'`)
}

func (e *routingEnv) resume(conv string) int {
	e.h.t.Helper()
	ctx := e.h.ctx()
	tx, err := e.h.pool.Begin(ctx)
	if err != nil {
		e.h.t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := db.New(tx)
	c, err := q.GetConversation(ctx, mustUUID(conv))
	if err != nil {
		e.h.t.Fatal(err)
	}
	n, err := e.h.svc.messaging.ResumeInbound(ctx, tx, q, c)
	if err != nil {
		e.h.t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		e.h.t.Fatal(err)
	}
	return n
}

func TestDeferredSkipsTriggersAndAI(t *testing.T) {
	env := newRoutingEnv(t)
	env.deferred = true
	env.h.inbound(testCustomer, "wamid.rt1", "fiyat nedir?", time.Now())
	if n := env.evaluations(); n != 0 || env.aiCalls != 0 {
		t.Fatalf("deferred: %d evaluations, %d AI calls", n, env.aiCalls)
	}
	if n := env.h.count(`SELECT count(*) FROM messages WHERE wamid = 'wamid.rt1'`); n != 1 {
		t.Fatal("message not stored")
	}
	if len(env.inputs) != 1 || !env.inputs[0].NewContact || env.inputs[0].Reopened {
		t.Fatalf("input: %+v", env.inputs)
	}
	// Without deferral the message goes on at once.
	env.deferred = false
	env.h.inbound(testCustomer, "wamid.rt2", "fiyat?", time.Now())
	if n := env.evaluations(); n != 1 || env.aiCalls != 1 {
		t.Fatalf("not deferred: %d evaluations, %d AI calls", n, env.aiCalls)
	}
}

func TestResumeInboundEmitsOnce(t *testing.T) {
	env := newRoutingEnv(t)
	env.deferred = true
	env.h.inbound(testCustomer, "wamid.rr1", "fiyat nedir?", time.Now().Add(-time.Second))
	env.h.inbound(testCustomer, "wamid.rr2", "fiyat?", time.Now())
	conv := env.h.conversationOf(testCustomer)
	if n := env.resume(conv); n != 2 {
		t.Fatalf("resumed %d", n)
	}
	if n := env.resume(conv); n != 0 {
		t.Fatalf("resumed again: %d", n)
	}
	if n := env.evaluations(); n != 2 || env.aiCalls != 2 {
		t.Fatalf("after resume: %d evaluations, %d AI calls", n, env.aiCalls)
	}
}

func TestHookSeesReopen(t *testing.T) {
	env := newRoutingEnv(t)
	env.h.inbound(testCustomer, "wamid.ro1", "merhaba", time.Now().Add(-time.Hour))
	conv := env.h.conversationOf(testCustomer)
	closed := time.Now().Add(-30 * time.Minute).UTC().Truncate(time.Microsecond)
	env.h.ownerExec(`UPDATE conversations SET status = 'closed', closed_at = $2 WHERE id = $1`, conv, closed)
	env.h.inbound(testCustomer, "wamid.ro2", "yine ben", time.Now())
	if len(env.inputs) != 2 {
		t.Fatalf("inputs: %+v", env.inputs)
	}
	in := env.inputs[1]
	if !in.Reopened || in.PrevClosedAt == nil || !in.PrevClosedAt.Equal(closed) || in.NewContact {
		t.Fatalf("reopen input: %+v", in)
	}
}
