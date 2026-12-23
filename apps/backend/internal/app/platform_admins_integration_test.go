//go:build integration

package app

import (
	"context"
	"errors"
	"sync"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// stepUp is a fresh TOTP code for a sensitive platform action, with the
// re-authentication rate limits dropped (a test confirms more actions in a
// minute than a person would).
func (h *harness) stepUp(secret string) string {
	h.t.Helper()
	ctx := context.Background()
	keys, err := h.rdb.Keys(ctx, "*rl:reauth:*").Result()
	if err != nil {
		h.t.Fatal(err)
	}
	if len(keys) > 0 {
		if err := h.rdb.Del(ctx, keys...).Err(); err != nil {
			h.t.Fatal(err)
		}
	}
	return h.totpCode(secret)
}

func (h *harness) userID(email string) uuid.UUID {
	h.t.Helper()
	var id uuid.UUID
	if err := h.owner.QueryRow(context.Background(), `SELECT id FROM users WHERE email = $1`, email).Scan(&id); err != nil {
		h.t.Fatal(err)
	}
	return id
}

// platformAuditCount counts the platform audit entries of action about user.
func (h *harness) platformAuditCount(action string, user uuid.UUID) int {
	h.t.Helper()
	var n int
	if err := h.owner.QueryRow(context.Background(),
		`SELECT count(*) FROM platform_audit_logs WHERE action = $1 AND entity_id = $2`, action, user).Scan(&n); err != nil {
		h.t.Fatal(err)
	}
	return n
}

// platformAuditReason is the reason recorded with action about user.
func (h *harness) platformAuditReason(action string, user uuid.UUID) string {
	h.t.Helper()
	var reason string
	if err := h.owner.QueryRow(context.Background(),
		`SELECT COALESCE(changes->>'reason', '') FROM platform_audit_logs WHERE action = $1 AND entity_id = $2`, action, user).Scan(&reason); err != nil {
		h.t.Fatal(err)
	}
	return reason
}

func TestPlatformAdminManagement(t *testing.T) {
	h := newHarness(t)
	root, rootSecret := h.platformAdminTOTP("root@messora.test")
	rootID := h.userID("root@messora.test")
	_, ownerSecret := h.setupOwner() // an ordinary account, two-factor set up
	ownerID := h.userID("owner@example.com")

	t.Run("the list starts with the signed-in admin", func(t *testing.T) {
		r := h.admin(root, "GET", "/admins", nil)
		h.expect(r, 200, "")
		if len(r.list()) != 1 {
			t.Fatalf("admins: %s", r.raw)
		}
		a := r.list()[0].(map[string]any)
		if a["email"] != "root@messora.test" || a["is_self"] != true || a["mfa_enabled"] != true || a["admin_since"] == nil || a["status"] != "active" {
			t.Fatalf("root: %s", r.raw)
		}
	})

	t.Run("granting needs a current code and an existing, active account", func(t *testing.T) {
		h.expect(h.admin(root, "POST", "/admins", map[string]any{"email": "owner@example.com", "reason": "joins the team", "code": "000000"}), 401, "MFA_INVALID")
		h.expect(h.admin(root, "POST", "/admins", map[string]any{"email": "nobody@example.com", "reason": "joins the team", "code": h.stepUp(rootSecret)}), 409, "PLATFORM_ADMIN_NO_ACCOUNT")
		h.expect(h.admin(root, "POST", "/admins", map[string]any{"email": "root@messora.test", "reason": "joins the team", "code": h.stepUp(rootSecret)}), 409, "PLATFORM_ADMIN_EXISTS")
		if _, err := h.owner.Exec(context.Background(), `UPDATE users SET status = 'disabled' WHERE id = $1`, ownerID); err != nil {
			t.Fatal(err)
		}
		h.expect(h.admin(root, "POST", "/admins", map[string]any{"email": "owner@example.com", "reason": "joins the team", "code": h.stepUp(rootSecret)}), 409, "PLATFORM_ADMIN_ACCOUNT_DISABLED")
		if _, err := h.owner.Exec(context.Background(), `UPDATE users SET status = 'active' WHERE id = $1`, ownerID); err != nil {
			t.Fatal(err)
		}
		if n := h.platformAuditCount("platform.admin_grant", ownerID); n != 0 {
			t.Fatalf("refused grants were recorded: %d", n)
		}
	})

	t.Run("a missing reason is refused before the code is spent", func(t *testing.T) {
		code := h.stepUp(rootSecret)
		h.expect(h.admin(root, "POST", "/admins", map[string]any{"email": "owner@example.com", "code": code}), 422, "VALIDATION_ERROR")
		h.expect(h.admin(root, "POST", "/admins", map[string]any{"email": "owner@example.com", "reason": "   ", "code": code}), 422, "VALIDATION_ERROR")
		h.expect(h.admin(root, "POST", "/admins/"+ownerID.String()+"/revoke", map[string]any{"code": code}), 422, "VALIDATION_ERROR")
		// The same code still works (for an account that has the role).
		h.expect(h.admin(root, "POST", "/admins", map[string]any{"email": "root@messora.test", "reason": "still valid", "code": code}), 409, "PLATFORM_ADMIN_EXISTS")
	})

	t.Run("grant", func(t *testing.T) {
		r := h.admin(root, "POST", "/admins", map[string]any{"email": "Owner@Example.com", "reason": "joins the team", "code": h.stepUp(rootSecret)})
		h.expect(r, 201, "")
		if d := r.data(); d["id"] != ownerID.String() || d["is_self"] != false || d["mfa_enabled"] != true || d["admin_since"] == nil {
			t.Fatalf("granted: %s", r.raw)
		}
		h.expect(h.admin(root, "POST", "/admins", map[string]any{"email": "owner@example.com", "reason": "joins the team", "code": h.stepUp(rootSecret)}), 409, "PLATFORM_ADMIN_EXISTS")
		if n := h.platformAuditCount("platform.admin_grant", ownerID); n != 1 {
			t.Fatalf("grant entries: %d", n)
		}
		if got := h.platformAuditReason("platform.admin_grant", ownerID); got != "joins the team" {
			t.Fatalf("grant reason: %q", got)
		}
		if r := h.admin(root, "GET", "/admins", nil); len(r.list()) != 2 {
			t.Fatalf("admins: %s", r.raw)
		}
	})

	t.Run("nobody removes their own role", func(t *testing.T) {
		h.expect(h.admin(root, "POST", "/admins/"+rootID.String()+"/revoke", map[string]any{"reason": "left the team", "code": h.stepUp(rootSecret)}), 403, "SELF_MODIFICATION")
		// The service refuses it as well, whatever the caller checked.
		err := h.svc.platform.RevokeAdmin(context.Background(), &principal.Principal{Kind: principal.KindUser, Platform: true, ID: rootID}, rootID, api.RevokePlatformAdminRequest{Reason: "left the team", Code: h.stepUp(rootSecret)})
		var ae *apperr.Error
		if !errors.As(err, &ae) || ae.Code != "SELF_MODIFICATION" {
			t.Fatalf("self revocation: %v", err)
		}
	})

	t.Run("revoke ends the admin panel sessions and is recorded", func(t *testing.T) {
		second, _ := h.platformAdminTOTP("second@messora.test")
		secondID := h.userID("second@messora.test")
		h.expect(h.admin(second, "GET", "/me", nil), 200, "")

		h.expect(h.admin(root, "POST", "/admins/"+secondID.String()+"/revoke", map[string]any{"reason": "left the team", "code": "000000"}), 401, "MFA_INVALID")
		h.expect(h.admin(second, "GET", "/me", nil), 200, "")

		h.expect(h.admin(root, "POST", "/admins/"+secondID.String()+"/revoke", map[string]any{"reason": "left the team", "code": h.stepUp(rootSecret)}), 204, "")
		h.expect(h.admin(second, "GET", "/me", nil), 401, "SESSION_INVALID")
		var admin bool
		var since *string
		if err := h.owner.QueryRow(context.Background(), `SELECT is_platform_admin, platform_admin_since::text FROM users WHERE id = $1`, secondID).Scan(&admin, &since); err != nil {
			t.Fatal(err)
		}
		if admin || since != nil {
			t.Fatalf("still an admin: %v %v", admin, since)
		}
		var open int
		if err := h.owner.QueryRow(context.Background(), `SELECT count(*) FROM platform_sessions WHERE user_id = $1 AND revoked_at IS NULL`, secondID).Scan(&open); err != nil || open != 0 {
			t.Fatalf("open platform sessions: %d %v", open, err)
		}
		if n := h.platformAuditCount("platform.admin_revoke", secondID); n != 1 {
			t.Fatalf("revoke entries: %d", n)
		}
		if got := h.platformAuditReason("platform.admin_revoke", secondID); got != "left the team" {
			t.Fatalf("revoke reason: %q", got)
		}
		h.expect(h.admin(root, "POST", "/admins/"+secondID.String()+"/revoke", map[string]any{"reason": "left the team", "code": h.stepUp(rootSecret)}), 404, "NOT_FOUND")
		h.expect(h.admin(root, "POST", "/admins/"+uuid.NewString()+"/revoke", map[string]any{"reason": "left the team", "code": h.stepUp(rootSecret)}), 404, "NOT_FOUND")
	})

	t.Run("the last active admin stays", func(t *testing.T) {
		// Root is disabled: the owner is the only active admin left. The
		// transaction refuses, though the actor is not the target.
		if _, err := h.owner.Exec(context.Background(), `UPDATE users SET status = 'disabled' WHERE id = $1`, rootID); err != nil {
			t.Fatal(err)
		}
		err := h.svc.platform.RevokeAdmin(context.Background(), &principal.Principal{Kind: principal.KindUser, Platform: true, ID: rootID}, ownerID, api.RevokePlatformAdminRequest{Reason: "left the team", Code: h.stepUp(rootSecret)})
		var ae *apperr.Error
		if !errors.As(err, &ae) || ae.Code != "LAST_PLATFORM_ADMIN" {
			t.Fatalf("last admin: %v", err)
		}
		if _, err := h.owner.Exec(context.Background(), `UPDATE users SET status = 'active' WHERE id = $1`, rootID); err != nil {
			t.Fatal(err)
		}
		if n := h.platformAuditCount("platform.admin_revoke", ownerID); n != 0 {
			t.Fatalf("refused revocation was recorded: %d", n)
		}
	})

	t.Run("two admins removing each other at once: one stays", func(t *testing.T) {
		codes := []string{h.stepUp(rootSecret), h.totpCode(ownerSecret)}
		pairs := [][2]uuid.UUID{{rootID, ownerID}, {ownerID, rootID}}
		errs := make([]error, 2)
		var wg sync.WaitGroup
		for i, p := range pairs {
			wg.Go(func() {
				errs[i] = h.svc.platform.RevokeAdmin(context.Background(), &principal.Principal{Kind: principal.KindUser, Platform: true, ID: p[0]}, p[1], api.RevokePlatformAdminRequest{Reason: "left the team", Code: codes[i]})
			})
		}
		wg.Wait()
		ok, refused := 0, 0
		for _, err := range errs {
			var ae *apperr.Error
			switch {
			case err == nil:
				ok++
			case errors.As(err, &ae) && ae.Code == "LAST_PLATFORM_ADMIN":
				refused++
			default:
				t.Fatalf("revocation: %v", err)
			}
		}
		var n int
		if err := h.owner.QueryRow(context.Background(), `SELECT count(*) FROM users WHERE is_platform_admin AND status = 'active'`).Scan(&n); err != nil {
			t.Fatal(err)
		}
		if ok != 1 || refused != 1 || n != 1 {
			t.Fatalf("ok %d refused %d active admins %d", ok, refused, n)
		}
	})
}
