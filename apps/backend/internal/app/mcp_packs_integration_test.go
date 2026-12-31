//go:build integration

package app

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
)

// The pack tools for groups, segments, template drafts, quick replies,
// quiet hours and Meta's prices, called the way a connected app calls them.
func TestMCPPackTools(t *testing.T) {
	h := newHarness(t)
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	const redirect = "https://claude.ai/api/mcp/auth_callback"
	client := h.mcpClient("Claude", redirect)
	s := h.mcpSession(h.mcpConnect(owner, client, redirect, "")["access_token"].(string))
	ok := func(t *testing.T, name string, args map[string]any) map[string]any {
		t.Helper()
		out, isErr := callTool(t, s, name, args)
		if isErr {
			t.Fatalf("%s: %v", name, out)
		}
		return out
	}
	obj := func(t *testing.T, name string, args map[string]any) map[string]any {
		t.Helper()
		return ok(t, name, args)["data"].(map[string]any)
	}
	contact := h.created(owner, "/api/v1/contacts", map[string]any{"phone": "+905321110001", "name": "Deniz Kaya"})

	t.Run("groups and segments", func(t *testing.T) {
		group := obj(t, "create_group", map[string]any{"name": "Bülten"})
		id := group["id"].(string)
		if g := obj(t, "update_group", map[string]any{"groupId": id, "description": "Siteden gelenler"}); g["name"] != "Bülten" || g["description"] != "Siteden gelenler" {
			t.Fatalf("update_group: %v", g)
		}
		ok(t, "group_contacts", map[string]any{"action": "add_to_group", "ids": []string{contact}, "group_id": id})
		if in := obj(t, "get_group_insights", map[string]any{"groupId": id}); in["summary"].(map[string]any)["contacts"] != float64(1) {
			t.Fatalf("get_group_insights: %v", in)
		}
		def := map[string]any{"op": "and", "rules": []any{map[string]any{"field": "group", "operator": "in_group", "value": id}}}
		if p := obj(t, "preview_segment", map[string]any{"definition": def}); p["count"] != float64(1) {
			t.Fatalf("preview_segment: %v", p)
		}
		if n := h.count("SELECT count(*) FROM segments"); n != 0 {
			t.Fatalf("the preview saved %d segments", n)
		}
		seg := obj(t, "create_segment", map[string]any{"name": "Bültenciler", "definition": def})
		if g := obj(t, "get_segment", map[string]any{"segmentId": seg["id"]}); g["name"] != "Bültenciler" {
			t.Fatalf("get_segment: %v", g)
		}
		if l, isList := ok(t, "list_contact_identity_conflicts", nil)["data"].([]any); !isList || len(l) != 0 {
			t.Fatalf("conflicts: %v", l)
		}
	})

	t.Run("a template draft changes in Messora only", func(t *testing.T) {
		body := func(text string) []any { return []any{map[string]any{"type": "BODY", "text": text}} }
		d := obj(t, "create_template_draft", map[string]any{"name": "kargo", "language": "tr", "category": "UTILITY", "components": body("Kargonuz yolda.")})
		up := obj(t, "update_template_draft", map[string]any{"draftId": d["id"], "components": body("Kargonuz bugün geliyor.")})
		if up["name"] != "kargo" || up["language"] != "tr" || up["category"] != "UTILITY" {
			t.Fatalf("fields left out changed: %v", up)
		}
		got := obj(t, "get_template_draft", map[string]any{"draftId": d["id"]})
		if got["components"].([]any)[0].(map[string]any)["text"] != "Kargonuz bugün geliyor." {
			t.Fatalf("get_template_draft: %v", got)
		}
		if n := h.count("SELECT count(*) FROM message_templates"); n != 0 {
			t.Fatalf("%d templates were submitted", n)
		}
	})

	t.Run("quick replies", func(t *testing.T) {
		q := obj(t, "create_quick_reply", map[string]any{"shortcut": "iban", "body": "IBAN bilgimiz"})
		if u := obj(t, "update_quick_reply", map[string]any{"quickReplyId": q["id"], "body": "Yeni IBAN"}); u["shortcut"] != "iban" || u["body"] != "Yeni IBAN" {
			t.Fatalf("update_quick_reply: %v", u)
		}
		if l := ok(t, "list_quick_replies", nil)["data"].([]any); len(l) != 1 {
			t.Fatalf("list_quick_replies: %v", l)
		}
	})

	t.Run("quiet hours and prices are read", func(t *testing.T) {
		if q := obj(t, "get_quiet_hours", nil); q["enabled"] != false {
			t.Fatalf("get_quiet_hours: %v", q)
		}
		if _, isList := ok(t, "list_meta_rates", map[string]any{"country": "TR"})["data"].([]any); !isList {
			t.Fatal("list_meta_rates is no list")
		}
	})

	t.Run("an agent neither sees nor calls what the role lacks", func(t *testing.T) {
		as := h.mcpSession(h.mcpConnect(agent, client, redirect, "")["access_token"].(string))
		names := toolNames(t, as)
		if !slices.Contains(names, "list_quick_replies") {
			t.Errorf("an agent reads the quick replies: %v", names)
		}
		for _, n := range []string{"create_quick_reply", "update_quick_reply", "create_segment", "update_template_draft"} {
			if slices.Contains(names, n) {
				t.Errorf("an agent is offered %s", n)
			}
		}
	})
}

// An audience's insights name campaigns and contacts: without both packs a
// connected app neither sees nor calls them, and the consent screen counts
// them only together with these packs.
func TestMCPAudienceInsightsNeedTheirPacks(t *testing.T) {
	h := newHarness(t)
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	const redirect = "https://claude.ai/api/mcp/auth_callback"
	h.created(owner, "/api/v1/contacts", map[string]any{"phone": "+905321110001", "name": "Deniz Kaya"})
	group := h.created(owner, "/api/v1/groups", map[string]any{"name": "Bülten"})
	insights := []string{"get_tag_insights", "get_segment_insights", "get_group_insights"}
	for scope, want := range map[string]bool{"insights": false, "contacts insights": false, "campaigns insights": false, "contacts campaigns insights": true} {
		client := h.mcpClient("Claude", redirect)
		s := h.mcpSession(h.mcpConnect(owner, client, redirect, scope)["access_token"].(string))
		names := toolNames(t, s)
		for _, n := range insights {
			if slices.Contains(names, n) != want {
				t.Errorf("%s: %s listed: %v", scope, n, !want)
			}
		}
		res, err := s.CallTool(h.ctx(), &sdk.CallToolParams{Name: "get_group_insights", Arguments: map[string]any{"groupId": group}})
		if answered := err == nil && !res.IsError; answered != want {
			t.Errorf("%s: called: %v", scope, answered)
		}
		r := h.do(call{method: "POST", path: "/api/v1/oauth/consent/preview", token: owner, body: map[string]any{
			"client_id": client, "redirect_uri": redirect, "response_type": "code", "scope": scope,
			"code_challenge": strings.Repeat("a", 43), "code_challenge_method": "S256"}})
		h.expect(r, 200, "")
		for _, c := range r.data()["categories"].([]any) {
			c := c.(map[string]any)
			if c["key"] != "insights" {
				continue
			}
			got := 0
			for _, n := range names {
				if slices.Contains([]string{"search", "get_overview", "list_notifications", "get_quiet_hours", "get_auto_reply_settings", "list_meta_rates",
					"get_referrals", "list_data_requests", "get_data_request", "get_partner_usage", "get_dashboard"}, n) || slices.Contains(insights, n) {
					got++
				}
			}
			if c["tools"] != float64(got) || (c["together"] != nil) != want || c["read_only"] != true {
				t.Errorf("%s: the consent screen says %v, the app gets %d", scope, c, got)
			}
		}
	}
}

// Meta's card is longer than an answer may be (24,000 characters for the
// in-panel assistant): the tool narrows it to a country and a currency.
func TestMCPMetaRatesOfALargeCard(t *testing.T) {
	const answerLimit = 24_000
	h := newHarness(t)
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	var csv strings.Builder
	csv.WriteString("market,countries,category,price,currency,effective_from,tier_lower,tier_upper,source\n")
	row := func(market, countries, category, price, currency, from string) {
		fmt.Fprintf(&csv, "%s,%s,%s,%s,%s,%s,,,test fixture\n", market, countries, category, price, currency, from)
	}
	for i := range 30 {
		for _, cur := range []string{"USD", "EUR", "TRY"} {
			for _, cat := range []string{"marketing", "utility", "authentication"} {
				row(fmt.Sprintf("Market %02d", i), fmt.Sprintf("%c%c", 'A'+i/26, 'A'+i%26), cat, "0.02", cur, "2020-01-01")
			}
		}
	}
	for _, cur := range []string{"USD", "EUR", "TRY"} {
		row("Turkey", "TR", "marketing", "0.0100", cur, "2020-01-01")
		row("Turkey", "TR", "marketing", "0.0150", cur, "2020-06-01")
		row("Turkey", "TR", "marketing", "0.0200", cur, "2999-01-01")
		row("Turkey", "TR", "utility", "0.0040", cur, "2020-01-01")
		row("Other", "", "marketing", "0.0900", cur, "2020-01-01")
		row("Other", "", "authentication", "0.0500", cur, "2020-01-01")
	}
	h.expect(h.uploadRates(owner, csv.String()), 200, "")

	const path = "/api/v1/settings/meta-rates"
	full := h.do(call{method: "GET", path: path, token: owner})
	h.expect(full, 200, "")
	if len(full.list()) != 30*9+18 || len(full.raw) < answerLimit {
		t.Fatalf("without parameters the whole card is answered: %d rates, %d bytes", len(full.list()), len(full.raw))
	}
	prices := func(list []any) string {
		var out []string
		for _, x := range list {
			m := x.(map[string]any)
			out = append(out, fmt.Sprint(m["market"], " ", m["category"], " ", m["currency"], " ", m["price"]))
		}
		return strings.Join(out, "; ")
	}
	for _, c := range []struct{ query, want string }{
		{"?country=TR&currency=USD&current=true", "Other authentication USD 0.05; Turkey marketing USD 0.015; Turkey utility USD 0.004"},
		{"?country=tr&currency=try&category=marketing", "Turkey marketing TRY 0.02; Turkey marketing TRY 0.015; Turkey marketing TRY 0.01"},
		{"?country=ZZ&currency=EUR&current=true", "Other authentication EUR 0.05; Other marketing EUR 0.09"},
		{"?market=turkey&currency=EUR&category=utility", "Turkey utility EUR 0.004"},
	} {
		r := h.do(call{method: "GET", path: path + c.query, token: owner})
		h.expect(r, 200, "")
		if got := prices(r.list()); got != c.want {
			t.Errorf("%s: %s", c.query, got)
		}
	}
	h.expect(h.do(call{method: "GET", path: path + "?country=Turkey", token: owner}), 422, "VALIDATION_ERROR")

	const redirect = "https://claude.ai/api/mcp/auth_callback"
	s := h.mcpSession(h.mcpConnect(owner, h.mcpClient("Claude", redirect), redirect, "insights")["access_token"].(string))
	out, isErr := callTool(t, s, "list_meta_rates", map[string]any{"country": "TR"})
	raw, _ := json.Marshal(out)
	if isErr || len(raw) >= answerLimit || strings.Count(string(raw), `"market":"Turkey"`) != 6 || strings.Contains(string(raw), `"effective_from":"2999-01-01"`) {
		t.Errorf("list_meta_rates for Turkey, %d bytes: %s", len(raw), raw)
	}
}

// list_notifications answers a connected app only about the packs it was
// granted: the words of a notification quote messages and contacts.
func TestMCPNotificationsFollowThePacks(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, agentID := h.invite(owner, "ali@example.com", "agent")
	h.inbound("905551120001", "wamid.n1", "Merhaba", time.Now())
	conv := h.conversationOf("905551120001")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: owner,
		body: map[string]any{"assignee_id": agentID}}), 200, "")
	h.inbound("905551120001", "wamid.n2", "Gizli siparişim nerede?", time.Now())
	h.notifyPump()
	if _, err := h.owner.Exec(h.ctx(), `INSERT INTO notifications (tenant_id, user_id, kind, category, title, body)
		VALUES ('00000000-0000-0000-0000-000000000001', $1, 'security.new_login', 'security', 'New sign-in', '203.0.113.9')`, uuid.MustParse(agentID)); err != nil {
		t.Fatal(err)
	}
	// The member sees everything in the panel.
	if items, unread := h.notifications(agent, ""); len(items) != 3 || unread != 3 {
		t.Fatalf("the member's own list: %d, unread %v", len(items), unread)
	}

	const redirect = "https://claude.ai/api/mcp/auth_callback"
	list := func(scope string) (map[string]any, string) {
		client := h.mcpClient("Claude", redirect)
		out, isErr := callTool(t, h.mcpSession(h.mcpConnect(agent, client, redirect, scope)["access_token"].(string)), "list_notifications", nil)
		if isErr {
			t.Fatalf("list_notifications: %v", out)
		}
		d := out["data"].(map[string]any)
		var text strings.Builder
		for _, it := range d["items"].([]any) {
			m := it.(map[string]any)
			text.WriteString(m["kind"].(string) + " " + m["body"].(string) + "\n")
		}
		return d, text.String()
	}
	if d, text := list("insights"); text != "" || d["unread_count"] != float64(0) {
		t.Errorf("insights alone reads: %s (unread %v)", text, d["unread_count"])
	}
	if d, text := list("insights inbox"); !strings.Contains(text, "Gizli siparişim") || strings.Contains(text, "security.") || d["unread_count"] != float64(2) {
		t.Errorf("with the inbox: %s (unread %v)", text, d["unread_count"])
	}
}
