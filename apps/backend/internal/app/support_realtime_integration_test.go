//go:build integration

package app

import (
	"context"
	"encoding/json"
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Realtime hints of support tickets (docs/SUPPORT.md "Realtime").

// supportHints are the support events written since the last call: per
// company the ticket ids it was told about, and those the platform was.
type supportHints struct {
	company  map[uuid.UUID][]string
	platform []string
}

func (h *harness) supportHints(last *int64) supportHints {
	h.t.Helper()
	rows, err := h.owner.Query(context.Background(),
		"SELECT id, topic, tenant_id, payload FROM outbox_events WHERE topic LIKE '%support:tickets' AND id > $1 ORDER BY id", *last)
	if err != nil {
		h.t.Fatal(err)
	}
	defer rows.Close()
	out := supportHints{company: map[uuid.UUID][]string{}}
	for rows.Next() {
		var topic string
		var tid *uuid.UUID
		var payload []byte
		if err := rows.Scan(last, &topic, &tid, &payload); err != nil {
			h.t.Fatal(err)
		}
		var body map[string]any
		if err := json.Unmarshal(payload, &body); err != nil {
			h.t.Fatal(err)
		}
		// The envelope (id, ts, type, v) and the ticket's id, nothing else:
		// whoever may read the ticket fetches it.
		id, _ := body["ticket_id"].(string)
		if len(body) != 5 || body["type"] != realtime.TypeSupportTicketUpdated || body["v"] != float64(realtime.EventVersion) || id == "" {
			h.t.Fatalf("support event %s", payload)
		}
		switch topic {
		case realtime.PlatformTopicPrefix + realtime.SupportChannel:
			out.platform = append(out.platform, id)
		case realtime.TopicPrefix + realtime.SupportChannel:
			if tid == nil {
				h.t.Fatal("a company event without a company")
			}
			out.company[*tid] = append(out.company[*tid], id)
		default:
			h.t.Fatalf("topic %q", topic)
		}
	}
	if err := rows.Err(); err != nil {
		h.t.Fatal(err)
	}
	return out
}

func TestSupportRealtime(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	admin := h.platformAdmin("support@messora.test")
	owner, _ := h.setupOwner()
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	b := h.tenant("beta")
	bOwner := b.ownerSession("owner-b@example.com", "Beta Owner")
	b.enrolTOTP(bOwner)

	var last int64
	// expect checks who was told about which tickets since the last call.
	expect := func(what string, companyIDs, platformIDs []string) {
		t.Helper()
		got := h.supportHints(&last)
		for tid := range got.company {
			if tid != h.tenantID {
				t.Fatalf("%s: company %s was told", what, tid)
			}
		}
		for _, side := range []struct {
			name      string
			got, want []string
		}{{"company", got.company[h.tenantID], companyIDs}, {"platform", got.platform, platformIDs}} {
			for _, id := range side.want {
				if !slices.Contains(side.got, id) {
					t.Fatalf("%s: %s not told about %s: %+v", what, side.name, id, got)
				}
			}
			for _, id := range side.got {
				if !slices.Contains(side.want, id) {
					t.Fatalf("%s: %s told about %s: %+v", what, side.name, id, got)
				}
			}
		}
	}
	both := func(what string, ids ...string) { t.Helper(); expect(what, ids, ids) }
	ticket := func(subject string) string {
		t.Helper()
		r := h.do(call{method: "POST", path: "/api/v1/support/tickets", token: owner, body: map[string]any{"category": "bug", "subject": subject, "description": "x"}})
		h.expect(r, 201, "")
		return r.data()["id"].(string)
	}
	mine := func(method, id, sub string, body any) {
		t.Helper()
		if r := h.do(call{method: method, path: "/api/v1/support/tickets/" + id + sub, token: owner, body: body}); r.status >= 300 {
			t.Fatalf("%s %s: %d %s", method, sub, r.status, r.raw)
		}
	}
	team := func(method, path string, body any) resp {
		t.Helper()
		r := h.admin(admin, method, "/support/"+path, body)
		if r.status >= 300 {
			t.Fatalf("%s %s: %d %s", method, path, r.status, r.raw)
		}
		return r
	}

	id := ticket("Rapor boş")
	both("a new ticket", id)

	// What the company cannot see is not announced to it either.
	team("PATCH", "tickets/"+id, map[string]any{"assignee_id": adminID(t, h, admin)})
	expect("the assignee", nil, []string{id})
	team("POST", "tickets/"+id+"/messages", map[string]any{"body": "Gizli not", "internal": true})
	expect("an internal note", nil, []string{id})

	team("POST", "tickets/"+id+"/messages", map[string]any{"body": "Düzelttik."})
	both("the team's reply", id)
	mine("POST", id, "/messages", map[string]any{"body": "Teşekkürler"})
	both("the customer's reply", id)
	team("PATCH", "tickets/"+id, map[string]any{"priority": "high"})
	both("a priority", id)
	team("PATCH", "tickets/"+id, map[string]any{"status": "resolved"})
	both("a status", id)
	mine("PUT", id, "/rating", map[string]any{"rating": 5})
	both("a rating", id)
	mine("POST", id, "/close", nil)
	both("closing", id)
	mine("POST", id, "/reopen", nil)
	both("reopening", id)

	// A refused request announces nothing.
	h.expect(h.do(call{method: "POST", path: "/api/v1/support/tickets/" + id + "/messages", token: agent, body: map[string]any{"body": "+1"}}), 403, "FORBIDDEN")
	both("a refused reply")

	dup := ticket("Rapor yine boş")
	both("a duplicate", dup)
	team("POST", "tickets/"+dup+"/merge", map[string]any{"into_ticket_id": id})
	both("merging", id, dup)

	r := h.do(call{method: "POST", path: "/api/v1/support/feedback", token: owner, body: map[string]any{"rating": 2, "message": "Yavaş"}})
	h.expect(r, 201, "")
	both("feedback alone")
	conv := team("POST", "feedback/"+r.data()["id"].(string)+"/ticket", map[string]any{}).data()["id"].(string)
	both("feedback made a ticket", conv)

	// The automatic closing job.
	team("POST", "tickets/"+id+"/messages", map[string]any{"body": "Hangi sayfada?"})
	both("a question", id)
	if _, err := h.owner.Exec(ctx, "UPDATE support_tickets SET last_activity_at = now() - interval '90 days' WHERE id = $1", id); err != nil {
		t.Fatal(err)
	}
	if n, err := h.svc.support.AutoClose(h.ctx()); err != nil || n != 1 {
		t.Fatalf("auto close: %d %v", n, err)
	}
	both("automatic closing", id)

	// An e-mail ticket belongs to no company.
	fr := newFakeResend(t)
	h.svc.support.SetResendAPI(fr.srv.URL, fr.srv.Client())
	team("PUT", "inbound", map[string]any{"signing_secret": testWebhookSecret, "api_key": "re_test_key"})
	first := mail{id: "rt-1", from: "ayse@example.com", to: "destek@" + testBaseDomain, subject: "Soru", messageID: "<rt-1@mail.example.com>", text: "Merhaba"}
	fr.add(first)
	if code, st := h.postInbound(first, testWebhookSecret, time.Now()); code != 200 || st != "ticket" {
		t.Fatalf("mail: %d %s", code, st)
	}
	list := team("GET", "tickets?source=email", nil).data()["tickets"].([]any)
	em := list[0].(map[string]any)["id"].(string)
	expect("an e-mail", nil, []string{em})
	team("POST", "tickets/"+em+"/messages", map[string]any{"body": "Merhaba, nasıl yardımcı olabiliriz?"})
	expect("the answer to an e-mail", nil, []string{em})
	next := mail{id: "rt-2", from: "ayse@example.com", to: "destek@" + testBaseDomain, subject: "Re: Soru", messageID: "<rt-2@mail.example.com>", text: "Teşekkürler",
		headers: map[string]string{"in-reply-to": "<rt-1@mail.example.com>", "references": "<rt-1@mail.example.com>"}}
	fr.add(next)
	if code, st := h.postInbound(next, testWebhookSecret, time.Now().Add(time.Second)); code != 200 || st != "reply" {
		t.Fatalf("mail reply: %d %s", code, st)
	}
	expect("an e-mail reply", nil, []string{em})

	// Isolation: the other company cannot read A's events, and the platform
	// role writes support events only.
	var n int
	if err := h.pool.QueryRow(tenant.WithID(ctx, b.tenantID), "SELECT count(*) FROM outbox_events WHERE topic LIKE '%support:tickets'").Scan(&n); err != nil || n != 0 {
		t.Fatalf("company B reads %d events (%v)", n, err)
	}
	if _, err := h.pool.Exec(tenant.Platform(ctx), "INSERT INTO outbox_events (topic, payload) VALUES ('rt:inbox:all', '{}')"); err == nil {
		t.Fatal("the platform role wrote an inbox event")
	}
	if _, err := h.pool.Exec(tenant.Platform(ctx), "INSERT INTO outbox_events (tenant_id, topic, payload) VALUES ($1, 'rt:support:tickets', '{}')", b.tenantID); err == nil {
		t.Fatal("the platform role wrote an event of a company it is not scoped to")
	}

	// Tokens: every member of a company gets its own support channel ...
	sub := func(h *harness, token, channel string) resp {
		return h.do(call{method: "POST", path: "/api/v1/realtime/subscription-token", token: token, body: map[string]any{"channel": channel}})
	}
	h.expect(sub(h, agent, h.wire(realtime.SupportChannel)), 200, "")
	h.expect(sub(b, bOwner, h.wire(realtime.SupportChannel)), 403, "CHANNEL_FORBIDDEN")
	h.expect(sub(h, owner, realtime.PlatformChannelPrefix+realtime.SupportChannel), 403, "CHANNEL_FORBIDDEN")
	// ... and only an admin session gets the platform's.
	r = h.admin(admin, "POST", "/realtime/connection-token", nil)
	h.expect(r, 200, "")
	if r.data()["channel_prefix"] != realtime.PlatformChannelPrefix {
		t.Fatalf("platform token: %s", r.raw)
	}
	subs := jwtClaims(t, r.data()["token"].(string))["subs"].(map[string]any)
	if len(subs) != 1 || subs[realtime.PlatformChannelPrefix+realtime.SupportChannel] == nil {
		t.Fatalf("platform subscriptions %v", subs)
	}
	h.expect(h.admin(owner, "POST", "/realtime/connection-token", nil), 401, "")
}
