//go:build integration

package app

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// card is what the member sees of a call that waits for their approval.
func (h *harness) card(token, tool string, args map[string]any) map[string]any {
	h.t.Helper()
	raw, _ := json.Marshal(args)
	h.svc.ai.SetFakeScript(func(context.Context, ai.Request) (ai.Response, error) {
		return ai.Response{StopReason: ai.StopToolUse, ToolCalls: []ai.ToolCall{{ID: "call_1", Name: tool, Arguments: raw}}}, nil
	})
	th := h.do(call{method: "POST", path: "/api/v1/assistant/threads", token: token, body: map[string]any{}})
	h.expect(th, 201, "")
	st, events, rr := h.assistantRun(token, "/assistant/threads/"+th.data()["id"].(string)+"/messages", map[string]any{"text": "Kampanya"})
	if st != 200 {
		h.t.Fatalf("run: %d %s", st, rr.raw)
	}
	return toolPart(h.t, lastDone(h.t, events), tool)
}

// withAssistant connects a number, gives the assistant a model and returns
// the owner's token.
func (h *harness) withAssistant() string {
	h.t.Helper()
	h.useAIEmulator()
	owner, _ := h.connect()
	h.enableAI(owner)
	r := h.adminDo(call{method: "POST", path: "/ai-providers", body: map[string]any{"kind": "fake", "name": "Messora fake", "api_key": aiKey}})
	h.expect(r, 201, "")
	h.expect(h.adminDo(call{method: "PATCH", path: "/ai-settings", body: map[string]any{
		"assistant": map[string]any{"provider_id": r.data()["id"], "model": "fake-small"}}}), 200, "")
	return owner
}

// Cancelling a campaign that waits for its time names the campaign and the
// people it would have been sent to: its recipients are not made yet.
func TestAssistantCardOfAScheduledCampaign(t *testing.T) {
	h := newHarness(t)
	owner := h.withAssistant()
	id := h.newCampaign(owner, map[string]any{"name": "Örnek kampanya", "audience": map[string]any{"tag_id": h.seedTagged(8, "+90574", "card")}})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: owner,
		body: map[string]any{"scheduled_at": time.Now().Add(48 * time.Hour).UTC().Format(time.RFC3339)}}), 200, "")
	if h.count("SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1", id) != 0 {
		t.Fatal("the campaign has recipients before its time")
	}
	part := h.card(owner, "cancel_campaign", map[string]any{"campaignId": id})
	people, _ := part["people"].(map[string]any)
	records, _ := part["records"].([]any)
	if part["state"] != "pending" || people["count"] != float64(8) || len(records) != 1 || records[0].(map[string]any)["name"] != "Örnek kampanya" {
		t.Fatalf("card: %v", part)
	}
	if s := h.status(id); s != "scheduled" {
		t.Fatalf("status %s before the approval", s)
	}
}

// Starting a campaign shows the panel's own estimate of Meta's charge: the
// same figure, "not known" without a price, and nothing the member may not
// see in the panel.
func TestAssistantCardShowsTheEstimatedCost(t *testing.T) {
	h := newHarness(t)
	owner := h.withAssistant()
	audience := map[string]any{"tag_id": h.seedTagged(8, "+90574", "cost")}
	id := h.newCampaign(owner, map[string]any{"audience": audience})
	at := time.Now().Add(48 * time.Hour).UTC().Format(time.RFC3339)
	args := map[string]any{"campaignId": id, "scheduled_at": at}

	cost := h.card(owner, "schedule_campaign", args)["cost"].(map[string]any)
	if cost["amount"] != nil || cost["unpriced"] != float64(8) {
		t.Fatalf("without a price: %v", cost)
	}

	h.expect(h.uploadRates(owner, testRateCard), 200, "")
	panel := func(token string) resp {
		return h.do(call{method: "POST", path: "/api/v1/campaigns/forecast", token: token, body: map[string]any{"audience": audience,
			"template_name": "order_update", "template_language": "en", "scheduled_at": at}})
	}
	r := panel(owner)
	h.expect(r, 200, "")
	want := r.data()["cost"].(map[string]any)
	part := h.card(owner, "schedule_campaign", args)
	cost = part["cost"].(map[string]any)
	if want["priced"] != float64(8) || cost["amount"] != want["amount"] || cost["currency"] != want["currency"] || cost["unpriced"] != float64(0) {
		t.Fatalf("card %v, panel %v", cost, want)
	}
	if part["state"] != "pending" || part["people"].(map[string]any)["count"] != float64(8) {
		t.Fatalf("card: %v", part)
	}

	// May start campaigns, but not see the estimate.
	manager, _ := h.invite(owner, "manager@example.com", "manager")
	h.ownerExec(`DELETE FROM role_permissions rp USING roles r WHERE r.id = rp.role_id AND r.key = 'manager' AND rp.permission_key = 'campaigns.create'`)
	h.expect(panel(manager), 403, "FORBIDDEN")
	part = h.card(manager, "schedule_campaign", args)
	if cost := part["cost"].(map[string]any); part["state"] != "pending" || cost["amount"] != nil || cost["currency"] != "" {
		t.Fatalf("the card shows what the panel does not: %v", part)
	}
}
