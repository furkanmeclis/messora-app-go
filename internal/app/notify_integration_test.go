//go:build integration

package app

import (
	"cmp"
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/webpush"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// notifyPump plays the worker for the notification tasks of the harness's
// tenant: deliver, web and mobile push, receipts and e-mail (with the outbox id as the task id, as
// the relay does). It returns how many ran.
func (h *harness) notifyPump() int {
	h.t.Helper()
	ctx := h.ctx()
	n := 0
	for range 10 {
		rows, err := h.pool.Query(ctx, `UPDATE outbox_events SET published_at = now()
			WHERE id IN (SELECT id FROM outbox_events WHERE published_at IS NULL AND topic LIKE 'task:notify:%' ORDER BY id FOR UPDATE SKIP LOCKED)
			RETURNING id, topic, payload`)
		if err != nil {
			h.t.Fatal(err)
		}
		type ev struct {
			id      int64
			topic   string
			payload []byte
		}
		var evs []ev
		for rows.Next() {
			var e ev
			if err := rows.Scan(&e.id, &e.topic, &e.payload); err != nil {
				h.t.Fatal(err)
			}
			evs = append(evs, e)
		}
		rows.Close()
		if len(evs) == 0 {
			return n
		}
		// RETURNING has no order: run them as the relay would, by id.
		slices.SortFunc(evs, func(a, b ev) int { return cmp.Compare(a.id, b.id) })
		for _, e := range evs {
			var err error
			switch strings.TrimPrefix(e.topic, "task:") {
			case notify.TypeDeliver:
				err = h.svc.notify.Deliver(ctx, e.payload, "outbox:"+itoa64(e.id))
			case notify.TypePush:
				err = h.svc.notify.HandlePush(ctx, e.payload)
			case notify.TypeEmail:
				err = h.svc.notify.HandleEmail(ctx, e.payload)
			case notify.TypeMobilePush:
				err = h.svc.notify.HandleMobilePush(ctx, e.payload)
			case notify.TypeMobileReceipts:
				// Expo's receipts at once (the queue waits 15 minutes).
				err = h.svc.notify.HandleMobileReceipts(ctx, e.payload)
			}
			if err != nil {
				h.t.Fatalf("%s: %v", e.topic, err)
			}
			n++
		}
	}
	h.t.Fatal("notification tasks keep coming")
	return n
}

func itoa64(n int64) string { return strconv.FormatInt(n, 10) }

// notifications lists the session's notifications.
func (h *harness) notifications(token, q string) (items []map[string]any, unread float64) {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/notifications" + q, token: token})
	h.expect(r, 200, "")
	for _, it := range r.data()["items"].([]any) {
		items = append(items, it.(map[string]any))
	}
	return items, r.data()["unread_count"].(float64)
}

// userEvents are the realtime events published on logical channel ch.
func (h *harness) userEvents(ch string) []rtEvent {
	var out []rtEvent
	for _, e := range h.rtEvents() {
		if e.channel == ch {
			out = append(out, e)
		}
	}
	return out
}

// fakePush is a push service: it decrypts what it receives with the
// browser's keys and answers status.
type fakePush struct {
	mu     sync.Mutex
	ua     *ecdh.PrivateKey
	auth   []byte
	status int
	got    []map[string]any
	srv    *httptest.Server
}

func newFakePush(t *testing.T) *fakePush {
	ua, _ := ecdh.P256().GenerateKey(rand.Reader)
	auth := make([]byte, 16)
	_, _ = rand.Read(auth)
	f := &fakePush{ua: ua, auth: auth, status: http.StatusCreated}
	f.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		if !strings.HasPrefix(r.Header.Get("Authorization"), "vapid t=") || r.Header.Get("Content-Encoding") != "aes128gcm" {
			t.Errorf("push headers %v", r.Header)
		}
		plain, err := webpush.Decrypt(body, f.ua, f.auth)
		if err != nil {
			t.Errorf("decrypt: %v", err)
		}
		var m map[string]any
		_ = json.Unmarshal(plain, &m)
		f.mu.Lock()
		f.got = append(f.got, m)
		status := f.status
		f.mu.Unlock()
		w.WriteHeader(status)
	}))
	t.Cleanup(f.srv.Close)
	return f
}

func (f *fakePush) received() []map[string]any {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]map[string]any(nil), f.got...)
}

func b64(b []byte) string { return base64.RawURLEncoding.EncodeToString(b) }

func TestNotifications(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, agentID := h.invite(owner, "ali@example.com", "agent")
	other, otherID := h.invite(owner, "veli@example.com", "agent")
	r := h.do(call{method: "GET", path: "/api/v1/me", token: owner})
	ownerID := r.data()["user"].(map[string]any)["id"].(string)
	clock := time.Date(2026, 11, 29, 12, 0, 0, 0, time.UTC)
	h.svc.notify.SetClock(func() time.Time { return clock })

	// ── Assignment: in-app record + realtime on the agent's channel only ──
	h.inbound("905551110001", "wamid.n1", "Merhaba", time.Now())
	conv := h.conversationOf("905551110001")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: owner,
		body: map[string]any{"assignee_id": agentID}}), 200, "")
	if h.notifyPump() == 0 {
		t.Fatal("no notification task")
	}
	items, unread := h.notifications(agent, "")
	if len(items) != 1 || unread != 1 || items[0]["kind"] != "conversation.assigned" || items[0]["read"] != false {
		t.Fatalf("agent notifications %v unread %v", items, unread)
	}
	if !strings.Contains(items[0]["title"].(string), "Ayşe Owner") || items[0]["link"] != "/inbox?status=all&c="+conv {
		t.Fatalf("assigned: %v", items[0])
	}
	assignedID := items[0]["id"].(string)
	evs := h.userEvents(realtime.UserChannel(uuid.MustParse(agentID)))
	if len(evs) != 1 || evs[0].body["type"] != "notification.created" || evs[0].body["notification_id"] != assignedID ||
		evs[0].body["unread_count"] != float64(1) || evs[0].body["title"] != nil {
		t.Fatalf("user channel events %v", evs)
	}
	for _, id := range []string{ownerID, otherID} {
		if n := len(h.userEvents(realtime.UserChannel(uuid.MustParse(id)))); n != 0 {
			t.Fatalf("%s got %d events", id, n)
		}
	}
	if items, _ := h.notifications(owner, ""); len(items) != 0 {
		t.Fatalf("owner sees %v", items)
	}
	// Immediate e-mail (conversation.assigned is on by default), in the
	// branded template, with a link into the workspace.
	if h.mailsWith("assigned you a conversation") != 1 {
		t.Fatalf("assignment e-mails: %d", h.mailsWith("assigned you a conversation"))
	}
	if m := h.mail.last(); !strings.Contains(m.Body, "/inbox?status=all&c="+conv) || m.ListUnsubscribe == "" {
		t.Fatalf("e-mail %q unsubscribe %q", m.Body, m.ListUnsubscribe)
	}
	// A retried delivery task changes nothing (receipts).
	if _, err := h.pool.Exec(h.ctx(), "UPDATE outbox_events SET published_at = NULL WHERE topic = 'task:notify:deliver'"); err != nil {
		t.Fatal(err)
	}
	h.notifyPump()
	if items, _ := h.notifications(agent, ""); len(items) != 1 || h.mailsWith("assigned you a conversation") != 1 {
		t.Fatalf("retry duplicated: %v", items)
	}

	// ── Coalescing: three messages of the conversation → one notification ──
	for i, body := range []string{"Siparişim nerede?", "Kargo?", "Hâlâ bekliyorum"} {
		h.inbound("905551110001", "wamid.n1-"+itoa64(int64(i)), body, time.Now())
	}
	h.notifyPump()
	items, unread = h.notifications(agent, "?unread=true")
	if len(items) != 2 || unread != 2 {
		t.Fatalf("after messages %v", items)
	}
	msg := items[0]
	if msg["kind"] != "conversation.message" || msg["count"] != float64(3) || msg["body"] != "Hâlâ bekliyorum" ||
		!strings.HasPrefix(msg["title"].(string), "3 new messages from") {
		t.Fatalf("coalesced %v", msg)
	}
	// Push is off without a VAPID key; message e-mails are off by default.
	if h.count("SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:push'") != 2 { // the assignment + first message
		t.Fatalf("push tasks %d", h.count("SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:push'"))
	}

	// ── Read state ──
	r = h.do(call{method: "POST", path: "/api/v1/notifications/" + msg["id"].(string) + "/read", token: other})
	h.expect(r, 404, "NOT_FOUND")
	r = h.do(call{method: "POST", path: "/api/v1/notifications/" + msg["id"].(string) + "/read", token: agent})
	h.expect(r, 200, "")
	if r.data()["updated"] != float64(1) || r.data()["unread_count"] != float64(1) {
		t.Fatalf("read %s", r.raw)
	}
	evs = h.userEvents(realtime.UserChannel(uuid.MustParse(agentID)))
	if last := evs[len(evs)-1]; last.body["type"] != notify.TypeNotificationRead || last.body["unread_count"] != float64(1) {
		t.Fatalf("read event %v", last.body)
	}
	// A new message after reading starts a new notification.
	h.inbound("905551110001", "wamid.n1-4", "Tekrar ben", time.Now())
	h.notifyPump()
	if items, _ := h.notifications(agent, "?unread=true"); len(items) != 2 || items[0]["count"] != float64(1) {
		t.Fatalf("after read %v", items)
	}
	r = h.do(call{method: "POST", path: "/api/v1/notifications/read-all", token: agent})
	h.expect(r, 200, "")
	if r.data()["updated"] != float64(2) || r.data()["unread_count"] != float64(0) {
		t.Fatalf("read all %s", r.raw)
	}

	// ── Preferences ──
	r = h.do(call{method: "GET", path: "/api/v1/me/notification-preferences", token: agent})
	h.expect(r, 200, "")
	if r.data()["email_digest"] != "immediate" || len(r.data()["events"].([]any)) != 14 {
		t.Fatalf("prefs %s", r.raw)
	}
	r = h.do(call{method: "PUT", path: "/api/v1/me/notification-preferences", token: agent, body: map[string]any{
		"events":       []map[string]any{{"kind": "conversation.message", "in_app": false}, {"kind": "security.new_login", "in_app": false}},
		"email_digest": "hourly", "quiet_hours": map[string]any{"enabled": false, "start": "22:00", "end": "08:00"}}})
	h.expect(r, 200, "")
	for _, e := range r.data()["events"].([]any) {
		ev := e.(map[string]any)
		switch ev["kind"] {
		case "conversation.message":
			if ev["in_app"] != false || ev["defaults"].(map[string]any)["in_app"] != true {
				t.Fatalf("message pref %v", ev)
			}
		case "security.new_login":
			if ev["in_app"] != true || len(ev["locked"].([]any)) != 1 {
				t.Fatalf("locked pref %v", ev)
			}
		}
	}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/me/notification-preferences", token: agent, body: map[string]any{
		"events": []map[string]any{{"kind": "nope.nope"}}}}), 422, "VALIDATION_ERROR")
	h.inbound("905551110001", "wamid.n1-5", "Görmeyeceksin", time.Now())
	h.notifyPump()
	if items, unread := h.notifications(agent, "?unread=true"); len(items) != 0 || unread != 0 {
		t.Fatalf("in-app off: %v", items)
	}

	// ── Digest: hourly e-mail instead of immediate ──
	h.inbound("905551110002", "wamid.n2", "Yeni müşteri", time.Now())
	conv2 := h.conversationOf("905551110002")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv2 + "/assignment", token: owner,
		body: map[string]any{"assignee_id": agentID}}), 200, "")
	h.notifyPump()
	if h.mailsWith("assigned you a conversation") != 1 {
		t.Fatal("hourly digest sent an immediate e-mail")
	}
	if h.count("SELECT count(*) FROM notifications WHERE email_pending") != 1 {
		t.Fatal("no pending e-mail")
	}
	sent, err := h.svc.notify.Digest(h.ctx())
	if err != nil || sent != 1 || h.mailsWith("Your notifications of the last hour") != 1 {
		t.Fatalf("digest %d %v", sent, err)
	}
	if sent, _ := h.svc.notify.Digest(h.ctx()); sent != 0 {
		t.Fatal("digest sent twice")
	}

	// ── Quiet hours: no push, e-mail held until they end ──
	clock = time.Date(2026, 11, 29, 23, 0, 0, 0, time.UTC)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/me/notification-preferences", token: agent, body: map[string]any{
		"events": []map[string]any{}, "email_digest": "immediate", "quiet_hours": map[string]any{"enabled": true, "start": "22:00", "end": "08:00"}}}), 200, "")
	pushBefore := h.count("SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:push'")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: owner,
		body: map[string]any{"assignee_id": otherID}}), 200, "")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: owner,
		body: map[string]any{"assignee_id": agentID}}), 200, "")
	h.notifyPump()
	if h.count("SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:push'") != pushBefore+1 { // veli's only
		t.Fatal("push during quiet hours")
	}
	mails := h.mailsWith("assigned you a conversation")
	if sent, _ := h.svc.notify.Digest(h.ctx()); sent != 0 {
		t.Fatal("digest during quiet hours")
	}
	clock = time.Date(2026, 11, 30, 8, 5, 0, 0, time.UTC)
	if sent, _ := h.svc.notify.Digest(h.ctx()); sent != 1 || h.mailsWith("assigned you a conversation") != mails+1 {
		t.Fatalf("held e-mail after quiet hours: %d", sent)
	}

	// ── Mentions in an internal note ──
	r = h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/notes", token: owner, body: map[string]any{"body": "@ali ve @veli bakar mısınız? @owner"}})
	h.expect(r, 201, "")
	h.notifyPump()
	mention := func(token string) int {
		n := 0
		items, _ := h.notifications(token, "")
		for _, it := range items {
			if it["kind"] == "note.mention" {
				n++
			}
		}
		return n
	}
	// conv is assigned to ali: veli (agent, not assigned) may not open it.
	if mention(agent) != 1 || mention(other) != 0 || mention(owner) != 0 {
		t.Fatalf("mentions ali=%d veli=%d owner=%d", mention(agent), mention(other), mention(owner))
	}

	// ── Workspace defaults ──
	h.expect(h.do(call{method: "PUT", path: "/api/v1/settings/notifications", token: agent, body: map[string]any{"events": []any{}, "email_digest": "daily"}}), 403, "FORBIDDEN")
	r = h.do(call{method: "PUT", path: "/api/v1/settings/notifications", token: owner, body: map[string]any{
		"events": []map[string]any{{"kind": "campaign.finished", "email": false}}, "email_digest": "daily"}})
	h.expect(r, 200, "")
	r = h.do(call{method: "GET", path: "/api/v1/me/notification-preferences", token: other})
	if r.data()["email_digest"] != "daily" || r.data()["email_digest_default"] != "daily" {
		t.Fatalf("workspace digest %s", r.raw)
	}

	// ── Channel authorization of the user channel ──
	sub := func(token, channel string) int {
		return h.do(call{method: "POST", path: "/api/v1/realtime/subscription-token", token: token, body: map[string]any{"channel": channel}}).status
	}
	if sub(agent, h.wire(realtime.UserChannel(uuid.MustParse(agentID)))) != 200 || sub(other, h.wire(realtime.UserChannel(uuid.MustParse(agentID)))) != 403 ||
		sub(owner, h.wire(realtime.UserChannel(uuid.MustParse(agentID)))) != 403 {
		t.Fatal("user channel authorization")
	}
	r = h.do(call{method: "GET", path: "/api/v1/realtime/sync?channel=" + h.wire(realtime.UserChannel(uuid.MustParse(agentID))) + "&since=" +
		time.Now().Add(-time.Hour).UTC().Format(time.RFC3339), token: agent})
	h.expect(r, 200, "")
	if evs := r.data()["events"].([]any); len(evs) == 0 || evs[0].(map[string]any)["type"] != "notification.created" {
		t.Fatalf("sync %s", r.raw)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/realtime/sync?channel=" + h.wire(realtime.UserChannel(uuid.MustParse(agentID))) + "&since=" +
		time.Now().UTC().Format(time.RFC3339), token: other}), 403, "CHANNEL_FORBIDDEN")

	// ── Another workspace sees nothing of this one ──
	b := h.tenant("notify-beta")
	bOwner := b.ownerSession("beta-owner@example.com", "Bora Beta")
	if items, unread := b.notifications(bOwner, ""); len(items) != 0 || unread != 0 {
		t.Fatalf("tenant B sees %v", items)
	}
	if b.do(call{method: "POST", path: "/api/v1/realtime/subscription-token", token: bOwner,
		body: map[string]any{"channel": h.wire(realtime.UserChannel(uuid.MustParse(agentID)))}}).status != 403 {
		t.Fatal("tenant B subscribed to tenant A's user channel")
	}
	var crossRows int
	if err := b.pool.QueryRow(b.ctx(), "SELECT count(*) FROM notifications").Scan(&crossRows); err != nil || crossRows != 0 {
		t.Fatalf("rows across tenants: %d %v", crossRows, err)
	}
}

func TestWebPushDevices(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, agentID := h.invite(owner, "ali@example.com", "agent")
	push := newFakePush(t)
	h.svc.notify.SetPushTransport(push.srv.Client(), safehttp.Options{AllowHTTP: true, AllowPrivate: true})

	// Without a VAPID key nobody can subscribe.
	r := h.do(call{method: "GET", path: "/api/v1/me/push-subscriptions", token: agent})
	h.expect(r, 200, "")
	if r.data()["enabled"] != false || r.data()["public_key"] != "" {
		t.Fatalf("disabled %s", r.raw)
	}
	device := map[string]any{"endpoint": push.srv.URL + "/push/1", "user_agent": "Chrome on macOS",
		"keys": map[string]any{"p256dh": b64(push.ua.PublicKey().Bytes()), "auth": b64(push.auth)}}
	h.expect(h.do(call{method: "POST", path: "/api/v1/me/push-subscriptions", token: agent, body: device}), 409, "WEB_PUSH_DISABLED")

	// The platform admin sets it up: a key pair, sealed, never shown.
	r = h.adminDo(call{method: "PUT", path: "/web-push", body: map[string]any{"enabled": true, "subject": "mailto:ops@messora.test"}})
	h.expect(r, 200, "")
	pub := r.data()["public_key"].(string)
	if r.data()["configured"] != true || len(pub) != 87 || strings.Contains(string(r.raw), "private") {
		t.Fatalf("web push %s", r.raw)
	}
	h.expect(h.adminDo(call{method: "PUT", path: "/web-push", body: map[string]any{"enabled": true, "subject": "ops@messora.test"}}), 422, "VALIDATION_ERROR")
	h.expect(h.do(call{method: "GET", path: "/api/v1/platform/web-push", token: owner}), 404, "NOT_FOUND")

	r = h.do(call{method: "GET", path: "/api/v1/me/push-subscriptions", token: agent})
	if r.data()["enabled"] != true || r.data()["public_key"] != pub {
		t.Fatalf("enabled %s", r.raw)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/me/push-subscriptions", token: agent, body: map[string]any{
		"endpoint": push.srv.URL + "/push/x", "keys": map[string]any{"p256dh": strings.Repeat("A", 87), "auth": b64(push.auth)}}}), 422, "VALIDATION_ERROR")
	r = h.do(call{method: "POST", path: "/api/v1/me/push-subscriptions", token: agent, body: device})
	h.expect(r, 201, "")
	devID := r.data()["id"].(string)
	// The same endpoint again updates the device.
	h.expect(h.do(call{method: "POST", path: "/api/v1/me/push-subscriptions", token: agent, body: device}), 201, "")
	r = h.do(call{method: "GET", path: "/api/v1/me/push-subscriptions", token: agent})
	if items := r.data()["items"].([]any); len(items) != 1 || items[0].(map[string]any)["user_agent"] != "Chrome on macOS" {
		t.Fatalf("devices %s", r.raw)
	}
	// Somebody else's device cannot be removed by id.
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/me/push-subscriptions/" + devID, token: owner}), 404, "NOT_FOUND")

	// The test message.
	r = h.do(call{method: "POST", path: "/api/v1/me/push-subscriptions/test", token: agent})
	h.expect(r, 200, "")
	if r.data()["sent"] != float64(1) || len(push.received()) != 1 || push.received()[0]["test"] != true {
		t.Fatalf("test push %s %v", r.raw, push.received())
	}

	// A notification reaches the device, decrypted by the browser's keys.
	h.inbound("905551110003", "wamid.p1", "Merhaba", time.Now())
	conv := h.conversationOf("905551110003")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: owner,
		body: map[string]any{"assignee_id": agentID}}), 200, "")
	h.notifyPump()
	got := push.received()
	if len(got) != 2 || !strings.Contains(got[1]["title"].(string), "assigned you a conversation") ||
		!strings.HasSuffix(got[1]["url"].(string), "/inbox?status=all&c="+conv) || got[1]["notification_id"] == nil {
		t.Fatalf("push %v", got)
	}

	// The push service says the subscription is gone: the device goes.
	push.mu.Lock()
	push.status = http.StatusGone
	push.mu.Unlock()
	if _, _, err := h.svc.notify.TestPush(h.ctx(), &principal.Principal{Kind: principal.KindUser, ID: uuid.MustParse(agentID), TenantID: h.tenantID}, "en"); err != nil {
		t.Fatal(err)
	}
	if h.count("SELECT count(*) FROM push_subscriptions") != 0 {
		t.Fatal("gone subscription kept")
	}
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/me/push-subscriptions/" + devID, token: agent}), 404, "NOT_FOUND")
}
