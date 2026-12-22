//go:build integration

package app

import (
	"encoding/json"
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

	t.Run("a data request holds no secret", func(t *testing.T) {
		var id, ownerID string
		if err := h.owner.QueryRow(h.ctx(), `SELECT id::text FROM users WHERE email = 'owner@example.com'`).Scan(&ownerID); err != nil {
			t.Fatal(err)
		}
		// Requested by the owner; the "requested" event names a member
		// without a name by the e-mail, as privacy.event does.
		if err := h.pool.QueryRow(h.ctx(), `INSERT INTO data_requests (tenant_id, kind, status, requested_by, requester_email, requester_name,
			declarations, declaration_version, declared_ip, declared_user_agent, due_at, decided_at, file_key, file_size, password_enc, expires_at)
			VALUES ($1, 'export', 'ready', $2, 'owner@example.com', 'Ayşe Owner', '[]', 'v1',
			'203.0.113.7', 'Mozilla/5.0 secret-agent', now() + interval '30 days', now(), 'exports/secret-file-key.zip', 1024, '\x0102',
			now() + interval '7 days') RETURNING id`,
			h.tenantID, ownerID).Scan(&id); err != nil {
			t.Fatal(err)
		}
		if _, err := h.pool.Exec(h.ctx(), `INSERT INTO data_request_events (tenant_id, request_id, event, actor_kind, actor_name, created_at)
			VALUES ($1, $2, 'requested', 'customer', 'unnamed.member@example.com', now() - interval '1 minute'),
			       ($1, $2, 'approved', 'admin', 'Zeynep Platform', now())`, h.tenantID, id); err != nil {
			t.Fatal(err)
		}
		got := data(t, "get_data_request", map[string]any{"dataRequestId": id}).(map[string]any)
		raw, _ := json.Marshal(got)
		// No member's e-mail: neither the requester's nor an actor's.
		for _, secret := range []string{"secret-file-key", "203.0.113.7", "secret-agent", "http", "Zeynep", "@example.com"} {
			if strings.Contains(string(raw), secret) {
				t.Errorf("the answer holds %q: %s", secret, raw)
			}
		}
		if got["declared_ip"] != nil || got["password_available"] != true {
			t.Fatalf("get_data_request: %s", raw)
		}
		if _, ok := got["password"]; ok {
			t.Fatalf("a password: %s", raw)
		}
		if by := got["requested_by"].(map[string]any); by["name"] != "Ayşe Owner" || by["email"] != "" {
			t.Fatalf("requested_by: %v", by)
		}
		events := got["events"].([]any)
		if len(events) != 2 || events[0].(map[string]any)["actor_name"] != nil || events[1].(map[string]any)["actor_name"] != "Messora" {
			t.Fatalf("event actors: %v", events)
		}
		// The list reads the same way.
		list, _ := json.Marshal(data(t, "list_data_requests", nil))
		if strings.Contains(string(list), "@example.com") || strings.Contains(string(list), "Zeynep") {
			t.Errorf("list_data_requests: %s", list)
		}
		// The panel keeps the name.
		r := h.do(call{method: "GET", path: "/api/v1/privacy/data-requests/" + id, token: owner})
		h.expect(r, 200, "")
		if raw := string(r.raw); !strings.Contains(raw, "Zeynep Platform") || !strings.Contains(raw, "owner@example.com") ||
			!strings.Contains(raw, "unnamed.member@example.com") {
			t.Fatalf("panel: %s", r.raw)
		}
	})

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
