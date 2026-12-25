//go:build integration

package app

import (
	"context"
	"strings"
	"testing"

	"github.com/google/uuid"
)

// The link the inviter sees lets a person join, but the address counts as
// confirmed only after an e-mail to it.
func TestInvitationShownLinkDoesNotProveAddress(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	invite := func(email string) (shown, mailed string) {
		t.Helper()
		r := h.do(call{method: "POST", path: "/api/v1/invitations", token: owner, body: map[string]any{"email": email, "role": "agent"}})
		h.expect(r, 201, "")
		_, mailed = h.mailTo(email)
		return linkToken(r.data()["accept_url"].(string)), mailed
	}
	accept := func(token string) resp {
		return h.do(fromNewIP(call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": token, "name": "Ali Agent", "password": ownerPassword}}))
	}
	verified := func(email string) bool {
		return h.countRows(`SELECT count(*) FROM users WHERE email = $1 AND email_verified_at IS NOT NULL`, email) == 1
	}

	shown, mailed := invite("shown@example.com")
	for _, tok := range []string{shown, mailed} {
		h.expect(h.do(call{method: "POST", path: "/api/v1/invitations/lookup", body: map[string]any{"token": tok}}), 200, "")
	}
	h.expect(accept(shown), 403, "EMAIL_NOT_VERIFIED")
	h.expect(accept(mailed), 403, "INVITATION_INVALID")
	if verified("shown@example.com") {
		t.Fatal("the shown link confirmed the address")
	}
	if h.countRows(`SELECT count(*) FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE u.email = 'shown@example.com'`) != 0 {
		t.Fatal("a session before the address is confirmed")
	}
	h.expect(h.login(h.host, "shown@example.com"), 403, "EMAIL_NOT_VERIFIED")
	h.expect(h.verify("shown@example.com"), 200, "")
	h.expect(h.login(h.host, "shown@example.com"), 200, "")

	_, mailed = invite("mailed@example.com")
	h.expect(accept(mailed), 201, "")
	if !verified("mailed@example.com") {
		t.Fatal("the e-mailed link did not confirm the address")
	}

	// An e-mail that went through the company's own server proves nothing.
	h.mail.company = true
	_, mailed = invite("company@example.com")
	h.expect(accept(mailed), 403, "EMAIL_NOT_VERIFIED")
	if verified("company@example.com") {
		t.Fatal("the company's own e-mail confirmed the address")
	}
}

// A new password ends the connected apps, and the notice says so.
func TestNewPasswordDisconnectsApps(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	var id uuid.UUID
	if err := h.owner.QueryRow(context.Background(), `SELECT id FROM users WHERE email = 'owner@example.com'`).Scan(&id); err != nil {
		t.Fatal(err)
	}
	if _, err := h.owner.Exec(context.Background(), `INSERT INTO oauth_clients (client_id, auth_method, name, redirect_uris) VALUES ('password-test', 'none', 'Password test', '{https://app.test/cb}')`); err != nil {
		t.Fatal(err)
	}
	connect := func() {
		t.Helper()
		if _, err := h.owner.Exec(context.Background(), `INSERT INTO oauth_grants (tenant_id, user_id, client_id, scopes, resource)
			SELECT $1, $2, id, '{contacts:read}', 'https://app.test' FROM oauth_clients WHERE client_id = 'password-test'`, h.tenantID, id); err != nil {
			t.Fatal(err)
		}
	}
	live := func() int {
		return h.countRows(`SELECT count(*) FROM oauth_grants WHERE user_id = $1 AND (revoked_at IS NULL OR revoked_by <> 'user')`, id)
	}
	told := func() bool {
		m, _ := h.mailTo("owner@example.com")
		return strings.Contains(m.Body, "onnected apps were disconnected") || strings.Contains(m.Body, "bağlantısı da kesildi")
	}

	connect()
	const second = "Another-horse-staple-7" // gitleaks:allow (test fixture)
	h.expect(h.do(call{method: "POST", path: "/api/v1/me/password", token: owner, body: map[string]any{"current_password": ownerPassword, "new_password": second}}), 204, "")
	if live() != 0 || !told() {
		t.Fatal("changing the password kept a connected app, or the notice does not say it")
	}

	connect()
	h.expect(h.do(fromNewIP(call{method: "POST", path: "/api/v1/auth/password/forgot", body: map[string]any{"email": "owner@example.com"}})), 202, "")
	_, tok := h.mailTo("owner@example.com")
	h.expect(h.do(fromNewIP(call{method: "POST", path: "/api/v1/auth/password/reset", body: map[string]any{"token": tok, "password": ownerPassword}})), 204, "")
	if live() != 0 || !told() {
		t.Fatal("resetting the password kept a connected app, or the notice does not say it")
	}
}

// Links about the person's account lead to the platform's host, also where
// the company has its own address.
func TestAccountLinksUseThePlatformHost(t *testing.T) {
	h := newHarness(t)
	id := uuid.MustParse(h.signup("beta", "deniz@example.com"))
	h.expect(h.verify("deniz@example.com"), 200, "")
	host := h.kurumsal(id, "beta")
	hb := h.at(host, id)
	hb.expect(hb.do(fromNewIP(call{method: "POST", path: "/api/v1/auth/password/forgot", body: map[string]any{"email": "deniz@example.com"}})), 202, "")
	m, tok := h.mailTo("deniz@example.com")
	if !strings.Contains(m.Body, "https://"+sharedHost+"/reset-password?token=msr_") || !strings.Contains(m.Body, "workspace="+id.String()) ||
		strings.Contains(m.Body, host+"/reset-password") {
		t.Fatalf("reset link: %s", m.Body)
	}
	hs := h.at(sharedHost, id)
	hs.expect(hs.do(hs.hint(fromNewIP(call{method: "POST", path: "/api/v1/auth/password/reset", body: map[string]any{"token": tok, "password": "A-fresh-passphrase-77"}}))), 204, "")
	if m, _ = h.mailTo("deniz@example.com"); !strings.Contains(m.Body, "https://"+sharedHost+"/forgot-password") {
		t.Fatalf("password notice: %s", m.Body)
	}
}
