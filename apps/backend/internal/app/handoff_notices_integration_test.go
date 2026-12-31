//go:build integration

package app

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
)

const handedOverKind = "conversation.ai_handoff"

// setNow sets the clock of the inbox and the notifications for the test.
func (h *harness) setNow(now time.Time) {
	h.svc.inbox.SetClock(func() time.Time { return now })
	h.svc.notify.SetClock(func() time.Time { return now })
}

// aiHandsOver makes the AI hand a new customer's conversation over, without a
// model: only what the notifications look at.
func (h *harness) aiHandsOver(from string) string {
	h.t.Helper()
	h.inbound(from, "wamid.ho"+from, "Merhaba", time.Now())
	conv := h.conversationOf(from)
	h.ownerExec(`WITH x AS (INSERT INTO conversation_handoffs (tenant_id, conversation_id, from_type, to_type, reason, actor_type)
			SELECT tenant_id, id, 'ai', 'pool', 'no_answer', 'ai' FROM conversations WHERE id = $1 RETURNING id)
		UPDATE conversations SET owner_type = 'human', pending_handoff_id = (SELECT id FROM x) WHERE id = $1`, conv)
	return conv
}

func (h *harness) tellTeam(conv string) {
	h.t.Helper()
	if err := h.svc.inbox.TellTeam(h.ctx(), conversations.TeamNotice{ConversationID: uuid.MustParse(conv), Kind: "conversation.escalated"}); err != nil {
		h.t.Fatal(err)
	}
}

// pushes counts the mobile pushes queued for a member (kind "": of any kind).
func (h *harness) pushes(user, kind string) int {
	h.t.Helper()
	return h.countRows(`SELECT count(*) FROM outbox_events e JOIN notifications n ON n.id = (e.payload->>'notification_id')::uuid
		WHERE e.topic = 'task:notify:mobile_push' AND n.user_id = $1 AND ($2 = '' OR n.kind = $2)`, user, kind)
}

func unreadOf(items []map[string]any) []map[string]any {
	return slices.DeleteFunc(slices.Clone(items), func(n map[string]any) bool { return n["read"] == true })
}

// toasted reports whether an open panel of the member was shown the handover.
func (h *harness) toasted(user, conv string) bool {
	for _, e := range h.rtEvents() {
		if e.channel == realtime.PersonalChannel(uuid.MustParse(user)) && e.body["kind"] == "conversation.escalated" && e.body["conversation_id"] == conv {
			return true
		}
	}
	return false
}

func TestHandoffTellsTheTeamAtOnce(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	ali, aliID := h.invite(env.owner, "ali@example.com", "agent")
	viewer, viewerID := h.invite(env.owner, "izleyen@example.com", "manager")
	h.ownerExec(`DELETE FROM role_permissions WHERE permission_key = 'conversations.reply' AND role_id = (SELECT id FROM roles WHERE key = 'manager')`)

	h.say("wamid.now1", "Müşteri temsilcisi ile görüşmek istiyorum, sipariş no 4711")
	conv := h.conversationOf(testCustomer)
	if c := h.conversation(env.owner, conv); c["pending_handoff_id"] == nil || c["assignee"] != nil {
		t.Fatalf("not handed over: %v", c)
	}
	for _, token := range []string{ali, env.owner} {
		n := h.noticesOf(token, handedOverKind)
		if len(n) != 1 || n[0]["count"] != float64(1) || !strings.Contains(n[0]["link"].(string), conv) {
			t.Fatalf("notification: %v", n)
		}
		if b := n[0]["body"].(string); b == "" || strings.Contains(b, "4711") {
			t.Fatalf("body %q", b)
		}
	}
	if h.pushes(aliID, handedOverKind) != 1 {
		t.Fatal("no push")
	}
	// Whoever cannot answer hears nothing, in no way.
	if n := h.noticesOf(viewer, handedOverKind); len(n) != 0 || h.toasted(viewerID, conv) {
		t.Fatalf("the viewer was told: %v", n)
	}
	// The same wait is not announced as "nobody has taken it" as well.
	h.waitSince(conv, time.Now().Add(-20*time.Minute))
	h.announceWaiting()
	if n := h.noticesOf(ali, "conversation.unassigned"); len(n) != 0 {
		t.Fatalf("told twice: %v", n)
	}
	// Somebody takes it: it goes away for the others.
	h.expect(h.replyAs(ali, conv, "Ben ilgileniyorum"), 202, "")
	h.announceWaiting()
	if n := unreadOf(h.noticesOf(env.owner, handedOverKind)); len(n) != 0 {
		t.Fatalf("still there: %v", n)
	}
}

func TestHandoffStaysInItsDepartment(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	seller, sellerID := h.invite(owner, "satis@example.com", "agent")
	helper, helperID := h.invite(owner, "destek@example.com", "agent")
	sales, support := h.createDepartment(owner, "Satış", "sales"), h.createDepartment(owner, "Destek", "support")
	for dep, user := range map[string]string{sales: sellerID, support: helperID} {
		h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + dep + "/members", token: owner,
			body: map[string]any{"members": []map[string]any{{"user_id": user, "role": "member"}}}}), 200, "")
	}
	conv, outside := h.aiHandsOver("905321110011"), h.aiHandsOver("905321110022")
	h.placeIn(conv, support)
	h.enterDepartmentsMode(owner)
	h.tellTeam(conv)
	h.tellTeam(outside)
	h.announceWaiting()
	if n := h.noticesOf(helper, handedOverKind); len(n) != 1 || n[0]["count"] != float64(1) {
		t.Fatalf("own department: %v", n)
	}
	if n := h.noticesOf(seller, handedOverKind); len(n) != 0 || h.toasted(sellerID, conv) || h.toasted(sellerID, outside) {
		t.Fatalf("another department was told: %v", n)
	}
	// The one outside every department goes to whoever sees everything; the
	// number is what they see.
	if n := h.noticesOf(owner, handedOverKind); len(n) != 1 || n[0]["count"] != float64(2) {
		t.Fatalf("owner: %v", n)
	}
}

func TestHandoffsOfABusyDayAreGathered(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, aliID := h.invite(owner, "ali@example.com", "agent")
	start := time.Now()
	h.setNow(start)
	var convs []string
	for i := range 50 {
		conv := h.aiHandsOver(fmt.Sprintf("9053211%05d", i))
		convs = append(convs, conv)
		h.tellTeam(conv)
	}
	if n := h.pushes(aliID, ""); n != 1 {
		t.Fatalf("%d pushes at once, want 1", n)
	}
	h.setNow(start.Add(2 * time.Minute))
	h.announceWaiting()
	if n := h.noticesOf(ali, handedOverKind); len(n) != 1 || n[0]["count"] != float64(50) || h.pushes(aliID, "") != 1 {
		t.Fatalf("number not kept right silently: %v", n)
	}
	// Some are taken, answered elsewhere, closed or need no answer.
	h.expect(h.replyAs(owner, convs[0], "Merhaba"), 202, "")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + convs[1] + "/no-reply-needed", token: owner,
		body: map[string]any{"no_reply_needed": true}}), 200, "")
	h.ownerExec(`UPDATE conversations SET status = 'closed', closed_at = now() WHERE id = $1`, convs[2])
	h.setNow(start.Add(16 * time.Minute))
	h.announceWaiting()
	n := unreadOf(h.noticesOf(ali, handedOverKind))
	if len(n) != 1 || n[0]["count"] != float64(47) || !strings.Contains(n[0]["title"].(string), "47") || strings.Contains(n[0]["link"].(string), "c=") {
		t.Fatalf("after a quarter of an hour: %v", n)
	}
	if n := h.pushes(aliID, ""); n != 2 {
		t.Fatalf("%d pushes, want 2", n)
	}
	// Nobody new: it stays quiet.
	h.setNow(start.Add(40 * time.Minute))
	h.announceWaiting()
	if n := h.pushes(aliID, ""); n != 2 {
		t.Fatalf("rang without news: %d", n)
	}
	// The number is the list it opens.
	if got := len(h.conversations(ali, "?ai=waiting_human&assignee=unassigned&limit=100")); got != 47 {
		t.Fatalf("list %d", got)
	}
	r := h.do(call{method: "GET", path: "/api/v1/conversations/unread-count", token: ali})
	h.expect(r, 200, "")
	if r.data()["waiting_human"] != float64(47) {
		t.Fatalf("count: %s", r.raw)
	}
}

// Whoever read the notification is not told again of the same customers.
func TestHandoffReadIsNotRepeated(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, aliID := h.invite(owner, "ali@example.com", "agent")
	start := time.Now().Add(-10 * time.Minute)
	read := func() {
		h.expect(h.do(call{method: "POST", path: "/api/v1/notifications/read-all", token: ali}), 200, "")
	}
	h.setNow(start)
	h.tellTeam(h.aiHandsOver("905321110001"))
	read()
	// A second one a few minutes later: shown at once, not rung.
	h.setNow(start.Add(5 * time.Minute))
	h.tellTeam(h.aiHandsOver("905321110002"))
	h.announceWaiting()
	if n := unreadOf(h.noticesOf(ali, handedOverKind)); len(n) != 0 {
		// Read after it came in (the clock of the read is the database's).
		t.Fatalf("seen already: %v", n)
	}
	h.setNow(time.Now().Add(time.Minute))
	h.tellTeam(h.aiHandsOver("905321110003"))
	h.announceWaiting()
	if n := unreadOf(h.noticesOf(ali, handedOverKind)); len(n) != 1 || n[0]["count"] != float64(3) {
		t.Fatalf("a new one: %v", n)
	}
	pushed := h.pushes(aliID, "")
	// They have waited since before they were announced, not anew.
	h.ownerExec(`UPDATE conversations SET waiting_since = $1`, start.Add(-time.Minute))
	h.ownerExec(`UPDATE notifications SET read_at = now() + interval '2 minutes' WHERE user_id = $1 AND read_at IS NULL`, aliID)
	h.setNow(time.Now().Add(40 * time.Minute))
	h.announceWaiting()
	h.announceWaiting()
	if n := unreadOf(h.noticesOf(ali, handedOverKind)); len(n) != 0 || h.pushes(aliID, "") != pushed {
		t.Fatalf("repeated: %v", n)
	}
}

func TestHandoffReminder(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	_, aliID := h.invite(owner, "ali@example.com", "agent")
	start := time.Now()
	h.setNow(start)
	convs := map[string]string{}
	for i, name := range []string{"taken", "answered", "closed", "no_reply"} {
		convs[name] = h.aiHandsOver(fmt.Sprintf("90532111000%d", i))
	}
	h.announceWaiting()
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + convs["taken"] + "/takeover", token: owner}), 200, "")
	h.expect(h.replyAs(owner, convs["answered"], "Merhaba"), 202, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + convs["closed"] + "/close", token: owner}), 200, "")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + convs["no_reply"] + "/no-reply-needed", token: owner,
		body: map[string]any{"no_reply_needed": true}}), 200, "")
	h.setNow(start.Add(61 * time.Minute))
	before := h.pushes(aliID, handedOverKind)
	h.announceWaiting()
	if n := h.pushes(aliID, handedOverKind); n != before {
		t.Fatal("reminded of what needs nobody")
	}

	left := h.aiHandsOver("905321110009")
	h.tellTeam(left)
	before = h.pushes(aliID, handedOverKind)
	h.setNow(start.Add(110 * time.Minute))
	h.announceWaiting()
	if n := h.pushes(aliID, handedOverKind); n != before {
		t.Fatal("reminded too early")
	}
	for i := range 3 { // once
		h.setNow(start.Add(time.Duration(122+20*i) * time.Minute))
		h.announceWaiting()
	}
	if n := h.pushes(aliID, handedOverKind); n != before+1 {
		t.Fatalf("%d reminders, want 1", n-before)
	}
}

func TestLastCallBeforeTheWindowCloses(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, aliID := h.invite(owner, "ali@example.com", "agent")
	veli, veliID := h.invite(owner, "veli@example.com", "agent")
	const kind = "conversation.window_closing"
	mine, free, done, closed := h.aiHandsOver("905321110001"), h.aiHandsOver("905321110002"), h.aiHandsOver("905321110003"), h.aiHandsOver("905321110004")
	h.ownerExec(`UPDATE conversations SET assignee_id = $2 WHERE id = $1`, mine, aliID)
	wrote := func(ago string) {
		h.ownerExec(`UPDATE conversations SET last_inbound_at = now() - $1::interval, waiting_since = CASE WHEN waiting_since IS NOT NULL THEN now() - $1::interval END`, ago)
	}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + done + "/no-reply-needed", token: owner,
		body: map[string]any{"no_reply_needed": true}}), 200, "")
	h.ownerExec(`UPDATE conversations SET status = 'closed', closed_at = now() WHERE id = $1`, closed)
	wrote("21 hours 50 minutes")
	h.announceWaiting()
	if len(h.noticesOf(ali, kind))+len(h.noticesOf(veli, kind)) != 0 {
		t.Fatal("too early")
	}
	wrote("22 hours 5 minutes")
	h.announceWaiting()
	h.announceWaiting()
	// Ali: their own and the free one; Veli only the free one.
	if n := h.noticesOf(ali, kind); len(n) != 1 || n[0]["count"] != float64(2) || h.pushes(aliID, kind) != 1 {
		t.Fatalf("Ali: %v", n)
	}
	if n := h.noticesOf(veli, kind); len(n) != 1 || n[0]["count"] != float64(1) || !strings.Contains(n[0]["link"].(string), free) || h.pushes(veliID, kind) != 1 {
		t.Fatalf("Veli: %v", n)
	}
	// The customer writes again: a new day, a new warning.
	h.inbound("905321110002", "wamid.again", "Orada mısınız?", time.Now().Add(2*time.Second))
	h.announceWaiting()
	if n := unreadOf(h.noticesOf(veli, kind)); len(n) != 0 {
		t.Fatalf("the window is open again: %v", n)
	}
	h.setNow(time.Now().Add(22*time.Hour + 5*time.Minute))
	h.announceWaiting()
	if h.pushes(veliID, kind) != 2 {
		t.Fatal("no warning for the new window")
	}
}

// With departments-sla active one of both warns, never both.
func TestLastCallOnceWithSLA(t *testing.T) {
	s := newSLASetup(t)
	h := s.h
	const kind = "conversation.window_closing"
	h.ownerExec(`UPDATE conversations SET last_inbound_at = now() - interval '22 hours 30 minutes', waiting_since = now() - interval '22 hours 30 minutes' WHERE id = $1`, s.conv)
	told := func() int { return len(h.noticesOf(s.agent, kind)) }
	if res := s.tick(time.Now()); res.Windows != 0 {
		t.Fatalf("tick: %+v", res)
	}
	h.announceWaiting()
	s.tick(time.Now())
	h.announceWaiting()
	if told() != 1 {
		t.Fatalf("told %d times", told())
	}
	// The company switched its notifications off: the extension warns.
	h.expect(h.do(call{method: "PUT", path: "/api/v1/settings/waiting-alerts", token: s.owner, body: map[string]any{"waiting_enabled": true,
		"waiting_minutes": 30, "unassigned_enabled": false, "unassigned_minutes": 10}}), 200, "")
	h.ownerExec(`UPDATE conversations SET window_warned_at = NULL WHERE id = $1`, s.conv)
	h.announceWaiting()
	if res := s.tick(time.Now()); res.Windows != 1 {
		t.Fatalf("tick: %+v", res)
	}
}

func TestHandoffInQuietHours(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, aliID := h.invite(owner, "ali@example.com", "agent")
	h.ownerExec(`UPDATE users SET timezone = 'Europe/Istanbul' WHERE id = $1`, aliID)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/me/notification-preferences", token: ali, body: map[string]any{"events": []map[string]any{},
		"quiet_hours": map[string]any{"enabled": true, "start": "22:00", "end": "08:00"}}}), 200, "")
	// 04:30 UTC is 07:30 in Istanbul: quiet there, not in UTC's 08:00 sense.
	day := time.Now().UTC().Truncate(24 * time.Hour)
	h.setNow(day.Add(4*time.Hour + 30*time.Minute))
	first, second := h.aiHandsOver("905321110001"), h.aiHandsOver("905321110002")
	h.tellTeam(first)
	h.inbound("905321110003", "wamid.q3", "Merhaba", time.Now())
	h.waitSince(h.conversationOf("905321110003"), day.Add(4*time.Hour))
	h.announceWaiting()
	if n := h.noticesOf(ali, handedOverKind); len(n) != 1 || h.pushes(aliID, "") != 0 {
		t.Fatalf("in the quiet hours: %v, %d pushes", n, h.pushes(aliID, ""))
	}
	h.setNow(day.Add(5*time.Hour + time.Minute)) // 08:01
	h.announceWaiting()
	h.announceWaiting()
	if n := h.pushes(aliID, ""); n != 1 {
		t.Fatalf("%d pushes after the quiet hours, want one", n)
	}
	var raw []byte
	if err := h.pool.QueryRow(h.ctx(), `SELECT e.payload FROM outbox_events e JOIN notifications n ON n.id = (e.payload->>'notification_id')::uuid
		WHERE e.topic = 'task:notify:mobile_push' AND n.user_id = $1`, aliID).Scan(&raw); err != nil {
		t.Fatal(err)
	}
	var p struct{ Waiting int }
	if json.Unmarshal(raw, &p) != nil || p.Waiting != 3 {
		t.Fatalf("summary: %s", raw)
	}
	// Everybody was answered in the night: nothing to say in the morning.
	h.setNow(day.Add(28*time.Hour + 30*time.Minute))
	h.tellTeam(h.aiHandsOver("905321110005"))
	h.ownerExec(`UPDATE conversations SET waiting_since = NULL, pending_handoff_id = NULL`)
	h.setNow(day.Add(29*time.Hour + time.Minute))
	h.announceWaiting()
	if n := h.pushes(aliID, ""); n != 1 {
		t.Fatalf("rang for nobody: %d (%s)", n, second)
	}
}

func TestHandoffNoticesFollowTheCompanySetting(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	ali, aliID := h.invite(owner, "ali@example.com", "agent")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/settings/waiting-alerts", token: owner, body: map[string]any{"waiting_enabled": true,
		"waiting_minutes": 30, "unassigned_enabled": false, "unassigned_minutes": 10}}), 200, "")
	conv := h.aiHandsOver("905321110001")
	h.tellTeam(conv)
	h.ownerExec(`UPDATE conversations SET last_inbound_at = now() - interval '22 hours 30 minutes', waiting_since = now() - interval '22 hours 30 minutes'`)
	h.setNow(time.Now().Add(61 * time.Minute))
	h.announceWaiting()
	if items, _ := h.notifications(ali, ""); len(items) != 0 || h.pushes(aliID, "") != 0 {
		t.Fatalf("switched off: %v", items)
	}
}

// The filter, its number and the assistant's tool show the same
// conversations: open, handed over, not taken, in need of an answer.
func TestWaitingHumanFilter(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	key := h.apiKey(owner, "conversations.read_all", "conversations.reply")
	older, newer := h.aiHandsOver("905321110001"), h.aiHandsOver("905321110002")
	closed, noReply, byAPI := h.aiHandsOver("905321110003"), h.aiHandsOver("905321110004"), h.aiHandsOver("905321110005")
	// The AI answered and handed over after it: nobody waits for an answer,
	// the team still has to take it.
	answered := h.aiHandsOver("905321110006")
	h.waitSince(older, time.Now().Add(-3*time.Hour))
	h.ownerExec(`UPDATE conversations SET waiting_since = NULL, last_inbound_at = now() - interval '1 hour' WHERE id = $1`, answered)
	h.ownerExec(`UPDATE conversations SET status = 'closed', closed_at = now() WHERE id = $1`, closed)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + noReply + "/no-reply-needed", token: owner,
		body: map[string]any{"no_reply_needed": true}}), 200, "")
	h.expect(h.replyAs(key, byAPI, "Merhaba"), 202, "")
	if c := h.conversation(owner, byAPI); c["pending_handoff_id"] != nil || c["assignee"] != nil {
		t.Fatalf("answered by another system: %v", c)
	}
	want := []string{older, answered, newer}
	var got []string
	for _, c := range h.conversations(owner, "?ai=waiting_human") {
		got = append(got, c["id"].(string))
	}
	if !slices.Equal(got, want) {
		t.Fatalf("filter %v, want %v", got, want)
	}
	const redirect = "https://claude.ai/api/mcp/auth_callback"
	tok := h.mcpConnect(owner, h.mcpClient("Claude", redirect), redirect, "")["access_token"].(string)
	out, isErr := callTool(t, h.mcpSession(tok), "list_conversations", map[string]any{"ai": "waiting_human"})
	if isErr {
		t.Fatalf("tool: %v", out)
	}
	got = nil
	for _, c := range out["data"].([]any) {
		got = append(got, c.(map[string]any)["id"].(string))
	}
	if !slices.Equal(got, want) {
		t.Fatalf("tool %v, want %v", got, want)
	}
	// Page by page.
	r := h.do(call{method: "GET", path: "/api/v1/conversations?ai=waiting_human&limit=2", token: owner})
	h.expect(r, 200, "")
	next := r.body["meta"].(map[string]any)["next_cursor"].(string)
	r = h.do(call{method: "GET", path: "/api/v1/conversations?ai=waiting_human&limit=2&cursor=" + next, token: owner})
	h.expect(r, 200, "")
	if l := r.list(); len(l) != 1 || l[0].(map[string]any)["id"] != newer {
		t.Fatalf("second page: %s", r.raw)
	}
}
