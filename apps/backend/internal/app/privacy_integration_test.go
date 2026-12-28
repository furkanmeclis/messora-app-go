//go:build integration

package app

import (
	"bytes"
	"context"
	"errors"
	"io"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/pquerna/otp/totp"
	"go.foxforensics.eu/go-zip/zip"

	"github.com/furkanmeclis/messora-app-go/internal/modules/privacy"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Company data requests (docs/PHASE-19.md P1): export, anonymization and
// deletion, their approvals, cooling-off, expiry and permissions.

// privacyOwner sets up an owner with two-factor authentication and a
// connected WhatsApp account with one inbound conversation, and returns
// the session and the TOTP secret.
func (h *harness) privacyOwner() (token, secret string) {
	h.t.Helper()
	h.meta.AddPhoneNumber(testWABA, whatsapp.PhoneNumber{ID: testPNID, DisplayPhoneNumber: "+1 555-010-0000", VerifiedName: "Acme", QualityRating: "GREEN"})
	token, secret = h.setupOwner()
	r := h.do(call{method: "POST", path: "/api/v1/channels/accounts", token: token, body: map[string]any{
		"name": "Acme WhatsApp", "waba_id": testWABA, "app_id": testAppID, "app_secret": testAppSecret, "access_token": testToken}})
	h.expect(r, 201, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/channels/accounts/" + r.data()["id"].(string) + "/sync", token: token}), 200, "")
	h.inbound(testCustomer, "wamid.privacy1", "Siparişim nerede? Adresim Moda Cad. 12", time.Now())
	if _, err := h.pool.Exec(h.ctx(), `UPDATE contacts SET name = 'Zeynep Kaya', email = 'zeynep@example.com', var1 = 'VIP'`); err != nil {
		h.t.Fatal(err)
	}
	return token, secret
}

// totpCode is the current code, usable again: the server refuses a code
// of a time step used before, so the markers of used steps are dropped
// (a test makes more confirmations than a 30-second step allows).
func (h *harness) totpCode(secret string) string {
	h.t.Helper()
	ctx := context.Background()
	keys, err := h.rdb.Keys(ctx, "*totp:used:*").Result()
	if err != nil {
		h.t.Fatal(err)
	}
	if len(keys) > 0 {
		if err := h.rdb.Del(ctx, keys...).Err(); err != nil {
			h.t.Fatal(err)
		}
	}
	c, err := totp.GenerateCode(secret, time.Now())
	if err != nil {
		h.t.Fatal(err)
	}
	return c
}

// requestData opens a data request with every declaration accepted.
func (h *harness) requestData(token, kind, password, code string) resp {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/privacy/data-requests/options", token: token})
	h.expect(r, 200, "")
	var keys []string
	for _, d := range r.data()["declarations"].(map[string]any)[kind].([]any) {
		keys = append(keys, d.(map[string]any)["key"].(string))
	}
	body := map[string]any{"kind": kind, "password": password, "declarations": keys, "declaration_version": r.data()["version"],
		"note": "KVKK m. 11"}
	if code != "" {
		body["code"] = code
	}
	return h.do(call{method: "POST", path: "/api/v1/privacy/data-requests", token: token, body: body})
}

// capture records the jobs the privacy service starts.
type capture struct {
	mu  sync.Mutex
	ids []uuid.UUID
}

func (c *capture) enqueue(_ context.Context, id uuid.UUID, _ int32) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.ids = append(c.ids, id)
	return nil
}

func (c *capture) take() []uuid.UUID {
	c.mu.Lock()
	defer c.mu.Unlock()
	out := c.ids
	c.ids = nil
	return out
}

// runPrivacy wires the worker's side (system pool, a captured queue) and
// returns the capture.
func (h *harness) runPrivacy() *capture {
	c := &capture{}
	h.svc.privacy.SetSystemPool(h.sys)
	h.svc.privacy.SetEnqueue(c.enqueue)
	return c
}

func (h *harness) mailBodies() string {
	h.mail.mu.Lock()
	defer h.mail.mu.Unlock()
	var b strings.Builder
	for _, m := range h.mail.sent {
		b.WriteString(m.Subject + "\n" + m.Body + "\n" + m.HTML + "\n")
	}
	return b.String()
}

func (h *harness) auditCount(action string) int {
	h.t.Helper()
	var n int
	if err := h.owner.QueryRow(context.Background(), `SELECT count(*) FROM audit_logs WHERE tenant_id = $1 AND action = $2`, h.tenantID, action).Scan(&n); err != nil {
		h.t.Fatal(err)
	}
	return n
}

// readZip opens every entry of an archive with password.
func readZip(t *testing.T, raw []byte, password string) (map[string]string, error) {
	t.Helper()
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		t.Fatal(err)
	}
	out := map[string]string{}
	for _, f := range zr.File {
		if !f.IsEncrypted() {
			t.Fatalf("%s is not encrypted", f.Name)
		}
		f.SetPassword(password)
		rc, err := f.Open()
		if err != nil {
			return nil, err
		}
		b, err := io.ReadAll(rc)
		_ = rc.Close()
		if err != nil {
			return nil, err
		}
		out[f.Name] = string(b)
	}
	return out, nil
}

func TestDataRequestExport(t *testing.T) {
	h := newHarness(t)
	jobs := h.runPrivacy()
	ctx := context.Background()
	admin := h.platformAdmin("privacy-admin@messora.test")
	owner, secret := h.privacyOwner()
	for _, q := range []string{
		`INSERT INTO contact_referrals (contact_id, source_type, source_id) SELECT id, 'ad', '120200001' FROM contacts`,
		`INSERT INTO quick_replies (shortcut, title, body) VALUES ('kargo', 'Kargo', 'Kargonuz yolda')`,
	} {
		if _, err := h.pool.Exec(h.ctx(), q); err != nil {
			t.Fatal(err)
		}
	}
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	manager, _ := h.invite(owner, "admin2@example.com", "admin")
	// A stored file of the company and one of another company.
	media := storage.MustKey(h.tenantID.String(), "media", "jpg")
	if err := h.svc.stores.Private.Put(h.ctx(), media, strings.NewReader("JPEGDATA"), 8, "image/jpeg", storage.PutOptions{}); err != nil {
		t.Fatal(err)
	}

	// Only the owner role has privacy.manage.
	for _, tok := range []string{agent, manager} {
		h.expect(h.do(call{method: "GET", path: "/api/v1/privacy/data-requests", token: tok}), 403, "FORBIDDEN")
		h.expect(h.do(call{method: "POST", path: "/api/v1/privacy/data-requests", token: tok,
			body: map[string]any{"kind": "export", "password": ownerPassword, "declarations": []string{"authority"}, "declaration_version": privacy.DeclarationVersion}}), 403, "FORBIDDEN")
	}
	// The owner cannot reach the platform's operations.
	if r := h.do(call{method: "GET", path: "/api/v1/platform/data-requests", token: owner}); r.status != 401 && r.status != 403 && r.status != 404 {
		t.Fatalf("platform list as owner: %d", r.status)
	}

	r := h.do(call{method: "GET", path: "/api/v1/privacy/data-requests/options", token: owner})
	h.expect(r, 200, "")
	if r.data()["requires_code"] != true || r.data()["auto_approve_exports"] != false || r.data()["cooling_off_days"] != float64(30) ||
		r.data()["export_link_days"] != float64(7) || r.data()["legal_deadline_days"] != float64(30) {
		t.Fatalf("options: %s", r.raw)
	}
	// Re-authentication: the password, then the second factor.
	h.expect(h.requestData(owner, "export", "wrong-password", h.totpCode(secret)), 401, "INVALID_CREDENTIALS")
	h.expect(h.requestData(owner, "export", ownerPassword, ""), 422, "VALIDATION_ERROR")
	h.expect(h.requestData(owner, "export", ownerPassword, "000000"), 401, "MFA_INVALID")
	// Every declaration is required.
	h.expect(h.do(call{method: "POST", path: "/api/v1/privacy/data-requests", token: owner, body: map[string]any{"kind": "export",
		"password": ownerPassword, "code": h.totpCode(secret), "declarations": []string{"authority"}, "declaration_version": privacy.DeclarationVersion}}), 422, "VALIDATION_ERROR")

	r = h.requestData(owner, "export", ownerPassword, h.totpCode(secret))
	h.expect(r, 201, "")
	req := r.data()
	id := req["id"].(string)
	if req["status"] != "pending_approval" || req["auto_approved"] != false || req["can_cancel"] != true || len(req["declarations"].([]any)) != 2 ||
		req["declared_ip"] != nil || req["tenant"] != nil {
		t.Fatalf("request: %s", r.raw)
	}
	// One open request per kind.
	h.expect(h.requestData(owner, "export", ownerPassword, h.totpCode(secret)), 409, "DATA_REQUEST_OPEN")
	if h.mailsTo("owner@example.com", "") < 1 || !strings.Contains(h.mailBodies(), "Data request to approve") && !strings.Contains(h.mailBodies(), "Onay bekleyen veri talebi") {
		t.Fatalf("e-mails: %s", h.mailBodies())
	}
	if h.auditCount("data_request.requested") != 1 {
		t.Fatal("request not audited")
	}

	// The platform's queue: the declarations with their evidence.
	r = h.admin(admin, "GET", "/data-requests?status=pending_approval", nil)
	h.expect(r, 200, "")
	if len(r.list()) != 1 {
		t.Fatalf("queue: %s", r.raw)
	}
	row := r.list()[0].(map[string]any)
	if row["tenant"].(map[string]any)["id"] != h.tenantID.String() || row["requested_by"].(map[string]any)["email"] != "owner@example.com" ||
		row["declaration_version"] != privacy.DeclarationVersion {
		t.Fatalf("queue row: %s", r.raw)
	}
	// Nothing runs before the approval.
	if _, err := h.svc.privacy.Tick(ctx); err != nil || len(jobs.take()) != 0 {
		t.Fatalf("tick before approval: %v", err)
	}
	h.expect(h.admin(admin, "POST", "/data-requests/"+id+"/reject", map[string]any{"reason": "x"}), 422, "VALIDATION_ERROR")
	r = h.admin(admin, "POST", "/data-requests/"+id+"/approve", map[string]any{"note": "OK"})
	h.expect(r, 200, "")
	if r.data()["status"] != "queued" {
		t.Fatalf("approved: %s", r.raw)
	}
	h.expect(h.admin(admin, "POST", "/data-requests/"+id+"/approve", nil), 409, "DATA_REQUEST_DECIDED")
	h.expect(h.do(call{method: "POST", path: "/api/v1/privacy/data-requests/" + id + "/cancel", token: owner}), 409, "DATA_REQUEST_NOT_CANCELLABLE")

	// The approval hands it to the worker, and the tick again until it
	// runs (the queue keeps one task per attempt); the job builds the
	// archive.
	if got := jobs.take(); len(got) != 1 || got[0].String() != id {
		t.Fatalf("started on approval: %v", got)
	}
	if _, err := h.svc.privacy.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if got := jobs.take(); len(got) != 1 || got[0].String() != id {
		t.Fatalf("started by the tick: %v", got)
	}
	if err := h.svc.privacy.Run(ctx, uuid.MustParse(id)); err != nil {
		t.Fatal(err)
	}
	r = h.do(call{method: "GET", path: "/api/v1/privacy/data-requests/" + id, token: owner})
	h.expect(r, 200, "")
	if r.data()["status"] != "ready" || r.data()["password_available"] != true || r.data()["expires_at"] == nil || r.data()["file_size"] == nil {
		t.Fatalf("ready: %s", r.raw)
	}
	var events []string
	for _, e := range r.data()["events"].([]any) {
		events = append(events, e.(map[string]any)["event"].(string))
	}
	if strings.Join(events, ",") != "requested,approved,started,export_ready" {
		t.Fatalf("timeline: %v", events)
	}

	// The password needs the account password, every time.
	h.expect(h.do(call{method: "POST", path: "/api/v1/privacy/data-requests/" + id + "/password", token: owner, body: map[string]any{"password": "nope"}}), 401, "INVALID_CREDENTIALS")
	h.expect(h.do(call{method: "POST", path: "/api/v1/privacy/data-requests/" + id + "/password", token: agent, body: map[string]any{"password": "Correct-horse-staple-9"}}), 403, "FORBIDDEN") // gitleaks:allow (test fixture)
	r = h.do(call{method: "POST", path: "/api/v1/privacy/data-requests/" + id + "/password", token: owner, body: map[string]any{"password": ownerPassword}})
	h.expect(r, 200, "")
	password := r.data()["password"].(string)
	if len(password) != 29 || h.auditCount("data_request.password_viewed") != 1 {
		t.Fatalf("password %q", password)
	}
	// Never e-mailed: the ready e-mail only points to the panel.
	if mails := h.mailBodies(); strings.Contains(mails, password) || (!strings.Contains(mails, "Your data export is ready") && !strings.Contains(mails, "Veri dışa aktarmanız hazır")) {
		t.Fatalf("ready e-mail: %s", mails)
	}

	// The download is audited; only the right password opens it.
	code, hdr, raw := h.downloadAt(h.host, owner, "/api/v1/privacy/data-requests/"+id+"/download")
	if code != 200 || !strings.Contains(hdr.Get("Content-Disposition"), "messora-export-") {
		t.Fatalf("download: %d %s", code, raw)
	}
	if bytes.Contains(raw, []byte("Zeynep")) {
		t.Fatal("archive is not encrypted")
	}
	if _, err := readZip(t, raw, "Wrong-Pass-word-0000-0000"); err == nil {
		t.Fatal("archive opened with a wrong password")
	}
	files, err := readZip(t, raw, password)
	if err != nil {
		t.Fatal(err)
	}
	contacts, messages, members := files["data/contacts.json"], files["data/messages.json"], files["data/members.json"]
	if !strings.Contains(contacts, "+"+testCustomer) || !strings.Contains(contacts, "Zeynep Kaya") || !strings.Contains(files["data/contacts.csv"], "Zeynep Kaya") ||
		!strings.Contains(messages, "Moda Cad. 12") || !strings.Contains(members, "owner@example.com") {
		t.Fatalf("archive data: contacts %q messages %q members %q", contacts, messages, members)
	}
	if !strings.Contains(files["data/contact_identities.json"], "+"+testCustomer) || !strings.Contains(files["data/contact_referrals.json"], "120200001") ||
		!strings.Contains(files["data/quick_replies.json"], "Kargonuz yolda") {
		t.Fatal("identities, ad referrals or quick replies missing from the archive")
	}
	for name, body := range files {
		for _, secretWord := range []string{"password_hash", "access_token", "app_secret", "argon2id", testToken} {
			if strings.Contains(body, secretWord) {
				t.Fatalf("%s carries %s", name, secretWord)
			}
		}
	}
	if files["files/private/"+strings.TrimPrefix(media, storage.TenantPrefix(h.tenantID.String()))] != "JPEGDATA" || files["manifest.json"] == "" ||
		files["data/audit_log.json"] == "" || files["data/invoices.csv"] == "" {
		var names []string
		for n := range files {
			names = append(names, n)
		}
		t.Fatalf("archive entries: %v", names)
	}
	if h.auditCount("data_request.downloaded") != 1 {
		t.Fatal("download not audited")
	}
	r = h.do(call{method: "GET", path: "/api/v1/privacy/data-requests/" + id, token: owner})
	if r.data()["download_count"] != float64(1) {
		t.Fatalf("downloads: %s", r.raw)
	}

	// The link expires (7 days): the file goes, the password with it.
	var fileKey string
	if err := h.owner.QueryRow(ctx, `SELECT file_key FROM data_requests WHERE id = $1`, id).Scan(&fileKey); err != nil {
		t.Fatal(err)
	}
	h.svc.privacy.SetClock(func() time.Time { return time.Now().Add(8 * 24 * time.Hour) })
	defer h.svc.privacy.SetClock(time.Now)
	res, err := h.svc.privacy.Tick(ctx)
	if err != nil || res.Expired != 1 {
		t.Fatalf("expiry: %+v %v", res, err)
	}
	if _, err := h.svc.stores.Private.Stat(h.ctx(), fileKey); !errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("expired file still stored: %v", err)
	}
	r = h.do(call{method: "GET", path: "/api/v1/privacy/data-requests/" + id, token: owner})
	if r.data()["status"] != "expired" || r.data()["password_available"] != false {
		t.Fatalf("expired: %s", r.raw)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/privacy/data-requests/" + id + "/password", token: owner, body: map[string]any{"password": ownerPassword}}), 409, "EXPORT_NOT_READY")
	code, _, _ = h.downloadAt(h.host, owner, "/api/v1/privacy/data-requests/"+id+"/download")
	if code != 409 {
		t.Fatalf("expired download: %d", code)
	}
	// Another company sees none of it.
	other := h.tenant("other-co")
	var n int
	if err := h.pool.QueryRow(other.ctx(), `SELECT count(*) FROM data_requests`).Scan(&n); err != nil || n != 0 {
		t.Fatalf("other company sees %d requests (%v)", n, err)
	}
}

func TestDataRequestAutoApproveAndDeadline(t *testing.T) {
	h := newHarness(t)
	jobs := h.runPrivacy()
	ctx := context.Background()
	admin := h.platformAdmin("privacy-admin@messora.test")
	owner, secret := h.privacyOwner()

	h.expect(h.admin(admin, "PUT", "/data-request-settings", map[string]any{"auto_approve_exports": true, "cooling_off_days": 30, "export_link_days": 91}), 422, "")
	r := h.admin(admin, "PUT", "/data-request-settings", map[string]any{"auto_approve_exports": true, "cooling_off_days": 14, "export_link_days": 3})
	h.expect(r, 200, "")
	r = h.admin(admin, "GET", "/data-request-settings", nil)
	if r.data()["auto_approve_exports"] != true || r.data()["cooling_off_days"] != float64(14) {
		t.Fatalf("settings: %s", r.raw)
	}

	r = h.requestData(owner, "export", ownerPassword, h.totpCode(secret))
	h.expect(r, 201, "")
	id := r.data()["id"].(string)
	if r.data()["status"] != "queued" || r.data()["auto_approved"] != true {
		t.Fatalf("auto-approved: %s", r.raw)
	}
	if got := jobs.take(); len(got) != 1 {
		t.Fatalf("not started at once: %v", got)
	}
	h.expect(h.admin(admin, "POST", "/data-requests/"+id+"/approve", nil), 409, "DATA_REQUEST_DECIDED")
	if err := h.svc.privacy.Run(ctx, uuid.MustParse(id)); err != nil {
		t.Fatal(err)
	}
	r = h.do(call{method: "GET", path: "/api/v1/privacy/data-requests/" + id, token: owner})
	exp, _ := time.Parse(time.RFC3339Nano, r.data()["expires_at"].(string))
	if r.data()["status"] != "ready" || time.Until(exp).Round(time.Hour) != 72*time.Hour {
		t.Fatalf("auto export: %s", r.raw)
	}
	// A run of a request that is not due does nothing.
	if err := h.svc.privacy.Run(ctx, uuid.MustParse(id)); err != nil {
		t.Fatal(err)
	}

	// Deletion waits for the platform; the KVKK deadline alerts 5 days
	// before the 30 days run out, once.
	r = h.requestData(owner, "delete", ownerPassword, h.totpCode(secret))
	h.expect(r, 201, "")
	del := r.data()["id"].(string)
	if r.data()["status"] != "pending_approval" {
		t.Fatalf("deletion: %s", r.raw)
	}
	h.svc.privacy.SetClock(func() time.Time { return time.Now().Add(26 * 24 * time.Hour) })
	defer h.svc.privacy.SetClock(time.Now)
	for range 2 {
		if _, err := h.svc.privacy.Tick(ctx); err != nil {
			t.Fatal(err)
		}
	}
	var alerts int
	if err := h.owner.QueryRow(ctx, `SELECT count(*) FROM alert_events WHERE kind = 'support_sla_due' AND dedup_key = $1`, "data_request:"+del).Scan(&alerts); err != nil || alerts != 1 {
		t.Fatalf("deadline alerts: %d %v", alerts, err)
	}
	h.svc.privacy.SetClock(func() time.Time { return time.Now().Add(31 * 24 * time.Hour) })
	r = h.admin(admin, "GET", "/data-requests/"+del, nil)
	if r.data()["overdue"] != true {
		t.Fatalf("overdue: %s", r.raw)
	}
}

// seedInvoice records a paid proforma and its invoice with a stored PDF.
func (h *harness) seedInvoice() (pdfKey string) {
	h.t.Helper()
	ctx := context.Background()
	pdfKey = storage.MustKey(h.tenantID.String(), "invoices", "pdf")
	if err := h.svc.stores.Private.Put(h.ctx(), pdfKey, strings.NewReader("%PDF-1.7"), 8, "application/pdf", storage.PutOptions{}); err != nil {
		h.t.Fatal(err)
	}
	pf := uuid.New()
	buyer := `{"title": "Zeynep Kaya", "tax_number": "12345678901", "email": "zeynep@example.com", "phone": "+905551112233"}`
	if _, err := h.owner.Exec(ctx, `INSERT INTO proformas (id, tenant_id, number, reference, kind, status, lines, net_kurus, vat_rate_bp, vat_kurus, total_kurus, paid_kurus, buyer, seller, due_at)
		VALUES ($1, $2, 'PF-P1-1', 'MSR00000000B', 'subscription', 'paid', '[]', 100, 2000, 20, 120, 120, $3, '{}', now())`, pf, h.tenantID, buyer); err != nil {
		h.t.Fatal(err)
	}
	if _, err := h.owner.Exec(ctx, `INSERT INTO billing_payments (tenant_id, proforma_id, source, amount_kurus, received_on) VALUES ($1, $2, 'transfer', 120, now())`, h.tenantID, pf); err != nil {
		h.t.Fatal(err)
	}
	if _, err := h.owner.Exec(ctx, `INSERT INTO invoices (tenant_id, proforma_id, status, official_number, issued_on, pdf_key, net_kurus, vat_kurus, total_kurus, buyer, seller)
		VALUES ($1, $2, 'issued', 'GIB2026000000001', now(), $3, 100, 20, 120, $4, '{}')`, h.tenantID, pf, pdfKey, buyer); err != nil {
		h.t.Fatal(err)
	}
	return pdfKey
}

func (h *harness) countRows(query string, args ...any) int {
	h.t.Helper()
	var n int
	if err := h.owner.QueryRow(context.Background(), query, args...).Scan(&n); err != nil {
		h.t.Fatalf("%s: %v", query, err)
	}
	return n
}

func TestDataRequestAnonymize(t *testing.T) {
	h := newHarness(t)
	jobs := h.runPrivacy()
	ctx := context.Background()
	admin := h.platformAdmin("privacy-admin@messora.test")
	owner, secret := h.privacyOwner()
	// The ad the customer came from, and signups that kept their sealed
	// token and PIN: one that failed, one another took the place of.
	for _, q := range []string{
		`INSERT INTO contact_referrals (contact_id, source_type, source_id, source_url, headline, body, image_url, ctwa_clid, welcome_text)
			SELECT id, 'ad', '120200001', 'https://fb.me/gizli', 'gizli', 'gizli', 'https://fb.me/gizli.jpg', 'gizli-clid', 'gizli' FROM contacts`,
		`INSERT INTO meta_onboardings (waba_id, phone_number_id, status, business_token_enc, pin_enc) VALUES ('71', '72', 'failed', 'sealed', 'sealed')`,
		`INSERT INTO meta_onboardings (waba_id, phone_number_id, status, business_token_enc, pin_enc, coexistence, kvkk_confirmed_at, sync_until)
			VALUES ('73', '74', 'cancelled', 'sealed', 'sealed', true, now(), now() + interval '1 day')`,
		`UPDATE whatsapp_accounts SET app_secret_enc = 'sealed'`,
		`INSERT INTO ai_providers (kind, name, api_key_enc) VALUES ('openai', 'Own key', 'sealed')`,
		`INSERT INTO webhook_endpoints (url, secret_enc, secret_last4) VALUES ('https://shop.example/hook', 'sealed', 'aled')`,
		`INSERT INTO auto_reply_checks (message_id, contact_id, phone_number_id, verdict, decided_by, phrase, held, due_at, text_hash)
			SELECT id, contact_id, phone_number_id, 'automatic', 'signals', 'gizli', true, now(), 'gizli' FROM messages`,
		`INSERT INTO auto_reply_corrections (contact_id, text_hash, automatic) SELECT id, 'gizli', true FROM contacts`,
	} {
		if _, err := h.pool.Exec(h.ctx(), q); err != nil {
			t.Fatal(err)
		}
	}
	pdf := h.seedInvoice()
	media := storage.MustKey(h.tenantID.String(), "media", "jpg")
	if err := h.svc.stores.Private.Put(h.ctx(), media, strings.NewReader("JPEG"), 4, "image/jpeg", storage.PutOptions{}); err != nil {
		t.Fatal(err)
	}
	var ownerID uuid.UUID
	if err := h.owner.QueryRow(ctx, `SELECT id FROM users WHERE email = 'owner@example.com'`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}

	r := h.requestData(owner, "anonymize", ownerPassword, h.totpCode(secret))
	h.expect(r, 201, "")
	id := r.data()["id"].(string)
	r = h.admin(admin, "POST", "/data-requests/"+id+"/approve", nil)
	h.expect(r, 200, "")
	runAfter, _ := time.Parse(time.RFC3339Nano, r.data()["run_after"].(string))
	if r.data()["status"] != "cooling_off" || time.Until(runAfter).Round(time.Hour) != 30*24*time.Hour {
		t.Fatalf("cooling-off: %s", r.raw)
	}
	if !strings.Contains(h.mailBodies(), "Anonimleştirme talebiniz onaylandı") && !strings.Contains(h.mailBodies(), "anonymization request was approved") {
		t.Fatalf("cooling-off e-mail: %s", h.mailBodies())
	}
	// Not before the cooling-off period ends.
	if _, err := h.svc.privacy.Tick(ctx); err != nil || len(jobs.take()) != 0 {
		t.Fatalf("tick during cooling-off: %v", err)
	}
	if err := h.svc.privacy.Run(ctx, uuid.MustParse(id)); err != nil {
		t.Fatal(err)
	}
	if h.countRows(`SELECT count(*) FROM contacts WHERE name = 'Zeynep Kaya'`) != 1 {
		t.Fatal("ran during the cooling-off period")
	}

	h.svc.privacy.SetClock(func() time.Time { return time.Now().Add(31 * 24 * time.Hour) })
	defer h.svc.privacy.SetClock(time.Now)
	if _, err := h.svc.privacy.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if got := jobs.take(); len(got) != 1 {
		t.Fatalf("due: %v", got)
	}
	if err := h.svc.privacy.Run(ctx, uuid.MustParse(id)); err != nil {
		t.Fatal(err)
	}
	var status string
	if err := h.owner.QueryRow(ctx, `SELECT status FROM data_requests WHERE id = $1`, id).Scan(&status); err != nil || status != "completed" {
		t.Fatalf("status %s %v", status, err)
	}
	// No personal data is left in contacts and messages; the counts stay.
	if h.countRows(`SELECT count(*) FROM contacts WHERE tenant_id = $1`, h.tenantID) != 1 || h.countRows(`SELECT count(*) FROM messages WHERE tenant_id = $1`, h.tenantID) != 1 {
		t.Fatal("statistics rows removed")
	}
	if h.countRows(`SELECT count(*) FROM auto_reply_checks WHERE tenant_id = $1 AND verdict = 'automatic' AND phrase IS NULL AND text_hash = '' AND NOT held`, h.tenantID) != 1 ||
		h.countRows(`SELECT count(*) FROM auto_reply_corrections WHERE tenant_id = $1`, h.tenantID) != 0 {
		t.Fatal("traces of a customer's text left, or the decision gone")
	}
	if n := h.countRows(`SELECT count(*) FROM contacts WHERE tenant_id = $1 AND (name <> '' OR email IS NOT NULL OR var1 IS NOT NULL
		OR phone_e164 = $2 OR phone_e164 NOT LIKE '+999%' OR wa_id IS NOT NULL OR attributes <> '{}'::jsonb)`, h.tenantID, "+"+testCustomer); n != 0 {
		t.Fatalf("%d contacts keep personal data", n)
	}
	if n := h.countRows(`SELECT count(*) FROM messages WHERE tenant_id = $1 AND (body <> '' OR payload <> '{}'::jsonb OR wamid IS NOT NULL)`, h.tenantID); n != 0 {
		t.Fatalf("%d messages keep their content", n)
	}
	// The ad stays counted, without the click and what it showed.
	if n := h.countRows(`SELECT count(*) FROM contact_referrals r WHERE tenant_id = $1 AND source_id = '120200001' AND r::text NOT LIKE '%gizli%'`, h.tenantID); n != 1 {
		t.Fatal("the ad referral is gone or keeps personal data")
	}
	if n := h.countRows(`SELECT count(*) FROM meta_onboardings WHERE tenant_id = $1 AND status = 'cancelled' AND business_token_enc IS NULL
		AND length(pin_enc) = 0 AND sync_until IS NULL`, h.tenantID); n != 2 {
		t.Fatalf("onboardings without token and PIN: %d", n)
	}
	// The company's own Meta app is out of reach too.
	if h.countRows(`SELECT count(*) FROM whatsapp_accounts WHERE tenant_id = $1 AND status = 'disabled'`, h.tenantID) == 0 ||
		h.countRows(`SELECT count(*) FROM whatsapp_accounts WHERE tenant_id = $1 AND (length(access_token_enc) > 0 OR app_secret_enc IS NOT NULL OR status <> 'disabled')`, h.tenantID) != 0 {
		t.Fatal("a WhatsApp account keeps its token or app secret")
	}
	if n := h.countRows(`SELECT count(*) FROM ai_providers WHERE tenant_id = $1`, h.tenantID) +
		h.countRows(`SELECT count(*) FROM webhook_endpoints WHERE tenant_id = $1`, h.tenantID); n != 0 {
		t.Fatalf("%d keys to other services left", n)
	}
	if n := h.countRows(`SELECT count(*) FROM media_files WHERE tenant_id = $1`, h.tenantID) +
		h.countRows(`SELECT count(*) FROM webhook_events WHERE tenant_id = $1`, h.tenantID); n != 0 {
		t.Fatalf("%d media or raw webhook rows left", n)
	}
	if _, err := h.svc.stores.Private.Stat(h.ctx(), media); !errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("media file left: %v", err)
	}
	// Invoices stay (and their PDF), with the contact details masked.
	if h.countRows(`SELECT count(*) FROM invoices WHERE tenant_id = $1 AND buyer->>'email' = '' AND buyer->>'tax_number' = '12345678901'`, h.tenantID) != 1 ||
		h.countRows(`SELECT count(*) FROM proformas WHERE tenant_id = $1 AND buyer->>'phone' = ''`, h.tenantID) != 1 ||
		h.countRows(`SELECT count(*) FROM billing_payments WHERE tenant_id = $1`, h.tenantID) != 1 {
		t.Fatal("invoices not kept")
	}
	if _, err := h.svc.stores.Private.Stat(h.ctx(), pdf); err != nil {
		t.Fatalf("invoice PDF removed: %v", err)
	}
	// The owner's account (no other company) is anonymized; the
	// workspace is closed.
	var email, uStatus, tStatus string
	if err := h.owner.QueryRow(ctx, `SELECT email, status FROM users WHERE id = $1`, ownerID).Scan(&email, &uStatus); err != nil || !strings.HasPrefix(email, "erased-") || uStatus != "disabled" {
		t.Fatalf("owner account: %s %s %v", email, uStatus, err)
	}
	if err := h.owner.QueryRow(ctx, `SELECT status FROM tenants WHERE id = $1`, h.tenantID).Scan(&tStatus); err != nil || tStatus != "deleted" {
		t.Fatalf("tenant: %s %v", tStatus, err)
	}
	if h.countRows(`SELECT count(*) FROM user_sessions WHERE user_id = $1`, ownerID) != 0 {
		t.Fatal("sessions left")
	}
	// The record of the request stays, with its audit entries.
	if h.countRows(`SELECT count(*) FROM data_request_events WHERE request_id = $1 AND event = 'completed'`, id) != 1 ||
		h.auditCount("data_request.completed") != 1 || h.auditCount("data_request.requested") != 1 ||
		h.countRows(`SELECT count(*) FROM audit_logs WHERE tenant_id = $1 AND action NOT LIKE 'data\_request.%'`, h.tenantID) != 0 {
		t.Fatal("request record or audit")
	}
	// The completion still reaches the requester.
	if h.mailsTo("owner@example.com", "Anonimleştirme talebiniz tamamlandı")+h.mailsTo("owner@example.com", "anonymization request is complete") != 1 {
		t.Fatalf("completion e-mail: %s", h.mailBodies())
	}
}

// Every table that points at a contact is part of the anonymization: its
// rows are masked or removed, or it is listed here because it says nothing
// about the person. A new table has to be decided on.
func TestEveryContactTableIsAnonymized(t *testing.T) {
	h := newHarness(t)
	nothingPersonal := map[string]string{
		"ai_usage":                   "tokens and cost",
		"auto_reply_tags":            "a tag of the company",
		"campaign_tests":             "a message, a campaign and who sent the test",
		"contact_group_members":      "a group of the company",
		"contact_identity_conflicts": "two contacts, a reason and what became of it",
		"contact_tags":               "a tag of the company",
		"conversations":              "status, owner, counters and times",
		"portfolio_reach":            "when a template last reached the contact",
	}
	covered := privacy.AnonymizedTables()
	rows, err := h.owner.Query(context.Background(), `SELECT DISTINCT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
		WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relispartition AND c.relname <> 'contacts'
		  AND (EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'f' AND k.confrelid = 'contacts'::regclass)
			OR EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND NOT a.attisdropped AND a.attname = 'contact_id'))
		ORDER BY 1`)
	if err != nil {
		t.Fatal(err)
	}
	tables, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil || !slices.Contains(tables, "contact_referrals") {
		t.Fatalf("tables: %v %v", tables, err)
	}
	for _, table := range tables {
		_, harmless := nothingPersonal[table]
		if in := slices.Contains(covered, table); in == harmless {
			t.Errorf("%s: anonymized %v, listed as harmless %v", table, in, harmless)
		}
	}
	for table := range nothingPersonal {
		if !slices.Contains(tables, table) {
			t.Errorf("%s no longer points at a contact", table)
		}
	}
}

// No sealed secret of a company survives its anonymization: every table
// with one is masked or emptied. A new table has to be decided on.
func TestEverySealedSecretIsAnonymized(t *testing.T) {
	h := newHarness(t)
	rows, err := h.owner.Query(context.Background(), `SELECT DISTINCT c.relname || '.' || a.attname FROM pg_class c
		JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_attribute a ON a.attrelid = c.oid AND NOT a.attisdropped
		WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND (a.attname LIKE '%\_enc' OR a.attname = 'sealed')
		  AND EXISTS (SELECT 1 FROM pg_attribute t WHERE t.attrelid = c.oid AND t.attname = 'tenant_id' AND NOT t.attisdropped)
		ORDER BY 1`)
	if err != nil {
		t.Fatal(err)
	}
	columns, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil || !slices.Contains(columns, "whatsapp_accounts.access_token_enc") {
		t.Fatalf("columns: %v %v", columns, err)
	}
	kept := map[string]string{
		"data_requests.password_enc":     "of an export archive: cleared with the other requests and when it expires",
		"paytr_callbacks.secrets_enc":    "part of the payment record, which a deletion keeps too",
		"subscriptions.paytr_utoken_enc": "part of the payment record, which a deletion keeps too; to be cleared once an erasure also deletes the cards at PayTR",
	}
	covered := privacy.AnonymizedTables()
	for _, column := range columns {
		table, _, _ := strings.Cut(column, ".")
		_, listed := kept[column]
		if in := slices.Contains(covered, table); in == listed {
			t.Errorf("%s: anonymized %v, listed as kept %v", column, in, listed)
		}
	}
}

// Two recipients of one campaign that were merged into one contact (and one
// whose contact was deleted) each get a placeholder of their own.
func TestDataRequestAnonymizeMergedRecipients(t *testing.T) {
	h := newHarness(t)
	h.runPrivacy()
	ctx := context.Background()
	admin := h.platformAdmin("privacy-admin@messora.test")
	owner, secret := h.privacyOwner()
	var contactA, contactB, gone, campaign, item string
	one := func(dst *string, sql string, args ...any) {
		t.Helper()
		if err := h.pool.QueryRow(h.ctx(), sql, args...).Scan(dst); err != nil {
			t.Fatalf("%s: %v", sql, err)
		}
	}
	one(&contactA, `INSERT INTO contacts (phone_e164) VALUES ('+905550000001') RETURNING id::text`)
	one(&contactB, `INSERT INTO contacts (phone_e164) VALUES ('+905550000002') RETURNING id::text`)
	one(&gone, `INSERT INTO contacts (phone_e164) VALUES ('+905550000003') RETURNING id::text`)
	one(&campaign, `INSERT INTO campaigns (name, status, phone_number_id, template_name, template_language, audience)
		SELECT 'c', 'completed', id, 't', 'tr', '{"all": true}' FROM phone_numbers LIMIT 1 RETURNING id::text`)
	if _, err := h.pool.Exec(h.ctx(), `INSERT INTO campaign_recipients (campaign_id, contact_id, phone_e164, state)
		SELECT $1, id, phone_e164, 'cancelled' FROM contacts WHERE id::text IN ($2, $3, $4)`, campaign, contactA, contactB, gone); err != nil {
		t.Fatal(err)
	}
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + gone + "?erase=true", token: owner}), 204, "")
	one(&item, `INSERT INTO contact_identity_conflicts (contact_a, contact_b, reason) VALUES ($1, $2, 'number_change') RETURNING id::text`, contactA, contactB)
	h.expect(h.do(call{method: "POST", path: "/api/v1/contact-identity-conflicts/" + item + "/merge", token: owner}), 200, "")
	if n := h.countRows(`SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND contact_id IS NOT NULL`, campaign); n != 2 {
		t.Fatalf("recipients of the merged contact: %d", n)
	}
	if n := h.countRows(`SELECT count(*) FROM contact_merge_snapshots`); n != 1 {
		t.Fatalf("merge snapshots: %d", n)
	}

	r := h.requestData(owner, "anonymize", ownerPassword, h.totpCode(secret))
	h.expect(r, 201, "")
	id := r.data()["id"].(string)
	h.expect(h.admin(admin, "POST", "/data-requests/"+id+"/approve", nil), 200, "")
	h.svc.privacy.SetClock(func() time.Time { return time.Now().Add(31 * 24 * time.Hour) })
	defer h.svc.privacy.SetClock(time.Now)
	if _, err := h.svc.privacy.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if err := h.svc.privacy.Run(ctx, uuid.MustParse(id)); err != nil {
		t.Fatal(err)
	}
	if n := h.countRows(`SELECT count(*) FROM data_requests WHERE id = $1 AND status = 'completed'`, id); n != 1 {
		t.Fatal("the anonymization did not complete")
	}
	if n := h.countRows(`SELECT count(DISTINCT phone_e164) FROM campaign_recipients WHERE campaign_id = $1 AND phone_e164 LIKE '+999%'`, campaign); n != 3 {
		t.Fatalf("recipients with a placeholder of their own: %d", n)
	}
	if n := h.countRows(`SELECT count(*) FROM contact_merge_snapshots`); n != 0 {
		t.Fatalf("%d merge snapshots survived the anonymization", n)
	}
}

func TestDataRequestDeleteAndCancel(t *testing.T) {
	h := newHarness(t)
	jobs := h.runPrivacy()
	ctx := context.Background()
	admin := h.platformAdmin("privacy-admin@messora.test")
	owner, secret := h.privacyOwner()
	h.seedInvoice()
	logo := storage.MustKey(h.tenantID.String(), "logos", "png")
	if err := h.svc.stores.Public.Put(h.ctx(), logo, strings.NewReader("PNG"), 3, "image/png", storage.PutOptions{}); err != nil {
		t.Fatal(err)
	}
	// Another company keeps everything.
	other := h.tenant("other-co")
	if _, err := h.pool.Exec(other.ctx(), `INSERT INTO contacts (phone_e164, name) VALUES ('+905559998877', 'Other Customer')`); err != nil {
		t.Fatal(err)
	}

	// Cancelled during the cooling-off period: nothing happens.
	r := h.requestData(owner, "delete", ownerPassword, h.totpCode(secret))
	h.expect(r, 201, "")
	first := r.data()["id"].(string)
	h.expect(h.admin(admin, "POST", "/data-requests/"+first+"/approve", nil), 200, "")
	r = h.do(call{method: "POST", path: "/api/v1/privacy/data-requests/" + first + "/cancel", token: owner})
	h.expect(r, 200, "")
	if r.data()["status"] != "cancelled" || r.data()["can_cancel"] != false {
		t.Fatalf("cancel: %s", r.raw)
	}
	h.svc.privacy.SetClock(func() time.Time { return time.Now().Add(31 * 24 * time.Hour) })
	if _, err := h.svc.privacy.Tick(ctx); err != nil || len(jobs.take()) != 0 {
		t.Fatalf("cancelled request started: %v", err)
	}
	if err := h.svc.privacy.Run(ctx, uuid.MustParse(first)); err != nil {
		t.Fatal(err)
	}
	h.svc.privacy.SetClock(time.Now)
	if h.countRows(`SELECT count(*) FROM contacts WHERE tenant_id = $1`, h.tenantID) != 1 || h.auditCount("data_request.cancelled") != 1 {
		t.Fatal("cancelled deletion ran")
	}

	// A rejected one tells the company why.
	r = h.requestData(owner, "delete", ownerPassword, h.totpCode(secret))
	h.expect(r, 201, "")
	rejected := r.data()["id"].(string)
	r = h.admin(admin, "POST", "/data-requests/"+rejected+"/reject", map[string]any{"reason": "Yetki belgesi eksik"})
	h.expect(r, 200, "")
	if r.data()["status"] != "rejected" || !strings.Contains(h.mailBodies(), "Yetki belgesi eksik") {
		t.Fatalf("reject: %s", r.raw)
	}

	// Approved and past the cooling-off period: deleted.
	r = h.requestData(owner, "delete", ownerPassword, h.totpCode(secret))
	h.expect(r, 201, "")
	id := r.data()["id"].(string)
	h.expect(h.admin(admin, "POST", "/data-requests/"+id+"/approve", nil), 200, "")
	h.svc.privacy.SetClock(func() time.Time { return time.Now().Add(31 * 24 * time.Hour) })
	defer h.svc.privacy.SetClock(time.Now)
	if err := h.svc.privacy.Run(ctx, uuid.MustParse(id)); err != nil {
		t.Fatal(err)
	}
	for _, table := range []string{"contacts", "messages", "conversations", "media_files", "phone_numbers", "whatsapp_accounts", "tenant_memberships",
		"settings", "tenant_domains", "user_sessions", "webhook_events"} {
		if n := h.countRows(`SELECT count(*) FROM `+table+` WHERE tenant_id = $1`, h.tenantID); n != 0 {
			t.Errorf("%s: %d rows left", table, n)
		}
	}
	if h.countRows(`SELECT count(*) FROM invoices WHERE tenant_id = $1 AND buyer->>'email' = ''`, h.tenantID) != 1 ||
		h.countRows(`SELECT count(*) FROM proformas WHERE tenant_id = $1`, h.tenantID) != 1 ||
		h.countRows(`SELECT count(*) FROM billing_payments WHERE tenant_id = $1`, h.tenantID) != 1 {
		t.Fatal("money records not kept")
	}
	if h.countRows(`SELECT count(*) FROM data_requests WHERE tenant_id = $1`, h.tenantID) != 3 || h.auditCount("data_request.completed") != 1 {
		t.Fatal("request records not kept")
	}
	if n := h.countRows(`SELECT count(*) FROM audit_logs WHERE tenant_id = $1 AND action NOT LIKE 'data\_request.%'`, h.tenantID); n != 0 {
		t.Fatalf("%d other audit entries left", n)
	}
	var stored int
	_ = storage.List(h.ctx(), h.svc.stores.Private, storage.TenantPrefix(h.tenantID.String()), func(in storage.Info) error {
		if !strings.Contains(in.Key, "/invoices/") {
			stored++
		}
		return nil
	})
	if _, err := h.svc.stores.Public.Stat(h.ctx(), logo); stored != 0 || !errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("files left: %d private, logo %v", stored, err)
	}
	if h.countRows(`SELECT count(*) FROM contacts WHERE tenant_id = $1`, other.tenantID) != 1 {
		t.Fatal("another company's data was touched")
	}
	if h.mailsTo("owner@example.com", "Silme talebiniz tamamlandı")+h.mailsTo("owner@example.com", "deletion request is complete") != 1 {
		t.Fatalf("completion e-mail: %s", h.mailBodies())
	}
	_ = tenant.DefaultID
}
