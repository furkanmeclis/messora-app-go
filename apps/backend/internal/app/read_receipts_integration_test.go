//go:build integration

package app

import (
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// markReads splits the receipts (and typing indicators) Meta got.
func (h *harness) markReads() (receipts, typing []string) {
	h.t.Helper()
	for _, c := range h.meta.MarkReads() {
		if c.Typing {
			typing = append(typing, c.WAMID)
		} else {
			receipts = append(receipts, c.WAMID)
		}
	}
	return receipts, typing
}

// Opening a conversation marks the newest customer message read at Meta;
// one call covers the earlier ones.
func TestMarkReadSendsLatestInbound(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	now := time.Now()
	h.inbound(testCustomer, "wamid.r-1", "one", now.Add(-3*time.Minute))
	h.inbound(testCustomer, "wamid.r-2", "two", now.Add(-2*time.Minute))
	h.inbound(testCustomer, "wamid.r-3", "three", now.Add(-time.Minute))
	conv := h.conversationOf(testCustomer)

	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/read", token: token}), 200, "")
	h.drain()

	receipts, typing := h.markReads()
	if len(receipts) != 1 || receipts[0] != "wamid.r-3" || len(typing) != 0 {
		t.Fatalf("receipts %v, typing %v", receipts, typing)
	}
	if c := h.meta.MarkReads()[0]; c.PhoneNumberID != testPNID || c.Token != testToken {
		t.Fatalf("receipt sent as %+v", c)
	}

	// Nothing new arrived: opening again sends nothing more.
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/read", token: token}), 200, "")
	h.drain()
	if receipts, _ := h.markReads(); len(receipts) != 1 {
		t.Fatalf("second open sent %v", receipts)
	}

	// A new customer message is receipted the next time.
	h.inbound(testCustomer, "wamid.r-4", "four", time.Now())
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/read", token: token}), 200, "")
	h.drain()
	if receipts, _ := h.markReads(); len(receipts) != 2 || receipts[1] != "wamid.r-4" {
		t.Fatalf("receipts %v", receipts)
	}
}

// Meta only accepts receipts for messages younger than 30 days.
func TestMarkReadSkipsOlderThan30Days(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.inbound(testCustomer, "wamid.old-1", "old", time.Now().Add(-31*24*time.Hour))
	conv := h.conversationOf(testCustomer)

	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/read", token: token}), 200, "")
	h.drain()
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/typing", token: token}), 204, "")
	if n := len(h.meta.MarkReads()); n != 0 {
		t.Fatalf("%d calls for a message older than 30 days", n)
	}
}

// A company can turn the blue ticks (and typing) off.
func TestMarkReadRespectsTenantSetting(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	r := h.do(call{method: "GET", path: "/api/v1/settings", token: token})
	h.expect(r, 200, "")
	if r.data()["send_read_receipts"] != true {
		t.Fatalf("default: %s", r.raw)
	}
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings", token: token, body: map[string]any{"send_read_receipts": false}}), 200, "")
	h.inbound(testCustomer, "wamid.off-1", "hi", time.Now())
	conv := h.conversationOf(testCustomer)

	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/read", token: token}), 200, "")
	h.drain()
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/typing", token: token}), 204, "")
	if n := len(h.meta.MarkReads()); n != 0 {
		t.Fatalf("%d calls with read receipts off", n)
	}
	// Back on: the next open sends.
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings", token: token, body: map[string]any{"send_read_receipts": true}}), 200, "")
	h.inbound(testCustomer, "wamid.off-2", "again", time.Now())
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/read", token: token}), 200, "")
	h.drain()
	if receipts, _ := h.markReads(); len(receipts) != 1 || receipts[0] != "wamid.off-2" {
		t.Fatalf("receipts %v", receipts)
	}
}

// The indicator is sent at most once per 20 seconds per conversation (it
// lasts 25).
func TestTypingThrottled(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.inbound(testCustomer, "wamid.t-1", "hi", time.Now())
	conv := h.conversationOf(testCustomer)
	path := "/api/v1/conversations/" + conv + "/typing"

	h.expect(h.do(call{method: "POST", path: path, token: token}), 204, "")
	h.expect(h.do(call{method: "POST", path: path, token: token}), 204, "") // a few seconds later
	_, typing := h.markReads()
	if len(typing) != 1 || typing[0] != "wamid.t-1" {
		t.Fatalf("typing calls %v", typing)
	}
	raw := string(h.meta.MarkReads()[0].Raw)
	if !strings.Contains(raw, `"typing_indicator"`) {
		t.Fatalf("typing request %s", raw)
	}

	// The guard is a Redis key that lives 20 seconds: once it is gone (more
	// than 20 s later) the next call goes through.
	keys, err := h.rdb.Keys(h.ctx(), tenant.RedisPrefix(h.tenantID)+"*typing*").Result()
	if err != nil || len(keys) != 1 {
		t.Fatalf("guard keys %v (%v)", keys, err)
	}
	if ttl := h.rdb.TTL(h.ctx(), keys[0]).Val(); ttl <= 0 || ttl > 20*time.Second {
		t.Fatalf("guard lives %s, want at most 20s", ttl)
	}
	h.rdb.Del(h.ctx(), keys[0])
	h.expect(h.do(call{method: "POST", path: path, token: token}), 204, "")
	if _, typing := h.markReads(); len(typing) != 2 {
		t.Fatalf("typing calls after the guard expired: %v", typing)
	}
}

// Typing needs the right to reply to the conversation, and the
// conversation must be visible to the caller.
func TestTypingChecksAccess(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	_, otherID := h.invite(owner, "agent2@example.com", "agent")
	h.inbound(testCustomer, "wamid.a-1", "hi", time.Now())
	conv := h.conversationOf(testCustomer)
	path := "/api/v1/conversations/" + conv + "/typing"

	h.expect(h.do(call{method: "POST", path: path}), 401, "")
	// Assigned to a colleague: invisible to this agent.
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: owner, body: map[string]any{"assignee_id": otherID}}), 200, "")
	h.expect(h.do(call{method: "POST", path: path, token: agent}), 404, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/00000000-0000-4000-8000-000000000000/typing", token: owner}), 404, "")
	if n := len(h.meta.MarkReads()); n != 0 {
		t.Fatalf("%d calls for refused requests", n)
	}
}

// A failure at Meta is logged and never shown or retried.
func TestTypingFailureIsSilent(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.inbound(testCustomer, "wamid.f-1", "hi", time.Now())
	conv := h.conversationOf(testCustomer)
	h.meta.FailOnce("POST", "messages", 131047, "Re-engagement message")
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/typing", token: token}), 204, "")
}
