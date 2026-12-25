//go:build integration

package app

import (
	"context"
	"fmt"
	"net/url"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// A slow first read of the plan catalogue (held here by a lock past the
// 2 s a re-read may take) delays the owner's invitation; it neither fails
// it, nor gives it the link of another plan (the shared app host instead
// of the workspace's own), nor turns into INVITATION_INVALID.
func TestOwnerInvitationWhilePlanReadIsSlow(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	// The link as the plan gives it (another harness: plans are cached).
	want, err := newHarness(t).svc.identity.InviteOwner(ctx, tenant.DefaultID, "first@example.com")
	if err != nil {
		t.Fatal(err)
	}
	tx, err := h.owner.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(ctx, "LOCK TABLE plans IN ACCESS EXCLUSIVE MODE"); err != nil {
		t.Fatal(err)
	}
	released := make(chan struct{})
	go func() {
		defer close(released)
		time.Sleep(2500 * time.Millisecond)
		_ = tx.Rollback(ctx)
	}()
	inv, err := h.svc.identity.InviteOwner(ctx, h.tenantID, "owner@example.com")
	if err != nil {
		t.Fatal(err)
	}
	if origin(inv.AcceptUrl) != origin(want.AcceptUrl) {
		t.Fatalf("link while the plan is slow: %s, want the plan's %s", inv.AcceptUrl, want.AcceptUrl)
	}
	_, tok := h.mailTo("owner@example.com")
	r := h.do(call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": tok, "name": "Ayşe Owner", "password": ownerPassword}})
	h.expect(r, 201, "")
	<-released
	h.expect(h.do(call{method: "GET", path: "/api/v1/me", token: r.data()["session_token"].(string)}), 200, "")
}

// origin is a link's scheme, host and workspace parameter.
func origin(link string) string {
	u, err := url.Parse(link)
	if err != nil {
		return link
	}
	return u.Scheme + "://" + u.Host + "?workspace=" + u.Query().Get("workspace")
}

// unavailablePlans is a plan provider whose database cannot be read.
type unavailablePlans struct{}

func (unavailablePlans) Limits(context.Context, uuid.UUID) (entitlements.Plan, error) {
	return entitlements.Plan{}, fmt.Errorf("plans: %w: %w", entitlements.ErrPlanUnavailable, context.DeadlineExceeded)
}

// When the plan cannot be read at all, accepting an invitation answers a
// 503 to retry, and the invitation stays valid for that retry.
func TestInvitationAcceptWhilePlanUnavailable(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	r := h.do(call{method: "POST", path: "/api/v1/invitations", token: owner, body: map[string]any{"email": "agent@example.com", "role": "agent"}})
	h.expect(r, 201, "")
	_, tok := h.mailTo("agent@example.com")
	accept := call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": tok, "name": "Ali Agent", "password": "Correct-horse-staple-9"}} // gitleaks:allow (test fixture)

	h.svc.identity.SetPlans(unavailablePlans{})
	h.expect(h.do(accept), 503, "PLAN_UNAVAILABLE")

	h.svc.identity.SetPlans(entitlements.Static(entitlements.Default()))
	h.expect(h.do(accept), 201, "")
}
