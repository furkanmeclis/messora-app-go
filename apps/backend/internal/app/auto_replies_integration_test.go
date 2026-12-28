//go:build integration

package app

import (
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

const awayText = "Merhaba, mesajınız için teşekkürler. En kısa sürede size dönüş yapacağız."

// autoSettings are the default settings in a mode with effects.
func autoSettings(mode string, effects ...string) map[string]any {
	eff := map[string]any{"unread": false, "notifications": false, "campaign": false, "automation": false}
	for _, e := range effects {
		eff[e] = true
	}
	return map[string]any{"mode": mode, "effects": eff, "detection": map[string]any{
		"timing":   map[string]any{"enabled": true, "min_seconds": 0, "max_seconds": 5},
		"phrases":  map[string]any{"enabled": true, "list": []string{"mesajınız için teşekkürler", "size dönüş yapacağız"}},
		"repeated": true, "not_read": true, "min_signals": 2}}
}

func with(m map[string]any, path string, v any) map[string]any {
	at := m
	parts := strings.Split(path, ".")
	for _, p := range parts[:len(parts)-1] {
		at = at[p].(map[string]any)
	}
	at[parts[len(parts)-1]] = v
	return m
}

func (h *harness) autoReplies(token, query string, body map[string]any) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "PUT", path: "/api/v1/settings/auto-replies" + query, token: token, body: body})
	h.expect(r, 200, "")
	return r.data()
}

// ours records a text of ours to the test customer, sent at sentAt; the
// delivery comes with deliveredAt. It returns the message's id and wamid.
func (h *harness) ours(phoneID string, sentAt time.Time) (id, wamid string) {
	h.t.Helper()
	wamid = "wamid.ours." + uuid.NewString()
	if err := h.pool.QueryRow(h.ctx(), `WITH c AS (
			INSERT INTO contacts (phone_e164, name, source) VALUES ($1, 'Deneme Kişi', 'manual')
			ON CONFLICT DO NOTHING RETURNING id)
		INSERT INTO messages (phone_number_id, contact_id, direction, type, body, status, status_rank, source, wamid, sent_at, created_at, occurred_at)
		SELECT $2, coalesce((SELECT id FROM c), (SELECT id FROM contacts WHERE phone_e164 = $1)), 'outbound', 'text', 'Yeni ürünlerimize bakın', 'sent', 3, 'panel', $3, $4, $4, $4
		RETURNING id`, "+"+testCustomer, phoneID, wamid, sentAt).Scan(&id); err != nil {
		h.t.Fatal(err)
	}
	return id, wamid
}

func (h *harness) reported(wamid, status string, at time.Time) {
	h.t.Helper()
	h.webhook(whatsapptest.StatusUpdate(testPNID, wamid, status, testCustomer, "", at, 0))
}

// autoReplyOf is the auto_reply field of a customer message in the history.
func (h *harness) autoReplyOf(token, wamid string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/conversations/" + h.conversationOf(testCustomer) + "/messages", token: token})
	h.expect(r, 200, "")
	for _, m := range r.list() {
		m := m.(map[string]any)
		if m["wamid"] == wamid {
			a, _ := m["auto_reply"].(map[string]any)
			return a
		}
	}
	h.t.Fatalf("no message %s", wamid)
	return nil
}

func (h *harness) labelled(token, wamid string) bool {
	h.t.Helper()
	a := h.autoReplyOf(token, wamid)
	return a != nil && a["automatic"] == true
}

func (h *harness) idOf(wamid string) string {
	h.t.Helper()
	var id string
	if err := h.pool.QueryRow(h.ctx(), "SELECT id::text FROM messages WHERE wamid = $1", wamid).Scan(&id); err != nil {
		h.t.Fatal(err)
	}
	return id
}

func (h *harness) correct(token, wamid string, automatic bool) resp {
	h.t.Helper()
	return h.do(call{method: "PUT", path: "/api/v1/conversations/" + h.conversationOf(testCustomer) + "/messages/" + h.idOf(wamid) + "/auto-reply",
		token: token, body: map[string]any{"automatic": automatic}})
}

// timePasses lets everything that waits run as if d had gone by.
func (h *harness) timePasses(d time.Duration) {
	h.t.Helper()
	h.svc.autoReplies.SetClock(func() time.Time { return time.Now().Add(d) })
	if _, err := h.pool.Exec(h.ctx(), "UPDATE outbox_events SET available_at = now() WHERE published_at IS NULL AND topic LIKE 'task:autoreply:%'"); err != nil {
		h.t.Fatal(err)
	}
	h.drain()
	h.svc.autoReplies.SetClock(time.Now)
}

// did is what a customer message set off.
type did struct {
	unread, waiting, notified, replied, runs, campaignRuns, autoReplied int
}

// watched sets up what a customer message sets off: an agent the
// conversation is assigned to, automations and a campaign.
type watched struct {
	h                          *harness
	owner, phoneID             string
	agent, agentID             string
	onMessage, onReply, campID string
}

func newWatched(t *testing.T, settings map[string]any) *watched {
	h := newHarness(t)
	w := &watched{h: h}
	w.owner, w.phoneID = h.connect()
	h.autoReplies(w.owner, "", settings)
	var agentID string
	w.agent, agentID = h.invite(w.owner, "agent@auto.test", "agent")
	step := func(tag string) []any { return []any{map[string]any{"type": "add_tag", "tag": tag}} }
	w.onMessage = h.automation(w.owner, map[string]any{"name": "Any", "active": true, "trigger_type": "message_received", "trigger": map[string]any{"match": "any"}, "steps": step("yazdi")})
	w.onReply = h.automation(w.owner, map[string]any{"name": "Reply", "active": true, "trigger_type": "campaign_reply", "steps": step("cevapladi")})
	w.agentID = agentID
	w.settle()
	return w
}

// again is a new customer for the next case: everything about the last one
// is gone, the workspace and its automations stay. (A new harness takes
// many times as long; harnesses share process-wide state, so the cases
// cannot run at the same time.)
func (w *watched) again(t *testing.T, settings map[string]any) *watched {
	w.h.t = t
	w.h.svc.autoReplies.SetClock(time.Now)
	w.h.ownerExec("TRUNCATE contacts, campaigns, webhook_events, auto_reply_ai_months, ai_usage CASCADE")
	w.h.ownerExec("DELETE FROM outbox_events")
	w.campID = ""
	w.h.autoReplies(w.owner, "", settings)
	w.settle()
	return w
}

// settle leaves an old conversation of the customer, assigned and read.
func (w *watched) settle() {
	h := w.h
	h.inbound(testCustomer, "wamid.old", "Selam", time.Now().Add(-48*time.Hour))
	conv := h.conversationOf(testCustomer)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: w.owner, body: map[string]any{"assignee_id": w.agentID}}), 200, "")
	h.drain()
	h.reported(func() string { _, w := h.ours(w.phoneID, time.Now().Add(-47*time.Hour)); return w }(), "delivered", time.Now().Add(-47*time.Hour))
	h.ownerExec("UPDATE conversations SET unread_count = 0, waiting_since = NULL")
	h.ownerExec("DELETE FROM automation_runs")
	h.ownerExec("DELETE FROM outbox_events WHERE topic = 'task:notify:deliver'")
}

// campaign sends the customer a campaign message, delivered at.
func (w *watched) campaign(deliveredAt time.Time) string {
	w.h.t.Helper()
	w.campID = w.h.campaignReached(w.phoneID, "Kampanya "+uuid.NewString()[:4], deliveredAt)
	wamid := "wamid.camp." + uuid.NewString()
	w.h.ownerExec("UPDATE messages SET wamid = $2, occurred_at = $3, delivered_at = $3 WHERE campaign_id = $1", w.campID, wamid, deliveredAt)
	return wamid
}

func (w *watched) did() did {
	h := w.h
	h.t.Helper()
	d := did{unread: h.count("SELECT unread_count FROM conversations"), waiting: h.count("SELECT count(*) FROM conversations WHERE waiting_since IS NOT NULL"),
		notified: h.count("SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:deliver' AND payload::text LIKE '%conversation.message%'"), runs: h.runs(w.onMessage), campaignRuns: h.runs(w.onReply)}
	if w.campID != "" {
		r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + w.campID, token: w.owner})
		h.expect(r, 200, "")
		c := r.data()["counts"].(map[string]any)
		d.replied, d.autoReplied = int(c["a_replied"].(float64)), int(c["a_auto_replied"].(float64))
		h.countersMatchRecompute(w.campID)
	}
	return d
}

func (w *watched) want(what string, want did) {
	w.h.t.Helper()
	if got := w.did(); got != want {
		w.h.t.Fatalf("%s:\n got %+v\nwant %+v", what, got, want)
	}
}

func TestAutoReplySettings(t *testing.T) {
	h := newHarness(t)
	owner, phoneID := h.connect()
	agent, _ := h.invite(owner, "agent@auto.test", "agent")
	path := "/api/v1/settings/auto-replies"
	r := h.do(call{method: "GET", path: path, token: owner})
	h.expect(r, 200, "")
	d := r.data()
	if d["mode"] != "label" || d["ai"].(map[string]any)["enabled"] != false || len(d["default_phrases"].([]any)) != 6 || d["overridden"] != false {
		t.Fatalf("defaults: %s", r.raw)
	}
	timing := d["detection"].(map[string]any)["timing"].(map[string]any)
	if timing["min_seconds"] != 0.0 || timing["max_seconds"] != 5.0 || d["detection"].(map[string]any)["min_signals"] != 2.0 {
		t.Fatalf("default detection: %s", r.raw)
	}
	for name, body := range map[string]map[string]any{
		"mode":           autoSettings("loud"),
		"no effect":      autoSettings("apply"),
		"too long":       with(autoSettings("label"), "detection.timing.max_seconds", 61),
		"min above max":  with(autoSettings("label"), "detection.timing.min_seconds", 9),
		"signals":        with(autoSettings("label"), "detection.min_signals", 5),
		"short phrase":   with(autoSettings("label"), "detection.phrases.list", []string{"a"}),
		"unknown tag":    with(autoSettings("apply", "unread"), "effects.tag_id", uuid.NewString()),
		"ai without cap": with(autoSettings("label"), "ai", map[string]any{"enabled": true, "monthly_limit": 0}),
	} {
		if r := h.do(call{method: "PUT", path: path, token: owner, body: body}); r.status != 422 {
			t.Errorf("%s: %d %s", name, r.status, r.raw)
		}
	}
	// More signals than are on could never agree.
	body := autoSettings("label")
	for _, k := range []string{"repeated", "not_read"} {
		body = with(body, "detection."+k, false)
	}
	h.expect(h.do(call{method: "PUT", path: path, token: owner, body: with(body, "detection.min_signals", 3)}), 422, "VALIDATION_ERROR")
	h.expect(h.do(call{method: "PUT", path: path, token: agent, body: autoSettings("off")}), 403, "")

	got := h.autoReplies(owner, "", with(autoSettings("apply", "unread"), "ai", map[string]any{"enabled": true, "monthly_limit": 9}))
	if l := got["detection"].(map[string]any)["phrases"].(map[string]any)["list"].([]any); len(l) != 2 {
		t.Fatalf("phrases kept: %v", l)
	}
	// A number of its own; the AI settings stay the workspace's.
	num := h.autoReplies(owner, "?phone_number_id="+phoneID, with(autoSettings("off"), "ai", map[string]any{"enabled": false, "monthly_limit": 1}))
	if num["mode"] != "off" || num["overridden"] != true || num["ai"].(map[string]any)["monthly_limit"] != 9.0 {
		t.Fatalf("number: %v", num)
	}
	r = h.do(call{method: "GET", path: path, token: owner})
	if r.data()["mode"] != "apply" || r.data()["overridden_numbers"].([]any)[0] != phoneID {
		t.Fatalf("workspace: %s", r.raw)
	}
	r = h.do(call{method: "DELETE", path: path + "?phone_number_id=" + phoneID, token: owner})
	h.expect(r, 200, "")
	if r.data()["mode"] != "apply" || r.data()["overridden"] != false {
		t.Fatalf("follows again: %s", r.raw)
	}
	h.expect(h.do(call{method: "GET", path: path + "?phone_number_id=" + uuid.NewString(), token: owner}), 404, "")
	if n := h.count("SELECT count(*) FROM audit_logs WHERE action = 'settings.auto_replies_update'"); n != 3 {
		t.Fatalf("audit entries: %d", n)
	}
}

func TestAutoReplyModes(t *testing.T) {
	w := newWatched(t, autoSettings("off"))
	now := time.Now().Truncate(time.Second)
	normal := did{unread: 1, waiting: 1, notified: 1, replied: 1, runs: 1, campaignRuns: 1}
	for _, tc := range []struct {
		name     string
		settings map[string]any
		labelled bool
		want     did
	}{
		{"off", autoSettings("off", "unread", "notifications", "campaign", "automation"), false, normal},
		{"label", autoSettings("label", "unread", "notifications", "campaign", "automation"), true, normal},
		{"unread", autoSettings("apply", "unread"), true, did{notified: 1, replied: 1, runs: 1, campaignRuns: 1}},
		{"notifications", autoSettings("apply", "notifications"), true, did{unread: 1, replied: 1, runs: 1, campaignRuns: 1}},
		{"campaign", autoSettings("apply", "campaign"), true, did{unread: 1, waiting: 1, notified: 1, runs: 1, autoReplied: 1}},
		{"automation", autoSettings("apply", "automation"), true, did{unread: 1, waiting: 1, notified: 1, replied: 1, campaignRuns: 1}},
		{"all", autoSettings("apply", "unread", "notifications", "campaign", "automation"), true, did{autoReplied: 1}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			w := w.again(t, tc.settings)
			w.campaign(now.Add(-60 * time.Second))
			w.h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-57*time.Second))
			w.h.drain()
			if got := w.h.labelled(w.owner, "wamid.auto"); got != tc.labelled {
				t.Fatalf("labelled %v", got)
			}
			w.want("automatic", tc.want)
			// The 24-hour window opens as Meta opens it.
			if c := w.h.conversation(w.owner, w.h.conversationOf(testCustomer)); c["window_open"] != true {
				t.Fatalf("window: %v", c["window_open"])
			}
			// Nothing changes when time goes by.
			w.h.timePasses(time.Minute)
			w.want("a minute later", tc.want)

			// The next real message is a message like any other, and the
			// campaign's first reply when the automatic one was none.
			w.h.inbound(testCustomer, "wamid.real", "Kırmızı olandan iki tane istiyorum", now.Add(-20*time.Second))
			w.h.drain()
			w.h.timePasses(time.Minute)
			after := tc.want
			after.unread, after.waiting, after.replied, after.campaignRuns = after.unread+1, 1, 1, 1
			after.runs++
			got := w.did()
			if after.notified = got.notified; got.notified < 1 {
				t.Fatal("nobody was told about the real message")
			}
			if got != after {
				t.Fatalf("real message:\n got %+v\nwant %+v", got, after)
			}
			if w.h.labelled(w.owner, "wamid.real") {
				t.Fatal("a real message is labelled")
			}
		})
	}
}

func TestAutoReplyTiming(t *testing.T) {
	h := newHarness(t)
	owner, phoneID := h.connect()
	h.autoReplies(owner, "", with(with(autoSettings("label"), "detection.not_read", false), "detection.timing.min_seconds", 2))
	base := time.Now().Add(-10 * time.Hour).Truncate(time.Second)
	for i, tc := range []struct {
		after time.Duration
		want  bool
	}{{time.Second, false}, {2 * time.Second, true}, {5 * time.Second, true}, {6 * time.Second, false}, {-time.Second, false}} {
		at := base.Add(time.Duration(i) * time.Hour)
		_, wamid := h.ours(phoneID, at.Add(-3*time.Second))
		h.reported(wamid, "delivered", at)
		in := "wamid.t" + string(rune('0'+i))
		// Another text each time, so that only time and phrase speak.
		h.inbound(testCustomer, in, "Mesajınız için teşekkürler "+strings.Repeat("a", i+1), at.Add(tc.after))
		h.timePasses(time.Minute)
		if got := h.labelled(owner, in); got != tc.want {
			t.Errorf("%s after the delivery: %v, want %v (%v)", tc.after, got, tc.want, h.autoReplyOf(owner, in))
		}
	}
}

func TestAutoReplyLateDeliveryReport(t *testing.T) {
	w := newWatched(t, autoSettings("off"))
	now := time.Now().Truncate(time.Second)
	all := []string{"unread", "notifications", "campaign", "automation"}
	t.Run("comes while the message waits", func(t *testing.T) {
		w := w.again(t, autoSettings("apply", all...))
		_, ours := w.h.ours(w.phoneID, now.Add(-10*time.Second))
		w.h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-6*time.Second))
		w.h.drain()
		// In the inbox at once, the rest waits.
		w.want("waiting", did{unread: 1})
		if a := w.h.autoReplyOf(w.owner, "wamid.auto"); a["pending"] != true || a["automatic"] != false {
			t.Fatalf("pending: %v", a)
		}
		w.h.reported(ours, "delivered", now.Add(-8*time.Second))
		w.h.drain()
		w.want("report", did{})
		if !w.h.labelled(w.owner, "wamid.auto") {
			t.Fatal("not labelled")
		}
	})
	t.Run("never comes", func(t *testing.T) {
		w := w.again(t, autoSettings("apply", all...))
		w.h.ours(w.phoneID, now.Add(-10*time.Second))
		w.h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-6*time.Second))
		w.h.timePasses(6 * time.Second)
		w.want("released", did{unread: 1, waiting: 1, notified: 1, runs: 1})
		w.h.timePasses(time.Hour)
		w.want("only once", did{unread: 1, waiting: 1, notified: 1, runs: 1})
	})
	t.Run("the task is lost", func(t *testing.T) {
		w := w.again(t, autoSettings("apply", all...))
		w.h.ours(w.phoneID, now.Add(-10*time.Second))
		w.h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-6*time.Second))
		w.h.ownerExec("DELETE FROM outbox_events WHERE topic LIKE 'task:autoreply:%'")
		w.h.svc.autoReplies.SetClock(func() time.Time { return time.Now().Add(time.Minute) })
		if err := w.h.svc.autoReplies.Sweep(w.h.ctx()); err != nil {
			t.Fatal(err)
		}
		w.h.drain()
		w.want("swept", did{unread: 1, waiting: 1, notified: 1, runs: 1})
	})
	// The ordinary queue is full: the look after the report does not run.
	stuck := func(w *watched, ours string) {
		w.h.reported(ours, "delivered", now.Add(-8*time.Second))
		w.h.ownerExec("DELETE FROM outbox_events WHERE topic = 'task:autoreply:settle'")
	}
	t.Run("the look after it does not run", func(t *testing.T) {
		w := w.again(t, autoSettings("apply", all...))
		_, ours := w.h.ours(w.phoneID, now.Add(-10*time.Second))
		w.h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-6*time.Second))
		w.h.inbound(testCustomer, "wamid.real", "Do you have it in green?", now.Add(-2*time.Second))
		stuck(w, ours)
		w.h.timePasses(6 * time.Second)
		if !w.h.labelled(w.owner, "wamid.auto") || w.h.labelled(w.owner, "wamid.real") {
			t.Fatalf("not decided when its time was over: %v %v", w.h.autoReplyOf(w.owner, "wamid.auto"), w.h.autoReplyOf(w.owner, "wamid.real"))
		}
		if n := w.h.count("SELECT count(*) FROM auto_reply_checks WHERE held"); n != 0 {
			t.Fatalf("%d messages are still kept back", n)
		}
	})
	t.Run("only the label, and its tasks do not run", func(t *testing.T) {
		w := w.again(t, autoSettings("label"))
		_, ours := w.h.ours(w.phoneID, now.Add(-10*time.Second))
		w.h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-6*time.Second))
		stuck(w, ours)
		w.h.timePasses(6 * time.Second)
		w.want("a message like any other", did{unread: 1, waiting: 1, notified: 1, runs: 1})
		if w.h.labelled(w.owner, "wamid.auto") {
			t.Fatal("labelled without a look")
		}
		w.h.svc.autoReplies.SetClock(func() time.Time { return time.Now().Add(time.Minute) })
		if err := w.h.svc.autoReplies.Sweep(w.h.ctx()); err != nil {
			t.Fatal(err)
		}
		w.h.drain()
		w.want("swept", did{unread: 1, waiting: 1, notified: 1, runs: 1})
		if !w.h.labelled(w.owner, "wamid.auto") {
			t.Fatal("the label was lost")
		}
	})
	t.Run("comes after it went on", func(t *testing.T) {
		w := w.again(t, autoSettings("apply", all...))
		_, ours := w.h.ours(w.phoneID, now.Add(-10*time.Second))
		w.h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-6*time.Second))
		w.h.timePasses(6 * time.Second)
		// Read first, delivered later: the earlier time counts.
		w.h.reported(ours, "read", now.Add(-2*time.Second))
		w.h.drain()
		w.h.reported(ours, "delivered", now.Add(-8*time.Second))
		w.h.drain()
		// The counts are taken back; what ran, ran.
		w.want("late", did{notified: 1, runs: 1})
		if !w.h.labelled(w.owner, "wamid.auto") {
			t.Fatal("not labelled")
		}
	})
	t.Run("speaks for a person", func(t *testing.T) {
		w := w.again(t, autoSettings("apply", all...))
		_, ours := w.h.ours(w.phoneID, now.Add(-90*time.Second))
		w.h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-10*time.Second))
		w.h.reported(ours, "read", now.Add(-40*time.Second))
		w.h.reported(ours, "delivered", now.Add(-80*time.Second))
		w.h.drain()
		w.h.timePasses(time.Minute)
		w.want("a person", did{unread: 1, waiting: 1, notified: 1, runs: 1})
	})
}

func TestAutoReplyNeverTheseMessages(t *testing.T) {
	now := time.Now().Truncate(time.Second)
	w := newWatched(t, with(autoSettings("apply", "unread", "notifications", "campaign", "automation"), "detection.min_signals", 1))
	h := w.h
	ours := w.campaign(now.Add(-60 * time.Second))
	at := now.Add(-58 * time.Second)
	for i, body := range [][]byte{
		inboundButton(testCustomer, "wamid.n0", awayText, awayText, at),
		whatsapptest.InboundReply(testPNID, testCustomer, "wamid.n1", ours, awayText, at),
		whatsapptest.InboundReaction(testPNID, testCustomer, "wamid.n2", ours, "👍", at),
		whatsapptest.InboundText(testPNID, testCustomer, "wamid.n3", "Bir sorum olacaktı", "", now.Add(-10*time.Minute)),
	} {
		h.webhook(body)
		h.drain()
		if n := h.count("SELECT count(*) FROM auto_reply_checks WHERE verdict <> 'real'"); n != 0 {
			t.Fatalf("message %d counts as automatic", i)
		}
	}
	h.expect(h.correct(w.owner, "wamid.n0", true), 409, "NOT_AN_AUTO_REPLY")
	// An opt-out is one, whatever else it looks like.
	h.webhook(whatsapptest.InboundText(testPNID, testCustomer, "wamid.stop", "STOP", "", at))
	h.drain()
	if h.count("SELECT count(*) FROM auto_reply_checks WHERE verdict <> 'real'") != 0 ||
		h.count("SELECT count(*) FROM contacts WHERE phone_e164 = $1 AND marketing_consent = 'opted_out'", "+"+testCustomer) != 1 {
		t.Fatal("the opt-out")
	}
	h.expect(h.correct(w.owner, "wamid.stop", true), 409, "NOT_AN_AUTO_REPLY")
}

func TestAutoReplyPerNumber(t *testing.T) {
	now := time.Now().Truncate(time.Second)
	w := newWatched(t, autoSettings("off"))
	w.h.autoReplies(w.owner, "?phone_number_id="+w.phoneID, autoSettings("apply", "unread"))
	w.campaign(now.Add(-60 * time.Second))
	w.h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-57*time.Second))
	w.h.drain()
	if !w.h.labelled(w.owner, "wamid.auto") || w.did().unread != 0 {
		t.Fatal("the number's own settings do not count")
	}
	w.h.expect(w.h.do(call{method: "DELETE", path: "/api/v1/settings/auto-replies?phone_number_id=" + w.phoneID, token: w.owner}), 200, "")
	w.h.inbound(testCustomer, "wamid.auto2", awayText, now.Add(-55*time.Second))
	w.h.drain()
	if w.h.labelled(w.owner, "wamid.auto2") || w.did().unread != 1 {
		t.Fatal("the workspace's settings do not count again")
	}
}

func TestAutoReplyAI(t *testing.T) {
	w := newWatched(t, autoSettings("off"))
	script := w.h.setupAIOnly(w.owner)
	now := time.Now().Truncate(time.Second)
	all := []string{"unread", "notifications", "campaign", "automation"}
	// Only the phrase speaks: undecided.
	undecided := "Mesajınız için teşekkürler, ekibimiz inceliyor"
	verdict := func(v string) func(ai.Request) (ai.Response, error) {
		return func(ai.Request) (ai.Response, error) { return structured(map[string]any{"verdict": v}), nil }
	}
	released, hidden := did{unread: 1, waiting: 1, notified: 1, runs: 1}, did{}
	for _, tc := range []struct {
		name   string
		answer func(ai.Request) (ai.Response, error)
		limit  int
		body   string
		calls  int32
		want   did
		label  bool
	}{
		{"automatic", verdict("automatic"), 5, undecided, 1, hidden, true},
		{"real", verdict("real"), 5, undecided, 1, released, false},
		{"unsure", verdict("unsure"), 5, undecided, 1, released, false},
		{"nonsense", verdict("perhaps"), 5, undecided, 1, released, false},
		{"error", func(ai.Request) (ai.Response, error) { return ai.Response{}, errors.New("down") }, 5, undecided, 1, released, false},
		{"no signal at all", verdict("automatic"), 5, "Fiyat nedir acaba", 0, released, false},
		{"over the limit", verdict("automatic"), 1, undecided, 0, released, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			w := w.again(t, autoSettings("off"))
			w.h.autoReplies(w.owner, "", with(autoSettings("apply", all...), "ai", map[string]any{"enabled": true, "monthly_limit": tc.limit}))
			var calls atomic.Int32
			script.answer(func(req ai.Request) (ai.Response, error) {
				calls.Add(1)
				if req.Output == nil || req.Output.Name != ai.AutoReplySchemaName || !strings.Contains(req.Messages[0].Text, "Yeni ürünlerimize bakın") ||
					strings.Contains(req.System, undecided) {
					t.Errorf("request: %+v", req)
				}
				return tc.answer(req)
			})
			if tc.name == "over the limit" {
				w.h.ownerExec("INSERT INTO auto_reply_ai_months (tenant_id, month, used) SELECT tenant_id, date_trunc('month', now() AT TIME ZONE 'UTC')::date, 1 FROM conversations LIMIT 1")
			}
			_, ours := w.h.ours(w.phoneID, now.Add(-5*time.Minute))
			w.h.reported(ours, "delivered", now.Add(-5*time.Minute))
			w.h.inbound(testCustomer, "wamid.u", tc.body, now.Add(-time.Second))
			if tc.calls > 0 {
				w.want("while the AI thinks", did{unread: 1})
			}
			w.h.drain()
			if t.Failed() || calls.Load() < tc.calls {
				var s string
				_ = w.h.pool.QueryRow(w.h.ctx(), "SELECT json_agg(k)::text FROM auto_reply_checks k").Scan(&s)
				t.Log(s)
			}
			if calls.Load() < tc.calls || (tc.calls == 0 && calls.Load() != 0) {
				t.Fatalf("the AI was asked %d times", calls.Load())
			}
			w.want("answered", tc.want)
			if w.h.labelled(w.owner, "wamid.u") != tc.label {
				t.Fatal("label")
			}
			w.h.timePasses(time.Hour)
			w.want("later", tc.want)
			if n := w.h.count("SELECT count(*) FROM ai_usage WHERE purpose = 'auto_reply'"); tc.calls > 0 && n < 1 {
				t.Fatalf("usage rows: %d", n)
			}
			if used := w.h.count("SELECT coalesce(sum(used), 0) FROM auto_reply_ai_months"); tc.calls > 0 && used != 1 {
				t.Fatalf("used %d", used)
			}
		})
	}
	t.Run("no answer in time", func(t *testing.T) {
		w := w.again(t, autoSettings("off"))
		script.answer(verdict("automatic"))
		w.h.autoReplies(w.owner, "", with(autoSettings("apply", all...), "ai", map[string]any{"enabled": true, "monthly_limit": 5}))
		_, ours := w.h.ours(w.phoneID, now.Add(-5*time.Minute))
		w.h.reported(ours, "delivered", now.Add(-5*time.Minute))
		w.h.inbound(testCustomer, "wamid.u", undecided, now.Add(-time.Second))
		w.h.ownerExec("DELETE FROM outbox_events WHERE topic = 'task:autoreply:ai'")
		w.h.timePasses(26 * time.Second)
		w.want("went on without the AI", released)
	})
}

func TestAutoReplyCorrection(t *testing.T) {
	now := time.Now().Truncate(time.Second)
	w := newWatched(t, autoSettings("off"))
	h := w.h
	r := h.do(call{method: "POST", path: "/api/v1/tags", token: w.owner, body: map[string]any{"name": "Otomatik yanıt"}})
	h.expect(r, 201, "")
	tag := r.data()["id"].(string)
	h.autoReplies(w.owner, "", with(autoSettings("apply", "unread", "notifications", "campaign", "automation"), "effects.tag_id", tag))
	w.campaign(now.Add(-60 * time.Second))
	h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-57*time.Second))
	h.drain()
	w.want("automatic", did{autoReplied: 1})
	if !h.hasTag(testCustomer, "Otomatik yanıt") {
		t.Fatal("no tag")
	}
	// "This is a person": the counts follow, nobody is notified, nothing runs.
	h.expect(h.correct(w.agent, "wamid.auto", false), 200, "")
	h.drain()
	w.want("corrected", did{unread: 1, waiting: 1, replied: 1})
	if h.hasTag(testCustomer, "Otomatik yanıt") {
		t.Fatal("the automatic tag stayed")
	}
	if a := h.autoReplyOf(w.owner, "wamid.auto"); a["automatic"] != false || a["decided_by"] != "agent" {
		t.Fatalf("shown: %v", a)
	}
	// The same words of the same person are a person's from now on.
	h.inbound(testCustomer, "wamid.auto2", strings.ToUpper(awayText), now.Add(-56*time.Second))
	h.drain()
	if h.labelled(w.owner, "wamid.auto2") || w.did().unread != 2 {
		t.Fatalf("same text: %v", h.autoReplyOf(w.owner, "wamid.auto2"))
	}
	// And back; a tag a person gave stays.
	h.ownerExec(`INSERT INTO contact_tags (tenant_id, contact_id, tag_id) SELECT tenant_id, id, $2 FROM contacts WHERE phone_e164 = $1`, "+"+testCustomer, tag)
	h.expect(h.correct(w.agent, "wamid.auto", true), 200, "")
	h.expect(h.correct(w.agent, "wamid.auto2", true), 200, "")
	h.drain()
	if d := w.did(); d.unread != 0 || d.waiting != 0 || d.replied != 0 {
		t.Fatalf("automatic again: %+v", d)
	}
	h.expect(h.correct(w.agent, "wamid.auto", false), 200, "")
	if !h.hasTag(testCustomer, "Otomatik yanıt") {
		t.Fatal("a tag a person gave went")
	}
	// Twice is once.
	before := w.did()
	h.expect(h.correct(w.agent, "wamid.auto", false), 200, "")
	h.drain()
	w.want("twice", before)
	// A message no signal spoke for can be marked too.
	h.inbound(testCustomer, "wamid.plain", "Şu an müsait değilim", now)
	h.drain()
	u := w.did().unread
	h.expect(h.correct(w.agent, "wamid.plain", true), 200, "")
	if !h.labelled(w.owner, "wamid.plain") || w.did().unread != u-1 {
		t.Fatal("marking a plain message")
	}
	if h.count("SELECT count(*) FROM audit_logs WHERE action = 'message.auto_reply_correct'") < 4 {
		t.Fatal("audit")
	}
	h.autoReplies(w.owner, "", autoSettings("off"))
	h.expect(h.correct(w.agent, "wamid.plain", false), 409, "AUTO_REPLIES_OFF")
}

func TestAutoReplyCorrectionWhileWaiting(t *testing.T) {
	now := time.Now().Truncate(time.Second)
	w := newWatched(t, autoSettings("apply", "unread", "notifications", "campaign", "automation"))
	w.h.ours(w.phoneID, now.Add(-10*time.Second))
	w.h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-6*time.Second))
	w.h.expect(w.h.correct(w.agent, "wamid.auto", false), 200, "")
	w.h.drain()
	w.want("goes on at once", did{unread: 1, waiting: 1, notified: 1, runs: 1})
	w.h.timePasses(time.Hour)
	w.want("once", did{unread: 1, waiting: 1, notified: 1, runs: 1})
}

func TestAutoReplyPreviewChangesNothing(t *testing.T) {
	h := newHarness(t)
	owner, phoneID := h.connect()
	h.autoReplies(owner, "", autoSettings("off"))
	at := time.Now().Add(-24 * time.Hour).Truncate(time.Second)
	_, ours := h.ours(phoneID, at.Add(-3*time.Second))
	h.reported(ours, "delivered", at)
	h.inbound(testCustomer, "wamid.auto", awayText, at.Add(3*time.Second))
	h.inbound(testCustomer, "wamid.real", "Kırmızı olandan iki tane istiyorum", at.Add(time.Hour))
	h.drain()
	// Messages of another origin (an import) carry no payload of Meta's.
	if _, err := h.pool.Exec(h.ctx(), "UPDATE messages SET payload = '{}' WHERE wamid = 'wamid.auto'"); err != nil {
		t.Fatal(err)
	}
	state := func() string {
		var s string
		if err := h.pool.QueryRow(h.ctx(), `SELECT concat((SELECT json_agg(c) FROM conversations c), (SELECT count(*) FROM auto_reply_checks),
			(SELECT count(*) FROM outbox_events), (SELECT json_agg(s) FROM settings s))`).Scan(&s); err != nil {
			t.Fatal(err)
		}
		return s
	}
	before := state()
	r := h.do(call{method: "POST", path: "/api/v1/settings/auto-replies/preview", token: owner, body: autoSettings("apply", "unread")})
	h.expect(r, 200, "")
	d := r.data()
	if d["checked_count"] != 2.0 || d["marked_count"] != 1.0 || len(d["items"].([]any)) != 1 {
		t.Fatalf("preview: %s", r.raw)
	}
	it := d["items"].([]any)[0].(map[string]any)
	var signals []string
	b, _ := json.Marshal(it["signals"])
	_ = json.Unmarshal(b, &signals)
	if it["text"] != awayText || !slices.Contains(signals, "timing") || !slices.Contains(signals, "phrase") || it["delay_seconds"] != 3.0 || it["conversation_id"] == nil {
		t.Fatalf("item: %v", it)
	}
	if state() != before {
		t.Fatal("the preview changed something")
	}
	r = h.do(call{method: "POST", path: "/api/v1/settings/auto-replies/preview", token: owner, body: with(autoSettings("label"), "detection.min_signals", 4)})
	h.expect(r, 200, "")
	if r.data()["marked_count"] != 0.0 || r.data()["undecided_count"] != 1.0 {
		t.Fatalf("stricter: %s", r.raw)
	}
}

func TestAutoReplyRecount(t *testing.T) {
	now := time.Now().Truncate(time.Second)
	w := newWatched(t, autoSettings("off"))
	h := w.h
	w.campaign(now.Add(-26 * time.Hour))
	h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-26*time.Hour).Add(3*time.Second))
	h.drain()
	w.want("before", did{unread: 1, waiting: 1, notified: 1, replied: 1, runs: 1, campaignRuns: 1})
	path := "/api/v1/settings/auto-replies/recount"
	h.expect(h.do(call{method: "POST", path: path, token: w.owner}), 409, "AUTO_REPLIES_NOT_APPLIED")
	h.autoReplies(w.owner, "", autoSettings("apply", "campaign"))
	r := h.do(call{method: "POST", path: path, token: w.owner})
	h.expect(r, 200, "")
	if d := r.data(); d["checked_count"] != 1.0 || d["changed_count"] != 1.0 || d["remaining"] != false {
		t.Fatalf("recount: %s", r.raw)
	}
	// The reply is taken back as a difference of -1, which the fold moves
	// into the campaign's row.
	replied := func(what string, row, deltas, total int) {
		t.Helper()
		got := [3]int{h.count("SELECT replied FROM campaign_counters WHERE campaign_id = $1", w.campID),
			h.count("SELECT coalesce(sum(replied), 0) FROM campaign_counter_deltas WHERE campaign_id = $1", w.campID),
			h.count("SELECT replied FROM campaign_counter_totals WHERE campaign_id = $1", w.campID)}
		if got != [3]int{row, deltas, total} {
			t.Fatalf("%s: row, differences, total %v, want %v", what, got, [3]int{row, deltas, total})
		}
	}
	replied("taken back", 1, -1, 0)
	if err := h.svc.campaigns.FoldCounters(h.ctx()); err != nil {
		t.Fatal(err)
	}
	replied("folded", 0, 0, 0)
	h.drain()
	w.want("after", did{unread: 1, waiting: 1, notified: 1, autoReplied: 1, runs: 1, campaignRuns: 1})
	r = h.do(call{method: "POST", path: path, token: w.owner})
	h.expect(r, 200, "")
	if r.data()["changed_count"] != 0.0 {
		t.Fatalf("again: %s", r.raw)
	}
	// What was only labelled when it came is taken out too.
	h.autoReplies(w.owner, "", autoSettings("label"))
	w.campaign(now.Add(-25 * time.Hour))
	h.inbound(testCustomer, "wamid.auto2", awayText, now.Add(-25*time.Hour).Add(2*time.Second))
	h.drain()
	if d := w.did(); d.replied != 1 || !h.labelled(w.owner, "wamid.auto2") {
		t.Fatalf("labelled only: %+v", d)
	}
	h.autoReplies(w.owner, "", autoSettings("apply", "campaign"))
	r = h.do(call{method: "POST", path: path, token: w.owner})
	h.expect(r, 200, "")
	if d := w.did(); r.data()["changed_count"] != 1.0 || d.replied != 0 || d.autoReplied != 1 {
		t.Fatalf("labelled ones: %s %+v", r.raw, d)
	}
	// Without delivery times nothing is judged.
	w.campaign(now.Add(-25 * time.Hour))
	h.ownerExec("UPDATE messages SET delivered_at = NULL WHERE campaign_id = $1", w.campID)
	h.autoReplies(w.owner, "", autoSettings("off"))
	h.inbound(testCustomer, "wamid.auto3", "Size dönüş yapacağız, teşekkürler", now.Add(-25*time.Hour).Add(3*time.Second))
	h.drain()
	h.autoReplies(w.owner, "", autoSettings("apply", "campaign"))
	r = h.do(call{method: "POST", path: path, token: w.owner})
	h.expect(r, 200, "")
	if r.data()["changed_count"] != 0.0 || len(r.data()["unreliable"].([]any)) != 1 {
		t.Fatalf("unreliable: %s", r.raw)
	}
}

// An erased person leaves no decision, digest or phrase behind; the
// campaign's numbers stay.
func TestAutoReplyErasedContact(t *testing.T) {
	now := time.Now().Truncate(time.Second)
	w := newWatched(t, autoSettings("apply", "campaign"))
	h := w.h
	w.campaign(now.Add(-time.Minute))
	h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-57*time.Second))
	h.drain()
	h.expect(h.correct(w.owner, "wamid.auto", true), 200, "")
	if d := w.did(); d.replied != 0 || d.autoReplied != 1 {
		t.Fatalf("before: %+v", d)
	}
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + h.contactID("+"+testCustomer) + "?erase=true", token: w.owner}), 204, "")
	h.want(0, "SELECT count(*) FROM auto_reply_checks")
	h.want(0, "SELECT count(*) FROM auto_reply_corrections")
	h.want(0, "SELECT count(*) FROM auto_reply_tags")
	r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + w.campID, token: w.owner})
	h.expect(r, 200, "")
	if c := r.data()["counts"].(map[string]any); c["a_replied"] != 0.0 || c["a_auto_replied"] != 1.0 {
		t.Fatalf("after: %v", c)
	}
	h.countersMatchRecompute(w.campID)
}

// Reading in bulk and correcting: the unread count follows what is still
// unread and never goes below zero.
func TestAutoReplyCorrectionAfterBulkRead(t *testing.T) {
	now := time.Now().Truncate(time.Second)
	w := newWatched(t, autoSettings("apply", "unread"))
	h := w.h
	readAll := func() {
		t.Helper()
		if n := h.readCount(w.owner, map[string]any{"conversation_ids": []string{h.conversationOf(testCustomer)}}); n != 1 {
			t.Fatalf("read: %d", n)
		}
	}
	unread := func(what string, want int) {
		t.Helper()
		if n := h.count("SELECT unread_count FROM conversations"); n != want {
			t.Fatalf("%s: %d unread, want %d", what, n, want)
		}
	}
	h.inbound(testCustomer, "wamid.one", "Kargom nerede?", now.Add(-40*time.Second))
	h.inbound(testCustomer, "wamid.two", "Bakar misiniz?", now.Add(-30*time.Second))
	h.drain()
	unread("arrived", 2)
	readAll()
	h.expect(h.correct(w.owner, "wamid.one", true), 200, "")
	unread("read, then taken as automatic", 0)
	h.inbound(testCustomer, "wamid.three", "Orada misiniz?", now.Add(-20*time.Second))
	h.drain()
	h.expect(h.correct(w.owner, "wamid.two", true), 200, "")
	unread("a new message, an older read one taken as automatic", 1)
	h.expect(h.correct(w.owner, "wamid.three", true), 200, "")
	unread("the new one too", 0)
	h.expect(h.correct(w.owner, "wamid.three", false), 200, "")
	unread("a real one after all", 1)
	readAll()
	h.expect(h.correct(w.owner, "wamid.three", true), 200, "")
	unread("read and automatic again", 0)

	// Both at the same time.
	for i := range 10 {
		wamid := fmt.Sprintf("wamid.race%d", i)
		h.inbound(testCustomer, wamid, fmt.Sprintf("Soru %d", i), now.Add(time.Duration(i-15)*time.Second))
		h.drain()
		conv := h.conversationOf(testCustomer)
		var wg sync.WaitGroup
		wg.Go(func() { h.readMany(w.owner, map[string]any{"conversation_ids": []string{conv}}) })
		wg.Go(func() { h.correct(w.owner, wamid, true) })
		wg.Wait()
		unread("at the same time", 0)
	}
}

// Every event waits in one line with the news of other messages: a second
// look that changes nothing announces nothing, one that does says so once.
func TestAutoReplyAnnouncesOnlyChanges(t *testing.T) {
	w := newWatched(t, autoSettings("off"))
	now := time.Now().Truncate(time.Second)
	for _, mode := range []string{"label", "apply"} {
		t.Run(mode, func(t *testing.T) {
			effects := []string{}
			if mode == "apply" {
				effects = []string{"unread", "notifications", "campaign", "automation"}
			}
			w := w.again(t, autoSettings(mode, effects...))
			events := func(typ string) int {
				return w.h.count("SELECT count(*) FROM outbox_events WHERE topic = 'rt:inbox:all' AND payload->>'type' = $1", typ)
			}
			_, ours := w.h.ours(w.phoneID, now.Add(-10*time.Second))
			w.h.inbound(testCustomer, "wamid.auto", awayText, now.Add(-6*time.Second))
			w.h.drain()
			conv, msg := events("conversation.updated"), events("message.updated")
			w.h.reported(ours, "delivered", now.Add(-8*time.Second))
			w.h.drain()
			if !w.h.labelled(w.owner, "wamid.auto") {
				t.Fatal("not labelled")
			}
			if n := events("message.updated") - msg; n != 1 {
				t.Errorf("the label was announced %d times", n)
			}
			want := 0 // the label alone changes nothing on the conversation
			if mode == "apply" {
				want = 1 // no longer unread
			}
			if n := events("conversation.updated") - conv; n != want {
				t.Errorf("the conversation was announced %d times, want %d", n, want)
			}
			before := w.h.count("SELECT count(*) FROM outbox_events WHERE topic LIKE 'rt:%'")
			id := uuid.MustParse(w.h.idOf("wamid.auto"))
			for range 3 {
				if err := w.h.svc.autoReplies.Recheck(w.h.ctx(), id); err != nil {
					t.Fatal(err)
				}
			}
			if n := w.h.count("SELECT count(*) FROM outbox_events WHERE topic LIKE 'rt:%'") - before; n != 0 {
				t.Errorf("rechecks that change nothing wrote %d events", n)
			}
		})
	}
}
