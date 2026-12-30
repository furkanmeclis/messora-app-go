//go:build integration

package app

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/settings"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/testutil/passkeytest"
)

// Cancelling, taking back and the end of a cancelled subscription.
func TestCancelSubscription(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	start := time.Now().UTC().Truncate(time.Second)
	clk := h.useBillingClock(start)
	const cancelPath = "/api/v1/billing/cancellation"

	t.Run("a trial", func(t *testing.T) {
		hb := h.tenant("canceltrial")
		owner := hb.setupOwnerAs("owner@canceltrial.test")
		end := start.Add(5 * 24 * time.Hour)
		hb.setSubscription("trial", &end, "growth")
		s := sub(hb.billingOverview(owner))
		if s["cancel_requested_at"] != nil || s["end_dates"] == nil {
			t.Fatalf("before: %v", s)
		}
		hb.expect(hb.do(call{method: "DELETE", path: cancelPath, token: owner}), 409, billing.CodeSubscriptionNotEnding)
		hb.expect(hb.do(call{method: "POST", path: cancelPath, token: owner}), 200, "")
		hb.expect(hb.do(call{method: "POST", path: cancelPath, token: owner}), 200, "") // repeating changes nothing
		if hb.auditCount("billing.subscription_cancel") != 1 || hb.platformAuditCount("tenant.subscription_cancel", hb.tenantID) != 1 {
			t.Fatal("not recorded once in both logs")
		}
		hb.expect(hb.do(call{method: "DELETE", path: cancelPath, token: owner}), 200, "")
		if sub(hb.billingOverview(owner))["cancel_requested_at"] != nil || hb.auditCount("billing.subscription_cancel_undo") != 1 {
			t.Fatal("not taken back")
		}
		hb.expect(hb.do(call{method: "POST", path: cancelPath, token: owner}), 200, "")
		hb.created(owner, "/api/v1/contacts", map[string]any{"phone": "+905550002201"}) // everything still works
		clk.set(end.Add(time.Minute))
		hb.billingTick()
		if hb.subStatus() != "canceled" {
			t.Fatalf("status %s", hb.subStatus())
		}
		hb.svc.billing.InvalidateGate()
		hb.expect(hb.do(call{method: "POST", path: "/api/v1/contacts", token: owner, body: map[string]any{"phone": "+905550002202"}}), 402, billing.CodeReadOnly)
		hb.expect(hb.do(call{method: "GET", path: "/api/v1/contacts", token: owner}), 200, "")
		hb.expect(hb.do(call{method: "POST", path: cancelPath, token: owner}), 409, billing.CodeSubscriptionNotRunning)
		hb.expect(hb.do(call{method: "DELETE", path: cancelPath, token: owner}), 409, billing.CodeSubscriptionNotEnding)
		clk.set(start)
	})

	t.Run("a paid period: no renewal, grace days, then read-only", func(t *testing.T) {
		hb := h.tenant("cancelpaid")
		owner := hb.setupOwnerAs("owner@cancelpaid.test")
		admin, _ := hb.invite(owner, "admin@cancelpaid.test", "admin")
		end := start.Add(24 * time.Hour)
		hb.setSubscription("trial", &end, "growth")
		hb.billingProfile(owner)
		r := hb.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "growth", "billing_cycle": "monthly"}})
		hb.expect(r, 200, "")
		f := r.data()["proforma"].(map[string]any)
		h.match(h.transfer("82.80", "EFT "+f["reference_display"].(string))["id"].(string), f["id"].(string))
		if hb.subStatus() != "active" {
			t.Fatal("not active")
		}
		periodEnd, _ := time.Parse(time.RFC3339, sub(hb.billingOverview(owner))["period_end"].(string))

		// Only an owner; an API key never.
		hb.expect(hb.do(call{method: "POST", path: cancelPath, token: admin}), 403, "")

		// Inside the renewal window an unpaid renewal is open: it is voided.
		clk.set(periodEnd.Add(-3 * 24 * time.Hour))
		hb.billingTick()
		open := func() int {
			n := 0
			for _, p := range hb.do(call{method: "GET", path: "/api/v1/billing/proformas", token: owner}).list() {
				if p.(map[string]any)["status"] == "open" {
					n++
				}
			}
			return n
		}
		if open() != 1 {
			t.Fatalf("renewals open: %d", open())
		}
		hb.expect(hb.do(call{method: "POST", path: cancelPath, token: owner}), 200, "")
		hb.billingTick()
		if open() != 0 {
			t.Fatal("the renewal stayed open or came back")
		}
		s := sub(hb.billingOverview(owner))
		d := s["end_dates"].(map[string]any)
		if s["cancel_requested_at"] == nil || d["ends_at"] == d["read_only_at"] || s["status"] != "active" {
			t.Fatalf("cancelled: %v", s)
		}
		me := hb.do(call{method: "GET", path: "/api/v1/me", token: owner}).data()["tenant"].(map[string]any)["plan"].(map[string]any)
		if me["subscription_ends_at"] == nil {
			t.Fatalf("/me: %v", me)
		}
		hb.expect(hb.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "pro", "billing_cycle": "monthly"}}),
			409, billing.CodeSubscriptionEnding)
		// The console shows it.
		c := h.adminDo(call{method: "GET", path: "/billing/tenants/" + hb.tenantID.String()})
		if c.status == 200 && !strings.Contains(string(c.raw), `"cancel_requested_at"`) {
			t.Fatalf("console: %s", c.raw)
		}

		// Taken back: the renewal is issued again at once; cancel again.
		hb.expect(hb.do(call{method: "DELETE", path: cancelPath, token: owner}), 200, "")
		if open() != 1 {
			t.Fatalf("renewal after taking back: %d", open())
		}
		hb.expect(hb.do(call{method: "POST", path: cancelPath, token: owner}), 200, "")

		readOnlyAt, _ := time.Parse(time.RFC3339, d["read_only_at"].(string))
		clk.set(periodEnd.Add(time.Hour))
		hb.billingTick()
		if hb.subStatus() != "active" {
			t.Fatalf("grace: %s", hb.subStatus())
		}
		clk.set(readOnlyAt.Add(time.Minute))
		hb.billingTick()
		mails := hb.mailsTo("owner@cancelpaid.test", "")
		hb.billingTick()
		if hb.subStatus() != "canceled" || hb.mailsTo("owner@cancelpaid.test", "") != mails {
			t.Fatalf("end: %s", hb.subStatus())
		}
		if !hb.svc.billing.ReadOnlyTenant(hb.ctx(), hb.tenantID) {
			hb.svc.billing.InvalidateGate()
			if !hb.svc.billing.ReadOnlyTenant(hb.ctx(), hb.tenantID) {
				t.Fatal("not read-only")
			}
		}
	})
}

// Paying in the grace days of a cancelled subscription continues the paid
// period, and taking it back while past due brings the renewal back.
func TestCancelledSubscriptionGoesOn(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	start := time.Now().UTC().Truncate(time.Second)
	clk := h.useBillingClock(start)
	const cancelPath = "/api/v1/billing/cancellation"
	choose := func(hb *harness, owner string) {
		t.Helper()
		r := hb.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "growth", "billing_cycle": "monthly"}})
		hb.expect(r, 200, "")
		f := r.data()["proforma"].(map[string]any)
		h.match(h.transfer("82.80", "EFT "+f["reference_display"].(string))["id"].(string), f["id"].(string))
	}
	period := func(hb *harness, owner string) time.Time {
		t.Helper()
		s := hb.billingOverview(owner)["subscription"].(map[string]any)
		at, err := time.Parse(time.RFC3339, s["period_end"].(string))
		if err != nil {
			t.Fatal(err)
		}
		return at
	}
	paid := func(slug string) (*harness, string, time.Time) {
		t.Helper()
		clk.set(start)
		hb := h.tenant(slug)
		owner := hb.setupOwnerAs("owner@" + slug + ".test")
		end := start.Add(24 * time.Hour)
		hb.setSubscription("trial", &end, "growth")
		hb.billingProfile(owner)
		choose(hb, owner)
		return hb, owner, period(hb, owner)
	}

	t.Run("a plan paid in the grace days", func(t *testing.T) {
		hb, owner, end := paid("cancelgrace")
		hb.expect(hb.do(call{method: "POST", path: cancelPath, token: owner}), 200, "")
		clk.set(end.Add(2 * 24 * time.Hour))
		hb.billingTick()
		choose(hb, owner)
		if got, want := period(hb, owner), billing.AddCycle(end, billing.CycleMonthly); got.After(want.Add(24*time.Hour)) || got.Before(want.Add(-24*time.Hour)) {
			t.Fatalf("the new period ends %s, not about %s", got, want)
		}
	})

	t.Run("a plan chosen in the grace days, then taken back", func(t *testing.T) {
		hb, owner, end := paid("cancelchoice")
		hb.expect(hb.do(call{method: "POST", path: cancelPath, token: owner}), 200, "")
		clk.set(end.Add(2 * 24 * time.Hour))
		hb.billingTick()
		hb.expect(hb.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: owner, body: map[string]any{"plan_key": "growth", "billing_cycle": "monthly"}}), 200, "")
		hb.expect(hb.do(call{method: "DELETE", path: cancelPath, token: owner}), 200, "")
		hb.billingTick()
		if hb.subStatus() != "past_due" {
			t.Fatalf("status %s", hb.subStatus())
		}
		clk.set(end.Add(60 * 24 * time.Hour))
		hb.billingTick()
		if hb.subStatus() != "read_only" {
			t.Fatalf("unpaid after the grace days: %s", hb.subStatus())
		}
	})

	t.Run("taken back while past due", func(t *testing.T) {
		hb, owner, end := paid("cancelpastdue")
		clk.set(end.Add(-24 * time.Hour))
		hb.billingTick()
		clk.set(end.Add(time.Hour))
		hb.billingTick()
		if hb.subStatus() != "past_due" {
			t.Fatalf("status %s", hb.subStatus())
		}
		hb.expect(hb.do(call{method: "POST", path: cancelPath, token: owner}), 200, "")
		hb.expect(hb.do(call{method: "DELETE", path: cancelPath, token: owner}), 200, "")
		open := 0
		for _, p := range hb.do(call{method: "GET", path: "/api/v1/billing/proformas", token: owner}).list() {
			if p.(map[string]any)["status"] == "open" {
				open++
			}
		}
		if open != 1 {
			t.Fatalf("open renewals: %d", open)
		}
	})
}

// Every change of the second factor is told by e-mail, without a secret,
// and with Messora as the sender.
func TestSecurityNoticesAndSenderName(t *testing.T) {
	h := newHarness(t)
	ha := h.sharedTenant("notice-co", "enterprise")
	owner := ha.sharedOwner("ada@notice.test")
	// The sender is set on the message, so no company name replaces it.
	n := 0
	last := func(part string) mailer.Message {
		t.Helper()
		m, ok := h.lastMailTo("ada@notice.test", part)
		if !ok {
			m, _ := h.mailTo("ada@notice.test")
			t.Fatalf("no e-mail %q, last %q", part, m.Subject)
		}
		if m.FromName != "Messora" {
			t.Fatalf("%s: sender %q", part, m.FromName)
		}
		n++
		return m
	}
	if _, err := h.owner.Exec(context.Background(), `UPDATE users SET locale = 'tr'`); err != nil {
		t.Fatal(err)
	}
	secret := ha.enrolTOTP(owner)
	last("İki adımlı doğrulama açıldı")
	r := ha.do(call{method: "POST", path: "/api/v1/me/mfa/recovery-codes", token: owner})
	ha.expect(r, 200, "")
	codes := r.data()["codes"].([]any)
	m := last("Kurtarma kodlarınız yenilendi")
	for _, c := range codes {
		if strings.Contains(m.Body+m.HTML, c.(string)) {
			t.Fatal("a recovery code is in the e-mail")
		}
	}
	// A sign-in with a recovery code.
	r = h.login(sharedHost, "ada@notice.test")
	h.expect(r, 200, "")
	r = h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/login/mfa", body: map[string]any{"mfa_token": r.data()["mfa_token"], "recovery_code": codes[0]}}))
	h.expect(r, 200, "")
	if m = last("Bir kurtarma kodu kullanıldı"); strings.Contains(m.Body+m.HTML, codes[0].(string)) || strings.Contains(m.Body, secret) {
		t.Fatal("the used code is in the e-mail")
	}
	a := passkeytest.New()
	ha.addPasskey(a, sharedHost, owner, "MacBook")
	if m = last("bir passkey eklendi"); !strings.Contains(m.Body, "MacBook") {
		t.Fatalf("passkey: %s", m.Body)
	}
	id := ha.do(call{method: "GET", path: "/api/v1/me/passkeys", token: owner}).list()[0].(map[string]any)["id"].(string)
	ha.expect(ha.do(call{method: "DELETE", path: "/api/v1/me/passkeys/" + id, token: owner}), 204, "")
	last("bir passkey kaldırıldı")
	ha.expect(ha.do(call{method: "DELETE", path: "/api/v1/me/mfa/totp", token: owner}), 204, "")
	last("İki adımlı doğrulama kapatıldı")
	h.expect(h.do(fromNewIP(call{host: sharedHost, method: "POST", path: "/api/v1/auth/password/forgot", body: map[string]any{"email": "ada@notice.test"}})), 202, "")
	last("ifre")
}

// A company with its own name, reply-to address and SMTP server: e-mails
// about a person's account come from Messora's server and name, the
// company's own e-mails from the company's.
func TestAccountMailSender(t *testing.T) {
	h := newHarness(t)
	platformAddr, platformGot := fakeSMTPServer(t)
	companyAddr, companyGot := fakeSMTPServer(t)
	host, port := splitHostPort(t, platformAddr)
	mail, err := settings.NewMail(h.svc.queries, h.sealer(), mailer.Config{Host: host, Port: port, From: "Messora <no-reply@messora.test>", TLS: "none"})
	if err != nil {
		t.Fatal(err)
	}
	mail.SetPlans(h.svc.planOf())
	h.svc.mail = mail
	h.remount()
	receive := func(ch <-chan string) string {
		t.Helper()
		select {
		case m := <-ch:
			return m
		case <-time.After(15 * time.Second):
			t.Fatal("no e-mail arrived")
			return ""
		}
	}
	owner, _ := h.setupOwner()
	h.mail.to = mail
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings", token: owner, body: map[string]any{"organization_name": "Acme Foods"}}), 200, "")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings/email", token: owner, body: map[string]any{"reply_to": "help@acme.test"}}), 200, "")
	forgot := func() string {
		t.Helper()
		h.expect(h.do(fromNewIP(call{method: "POST", path: "/api/v1/auth/password/forgot", body: map[string]any{"email": "owner@example.com"}})), 202, "")
		return receive(platformGot)
	}
	check := func(part, m string) {
		t.Helper()
		head, _, _ := strings.Cut(m, "\r\n\r\n")
		if !strings.Contains(head, "Messora") || !strings.Contains(head, "<no-reply@messora.test>") || strings.Contains(head, "Acme") || strings.Contains(head, "help@acme.test") {
			t.Fatalf("%s: %s", part, head)
		}
	}
	check("through the platform", forgot())
	host, port = splitHostPort(t, companyAddr)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/settings/smtp", token: owner, body: map[string]any{"host": host, "port": port, "username": "", "from": "Acme Foods <hello@acme.test>", "tls": "none"}}), 200, "")
	check("with the company's server", forgot())
	h.expect(h.do(call{method: "POST", path: "/api/v1/invitations", token: owner, body: map[string]any{"email": "new@acme.test", "role": "agent"}}), 201, "")
	if m := receive(companyGot); !strings.Contains(m, "hello@acme.test") {
		t.Fatalf("invitation: %s", m)
	}
}

// Support resets the second factor of a person who lost their device: not
// without the permission, not for admins, and never enough to sign in.
func TestTwoFactorReset(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	root, rootSecret := h.platformAdminTOTP("root@messora.test")
	rootID := h.userID("root@messora.test")
	owner, _ := h.setupOwner()
	id := h.userID("owner@example.com")
	path := "/users/" + id.String() + "/reset-two-factor"
	exec := func(q string, args ...any) {
		t.Helper()
		if _, err := h.owner.Exec(ctx, q, args...); err != nil {
			t.Fatal(err)
		}
	}
	body := func(code string) map[string]any {
		return map[string]any{"reason": "lost the phone and the codes", "identity_check": "video call, tax record compared", "code": code}
	}
	hasTOTP := func(u uuid.UUID) bool {
		t.Helper()
		var on bool
		if err := h.owner.QueryRow(ctx, `SELECT totp_confirmed_at IS NOT NULL FROM users WHERE id = $1`, u).Scan(&on); err != nil {
			t.Fatal(err)
		}
		return on
	}

	exec(`UPDATE users SET platform_mfa_reset = false`)
	h.expect(h.admin(root, "POST", path, body(h.stepUp(rootSecret))), 403, "TWO_FACTOR_RESET_NOT_ALLOWED")
	exec(`UPDATE users SET platform_mfa_reset = true WHERE id = $1`, rootID)
	if me := h.admin(root, "GET", "/me", nil).data(); me["can_reset_two_factor"] != true {
		t.Fatalf("/platform/me: %v", me)
	}
	// A company's owner never reaches it.
	if r := h.do(call{method: "POST", path: "/api/v1/platform" + path, token: owner, body: body("123456")}); r.status < 400 {
		t.Fatalf("as an owner: %d", r.status)
	}
	// The reason, the identity note and a current code are required.
	short := body(h.stepUp(rootSecret))
	short["reason"] = "lost"
	h.expect(h.admin(root, "POST", path, short), 422, "VALIDATION_ERROR")
	short = body(h.stepUp(rootSecret))
	short["identity_check"] = "          "
	h.expect(h.admin(root, "POST", path, short), 422, "VALIDATION_ERROR")
	h.expect(h.admin(root, "POST", path, body("000000")), 401, "MFA_INVALID")

	// Never on platform admins, themselves included, nor on one of the last
	// 30 days.
	h.platformAdminTOTP("second@messora.test")
	secondID := h.userID("second@messora.test")
	second := "/users/" + secondID.String() + "/reset-two-factor"
	h.expect(h.admin(root, "POST", "/users/"+rootID.String()+"/reset-two-factor", body(h.stepUp(rootSecret))), 403, "TWO_FACTOR_RESET_ADMIN")
	h.expect(h.admin(root, "POST", second, body(h.stepUp(rootSecret))), 403, "TWO_FACTOR_RESET_ADMIN")
	h.expect(h.admin(root, "POST", "/admins/"+secondID.String()+"/revoke", map[string]any{"reason": "left the team", "code": h.stepUp(rootSecret)}), 204, "")
	h.expect(h.admin(root, "POST", second, body(h.stepUp(rootSecret))), 403, "TWO_FACTOR_RESET_ADMIN")
	if !hasTOTP(rootID) || !hasTOTP(secondID) || !hasTOTP(id) {
		t.Fatal("a refused reset changed something")
	}

	// Not soon after a change of the address the link goes to.
	exec(`UPDATE users SET email_changed_at = now() - interval '13 days' WHERE id = $1`, id)
	h.expect(h.admin(root, "POST", path, body(h.stepUp(rootSecret))), 409, "TWO_FACTOR_RESET_NEW_ADDRESS")
	exec(`UPDATE users SET email_changed_at = now() - interval '15 days' WHERE id = $1`, id)

	// An app the person connected, and an invitation to another company.
	exec(`INSERT INTO oauth_clients (client_id, auth_method, name, redirect_uris) VALUES ('reset-test', 'none', 'Reset test', '{https://app.test/cb}')`)
	exec(`INSERT INTO oauth_grants (tenant_id, user_id, client_id, scopes, resource)
		SELECT $1, $2, id, '{contacts:read}', 'https://app.test' FROM oauth_clients WHERE client_id = 'reset-test'`, h.tenantID, id)
	hb := h.tenant("inviter")
	r := hb.do(call{method: "POST", path: "/api/v1/invitations", token: hb.setupOwnerAs("owner@inviter.test"), body: map[string]any{"email": "owner@example.com", "role": "agent"}})
	hb.expect(r, 201, "")
	invitation := linkToken(r.data()["accept_url"].(string))

	r = h.admin(root, "POST", path, body(h.stepUp(rootSecret)))
	h.expect(r, 200, "")
	if h.countRows(`SELECT count(*) FROM oauth_grants WHERE user_id = $1 AND revoked_at IS NULL`, id) != 0 {
		t.Fatal("a connected app is still allowed")
	}
	if h.countRows(`SELECT count(*) FROM audit_logs WHERE action = 'user.mfa_reset' AND (actor_id IS NOT NULL OR ip IS NOT NULL)`) != 0 {
		t.Fatal("the company's log names the admin")
	}
	hb.expect(hb.do(fromNewIP(call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": invitation, "password": ownerPassword}})), 403, "PASSWORD_RESET_REQUIRED")
	if hasTOTP(id) || h.countRows(`SELECT count(*) FROM user_recovery_codes WHERE user_id = $1`, id) != 0 {
		t.Fatal("the second factor is still there")
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/me", token: owner}), 401, "SESSION_INVALID")
	if _, ok := h.lastMailTo("owner@example.com", "sıfırlandı"); !ok {
		if _, ok := h.lastMailTo("owner@example.com", "reset"); !ok {
			t.Fatal("the person was not told")
		}
	}
	if h.platformAuditCount("user.mfa_reset", id) != 1 || h.platformAuditReason("user.mfa_reset", id) != "lost the phone and the codes" ||
		h.auditCount("user.mfa_reset") != 1 {
		t.Fatal("not in both audit logs")
	}
	if h.countRows(`SELECT count(*) FROM audit_logs WHERE action = 'user.mfa_reset' AND changes::text LIKE '%video call%'`) != 0 {
		t.Fatal("the company's log has the identity note")
	}
	// The old password alone does not sign in; the link to the mailbox does,
	// and then a new authenticator is required.
	if r := h.login(h.host, "owner@example.com"); r.status == 200 && r.data()["session"] != nil {
		t.Fatalf("signed in with the old password: %s", r.raw)
	}
	_, token := h.mailTo("owner@example.com")
	const fresh = "Another-horse-staple-7" // gitleaks:allow (test fixture)
	h.expect(h.do(fromNewIP(call{method: "POST", path: "/api/v1/auth/password/reset", body: map[string]any{"token": token, "password": fresh}})), 204, "")
	r = h.do(fromNewIP(call{method: "POST", path: "/api/v1/auth/login", body: map[string]any{"email": "owner@example.com", "password": fresh}}))
	h.expect(r, 200, "")
	session := r.data()["session"].(map[string]any)["session_token"].(string)
	h.expect(h.do(call{method: "GET", path: "/api/v1/contacts", token: session}), 403, "MFA_SETUP_REQUIRED")
	h.enrolTOTP(session)
	h.expect(h.do(call{method: "GET", path: "/api/v1/contacts", token: session}), 200, "")
	// Nothing left to reset twice in a row without a second factor.
	exec(`UPDATE users SET totp_confirmed_at = NULL WHERE id = $1`, id)
	h.expect(h.admin(root, "POST", path, body(h.stepUp(rootSecret))), 409, "MFA_NOT_ENABLED")
}

// An account with two-factor sign-in accepts an invitation with its code,
// and a pending sign-in ends when a new password is required meanwhile.
func TestInvitationAsksForSecondFactor(t *testing.T) {
	h := newHarness(t)
	_, secret := h.setupOwner()
	hb := h.tenant("inviter")
	r := hb.do(call{method: "POST", path: "/api/v1/invitations", token: hb.setupOwnerAs("owner@inviter.test"), body: map[string]any{"email": "owner@example.com", "role": "agent"}})
	hb.expect(r, 201, "")
	body := map[string]any{"token": linkToken(r.data()["accept_url"].(string)), "password": ownerPassword}
	accept := func() resp {
		return hb.do(fromNewIP(call{method: "POST", path: "/api/v1/invitations/accept", body: body}))
	}
	hb.expect(accept(), 403, "MFA_CODE_REQUIRED")
	body["code"] = "000000"
	hb.expect(accept(), 401, "MFA_INVALID")
	body["code"] = h.totpCode(secret)
	hb.expect(accept(), 201, "")

	r = h.login(h.host, "owner@example.com")
	h.expect(r, 200, "")
	if _, err := h.owner.Exec(context.Background(), `UPDATE users SET password_reset_required = true WHERE email = 'owner@example.com'`); err != nil {
		t.Fatal(err)
	}
	h.expect(h.do(fromNewIP(call{method: "POST", path: "/api/v1/auth/login/mfa", body: map[string]any{"mfa_token": r.data()["mfa_token"], "code": h.totpCode(secret)}})), 403, "PASSWORD_RESET_REQUIRED")
}

// Who may reset is given by an admin who has the permission, never by
// oneself.
func TestTwoFactorResetPermission(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	root, rootSecret := h.platformAdminTOTP("root@messora.test")
	rootID := h.userID("root@messora.test")
	other, otherSecret := h.platformAdminTOTP("other@messora.test")
	otherID := h.userID("other@messora.test")
	if _, err := h.owner.Exec(ctx, `UPDATE users SET platform_mfa_reset = (id = $1)`, rootID); err != nil {
		t.Fatal(err)
	}
	path := func(id uuid.UUID) string { return "/admins/" + id.String() + "/two-factor-reset-permission" }
	body := func(on bool, code string) map[string]any {
		return map[string]any{"allowed": on, "reason": "support on call", "code": code}
	}
	h.expect(h.admin(other, "PUT", path(otherID), body(true, h.totpCode(otherSecret))), 403, "")
	h.expect(h.admin(other, "PUT", path(rootID), body(false, h.totpCode(otherSecret))), 403, "")
	h.expect(h.admin(root, "PUT", path(rootID), body(false, h.stepUp(rootSecret))), 403, "SELF_MODIFICATION")
	h.expect(h.admin(root, "PUT", path(otherID), body(true, "000000")), 401, "MFA_INVALID")
	if r := h.admin(root, "PUT", path(otherID), body(true, h.stepUp(rootSecret))); r.status/100 != 2 {
		t.Fatalf("give: %s", r.raw)
	}
	if h.admin(other, "GET", "/me", nil).data()["can_reset_two_factor"] != true || h.platformAuditCount("platform.admin_permission", otherID) != 1 {
		t.Fatal("not given or not recorded")
	}
}

// One person's data as a report and a file for machines.
func TestContactDataExport(t *testing.T) {
	h := newHarness(t)
	h.runPrivacy()
	owner, _ := h.privacyOwner()
	admin, _ := h.invite(owner, "admin2@example.com", "admin")
	h.inbound("905551230001", "wamid.EXP1", "Siparişim nerede? <script>alert(1)</script>", time.Now())
	h.inbound("905551230002", "wamid.EXP2", "Başka birinin mesajı", time.Now())
	var id, other uuid.UUID
	q := func(dst *uuid.UUID, phone string) {
		t.Helper()
		if err := h.pool.QueryRow(h.ctx(), `SELECT id FROM contacts WHERE phone_e164 = $1`, phone).Scan(dst); err != nil {
			t.Fatal(err)
		}
	}
	q(&id, "+905551230001")
	q(&other, "+905551230002")
	if _, err := h.pool.Exec(h.ctx(), `INSERT INTO auto_reply_checks (message_id, contact_id, phone_number_id, verdict, decided_by, text_hash)
		SELECT id, contact_id, phone_number_id, 'automatic', 'agent', 'gizli-iz' FROM messages WHERE wamid = 'wamid.EXP1'`); err != nil {
		t.Fatal(err)
	}
	// The copy of the person's record in a connected system is theirs too.
	if _, err := h.pool.Exec(h.ctx(), `WITH c AS (INSERT INTO extension_connections (extension_key, name, method, status)
			VALUES ('example-crm', 'crm.example.com', 'oauth2', 'active') RETURNING id)
		INSERT INTO extension_contacts (connection_id, contact_id, external_id, card)
		SELECT c.id, k.id, k.n, jsonb_build_object('stage', jsonb_build_object('value', k.v)) FROM c,
			(VALUES ($1::uuid, '1001', 'Teklif verildi'), ($2::uuid, '1002', 'Gizli aşama')) AS k (id, n, v)`, id, other); err != nil {
		t.Fatal(err)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/" + id.String() + "/notes", token: owner, body: map[string]any{"body": "Kapıda ödeme istiyor"}}), 201, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/" + other.String() + "/notes", token: owner, body: map[string]any{"body": "Gizli not"}}), 201, "")

	const path = "/api/v1/privacy/contact-exports"
	body := map[string]any{"contact_id": id}
	h.expect(h.do(call{method: "POST", path: path, token: admin, body: body}), 403, "FORBIDDEN")
	h.expect(h.do(call{method: "GET", path: path, token: admin}), 403, "FORBIDDEN")
	h.dropReauth(owner)
	h.expect(h.do(call{method: "POST", path: path, token: owner, body: body}), 403, "REAUTH_REQUIRED")
	h.expect(h.do(call{method: "POST", path: "/api/v1/auth/reauth", token: owner, body: map[string]any{"password": ownerPassword}}), 200, "")
	h.expect(h.do(call{method: "POST", path: path, token: owner, body: map[string]any{"contact_id": uuid.New()}}), 404, "")
	r := h.do(call{method: "POST", path: path, token: owner, body: body})
	if r.status/100 != 2 {
		t.Fatalf("create: %s", r.raw)
	}
	export := uuid.MustParse(r.data()["id"].(string))
	h.expect(h.do(call{method: "POST", path: path, token: owner, body: body}), 409, "CONTACT_EXPORT_OPEN")
	h.expect(h.do(call{method: "GET", path: path + "/" + export.String() + "/download", token: owner}), 409, "EXPORT_NOT_READY")
	if err := h.svc.privacy.RunContactExport(h.ctx(), export); err != nil {
		t.Fatal(err)
	}
	list := h.do(call{method: "GET", path: path, token: owner}).list()
	if e := list[0].(map[string]any); e["status"] != "ready" || e["expires_at"] == nil {
		t.Fatalf("export: %v", e)
	}
	download := func(token string) (int, []byte) {
		code, raw, _ := h.uploadAt(h.host, token, "GET", path+"/"+export.String()+"/download", "", nil)
		return code, raw
	}
	code, raw := download(owner)
	if code != 200 {
		t.Fatalf("download: %d %s", code, raw)
	}
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		t.Fatal(err)
	}
	files := map[string]string{}
	for _, f := range zr.File {
		rc, err := f.Open()
		if err != nil {
			t.Fatal(err)
		}
		b, _ := io.ReadAll(rc)
		_ = rc.Close()
		files[f.Name] = string(b)
	}
	var data map[string]any
	if err := json.Unmarshal([]byte(files["data.json"]), &data); err != nil {
		t.Fatal(err)
	}
	for name, body := range map[string]string{"data.json": files["data.json"], "report.html": files["report.html"]} {
		if !strings.Contains(body, "Kapıda ödeme istiyor") || !strings.Contains(body, "Siparişim nerede?") || strings.Contains(body, "Gizli not") ||
			!strings.Contains(body, "Teklif verildi") || strings.Contains(body, "Gizli aşama") ||
			strings.Contains(body, "Başka birinin") || strings.Contains(body, "Ayşe Owner") {
			t.Fatalf("%s: %.2000s", name, body)
		}
	}
	if m := data["messages"].([]any)[0].(map[string]any); m["auto_reply"] != true || strings.Contains(files["data.json"], "gizli-iz") {
		t.Fatalf("automatic reply: %v", m)
	}
	if strings.Contains(files["report.html"], "<script>alert") {
		t.Fatal("the report runs what a person wrote")
	}
	if code, _ := download(admin); code != 403 {
		t.Fatalf("download as an admin: %d", code)
	}
	if h.auditCount("contact.data_export") != 1 || h.auditCount("contact.data_export_download") != 1 {
		t.Fatal("not in the audit log")
	}
	// Another company sees nothing of it.
	hb := h.tenant("exportother")
	ownerB := hb.setupOwnerAs("owner@exportother.test")
	hb.expect(hb.do(call{method: "GET", path: path + "/" + export.String() + "/download", token: ownerB}), 404, "")

	// In the trash the contact is hidden: no download, no new export.
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + id.String(), token: owner}), 204, "")
	if code, _ := download(owner); code != 409 {
		t.Fatalf("download of a contact in the trash: %d", code)
	}
	if e := h.do(call{method: "GET", path: path, token: owner}).list()[0].(map[string]any); e["contact"] != nil {
		t.Fatalf("export of a contact in the trash: %v", e)
	}
	h.expect(h.do(call{method: "POST", path: path, token: owner, body: body}), 404, "NOT_FOUND")
	if r := h.do(call{method: "POST", path: "/api/v1/contacts/trash/restore", token: owner, body: map[string]any{"ids": []uuid.UUID{id}}}); r.status != 200 {
		t.Fatalf("restore: %d %s", r.status, r.raw)
	}
	if code, _ := download(owner); code != 200 {
		t.Fatalf("download after restoring: %d", code)
	}

	// The link expires, then the file goes.
	var key string
	if err := h.owner.QueryRow(context.Background(), `UPDATE contact_exports SET expires_at = now() - interval '1 minute' WHERE id = $1 RETURNING file_key`, export).Scan(&key); err != nil {
		t.Fatal(err)
	}
	if code, _ := download(owner); code != 409 {
		t.Fatalf("expired link: %d", code)
	}
	if _, err := h.svc.privacy.Tick(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := h.svc.stores.Private.Stat(h.ctx(), key); err != storage.ErrNotFound { //nolint:errorlint // the store returns it as is
		t.Fatalf("file after the link expired: %v", err)
	}
}

// The console names what is missing, never a value.
func TestPlatformSetup(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	kinds := func() string {
		t.Helper()
		r := h.adminDo(call{method: "GET", path: "/overview/setup"})
		h.expect(r, 200, "")
		var out []string
		for _, it := range r.list() {
			if len(it.(map[string]any)) != 1 {
				t.Fatalf("more than the kind: %s", r.raw)
			}
			out = append(out, it.(map[string]any)["kind"].(string))
		}
		return strings.Join(out, ",")
	}
	exec := func(q string) {
		t.Helper()
		if _, err := h.owner.Exec(ctx, q); err != nil {
			t.Fatal(err)
		}
	}
	exec(`DELETE FROM status_probes WHERE key = 'backup'`)
	if got := kinds(); got != "backup_check,alert_recipients,ai_key,company_details" {
		t.Fatalf("fresh installation: %s", got)
	}
	h.setupSeller()
	exec(`INSERT INTO status_probes (key, level) VALUES ('backup', 'skip')`)
	exec(`INSERT INTO platform_settings (key, value) VALUES ('alerts', '{"recipients":["ops@messora.test"]}')
		ON CONFLICT (key) DO UPDATE SET value = excluded.value`)
	if got := kinds(); got != "backup_check,ai_key" {
		t.Fatalf("half set up: %s", got)
	}
	exec(`UPDATE status_probes SET level = 'fail' WHERE key = 'backup'`)
	if got := kinds(); got != "backup_overdue,ai_key" {
		t.Fatalf("old backup: %s", got)
	}
	exec(`UPDATE status_probes SET level = 'ok' WHERE key = 'backup'`)
	if got := kinds(); got != "ai_key" {
		t.Fatalf("no AI key: %s", got)
	}
}

// The provider's team hears about low credits and failed sends, once.
func TestPartnerWarnings(t *testing.T) {
	h := newHarness(t)
	owner, key := h.partnerSetup()
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/cost", token: key, body: map[string]any{"credits": 2}}), 200, "")
	c := h.partnerCustomer("acc-warn", partnerGrant{40, time.Now().Add(24 * time.Hour)})
	patch := func(body map[string]any) map[string]any {
		t.Helper()
		r := h.do(call{method: "PATCH", path: "/api/v1/partner/settings", token: key, body: body})
		h.expect(r, 200, "")
		return r.data()
	}
	patch(map[string]any{"credit_low_threshold": 37, "failed_alert_threshold": 2})
	// An integration that knows only the credits keeps the other one.
	if d := patch(map[string]any{"credit_low_threshold": 37}); d["failed_alert_threshold"] != float64(2) {
		t.Fatalf("settings: %v", d)
	}
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/partner/settings", token: key, body: map[string]any{"credit_low_threshold": nil, "failed_alert_threshold": -1}}), 422, "VALIDATION_ERROR")

	var ids []string
	for i := range 4 {
		r := h.partnerSend(key, "warn-send-"+string(rune('a'+i))+"-key", invoice(map[string]any{"external_id": "acc-warn"}, "+90555000020"+string(rune('0'+i))))
		h.expect(r, 202, "")
		ids = append(ids, r.data()["id"].(string))
	}
	h.notifyPump()
	low := h.notificationsOf(owner, "partner.credit_low")
	if len(low) != 1 || low[0]["link"] != "/partner/customers/"+c.String() {
		t.Fatalf("low credit: %v", low)
	}
	if n := h.mailsTo("owner@example.com", low[0]["title"].(string)); n != 1 {
		t.Fatalf("low credit e-mails: %d of %q", n, low[0]["title"])
	}
	w := h.do(call{method: "GET", path: "/api/v1/partner/warnings", token: owner}).data()
	if w["low_credit_customers"] != float64(1) || w["failed_messages"] != float64(0) || w["failed_over_threshold"] != false {
		t.Fatalf("warnings: %v", w)
	}

	for i, id := range ids {
		if err := h.deliver(id); err != nil {
			t.Fatal(err)
		}
		h.metaStatus(h.wamidOf(id), "failed", 131049)
		h.notifyPump()
		want := 0
		if i >= 1 {
			want = 1
		}
		if n := len(h.notificationsOf(owner, "partner.sends_failed")); n != want {
			t.Fatalf("after %d failures: %d warnings", i+1, n)
		}
	}
	w = h.do(call{method: "GET", path: "/api/v1/partner/warnings", token: owner}).data()
	if w["failed_messages"] != float64(4) || w["failed_over_threshold"] != true {
		t.Fatalf("warnings: %v", w)
	}
	if d := patch(map[string]any{"credit_low_threshold": nil, "failed_alert_threshold": 0}); d["failed_alert_threshold"] != nil {
		t.Fatalf("switched off: %v", d)
	}
}

// The trial has the limits of the plan chosen on the website, and no plan
// that is not offered can be had this way.
func TestSignupTrialPlan(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	if _, err := h.owner.Exec(ctx, `INSERT INTO plans (key, name_tr, name_en, description_tr, description_en, sort_order, limits, features, custom_pricing, active, public)
		SELECT v.key, v.key, v.key, '', '', 90, p.limits, p.features, false, v.active, v.public
		FROM plans p, (VALUES ('hidden', true, false), ('retired', false, true)) v(key, active, public) WHERE p.key = 'enterprise'`); err != nil {
		t.Fatal(err)
	}
	for i, c := range []struct {
		plan any
		want string
	}{{nil, "growth"}, {"starter", "starter"}, {"pro", "pro"}, {"growth", "growth"}, {"enterprise", "growth"}, {"hidden", "growth"},
		{"retired", "growth"}, {"nothing", "growth"}, {"", "growth"}, {"PRO' OR 1=1", "growth"}} {
		email := "plan" + string(rune('a'+i)) + "@example.com"
		body := map[string]any{"name": "Deniz", "email": email, "password": ownerPassword, "company_name": "Plan Co " + email, "locale": "tr", "accept_terms": true}
		if c.plan != nil {
			body["plan"] = c.plan
		}
		r := h.do(fromNewIP(call{host: platformHost, method: "POST", path: "/api/v1/auth/signup", body: body}))
		h.expect(r, 201, "")
		var plan, status string
		if err := h.owner.QueryRow(ctx, `SELECT plan_key, subscription_status FROM tenants WHERE id = $1`, r.data()["tenant"].(map[string]any)["id"]).Scan(&plan, &status); err != nil {
			t.Fatal(err)
		}
		if plan != c.want || status != "trial" {
			t.Fatalf("plan %v: %s %s, want %s", c.plan, plan, status, c.want)
		}
	}
}
