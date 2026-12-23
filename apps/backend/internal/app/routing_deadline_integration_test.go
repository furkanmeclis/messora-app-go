//go:build integration

package app

import (
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/departments"
)

// pendingConversation is a customer message in Departments mode whose
// routing task has not run (the outbox rows stay unsent).
func pendingConversation(t *testing.T) (h *harness, conv, sales string) {
	h, _, sales, _, _ = routingMode(t)
	h.inbound(testCustomer, "wamid.pend1", "fiyat nedir?", time.Now())
	conv = h.conversationOf(testCustomer)
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_state = 'pending'`, conv); n != 1 {
		t.Fatal("not pending")
	}
	for _, topic := range []string{departments.TypeRouteCap, departments.TypeRouteDeadline} {
		if n := h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = $1`, "task:"+topic); n != 1 {
			t.Fatalf("%s not scheduled: %d", topic, n)
		}
	}
	return h, conv, sales
}

func routePayload(conv string) []byte {
	return []byte(`{"conversation_id":"` + conv + `","message_id":"` + uuid.Nil.String() + `"}`)
}

func TestReplyCapResumesInbound(t *testing.T) {
	h, conv, _ := pendingConversation(t)
	if err := h.svc.router.HandleReplyCap(h.ctx(), routePayload(conv)); err != nil {
		t.Fatal(err)
	}
	if n := h.evaluations(); n != 1 {
		t.Fatalf("automations after the cap: %d", n)
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_state = 'pending' AND routing_resumed_at IS NOT NULL`, conv); n != 1 {
		t.Fatal("not marked resumed")
	}
	// A message while still pending is no longer held.
	h.inbound(testCustomer, "wamid.pend2", "fiyat?", time.Now())
	if n := h.evaluations(); n != 2 {
		t.Fatalf("held after the cap: %d", n)
	}
	// The cap again and the placement resume nothing more.
	if err := h.svc.router.HandleReplyCap(h.ctx(), routePayload(conv)); err != nil {
		t.Fatal(err)
	}
	if err := h.svc.router.HandleRoute(h.ctx(), routePayload(conv)); err != nil {
		t.Fatal(err)
	}
	if n := h.evaluations(); n != 2 {
		t.Fatalf("resumed twice: %d", n)
	}
	if n := h.count(`SELECT count(*) FROM conversation_transfers WHERE conversation_id = $1 AND kind = 'route' AND detail ? 'resumed_at'`, conv); n != 1 {
		t.Fatal("placement does not record resumed_at")
	}
}

func TestRouteDeadlinePlacesInDefault(t *testing.T) {
	h, conv, sales := pendingConversation(t)
	if err := h.svc.router.HandleRouteDeadline(h.ctx(), routePayload(conv)); err != nil {
		t.Fatal(err)
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_state = 'placed' AND routing_reason = 'default' AND department_id = $2`,
		conv, sales); n != 1 {
		t.Fatal("not placed in the default")
	}
	if n := h.count(`SELECT count(*) FROM conversation_transfers WHERE conversation_id = $1 AND detail->>'timed_out' = 'true'`, conv); n != 1 {
		t.Fatal("no timed_out transfer")
	}
	if n := h.evaluations(); n != 1 {
		t.Fatalf("held messages after the deadline: %d", n)
	}
}

func TestDeadlineNoopWhenPlaced(t *testing.T) {
	h, conv, _ := pendingConversation(t)
	if err := h.svc.router.HandleRoute(h.ctx(), routePayload(conv)); err != nil {
		t.Fatal(err)
	}
	if err := h.svc.router.HandleRouteDeadline(h.ctx(), routePayload(conv)); err != nil {
		t.Fatal(err)
	}
	if err := h.svc.router.HandleReplyCap(h.ctx(), routePayload(conv)); err != nil {
		t.Fatal(err)
	}
	if n := h.count(`SELECT count(*) FROM conversation_transfers WHERE conversation_id = $1`, conv); n != 1 {
		t.Fatalf("transfers: %d", n)
	}
	if n := h.evaluations(); n != 1 {
		t.Fatalf("evaluations: %d", n)
	}
}
