//go:build integration

package app

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
)

// Self-service account deletion (docs/ACCOUNT_DELETION.md): the rules of
// the person's workspaces, the confirmation, the end of every session, the
// cancellation by signing in, and the erasure after the grace period.

// signInWithCode signs the owner in with the password and a TOTP code.
func (h *harness) signInWithCode(email, secret string) string {
	h.t.Helper()
	r := h.do(fromNewIP(call{method: "POST", path: "/api/v1/auth/login", body: map[string]any{"email": email, "password": ownerPassword}}))
	h.expect(r, 200, "")
	mfa, _ := r.data()["mfa_token"].(string)
	if mfa == "" {
		return r.data()["session"].(map[string]any)["session_token"].(string)
	}
	r = h.do(call{method: "POST", path: "/api/v1/auth/login/mfa", body: map[string]any{"mfa_token": mfa, "code": h.totpCode(secret)}})
	h.expect(r, 200, "")
	return r.data()["session_token"].(string)
}

func TestAccountDeletionFlow(t *testing.T) {
	h := newHarness(t)
	jobs := h.runPrivacy()
	ctx := context.Background()
	admin := h.platformAdmin("deletion-admin@messora.test")
	owner := h.ownerSession("Owner@Example.com", "Ayşe Owner")
	// A second workspace the owner is alone in.
	beta := h.tenant("beta")
	beta.ownerSession("owner@example.com", "Ayşe Owner")
	secret := h.enrolTOTP(owner)
	_, agentID := h.invite(owner, "agent@example.com", "agent")
	var ownerID uuid.UUID
	if err := h.owner.QueryRow(ctx, `SELECT id FROM users WHERE email = 'owner@example.com'`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}

	// The rules: A needs a hand-over or a deletion, beta (no other
	// member) a deletion.
	r := h.do(call{method: "GET", path: "/api/v1/me/account-deletion", token: owner})
	h.expect(r, 200, "")
	ov := r.data()
	if ov["allowed"] != true || ov["requires_code"] != true || ov["grace_days"] != float64(30) || ov["deletion"] != nil {
		t.Fatalf("overview: %s", r.raw)
	}
	ws := map[string]map[string]any{}
	for _, w := range ov["workspaces"].([]any) {
		w := w.(map[string]any)
		ws[w["tenant"].(map[string]any)["id"].(string)] = w
	}
	a, b := ws[h.tenantID.String()], ws[beta.tenantID.String()]
	if a["sole_owner"] != true || len(a["actions"].([]any)) != 2 || a["actions"].([]any)[0] != "transfer" || len(a["candidates"].([]any)) != 1 {
		t.Fatalf("workspace A: %v", a)
	}
	if b["sole_owner"] != true || len(b["actions"].([]any)) != 1 || b["actions"].([]any)[0] != "delete" {
		t.Fatalf("workspace beta: %v", b)
	}

	choices := []map[string]any{
		{"tenant_id": h.tenantID, "action": "transfer", "new_owner_id": agentID},
		{"tenant_id": beta.tenantID, "action": "delete"},
	}
	post := func(body map[string]any) resp {
		return h.do(call{method: "POST", path: "/api/v1/me/account-deletion", token: owner, body: body})
	}
	// Refusals: no confirmation, a wrong password, no code, a missing
	// decision, a hand-over to a stranger.
	h.expect(post(map[string]any{"password": ownerPassword, "code": h.totpCode(secret), "confirm": false, "workspaces": choices}), 422, "VALIDATION_ERROR")
	h.expect(post(map[string]any{"password": "wrong-password", "code": h.totpCode(secret), "confirm": true, "workspaces": choices}), 401, "INVALID_CREDENTIALS")
	h.expect(post(map[string]any{"password": ownerPassword, "confirm": true, "workspaces": choices}), 422, "VALIDATION_ERROR")
	h.expect(post(map[string]any{"password": ownerPassword, "code": h.totpCode(secret), "confirm": true, "workspaces": choices[1:]}), 422, "VALIDATION_ERROR")
	h.expect(post(map[string]any{"password": ownerPassword, "code": h.totpCode(secret), "confirm": true, "workspaces": []map[string]any{
		{"tenant_id": h.tenantID, "action": "transfer", "new_owner_id": uuid.New()}, choices[1]}}), 422, "VALIDATION_ERROR")
	if h.countRows(`SELECT count(*) FROM account_deletions`) != 0 {
		t.Fatal("a refused request was recorded")
	}

	// Scheduled: the agent owns A now, beta's deletion waits with the
	// account, every session ended.
	r = post(map[string]any{"password": ownerPassword, "code": h.totpCode(secret), "confirm": true, "reason": "Moving on", "workspaces": choices})
	h.expect(r, 202, "")
	if r.data()["status"] != "scheduled" || r.data()["client"] != "web" {
		t.Fatalf("scheduled: %s", r.raw)
	}
	due, _ := time.Parse(time.RFC3339Nano, r.data()["scheduled_for"].(string))
	if d := time.Until(due); d < 29*24*time.Hour || d > 31*24*time.Hour {
		t.Fatalf("scheduled for %v", due)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/me", token: owner}), 401, "")
	if h.countRows(`SELECT count(*) FROM tenant_memberships m JOIN roles r ON r.id = m.role_id
		WHERE m.tenant_id = $1 AND m.user_id = $2 AND r.key = 'owner'`, h.tenantID, uuid.MustParse(agentID)) != 1 {
		t.Fatal("ownership not handed over")
	}
	if h.countRows(`SELECT count(*) FROM data_requests WHERE tenant_id = $1 AND kind = 'delete' AND status = 'cooling_off'
		AND auto_approved AND account_deletion_id IS NOT NULL`, beta.tenantID) != 1 {
		t.Fatal("workspace deletion not requested")
	}
	if h.mailsTo("owner@example.com", "silinecek")+h.mailsTo("owner@example.com", "will be deleted") != 1 {
		t.Fatalf("scheduled e-mail: %s", h.mailBodies())
	}
	if h.auditCount("account_deletion.requested") != 1 || h.auditCount("user.owner_transferred") != 1 ||
		h.countRows(`SELECT count(*) FROM platform_audit_logs WHERE action = 'account_deletion.requested' AND entity_id = $1`, ownerID) != 1 {
		t.Fatal("audit entries missing")
	}
	// The platform panel sees it.
	r = h.admin(admin, "GET", "/account-deletions?status=scheduled", nil)
	h.expect(r, 200, "")
	if len(r.list()) != 1 || r.list()[0].(map[string]any)["email"] != "owner@example.com" || r.list()[0].(map[string]any)["reason"] != "Moving on" {
		t.Fatalf("platform list: %s", r.raw)
	}
	r = h.admin(admin, "GET", "/users/"+ownerID.String(), nil)
	h.expect(r, 200, "")
	if d, _ := r.data()["account_deletion"].(map[string]any); d == nil || d["status"] != "scheduled" {
		t.Fatalf("platform user: %s", r.raw)
	}

	// Signing in again cancels it, and beta's deletion with it.
	owner = h.signInWithCode("owner@example.com", secret)
	r = h.do(call{method: "GET", path: "/api/v1/me/account-deletion", token: owner})
	h.expect(r, 200, "")
	d, _ := r.data()["deletion"].(map[string]any)
	if d == nil || d["status"] != "cancelled" || d["cancelled_by"] != "signed_in" {
		t.Fatalf("after sign-in: %s", r.raw)
	}
	if h.countRows(`SELECT count(*) FROM data_requests WHERE tenant_id = $1 AND status = 'cancelled'`, beta.tenantID) != 1 {
		t.Fatal("workspace deletion not cancelled")
	}
	if h.mailsTo("owner@example.com", "iptal edildi")+h.mailsTo("owner@example.com", "was cancelled") != 1 {
		t.Fatalf("cancelled e-mail: %s", h.mailBodies())
	}

	// Again: A has another owner now (left), beta is deleted.
	r = post(map[string]any{"password": ownerPassword, "code": h.totpCode(secret), "confirm": true,
		"workspaces": []map[string]any{{"tenant_id": beta.tenantID, "action": "delete"}}})
	h.expect(r, 202, "")
	acts := map[string]string{}
	for _, w := range r.data()["workspaces"].([]any) {
		w := w.(map[string]any)
		acts[w["tenant_id"].(string)] = w["action"].(string)
	}
	if acts[h.tenantID.String()] != "leave" || acts[beta.tenantID.String()] != "delete" {
		t.Fatalf("second request: %s", r.raw)
	}

	// Not due yet: nothing happens.
	if res, err := h.svc.privacy.Tick(ctx); err != nil || res.Accounts.Erased != 0 {
		t.Fatalf("early tick: %+v %v", res, err)
	}
	// After the grace period: the account is erased, beta's job starts.
	h.svc.privacy.SetClock(func() time.Time { return time.Now().Add(31 * 24 * time.Hour) })
	defer h.svc.privacy.SetClock(time.Now)
	res, err := h.svc.privacy.Tick(ctx)
	if err != nil || res.Accounts.Erased != 1 {
		t.Fatalf("tick: %+v %v", res, err)
	}
	started := jobs.take()
	if len(started) != 1 {
		t.Fatalf("workspace jobs: %v", started)
	}
	if err := h.svc.privacy.Run(ctx, started[0]); err != nil {
		t.Fatal(err)
	}
	for q, want := range map[string]int{
		`SELECT count(*) FROM users WHERE id = $1`:                                                                                 0,
		`SELECT count(*) FROM tenant_memberships WHERE user_id = $1`:                                                               0,
		`SELECT count(*) FROM user_sessions WHERE user_id = $1`:                                                                    0,
		`SELECT count(*) FROM platform_audit_logs WHERE action LIKE 'account\_deletion.%' AND actor_id IS NULL AND entity_id = $1`: 4,
		`SELECT count(*) FROM account_deletions WHERE user_id = $1 AND status = 'completed' AND email IS NULL AND name = ''
			AND reason = '' AND requested_ip IS NULL`: 1,
	} {
		if n := h.countRows(q, ownerID); n != want {
			t.Errorf("%s: %d, want %d", q, n, want)
		}
	}
	if h.countRows(`SELECT count(*) FROM users WHERE id = $1`, uuid.MustParse(agentID)) != 1 ||
		h.countRows(`SELECT count(*) FROM tenants WHERE id = $1 AND status = 'active'`, h.tenantID) != 1 {
		t.Fatal("workspace A or its new owner was touched")
	}
	if h.countRows(`SELECT count(*) FROM tenants WHERE id = $1 AND status = 'deleted'`, beta.tenantID) != 1 {
		t.Fatal("workspace beta not deleted")
	}
	if h.mailsTo("owner@example.com", "Hesabınız silindi")+h.mailsTo("owner@example.com", "Your account was deleted") != 1 {
		t.Fatalf("completed e-mail: %s", h.mailBodies())
	}
	// The address can sign up again; signing in with it fails.
	h.expect(h.login(h.host, "owner@example.com"), 401, "")
	// A second tick finds nothing.
	if res, err := h.svc.privacy.Tick(ctx); err != nil || res.Accounts.Erased != 0 {
		t.Fatalf("second tick: %+v %v", res, err)
	}
}

func TestAccountDeletionRefusals(t *testing.T) {
	h := newHarness(t)
	owner := h.ownerSession("solo@example.com", "Solo Owner")
	agent, _ := h.invite(owner, "member@example.com", "agent")

	// A member who owns nothing leaves without a decision; no code without
	// two-factor authentication.
	r := h.do(call{method: "GET", path: "/api/v1/me/account-deletion", token: agent})
	h.expect(r, 200, "")
	w := r.data()["workspaces"].([]any)[0].(map[string]any)
	if r.data()["requires_code"] != false || w["sole_owner"] != false || w["actions"].([]any)[0] != "leave" {
		t.Fatalf("member overview: %s", r.raw)
	}
	// A decision for a workspace that needs none is refused.
	h.expect(h.do(call{method: "POST", path: "/api/v1/me/account-deletion", token: agent, body: map[string]any{
		"password": "Correct-horse-staple-9", "confirm": true, // gitleaks:allow (test fixture)
		"workspaces": []map[string]any{{"tenant_id": h.tenantID, "action": "delete"}}}}), 422, "VALIDATION_ERROR")
	r = h.do(call{method: "POST", path: "/api/v1/me/account-deletion", token: agent, body: map[string]any{
		"password": "Correct-horse-staple-9", "confirm": true}}) // gitleaks:allow (test fixture)
	h.expect(r, 202, "")
	// One open deletion per account (a new session cancels the first, so
	// the second request is made on the same, already ended, session: 401).
	h.expect(h.do(call{method: "POST", path: "/api/v1/me/account-deletion", token: agent, body: map[string]any{
		"password": "Correct-horse-staple-9", "confirm": true}}), 401, "") // gitleaks:allow (test fixture)

	// An API key cannot delete an account.
	r = h.do(call{method: "POST", path: "/api/v1/auth/reauth", token: owner, body: map[string]any{"password": ownerPassword}})
	h.expect(r, 200, "")
	r = h.do(call{method: "POST", path: "/api/v1/api-keys", token: owner, body: map[string]any{"name": "ci", "scopes": []string{"contacts.read"}}})
	h.expect(r, 201, "")
	key := r.data()["secret"].(string)
	h.expect(h.do(call{method: "GET", path: "/api/v1/me/account-deletion", token: key}), 403, "FORBIDDEN")
}
