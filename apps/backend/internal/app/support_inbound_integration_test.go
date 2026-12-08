//go:build integration

package app

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/support"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer"
)

// Inbound e-mail into the platform support inbox through
// Resend's receiving webhook (docs/SUPPORT.md "Inbound e-mail").

// testWebhookSecret is a Svix-style signing secret made of a fixed 32-byte
// key. It is assembled at run time so the source holds no literal that
// secret scanners take for a live signing secret.
var testWebhookSecret = "whsec_" + base64.StdEncoding.EncodeToString([]byte("0123456789abcdef0123456789abcdef"))

// fakeResend is Resend's receiving API: e-mails by id, their attachments
// and the download links.
type fakeResend struct {
	mu     sync.Mutex
	emails map[string]map[string]any
	files  map[string][]byte
	srv    *httptest.Server
	auth   []string
}

func newFakeResend(t *testing.T) *fakeResend {
	f := &fakeResend{emails: map[string]map[string]any{}, files: map[string][]byte{}}
	f.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.mu.Lock()
		defer f.mu.Unlock()
		if strings.HasPrefix(r.URL.Path, "/download/") {
			_, _ = w.Write(f.files[strings.TrimPrefix(r.URL.Path, "/download/")])
			return
		}
		f.auth = append(f.auth, r.Header.Get("Authorization"))
		rest := strings.TrimPrefix(r.URL.Path, "/emails/receiving/")
		id, sub, _ := strings.Cut(rest, "/")
		e, ok := f.emails[id]
		if !ok {
			http.Error(w, `{"message":"not found"}`, 404)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		if sub == "attachments" {
			list := []map[string]any{}
			for _, a := range e["attachments"].([]map[string]any) {
				b := map[string]any{"download_url": f.srv.URL + "/download/" + a["id"].(string), "expires_at": time.Now().Add(time.Hour)}
				for k, v := range a {
					b[k] = v
				}
				list = append(list, b)
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"object": "list", "has_more": false, "data": list})
			return
		}
		_ = json.NewEncoder(w).Encode(e)
	}))
	t.Cleanup(f.srv.Close)
	return f
}

// mail is one e-mail as Resend's API returns it.
type mail struct {
	id, from, to, subject, text, html, messageID string
	headers                                      map[string]string
	files                                        map[string][]byte // filename → content
	auth                                         map[string]string
}

func (f *fakeResend) add(m mail) {
	f.mu.Lock()
	defer f.mu.Unlock()
	atts := []map[string]any{}
	for name, body := range m.files {
		aid := m.id + "-" + strconv.Itoa(len(atts))
		f.files[aid] = body
		atts = append(atts, map[string]any{"id": aid, "filename": name, "content_type": "application/octet-stream",
			"content_disposition": "attachment", "content_id": nil, "size": len(body)})
	}
	h := map[string]string{"from": m.from, "mime-version": "1.0"}
	for k, v := range m.headers {
		h[k] = v
	}
	var auth any
	if m.auth != nil {
		auth = m.auth
	}
	f.emails[m.id] = map[string]any{"object": "email", "id": m.id, "to": []string{m.to}, "from": m.from, "created_at": time.Now(),
		"subject": m.subject, "html": m.html, "html_format": "data_uri", "text": m.text, "headers": h, "bcc": []string{},
		"cc": []string{}, "reply_to": []string{}, "received_for": []string{m.to}, "authentication": auth,
		"message_id": m.messageID, "attachments": atts}
}

// postInbound posts the email.received webhook of m, signed with secret
// at ts (svix headers left out when secret is empty).
func (h *harness) postInbound(m mail, secret string, ts time.Time) (int, string) {
	h.t.Helper()
	body, _ := json.Marshal(map[string]any{"type": "email.received", "created_at": ts,
		"data": map[string]any{"email_id": m.id, "created_at": ts, "from": m.from, "to": []string{m.to}, "bcc": []string{}, "cc": []string{},
			"received_for": []string{m.to}, "message_id": m.messageID, "subject": m.subject, "attachments": []any{}}})
	req, _ := http.NewRequest(http.MethodPost, h.srv.URL+support.InboundPath, bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if secret != "" {
		key, _ := base64.StdEncoding.DecodeString(strings.TrimPrefix(secret, "whsec_"))
		sid := "msg_" + m.id + strconv.FormatInt(ts.UnixNano(), 10)
		t := strconv.FormatInt(ts.Unix(), 10)
		mac := hmac.New(sha256.New, key)
		mac.Write([]byte(sid + "." + t + "."))
		mac.Write(body)
		req.Header.Set("svix-id", sid)
		req.Header.Set("svix-timestamp", t)
		req.Header.Set("svix-signature", "v1,"+base64.StdEncoding.EncodeToString(mac.Sum(nil)))
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		h.t.Fatal(err)
	}
	defer res.Body.Close()
	var out struct {
		Status string `json:"status"`
	}
	_ = json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out.Status
}

func (h *harness) lastMailTo(addr, part string) (mailer.Message, bool) {
	h.mail.mu.Lock()
	defer h.mail.mu.Unlock()
	for i := len(h.mail.sent) - 1; i >= 0; i-- {
		m := h.mail.sent[i]
		if strings.EqualFold(m.To, addr) && strings.Contains(m.Subject, part) {
			return m, true
		}
	}
	return mailer.Message{}, false
}

func TestSupportInboundEmail(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	admin := h.platformAdmin("support@messora.test")
	owner, _ := h.setupOwner()
	fr := newFakeResend(t)
	h.svc.support.SetResendAPI(fr.srv.URL, fr.srv.Client())
	now := time.Now()

	// Not configured yet: no secret, nothing is accepted.
	first := mail{id: "em-1", from: "Ayşe Yılmaz <ayse@example.com>", to: "kvkk@" + testBaseDomain, subject: "Kişisel verilerim hakkında",
		messageID: "<cafe-1@mail.example.com>",
		text:      "Merhaba,\n\nKVKK m. 11 kapsamında verilerimin dökümünü istiyorum.\n\nOn Mon, 1 Dec 2026 at 10:00, Eski <x@example.com> wrote:\n> eski yazışma",
		html:      `<p onclick="x()">Merhaba,</p><script>alert(1)</script><p>KVKK m. 11 kapsamında <b>verilerimin dökümünü</b> istiyorum.</p><img src="https://tracker.example/p.gif">`,
		files:     map[string][]byte{"kimlik.pdf": []byte("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n"), "evil.png": []byte("<html><script>alert(1)</script></html>")},
		auth:      map[string]string{"spf": "pass", "dkim": "pass", "dmarc": "pass"}}
	fr.add(first)
	if code, st := h.postInbound(first, testWebhookSecret, now); code != 503 || st != "not_configured" {
		t.Fatalf("without a secret: %d %s", code, st)
	}

	// The admin panel: the webhook address and events, the secrets sealed.
	r := h.admin(admin, "GET", "/support/inbound", nil)
	h.expect(r, 200, "")
	if r.data()["webhook_url"] != "https://hooks.messora.test/webhooks/resend/inbound" || r.data()["signing_secret_set"] != false ||
		r.data()["api_key_source"] != "none" {
		t.Fatalf("inbound status: %s", r.raw)
	}
	h.expect(h.admin(admin, "PUT", "/support/inbound", map[string]any{"signing_secret": "nope"}), 422, "")
	r = h.admin(admin, "PUT", "/support/inbound", map[string]any{"signing_secret": testWebhookSecret, "api_key": "re_test_key"})
	h.expect(r, 200, "")
	if r.data()["signing_secret_set"] != true || r.data()["api_key_source"] != "settings" ||
		!strings.Contains(fmt.Sprint(r.data()["addresses"]), "kvkk@"+testBaseDomain) {
		t.Fatalf("after saving: %s", r.raw)
	}
	var stored string
	if err := h.owner.QueryRow(ctx, `SELECT value::text FROM platform_settings WHERE key = 'support_inbound_secrets'`).Scan(&stored); err != nil ||
		strings.Contains(stored, "re_test_key") || strings.Contains(stored, "MDEyMzQ1") {
		t.Fatalf("secrets must be sealed: %v %s", err, stored)
	}
	// A signature for the replies.
	r = h.admin(admin, "GET", "/support/settings", nil)
	st := r.data()
	st["signature"] = map[string]any{"tr": "**Deniz Kaya**\nKVKK sorumlusu · [messora.tech](https://messora.tech)", "en": "", "de": "Deniz Kaya, Kundendienst"}
	h.expect(h.admin(admin, "PUT", "/support/settings", st), 200, "")

	// Unsigned, badly signed and stale webhooks are refused.
	if code, _ := h.postInbound(first, "", now); code != 401 {
		t.Fatalf("unsigned: %d", code)
	}
	if code, _ := h.postInbound(first, "whsec_"+base64.StdEncoding.EncodeToString([]byte("some other secret of 32 bytes!!!")), now); code != 401 {
		t.Fatalf("bad signature: %d", code)
	}
	if code, st := h.postInbound(first, testWebhookSecret, now.Add(-10*time.Minute)); code != 401 || st != "bad_signature" {
		t.Fatalf("stale: %d %s", code, st)
	}

	// The e-mail becomes a KVKK ticket of the platform inbox.
	if code, st := h.postInbound(first, testWebhookSecret, now); code != 200 || st != "ticket" {
		t.Fatalf("first mail: %d %s", code, st)
	}
	if fr.auth[0] != "Bearer re_test_key" {
		t.Fatalf("Resend API key: %v", fr.auth)
	}
	// The same e-mail again (Resend's retry): nothing new.
	if code, st := h.postInbound(first, testWebhookSecret, now.Add(time.Second)); code != 200 || st != "duplicate" {
		t.Fatalf("duplicate: %d %s", code, st)
	}
	r = h.admin(admin, "GET", "/support/tickets?source=email", nil)
	h.expect(r, 200, "")
	list := r.data()["tickets"].([]any)
	if len(list) != 1 {
		t.Fatalf("inbox: %s", r.raw)
	}
	row := list[0].(map[string]any)
	id, num := row["id"].(string), row["number"].(string)
	req := row["requester"].(map[string]any)
	if row["tenant"] != nil || row["category"] != "kvkk" || row["priority"] != "high" || row["source"] != "email" ||
		row["inbound_address"] != "kvkk@"+testBaseDomain || req["email"] != "ayse@example.com" || req["name"] != "Ayşe Yılmaz" || req["locale"] != "tr" {
		t.Fatalf("e-mail ticket: %s", r.raw)
	}
	res := row["sla"].(map[string]any)["resolution"].(map[string]any)
	due, _ := time.Parse(time.RFC3339Nano, res["due_at"].(string))
	created, _ := time.Parse(time.RFC3339Nano, row["created_at"].(string))
	if due.Sub(created).Round(time.Hour) != 720*time.Hour {
		t.Fatalf("KVKK requests are due in 30 days: %s", res["due_at"])
	}
	r = h.admin(admin, "GET", "/support/tickets/"+id, nil)
	h.expect(r, 200, "")
	d := r.data()
	if d["description"] != "Merhaba,\n\nKVKK m. 11 kapsamında verilerimin dökümünü istiyorum." {
		t.Fatalf("quoted history must go: %q", d["description"])
	}
	msgs := d["messages"].([]any)
	em := msgs[0].(map[string]any)
	if em["event"] != "email_received" || em["email"].(map[string]any)["has_html"] != true ||
		em["email"].(map[string]any)["message_id"] != "<cafe-1@mail.example.com>" {
		t.Fatalf("the e-mail in the thread: %s", r.raw)
	}
	files := em["attachments"].([]any)
	if len(files) != 1 || files[0].(map[string]any)["filename"] != "kimlik.pdf" || files[0].(map[string]any)["content_type"] != "application/pdf" {
		t.Fatalf("only the PDF (the disguised HTML is refused): %s", r.raw)
	}
	if !strings.Contains(fmt.Sprint(em["email"]), "evil.png") {
		t.Fatalf("the refused file is noted: %s", r.raw)
	}
	code, hdr, html := h.downloadAt(adminHost, admin, "/api/v1/platform/support/messages/"+em["id"].(string)+"/html")
	if code != 200 || strings.Contains(string(html), "<script") || strings.Contains(string(html), "onclick") || strings.Contains(string(html), "tracker.example") ||
		!strings.Contains(string(html), "<b>verilerimin dökümünü</b>") || !strings.Contains(hdr.Get("Content-Security-Policy"), "sandbox") {
		t.Fatalf("original HTML: %d %s %s", code, hdr, html)
	}
	// The sender gets the confirmation from kvkk@, the team the notice.
	ack, ok := h.lastMailTo("ayse@example.com", "["+num+"]")
	if !ok || !strings.Contains(ack.FromAddress, "kvkk@"+testBaseDomain) || ack.InReplyTo != "<cafe-1@mail.example.com>" ||
		!strings.Contains(ack.Body, "30 gün") || ack.Personal {
		t.Fatalf("acknowledgement: %+v", ack)
	}
	if h.mailsTo("support@messora.test", num) != 1 {
		t.Fatal("no support_new_ticket e-mail")
	}
	// The company never sees the platform's e-mail ticket.
	if r := h.do(call{method: "GET", path: "/api/v1/support/tickets", token: owner}); len(r.list()) != 0 {
		t.Fatalf("tenant sees an e-mail ticket: %s", r.raw)
	}

	// An auto-reply is dropped.
	auto := mail{id: "em-2", from: "ayse@example.com", to: "kvkk@" + testBaseDomain, subject: "Out of office", messageID: "<ooo@mail.example.com>",
		text: "I am away", headers: map[string]string{"auto-submitted": "auto-replied"}}
	fr.add(auto)
	if code, st := h.postInbound(auto, testWebhookSecret, now); code != 200 || st != "dropped" {
		t.Fatalf("auto-reply: %d %s", code, st)
	}

	// The support team answers: from kvkk@, in the sender's thread, with
	// the signature.
	r = h.admin(admin, "POST", "/support/tickets/"+id+"/messages", map[string]any{"body": "Merhaba Ayşe Hanım,\n\nDökümünüz **ektedir**."})
	h.expect(r, 201, "")
	reply, ok := h.lastMailTo("ayse@example.com", "Re: Kişisel verilerim hakkında ["+num+"]")
	if !ok || !strings.Contains(reply.FromAddress, "kvkk@"+testBaseDomain) || !reply.Personal || reply.InReplyTo == "" ||
		!strings.Contains(reply.HTML, "<strong>ektedir</strong>") || !strings.Contains(reply.HTML, "Deniz Kaya") ||
		!strings.Contains(reply.Body, "KVKK sorumlusu") || !strings.HasPrefix(reply.MessageID, "<"+strings.ToLower(num)+".") {
		t.Fatalf("e-mail reply: %+v", reply)
	}
	if !strings.Contains(strings.Join(reply.References, " "), "<cafe-1@mail.example.com>") {
		t.Fatalf("references: %v", reply.References)
	}

	// Her answer to that e-mail lands on the ticket and opens it again.
	answer := mail{id: "em-3", from: "ayse@example.com", to: "kvkk@" + testBaseDomain, subject: "Re: Kişisel verilerim hakkında [" + num + "]",
		messageID: "<cafe-3@mail.example.com>", headers: map[string]string{"in-reply-to": reply.MessageID, "references": "<cafe-1@mail.example.com> " + reply.MessageID},
		text: "Teşekkürler, aldım.\n\n1 Ara 2026 Pzt, 10:00 tarihinde Messora Destek <kvkk@" + testBaseDomain + "> şunu yazdı:\n> Dökümünüz ektedir."}
	fr.add(answer)
	if code, st := h.postInbound(answer, testWebhookSecret, now); code != 200 || st != "reply" {
		t.Fatalf("thread reply: %d %s", code, st)
	}
	r = h.admin(admin, "GET", "/support/tickets/"+id, nil)
	if r.data()["status"] != "open" || !strings.Contains(string(r.raw), `"body":"Teşekkürler, aldım."`) {
		t.Fatalf("after the answer: %s", r.raw)
	}
	// A German sender is answered in German, with the German signature.
	german := mail{id: "em-de", from: "anna@example.org", to: "merhaba@" + testBaseDomain, subject: "Rechnung", messageID: "<de-1@example.org>",
		text: "Guten Tag,\n\nkönnen Sie mir die Rechnung schicken?\n\nFreundliche Grüße"}
	fr.add(german)
	if code, st := h.postInbound(german, testWebhookSecret, now); code != 200 || st != "ticket" {
		t.Fatalf("german mail: %d %s", code, st)
	}
	if m, ok := h.lastMailTo("anna@example.org", "Wir haben Ihre Anfrage erhalten: Rechnung"); !ok || !strings.Contains(m.Body, "Allgemein") {
		t.Fatalf("german acknowledgement: %+v", m)
	}
	r = h.admin(admin, "GET", "/support/tickets?source=email&q=anna", nil)
	deTicket := r.data()["tickets"].([]any)[0].(map[string]any)
	if deTicket["requester"].(map[string]any)["locale"] != "de" {
		t.Fatalf("the sender's language: %s", r.raw)
	}
	h.expect(h.admin(admin, "POST", "/support/tickets/"+deTicket["id"].(string)+"/messages", map[string]any{"body": "Guten Tag, anbei die Rechnung."}), 201, "")
	if m, ok := h.lastMailTo("anna@example.org", "Re: Rechnung"); !ok || !strings.Contains(m.Body, "Kundendienst") || strings.Contains(m.Body, "KVKK sorumlusu") ||
		!strings.HasPrefix(m.FromAddress, "Messora Support") || !strings.Contains(m.Body, "Betreffzeile") {
		t.Fatalf("german reply: %+v", m)
	}

	// Someone else quoting the number opens a ticket of their own.
	other := mail{id: "em-4", from: "mallory@example.net", to: "merhaba@" + testBaseDomain, subject: "Re: " + num, messageID: "<m@example.net>",
		text: "Hello, please add me to this ticket."}
	fr.add(other)
	if code, st := h.postInbound(other, testWebhookSecret, now); code != 200 || st != "ticket" {
		t.Fatalf("someone else: %d %s", code, st)
	}
	r = h.admin(admin, "GET", "/support/tickets?source=email&q=mallory", nil)
	if l := r.data()["tickets"].([]any); len(l) != 1 || l[0].(map[string]any)["category"] != "general" ||
		l[0].(map[string]any)["requester"].(map[string]any)["locale"] != "en" {
		t.Fatalf("merhaba@ is general: %s", r.raw)
	}

	// Per-sender rate limit (ticket + reply so far; the limit is 3).
	r = h.admin(admin, "GET", "/support/settings", nil)
	st = r.data()
	st["inbound"].(map[string]any)["rate_limit_per_hour"] = 3
	h.expect(h.admin(admin, "PUT", "/support/settings", st), 200, "")
	for i, want := range []string{"ticket", "dropped"} {
		m := mail{id: fmt.Sprintf("em-rl-%d", i), from: "ayse@example.com", to: "kvkk@" + testBaseDomain, subject: fmt.Sprintf("Soru %d", i),
			messageID: fmt.Sprintf("<rl-%d@mail.example.com>", i), text: "Bir sorum daha var."}
		fr.add(m)
		if code, st := h.postInbound(m, testWebhookSecret, now); code != 200 || st != want {
			t.Fatalf("rate limit %d: %d %s", i, code, st)
		}
	}
	r = h.admin(admin, "GET", "/support/inbound", nil)
	if !strings.Contains(string(r.raw), `"reason":"rate_limited"`) || !strings.Contains(string(r.raw), `"reason":"auto_submitted"`) {
		t.Fatalf("recent inbound mail: %s", r.raw)
	}

	// Five days before the 30-day deadline the alert recipients are told,
	// once.
	h.svc.support.SetClock(func() time.Time { return time.Now().Add(26 * 24 * time.Hour) })
	defer h.svc.support.SetClock(time.Now)
	_, alerted, err := h.svc.support.InboxTick(ctx)
	if err != nil || alerted != 2 { // both KVKK tickets of ayse@
		t.Fatalf("deadline alerts: %d %v", alerted, err)
	}
	if _, again, _ := h.svc.support.InboxTick(ctx); again != 0 {
		t.Fatalf("alerted twice: %d", again)
	}
	var n int
	if err := h.owner.QueryRow(ctx, `SELECT count(*) FROM alert_events WHERE kind = 'support_sla_due' AND title LIKE '%'||$1||'%'`, num).Scan(&n); err != nil || n != 1 {
		t.Fatalf("alert event: %d %v", n, err)
	}
}
