//go:build integration

package app

import (
	"slices"
	"strings"
	"testing"

	"github.com/google/uuid"
	sdk "github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// The referral status, the company's data requests and, for a provider
// only, the usage report, read the way a connected app reads them. A
// workspace that is not a provider neither sees nor calls the usage
// report, and no tool starts, cancels or opens a data request.
func TestMCPPartnerReferralAndPrivacyReads(t *testing.T) {
	h := newHarness(t)
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	const redirect = "https://claude.ai/api/mcp/auth_callback"
	s := h.mcpSession(h.mcpConnect(owner, h.mcpClient("Claude", redirect), redirect, "")["access_token"].(string))
	data := func(t *testing.T, name string, args map[string]any) any {
		t.Helper()
		out, isErr := callTool(t, s, name, args)
		if isErr {
			t.Fatalf("%s: %v", name, out)
		}
		return out["data"]
	}

	names := toolNames(t, s)
	for _, n := range []string{"get_referrals", "list_data_requests", "get_data_request"} {
		if !slices.Contains(names, n) {
			t.Errorf("%s is not listed: %v", n, names)
		}
	}
	for _, n := range names {
		if strings.Contains(n, "data_request") && n != "list_data_requests" && n != "get_data_request" {
			t.Errorf("%s acts on a data request", n)
		}
	}
	if ref := data(t, "get_referrals", nil).(map[string]any); ref["code"] == "" || ref["link"] == "" {
		t.Fatalf("get_referrals: %v", ref)
	}
	if l := data(t, "list_data_requests", nil).([]any); len(l) != 0 {
		t.Fatalf("list_data_requests: %v", l)
	}

	t.Run("not a provider", func(t *testing.T) {
		if slices.Contains(names, "get_partner_usage") {
			t.Fatal("get_partner_usage is listed to a workspace that is not a provider")
		}
		res, err := s.CallTool(h.ctx(), &sdk.CallToolParams{Name: "get_partner_usage"})
		if err == nil && !res.IsError {
			t.Fatal("get_partner_usage answered a workspace that is not a provider")
		}
	})

	t.Run("a provider", func(t *testing.T) {
		h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: partnerPlan()})
		t.Cleanup(func() { h.planFor(nil) })
		if !slices.Contains(toolNames(t, s), "get_partner_usage") {
			t.Fatal("get_partner_usage is not listed to a provider")
		}
		usage := data(t, "get_partner_usage", nil).(map[string]any)
		if _, ok := usage["customers"].([]any); !ok {
			t.Fatalf("get_partner_usage: %v", usage)
		}
	})
}
