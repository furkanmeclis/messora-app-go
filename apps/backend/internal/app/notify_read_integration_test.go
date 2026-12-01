//go:build integration

package app

import (
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
)

// Reading a conversation reads the reader's notifications about it, and
// only those.
func TestReadingConversationReadsNotifications(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, agentID := h.invite(owner, "ali@example.com", "agent")
	r := h.do(call{method: "GET", path: "/api/v1/me", token: owner})
	ownerID := r.data()["user"].(map[string]any)["id"].(string)

	h.inbound("905551120001", "wamid.r1", "Merhaba", time.Now())
	h.inbound("905551120002", "wamid.r2", "Selam", time.Now())
	c1, c2 := h.conversationOf("905551120001"), h.conversationOf("905551120002")
	for _, c := range []string{c1, c2} {
		h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + c + "/assignment", token: owner,
			body: map[string]any{"assignee_id": agentID}}), 200, "")
	}
	h.inbound("905551120001", "wamid.r3", "Siparişim?", time.Now())
	h.inbound("905551120002", "wamid.r4", "Kargo?", time.Now())
	// Ali is mentioned on c1 by the owner, the owner by Ali.
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + c1 + "/notes", token: owner,
		body: map[string]any{"body": "@ali bakar mısın?"}}), 201, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + c1 + "/notes", token: agent,
		body: map[string]any{"body": "@owner tamam"}}), 201, "")
	h.notifyPump()

	unreadOf := func(token, conv string) (ids []string, total float64) {
		items, total := h.notifications(token, "?unread=true")
		for _, it := range items {
			if it["link"] == "/inbox?status=all&c="+conv {
				ids = append(ids, it["id"].(string))
			}
		}
		return ids, total
	}
	aliC1, aliTotal := unreadOf(agent, c1)
	aliC2, _ := unreadOf(agent, c2)
	ownerC1, ownerTotal := unreadOf(owner, c1)
	if len(aliC1) != 3 || len(aliC2) != 2 || aliTotal != 5 || len(ownerC1) != 1 || ownerTotal != 1 {
		t.Fatalf("before: ali c1=%v c2=%v total=%v, owner c1=%v total=%v", aliC1, aliC2, aliTotal, ownerC1, ownerTotal)
	}
	aliCh, ownerCh := realtime.UserChannel(uuid.MustParse(agentID)), realtime.UserChannel(uuid.MustParse(ownerID))
	aliBefore, ownerBefore := len(h.userEvents(aliCh)), len(h.userEvents(ownerCh))

	// Ali reads c1: his three c1 notifications are read, c2's and the
	// owner's stay unread.
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + c1 + "/read", token: agent}), 200, "")
	if ids, total := unreadOf(agent, c1); len(ids) != 0 || total != 2 {
		t.Fatalf("ali after read: c1=%v total=%v", ids, total)
	}
	if ids, _ := unreadOf(agent, c2); !slices.Equal(ids, aliC2) {
		t.Fatalf("ali c2 after read: %v", ids)
	}
	if ids, total := unreadOf(owner, c1); !slices.Equal(ids, ownerC1) || total != 1 {
		t.Fatalf("owner after ali's read: %v %v", ids, total)
	}
	evs := h.userEvents(aliCh)[aliBefore:]
	var readIDs []string
	for _, e := range evs {
		if e.body["type"] != notify.TypeNotificationRead || e.body["unread_count"] != float64(2) {
			t.Fatalf("ali event %v", e.body)
		}
		readIDs = append(readIDs, e.body["notification_id"].(string))
	}
	slices.Sort(readIDs)
	slices.Sort(aliC1)
	if !slices.Equal(readIDs, aliC1) {
		t.Fatalf("read events %v, want %v", readIDs, aliC1)
	}
	if n := len(h.userEvents(ownerCh)); n != ownerBefore {
		t.Fatalf("owner got %d events", n-ownerBefore)
	}

	// Reading again changes nothing and announces nothing.
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + c1 + "/read", token: agent}), 200, "")
	if n := len(h.userEvents(aliCh)); n != aliBefore+len(evs) {
		t.Fatalf("second read published %d events", n-aliBefore-len(evs))
	}

	// The team counter is already reset; the owner reading c1 still reads
	// the owner's mention.
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + c1 + "/read", token: owner}), 200, "")
	if ids, total := unreadOf(owner, c1); len(ids) != 0 || total != 0 {
		t.Fatalf("owner after own read: %v %v", ids, total)
	}
	if evs := h.userEvents(ownerCh)[ownerBefore:]; len(evs) != 1 || evs[0].body["type"] != notify.TypeNotificationRead ||
		evs[0].body["notification_id"] != ownerC1[0] || evs[0].body["unread_count"] != float64(0) {
		t.Fatalf("owner events %v", evs)
	}
	if _, total := unreadOf(agent, c2); total != 2 {
		t.Fatalf("ali total after owner's read: %v", total)
	}
}
