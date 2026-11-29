//go:build integration

package app

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Phase 18 P8: support tickets and feedback (docs/SUPPORT.md).

var pngShot = []byte("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89")

// downloadAt fetches a file at host with a bearer token.
func (h *harness) downloadAt(host, token, path string) (int, http.Header, []byte) {
	h.t.Helper()
	req, _ := http.NewRequest(http.MethodGet, h.srv.URL+path, nil)
	req.Host = host
	req.Header.Set(httpx.BFFHeader, bffSecret)
	req.Header.Set(tenant.HostHeader, host)
	req.Header.Set("Authorization", "Bearer "+token)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		h.t.Fatal(err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	return res.StatusCode, res.Header, raw
}

// supportUpload uploads a file for a ticket and returns its id.
func (h *harness) supportUpload(token, name, ct string, body []byte) string {
	h.t.Helper()
	code, raw, _ := h.uploadAt(h.host, token, "POST", "/api/v1/support/attachments?filename="+name, ct, body)
	if code != 201 {
		h.t.Fatalf("upload: %d %s", code, raw)
	}
	return string(raw[strings.Index(string(raw), `"id":"`)+6:][:36])
}

func (h *harness) mailsTo(addr, part string) int {
	h.mail.mu.Lock()
	defer h.mail.mu.Unlock()
	n := 0
	for _, m := range h.mail.sent {
		if strings.EqualFold(m.To, addr) && strings.Contains(m.Subject, part) {
			n++
		}
	}
	return n
}

func TestSupportTickets(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	ctx := context.Background()
	admin := h.platformAdmin("support@messora.test")
	owner, _ := h.setupOwner()
	agent, agentID := h.invite(owner, "agent@example.com", "agent")

	// The form's options: the default categories in the person's language.
	r := h.do(call{method: "GET", path: "/api/v1/support/options", token: owner})
	h.expect(r, 200, "")
	if cats := r.data()["categories"].([]any); len(cats) != 7 { // five, general and KVKK (P15)
		t.Fatalf("options: %s", r.raw)
	}

	// A ticket with a screenshot and the page context.
	shot := h.supportUpload(owner, "screen.png", "image/png", pngShot)
	// A disguised HTML page is refused whatever the declared type.
	if code, raw, _ := h.uploadAt(h.host, owner, "POST", "/api/v1/support/attachments?filename=x.png", "image/png", []byte("<html><script>alert(1)</script></html>")); code != 422 {
		t.Fatalf("html upload: %d %s", code, raw)
	}
	r = h.do(call{method: "POST", path: "/api/v1/support/tickets", token: owner, headers: map[string]string{"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36"},
		body: map[string]any{"category": "bug", "priority": "high", "subject": "Rapor açılmıyor", "description": "Kampanya raporu **boş** kalıyor.",
			"context": map[string]any{"page_url": "https://messora.test/campaigns/1", "locale": "tr", "viewport": "1440x900"}, "attachment_ids": []string{shot}}})
	h.expect(r, 201, "")
	tk := r.data()
	id := tk["id"].(string)
	num := tk["number"].(string)
	c := tk["context"].(map[string]any)
	if !strings.HasPrefix(num, "MSR-T-") || len(num) != 12 || tk["status"] != "open" || c["browser"] != "Chrome 142" || c["os"] != "macOS" ||
		c["page_url"] != "https://messora.test/campaigns/1" || c["user_email"] != "owner@example.com" || c["workspace_id"] != h.tenantID.String() {
		t.Fatalf("ticket: %s", r.raw)
	}
	if atts := tk["attachments"].([]any); len(atts) != 1 || atts[0].(map[string]any)["content_type"] != "image/png" {
		t.Fatalf("attachments: %s", r.raw)
	}
	// Confirmation to the creator, notification to the support team.
	if h.mailsTo("owner@example.com", num) != 1 || h.mailsTo("support@messora.test", num) != 1 {
		t.Fatalf("e-mails: creator %d, team %d", h.mailsTo("owner@example.com", num), h.mailsTo("support@messora.test", num))
	}
	// The same upload cannot be sent twice.
	h.expect(h.do(call{method: "POST", path: "/api/v1/support/tickets", token: owner,
		body: map[string]any{"category": "bug", "subject": "Again", "description": "x", "attachment_ids": []string{shot}}}), 422, "")

	// The support inbox: the ticket with its SLA timers (high: 4 h / 24 h).
	r = h.admin(admin, "GET", "/support/tickets?status=open", nil)
	h.expect(r, 200, "")
	list := r.data()["tickets"].([]any)
	if len(list) != 1 || r.data()["counts"].(map[string]any)["open"].(float64) != 1 {
		t.Fatalf("inbox: %s", r.raw)
	}
	row := list[0].(map[string]any)
	fr := row["sla"].(map[string]any)["first_response"].(map[string]any)
	due, _ := time.Parse(time.RFC3339Nano, fr["due_at"].(string))
	created, _ := time.Parse(time.RFC3339Nano, row["created_at"].(string))
	if fr["state"] != "running" || due.Sub(created).Round(time.Minute) != 4*time.Hour || row["tenant"].(map[string]any)["id"] != h.tenantID.String() {
		t.Fatalf("sla: %s", r.raw)
	}
	r = h.admin(admin, "GET", "/support/tickets?q="+num, nil)
	if len(r.data()["tickets"].([]any)) != 1 {
		t.Fatalf("search by number: %s", r.raw)
	}

	// Assign, an internal note with a file, then a public reply.
	h.expect(h.admin(admin, "PATCH", "/support/tickets/"+id, map[string]any{"assignee_id": adminID(t, h, admin)}), 200, "")
	code, raw, _ := h.uploadAt(adminHost, admin, "POST", "/api/v1/platform/support/tickets/"+id+"/attachments?filename=log.txt", "text/plain", []byte("internal log line"))
	if code != 201 {
		t.Fatalf("admin upload: %d %s", code, raw)
	}
	noteFile := string(raw[strings.Index(string(raw), `"id":"`)+6:][:36])
	h.expect(h.admin(admin, "POST", "/support/tickets/"+id+"/messages", map[string]any{"body": "Gizli not: müşteri v0.12 kullanıyor", "internal": true,
		"attachment_ids": []string{noteFile}}), 201, "")
	before := h.mailsTo("owner@example.com", num)
	r = h.admin(admin, "POST", "/support/tickets/"+id+"/messages", map[string]any{"body": "Merhaba, düzelttik. Tekrar dener misiniz?"})
	h.expect(r, 201, "")
	if r.data()["status"] != "pending" || r.data()["first_responded_at"] == nil || len(r.data()["messages"].([]any)) < 3 {
		t.Fatalf("after reply: %s", r.raw)
	}
	if h.mailsTo("owner@example.com", num) != before+1 {
		t.Fatal("no support_reply e-mail")
	}
	if !strings.Contains(h.mail.last().Body, "düzelttik") {
		t.Fatalf("reply mail: %s", h.mail.last().Body)
	}

	// The tenant sees the reply, never the internal note or its file.
	r = h.do(call{method: "GET", path: "/api/v1/support/summary", token: owner})
	if r.data()["unread"].(float64) != 1 {
		t.Fatalf("summary: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/support/tickets/" + id, token: owner})
	h.expect(r, 200, "")
	if strings.Contains(string(r.raw), "Gizli not") || strings.Contains(string(r.raw), noteFile) || !strings.Contains(string(r.raw), "düzelttik") {
		t.Fatalf("tenant thread: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/support/summary", token: owner})
	if r.data()["unread"].(float64) != 0 {
		t.Fatalf("read after opening: %s", r.raw)
	}
	if code, _, _ := h.downloadAt(h.host, owner, "/api/v1/support/attachments/"+noteFile); code != 404 {
		t.Fatalf("internal file reachable: %d", code)
	}
	if code, hdr, body := h.downloadAt(h.host, owner, "/api/v1/support/attachments/"+shot); code != 200 || string(body) != string(pngShot) || hdr.Get("Content-Type") != "image/png" {
		t.Fatalf("own screenshot: %d %v", code, hdr)
	}
	if code, _, body := h.downloadAt(adminHost, admin, "/api/v1/platform/support/attachments/"+noteFile); code != 200 || string(body) != "internal log line" {
		t.Fatalf("admin file: %d", code)
	}
	// Defence in depth: the application role cannot read internal rows at all.
	var hidden int
	if err := h.pool.QueryRow(h.ctx(), `SELECT count(*) FROM support_messages WHERE internal`).Scan(&hidden); err != nil || hidden != 0 {
		t.Fatalf("app role sees %d internal notes (%v)", hidden, err)
	}
	var stored int
	if err := h.owner.QueryRow(ctx, `SELECT count(*) FROM support_messages WHERE internal AND ticket_id = $1`, id).Scan(&stored); err != nil || stored < 2 {
		t.Fatalf("internal rows stored: %d %v", stored, err)
	}

	// Every member sees the ticket; only the creator or support.manage replies.
	r = h.do(call{method: "GET", path: "/api/v1/support/tickets", token: agent})
	if len(r.list()) != 1 || r.list()[0].(map[string]any)["can_reply"] != false {
		t.Fatalf("agent list: %s", r.raw)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/support/tickets/" + id + "/messages", token: agent, body: map[string]any{"body": "+1"}}), 403, "FORBIDDEN")
	h.expect(h.do(call{method: "POST", path: "/api/v1/support/tickets/" + id + "/close", token: agent}), 403, "FORBIDDEN")
	_ = agentID

	// The customer replies: the ticket is open again.
	r = h.do(call{method: "POST", path: "/api/v1/support/tickets/" + id + "/messages", token: owner, body: map[string]any{"body": "Şimdi çalışıyor, teşekkürler!"}})
	h.expect(r, 201, "")
	if r.data()["status"] != "open" {
		t.Fatalf("reply reopens: %s", r.raw)
	}
	// Rating needs a resolved ticket; admin resolves, the owner rates.
	h.expect(h.do(call{method: "PUT", path: "/api/v1/support/tickets/" + id + "/rating", token: owner, body: map[string]any{"rating": 5}}), 409, "SUPPORT_TICKET_NOT_RESOLVED")
	mailsBefore := h.mailsTo("owner@example.com", num)
	h.expect(h.admin(admin, "PATCH", "/support/tickets/"+id, map[string]any{"status": "resolved"}), 200, "")
	if h.mailsTo("owner@example.com", num) != mailsBefore+1 {
		t.Fatal("status e-mail")
	}
	r = h.do(call{method: "PUT", path: "/api/v1/support/tickets/" + id + "/rating", token: owner, body: map[string]any{"rating": 5, "comment": "Hızlı!"}})
	h.expect(r, 200, "")
	if r.data()["rating"].(float64) != 5 {
		t.Fatalf("rating: %s", r.raw)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/support/tickets/" + id + "/close", token: owner}), 200, "")
	r = h.do(call{method: "POST", path: "/api/v1/support/tickets/" + id + "/reopen", token: owner})
	if r.data()["status"] != "open" {
		t.Fatalf("reopen: %s", r.raw)
	}

	// Isolation: another company sees nothing of it.
	b := h.tenant("beta")
	bOwner := b.ownerSession("owner-b@example.com", "Beta Owner")
	b.enrolTOTP(bOwner)
	h.expect(b.do(call{method: "GET", path: "/api/v1/support/tickets/" + id, token: bOwner}), 404, "")
	if r := b.do(call{method: "GET", path: "/api/v1/support/tickets", token: bOwner}); len(r.list()) != 0 {
		t.Fatalf("beta lists: %s", r.raw)
	}
	if code, _, _ := b.downloadAt(b.host, bOwner, "/api/v1/support/attachments/"+shot); code != 404 {
		t.Fatalf("beta downloads A's file: %d", code)
	}
	var crossCount int
	if err := h.pool.QueryRow(tenant.WithID(ctx, b.tenantID), `SELECT count(*) FROM support_tickets`).Scan(&crossCount); err != nil || crossCount != 0 {
		t.Fatalf("beta's connection sees %d tickets (%v)", crossCount, err)
	}

	// The platform API is the platform's only: a workspace session never
	// reaches it, and an admin session never reaches the workspace API.
	h.expect(h.do(call{host: adminHost, method: "GET", path: "/api/v1/platform/support/tickets", token: owner}), 401, "")
	if r := h.do(call{method: "GET", path: "/api/v1/platform/support/tickets", token: owner}); r.status < 400 {
		t.Fatalf("platform API at the tenant host: %d", r.status)
	}
	if r := h.do(call{method: "GET", path: "/api/v1/support/tickets", token: admin}); r.status < 400 {
		t.Fatalf("workspace API with an admin session: %d", r.status)
	}

	// Merging a duplicate.
	r = h.do(call{method: "POST", path: "/api/v1/support/tickets", token: owner, body: map[string]any{"category": "bug", "subject": "Rapor yine boş", "description": "Aynı sorun"}})
	h.expect(r, 201, "")
	dup := r.data()["id"].(string)
	r = h.admin(admin, "POST", "/support/tickets/"+dup+"/merge", map[string]any{"into_ticket_id": id})
	h.expect(r, 200, "")
	if r.data()["id"] != id {
		t.Fatalf("merge returns the target: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/support/tickets/" + dup, token: owner})
	if r.data()["status"] != "closed" || r.data()["merged_into"].(map[string]any)["number"] != num {
		t.Fatalf("merged: %s", r.raw)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/support/tickets/" + dup + "/reopen", token: owner}), 409, "SUPPORT_TICKET_MERGED")
	h.expect(h.admin(admin, "POST", "/support/tickets/"+dup+"/merge", map[string]any{"into_ticket_id": dup}), 422, "")

	// Feedback, tagged and turned into a ticket.
	fshot := h.supportUpload(owner, "fb.png", "image/png", pngShot)
	r = h.do(call{method: "POST", path: "/api/v1/support/feedback", token: owner, body: map[string]any{"rating": 2, "message": "Kişi içe aktarma çok yavaş",
		"context": map[string]any{"page_url": "https://messora.test/contacts/import"}, "attachment_ids": []string{fshot}}})
	h.expect(r, 201, "")
	fid := r.data()["id"].(string)
	r = h.admin(admin, "GET", "/support/feedback?rating=2", nil)
	h.expect(r, 200, "")
	if len(r.list()) != 1 || len(r.list()[0].(map[string]any)["attachments"].([]any)) != 1 {
		t.Fatalf("feedback board: %s", r.raw)
	}
	r = h.admin(admin, "PATCH", "/support/feedback/"+fid, map[string]any{"tags": []string{"Hız", "import", "hız"}})
	if tags := r.data()["tags"].([]any); len(tags) != 2 {
		t.Fatalf("tags: %s", r.raw)
	}
	r = h.admin(admin, "POST", "/support/feedback/"+fid+"/ticket", map[string]any{"category": "feature"})
	h.expect(r, 201, "")
	if r.data()["source"] != "feedback" || r.data()["feedback_id"] != fid || len(r.data()["attachments"].([]any)) != 1 {
		t.Fatalf("converted: %s", r.raw)
	}
	h.expect(h.admin(admin, "POST", "/support/feedback/"+fid+"/ticket", map[string]any{}), 409, "FEEDBACK_CONVERTED")

	// Canned responses and settings.
	r = h.admin(admin, "POST", "/support/canned-responses", map[string]any{"title": "Yeniden deneyin", "body": "Sayfayı yenileyip tekrar dener misiniz?", "locale": "tr"})
	h.expect(r, 201, "")
	canned := r.data()["id"].(string)
	h.expect(h.admin(admin, "PATCH", "/support/canned-responses/"+canned, map[string]any{"title": "Yenileyin"}), 200, "")
	if r := h.admin(admin, "GET", "/support/canned-responses", nil); len(r.list()) != 1 {
		t.Fatalf("canned: %s", r.raw)
	}
	h.expect(h.admin(admin, "DELETE", "/support/canned-responses/"+canned, nil), 204, "")
	r = h.admin(admin, "GET", "/support/settings", nil)
	h.expect(r, 200, "")
	st := r.data()
	st["sla"].(map[string]any)["normal"] = map[string]any{"first_response_hours": 2, "resolution_hours": 10}
	st["notify"] = map[string]any{"new_tickets": "high", "recipients": []string{}}
	st["auto_close_days"] = 3
	h.expect(h.admin(admin, "PUT", "/support/settings", st), 200, "")
	bad := map[string]any{}
	for k, v := range st {
		bad[k] = v
	}
	bad["auto_close_days"] = 500
	h.expect(h.admin(admin, "PUT", "/support/settings", bad), 422, "")
	teamBefore := h.mailsTo("support@messora.test", "MSR-T-")
	r = h.do(call{method: "POST", path: "/api/v1/support/tickets", token: owner, body: map[string]any{"category": "question", "subject": "Normal soru", "description": "?"}})
	h.expect(r, 201, "")
	normal := r.data()["id"].(string)
	if h.mailsTo("support@messora.test", "MSR-T-") != teamBefore {
		t.Fatal("a normal ticket e-mailed the team with new_tickets=high")
	}
	r = h.admin(admin, "GET", "/support/tickets/"+normal, nil)
	due, _ = time.Parse(time.RFC3339Nano, r.data()["sla"].(map[string]any)["first_response"].(map[string]any)["due_at"].(string))
	created, _ = time.Parse(time.RFC3339Nano, r.data()["created_at"].(string))
	if due.Sub(created).Round(time.Minute) != 2*time.Hour {
		t.Fatalf("SLA from the settings: %v", due.Sub(created))
	}

	// Automatic closing: a pending ticket without activity for 3 days.
	h.expect(h.admin(admin, "POST", "/support/tickets/"+normal+"/messages", map[string]any{"body": "Hangi sayfada?"}), 201, "")
	if _, err := h.owner.Exec(ctx, `UPDATE support_tickets SET last_activity_at = now() - interval '4 days' WHERE id = $1`, normal); err != nil {
		t.Fatal(err)
	}
	// An upload never sent goes after a day.
	stale := h.supportUpload(owner, "old.png", "image/png", pngShot)
	if _, err := h.owner.Exec(ctx, `UPDATE support_attachments SET created_at = now() - interval '2 days' WHERE id = $1`, stale); err != nil {
		t.Fatal(err)
	}
	n, err := h.svc.support.AutoClose(h.ctx())
	if err != nil || n != 1 {
		t.Fatalf("auto close: %d %v", n, err)
	}
	r = h.do(call{method: "GET", path: "/api/v1/support/tickets/" + normal, token: owner})
	msgs := r.data()["messages"].([]any)
	if r.data()["status"] != "closed" || msgs[len(msgs)-1].(map[string]any)["event"] != "auto_closed" {
		t.Fatalf("auto closed: %s", r.raw)
	}
	var left int
	if err := h.owner.QueryRow(ctx, `SELECT count(*) FROM support_attachments WHERE id = $1`, stale).Scan(&left); err != nil || left != 0 {
		t.Fatalf("stale upload kept: %d %v", left, err)
	}
	// Support access from the ticket: the grant names the ticket, the
	// thread gets an internal note.
	r = h.admin(admin, "POST", "/support/tickets/"+id+"/support-access", map[string]any{"minutes": 15})
	h.expect(r, 201, "")
	if reason := r.data()["grant"].(map[string]any)["reason"].(string); !strings.Contains(reason, num) {
		t.Fatalf("grant reason: %s", reason)
	}
	r = h.admin(admin, "GET", "/support/tickets/"+id, nil)
	if !strings.Contains(string(r.raw), `"event":"support_access"`) {
		t.Fatalf("support access note: %s", r.raw)
	}
	if r := h.do(call{method: "GET", path: "/api/v1/support/tickets/" + id, token: owner}); strings.Contains(string(r.raw), "support_access") {
		t.Fatalf("support access note visible to the company: %s", r.raw)
	}
	// Audit: the company's log has the ticket's public changes, the
	// platform's every action.
	var tenantAudit, platformAudit int
	_ = h.owner.QueryRow(ctx, `SELECT count(*) FROM audit_logs WHERE tenant_id = $1 AND action LIKE 'support.%'`, h.tenantID).Scan(&tenantAudit)
	_ = h.owner.QueryRow(ctx, `SELECT count(*) FROM platform_audit_logs WHERE action LIKE 'tenant.ticket_%'`).Scan(&platformAudit)
	if tenantAudit < 5 || platformAudit < 4 {
		t.Fatalf("audit: tenant %d platform %d", tenantAudit, platformAudit)
	}
	var noteAudit int
	_ = h.owner.QueryRow(ctx, `SELECT count(*) FROM audit_logs WHERE tenant_id = $1 AND action LIKE '%note%'`, h.tenantID).Scan(&noteAudit)
	if noteAudit != 0 {
		t.Fatal("an internal note reached the company's audit log")
	}
}

// adminID is the id of the platform admin of session token.
func adminID(t *testing.T, h *harness, token string) string {
	t.Helper()
	r := h.admin(token, "GET", "/support/admins", nil)
	h.expect(r, 200, "")
	for _, a := range r.list() {
		if a.(map[string]any)["email"] == "support@messora.test" {
			return a.(map[string]any)["id"].(string)
		}
	}
	t.Fatalf("admins: %s", r.raw)
	return uuid.Nil.String()
}
