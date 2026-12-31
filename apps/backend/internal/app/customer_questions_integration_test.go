//go:build integration

package app

import (
	"encoding/json"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
)

func periodQuery(from, to time.Time, more string) string {
	return "?from=" + url.QueryEscape(from.UTC().Format(time.RFC3339)) + "&to=" + url.QueryEscape(to.UTC().Format(time.RFC3339)) + more
}

// checkPeriodBreakdown counts a completed campaign, alone and with another one, as one
// period, per tag and custom field. contact is one of its people.
func (h *harness) checkPeriodBreakdown(token, campaign, contact string) {
	t := h.t
	t.Helper()
	now := time.Now()
	get := func(from, to time.Time, more string) resp {
		return h.do(call{method: "GET", path: "/api/v1/campaigns/breakdown" + periodQuery(from, to, more), token: token})
	}
	figures := func(r resp, label string) map[string]any {
		t.Helper()
		h.expect(r, 200, "")
		for _, b := range r.data()["buckets"].([]any) {
			if b := b.(map[string]any); b["label"] == label {
				return b["figures"].(map[string]any)
			}
		}
		t.Fatalf("no bucket %q in %s", label, r.raw)
		return nil
	}
	h.exec(`UPDATE campaign_recipients SET msg_status = 'failed', error_code = '131026' WHERE id = (
		SELECT id FROM campaign_recipients WHERE campaign_id = $1 AND delivered_at IS NULL LIMIT 1)`, campaign)
	one := h.do(call{method: "GET", path: "/api/v1/campaigns/" + campaign + "/breakdown?dimension=tag", token: token})
	h.expect(one, 200, "")

	// One campaign: the same as its own breakdown, and each message once in
	// the total although three people are in two tags.
	r := get(now.Add(-time.Hour), now.Add(time.Hour), "&dimension=tag")
	vip := figures(r, "vip")
	for _, b := range one.list() {
		b := b.(map[string]any)
		f := figures(r, b["label"].(string))
		for _, k := range []string{"recipients", "sent", "delivered", "read", "replied", "positive", "negative", "opted_out"} {
			if f[k] != b[k] {
				t.Errorf("%v %s: %v in the period, %v in the campaign", b["label"], k, f[k], b[k])
			}
		}
	}
	total := r.data()["total"].(map[string]any)
	if r.data()["campaigns"] != float64(1) || r.data()["bucket_count"] != float64(2) || total["recipients"] != float64(8) || total["delivered"] != float64(4) {
		t.Fatalf("period: %s", r.raw)
	}
	if total["failed"] != float64(1) || total["failed_rate"] != float64(1)/8 {
		t.Fatalf("failed: %s", r.raw)
	}
	if vip["delivery_rate"] != float64(1) || total["delivery_rate"] != 4/total["sent"].(float64) {
		t.Fatalf("rates: %s", r.raw)
	}

	// A custom field: the people without a value are named too.
	h.exec(`UPDATE contacts SET attributes = attributes || '{"sektor": "tekstil"}' WHERE id = $1`, contact)
	r = get(now.Add(-time.Hour), now.Add(time.Hour), "&dimension=attribute&attr_key=sektor")
	if figures(r, "tekstil")["recipients"] != float64(1) || figures(r, "")["recipients"] != float64(7) {
		t.Fatalf("attribute: %s", r.raw)
	}
	h.expect(get(now.Add(-time.Hour), now.Add(time.Hour), "&dimension=attribute"), 422, "VALIDATION_ERROR")
	h.expect(get(now, now.Add(-time.Hour), "&dimension=tag"), 422, "VALIDATION_ERROR")

	// Another campaign in the period adds up, one outside does not.
	other := h.newCampaign(token, map[string]any{"audience": map[string]any{"contact_ids": []string{contact}}})
	h.exec(`UPDATE campaigns SET started_at = now() WHERE id = $1`, other)
	h.exec(`INSERT INTO campaign_recipients (campaign_id, contact_id, phone_e164, state) SELECT $1, id, phone_e164, 'skipped' FROM contacts WHERE id = $2`, other, contact)
	r = get(now.Add(-time.Hour), now.Add(time.Hour), "&dimension=attribute&attr_key=sektor")
	if f := figures(r, "tekstil"); r.data()["campaigns"] != float64(2) || f["recipients"] != float64(2) || f["delivered"] != float64(1) || f["delivery_rate"] != float64(1) {
		t.Fatalf("two campaigns: %s", r.raw)
	}
	h.exec(`UPDATE campaigns SET started_at = NULL WHERE id = $1`, other)
	h.exec(`UPDATE campaigns SET started_at = started_at - interval '3 days' WHERE id = $1`, campaign)
	defer h.exec(`UPDATE campaigns SET started_at = started_at + interval '3 days' WHERE id = $1`, campaign)
	r = get(now.Add(-time.Hour), now.Add(time.Hour), "&dimension=tag")
	h.expect(r, 200, "")
	if r.data()["campaigns"] != float64(0) || len(r.data()["buckets"].([]any)) != 0 || r.data()["total"].(map[string]any)["delivery_rate"] != nil {
		t.Fatalf("empty period: %s", r.raw)
	}
}

// What customers asked for is counted exactly, only from the conversations
// the member may read.
func TestCustomerRequests(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	seller, sellerID := h.invite(owner, "satis@example.com", "agent")
	sales := h.createDepartment(owner, "Satış", "sales")
	support := h.createDepartment(owner, "Destek", "support")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": sellerID, "role": "member"}}}}), 200, "")
	now := time.Now()
	h.inbound("905321110011", "wamid.req1", "Kargo durumu nedir", now.Add(-time.Minute))
	h.inbound("905321110022", "wamid.req2", "Merhaba", now)
	x, y := h.conversationOf("905321110011"), h.conversationOf("905321110022")
	h.placeIn(x, support)
	h.placeIn(y, sales)
	h.enterDepartmentsMode(owner)
	tap := func(from, id, text string, at time.Time) {
		t.Helper()
		if code := h.webhook(inboundButton(from, id, text, text, at)); code != 200 {
			t.Fatalf("webhook: %d", code)
		}
	}
	tap("905321110011", "wamid.tap1", "Kargom nerede?", now)
	tap("905321110011", "wamid.tap2", "Kargom nerede?", now)
	tap("905321110022", "wamid.tap3", "Kargom nerede?", now)
	tap("905321110022", "wamid.tap4", "Fiyat listesi", now)
	hand := func(conv, need, reason string) {
		h.exec(`INSERT INTO conversation_handoffs (conversation_id, from_type, to_type, reason, detected_need, actor_type) VALUES ($1, 'ai', 'pool', $3, $2, 'ai')`, conv, need, reason)
	}
	hand(x, "İade etmek istiyor", "customer_request")
	hand(y, "Toptan fiyat", "customer_request")
	hand(y, "", "low_confidence")
	h.exec(`INSERT INTO conversation_handoffs (conversation_id, from_type, to_type, reason, detected_need, actor_type) VALUES ($1, 'human', 'ai', 'manual', 'geri verildi', 'user')`, y)

	get := func(token string, from, to time.Time, more string) resp {
		return h.do(call{method: "GET", path: "/api/v1/conversations/requests" + periodQuery(from, to, more), token: token})
	}
	from, to := now.Add(-time.Hour), now.Add(time.Hour)
	r := get(owner, from, to, "")
	h.expect(r, 200, "")
	d := r.data()
	top := d["choices"].([]any)[0].(map[string]any)
	if d["customers"] != float64(2) || d["choice_count"] != float64(2) || top["text"] != "Kargom nerede?" || top["taps"] != float64(3) || top["customers"] != float64(2) {
		t.Fatalf("choices: %s", r.raw)
	}
	reason := d["reasons"].([]any)[0].(map[string]any)
	if len(d["reasons"].([]any)) != 2 || reason["reason"] != "customer_request" || reason["count"] != float64(2) || d["need_count"] != float64(2) || len(d["needs"].([]any)) != 2 {
		t.Fatalf("needs: %s", r.raw)
	}
	// Page by page, the counts stay whole.
	r = get(owner, from, to, "&limit=1")
	next, _ := r.body["meta"].(map[string]any)["next_cursor"].(string)
	if next == "" || r.data()["need_count"] != float64(2) || r.data()["needs"].([]any)[0].(map[string]any)["need"] != "Toptan fiyat" {
		t.Fatalf("first page: %s", r.raw)
	}
	r = get(owner, from, to, "&limit=1&cursor="+next)
	if n := r.data()["needs"].([]any); len(n) != 1 || n[0].(map[string]any)["need"] != "İade etmek istiyor" || r.body["meta"].(map[string]any)["next_cursor"] != nil {
		t.Fatalf("second page: %s", r.raw)
	}

	// The member of Sales: nothing of the Support conversation.
	r = get(seller, from, to, "")
	h.expect(r, 200, "")
	d = r.data()
	if d["customers"] != float64(1) || d["need_count"] != float64(1) || strings.Contains(string(r.raw), "İade") || strings.Contains(string(r.raw), x) {
		t.Fatalf("sales: %s", r.raw)
	}
	for _, c := range d["choices"].([]any) {
		if c.(map[string]any)["taps"] != float64(1) {
			t.Fatalf("sales counts the other department's taps: %s", r.raw)
		}
	}

	h.expect(get(owner, now.Add(-100*24*time.Hour), now, ""), 422, "VALIDATION_ERROR")
	r = get(owner, now.Add(-3*time.Hour), now.Add(-2*time.Hour), "")
	h.expect(r, 200, "")
	if r.data()["customers"] != float64(0) || len(r.data()["choices"].([]any)) != 0 {
		t.Fatalf("empty period: %s", r.raw)
	}

	h.checkDepartmentTools(seller, x)
}

// checkDepartmentTools calls every tool added since level 2 that names a
// conversation with one of another department: each says it is not there,
// and no list or report shows it.
func (h *harness) checkDepartmentTools(token, foreign string) {
	t := h.t
	t.Helper()
	const redirect = "https://claude.ai/api/mcp/auth_callback"
	s := h.mcpSession(h.mcpConnect(token, h.mcpClient("Claude", redirect), redirect, "")["access_token"].(string))
	offered := map[string]bool{}
	for _, n := range toolNames(t, s) {
		offered[n] = true
	}
	spec, err := api.GetSpec()
	if err != nil {
		t.Fatal(err)
	}
	cat, err := mcp.NewCatalogue(spec)
	if err != nil {
		t.Fatal(err)
	}
	// What a call needs besides the conversation to be valid.
	body := map[string]map[string]any{
		"set_no_reply_needed":     {"no_reply_needed": true},
		"set_automatic_replies":   {"paused": true},
		"hand_off_conversation":   {"to": "human"},
		"run_contact_card_action": {"action": "ornek", "params": map[string]any{}},
	}
	named, lists := 0, 0
	for _, tool := range cat.Tools() {
		if tool.Level < 2 || !offered[tool.Name] {
			continue
		}
		params := tool.PathParams()
		if len(params) == 0 {
			if !tool.ReadOnly() {
				continue
			}
			out, _ := callTool(t, s, tool.Name, map[string]any{"from": time.Now().Add(-time.Hour).UTC().Format(time.RFC3339), "to": time.Now().Add(time.Hour).UTC().Format(time.RFC3339)})
			raw, _ := json.Marshal(out)
			lists++
			if strings.Contains(string(raw), foreign) || strings.Contains(string(raw), "Customer 11") {
				t.Errorf("%s shows another department's conversation: %s", tool.Name, raw)
			}
			continue
		}
		if params[0] != "conversationId" {
			continue
		}
		args := map[string]any{}
		for _, p := range params {
			args[p] = "00000000-0000-4000-8000-000000000001"
		}
		args["conversationId"] = foreign
		for k, v := range body[tool.Name] {
			args[k] = v
		}
		named++
		out, isErr := callTool(t, s, tool.Name, args)
		e, _ := out["error"].(map[string]any)
		if !isErr || e["code"] != "NOT_FOUND" {
			t.Errorf("%s answers for another department's conversation: %v", tool.Name, out)
		}
	}
	if named < 8 || lists < 5 {
		t.Errorf("only %d tools named the conversation and %d listed", named, lists)
	}
}
