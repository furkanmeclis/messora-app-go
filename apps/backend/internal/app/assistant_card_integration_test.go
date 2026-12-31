//go:build integration

package app

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// Cancelling a campaign that waits for its time names the campaign and the
// people it would have been sent to: its recipients are not made yet.
func TestAssistantCardOfAScheduledCampaign(t *testing.T) {
	h := newHarness(t)
	h.useAIEmulator()
	owner, _ := h.connect()
	h.enableAI(owner)
	r := h.adminDo(call{method: "POST", path: "/ai-providers", body: map[string]any{"kind": "fake", "name": "Messora fake", "api_key": aiKey}})
	h.expect(r, 201, "")
	h.expect(h.adminDo(call{method: "PATCH", path: "/ai-settings", body: map[string]any{
		"assistant": map[string]any{"provider_id": r.data()["id"], "model": "fake-small"}}}), 200, "")
	id := h.newCampaign(owner, map[string]any{"name": "Örnek kampanya", "audience": map[string]any{"tag_id": h.seedTagged(8, "+90574", "card")}})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: owner,
		body: map[string]any{"scheduled_at": time.Now().Add(48 * time.Hour).UTC().Format(time.RFC3339)}}), 200, "")
	if h.count("SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1", id) != 0 {
		t.Fatal("the campaign has recipients before its time")
	}
	h.svc.ai.SetFakeScript(func(context.Context, ai.Request) (ai.Response, error) {
		args, _ := json.Marshal(map[string]any{"campaignId": id})
		return ai.Response{StopReason: ai.StopToolUse, ToolCalls: []ai.ToolCall{{ID: "call_1", Name: "cancel_campaign", Arguments: args}}}, nil
	})
	th := h.do(call{method: "POST", path: "/api/v1/assistant/threads", token: owner, body: map[string]any{}})
	h.expect(th, 201, "")
	st, events, rr := h.assistantRun(owner, "/assistant/threads/"+th.data()["id"].(string)+"/messages", map[string]any{"text": "Kampanyayı iptal et"})
	if st != 200 {
		t.Fatalf("run: %d %s", st, rr.raw)
	}
	part := toolPart(t, lastDone(t, events), "cancel_campaign")
	people, _ := part["people"].(map[string]any)
	records, _ := part["records"].([]any)
	if part["state"] != "pending" || people["count"] != float64(8) || len(records) != 1 || records[0].(map[string]any)["name"] != "Örnek kampanya" {
		t.Fatalf("card: %v", part)
	}
	if s := h.status(id); s != "scheduled" {
		t.Fatalf("status %s before the approval", s)
	}
}
