package mcp

import (
	"io"
	"net/http"
	"strings"
	"testing"
)

// The approval card's number of people, read as the member before the call
// runs, and "not known" when it cannot be read.
func TestPeopleACallReaches(t *testing.T) {
	c := catalogue(t)
	var wrote []string
	broken := false
	svc := &Service{}
	svc.SetAPI(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		answer := func(s string) { _, _ = w.Write([]byte(`{"data":` + s + `}`)) }
		switch p := strings.TrimPrefix(r.URL.Path, "/api/v1"); {
		case broken:
			w.WriteHeader(http.StatusForbidden)
			_, _ = w.Write([]byte(`{"error":{"code":"FORBIDDEN","message":"no"}}`))
		case p == "/campaigns/c1" && r.Method == http.MethodGet:
			answer(`{"id":"c1","name":"Örnek","template_name":"ornek","template_language":"tr","audience":{"group_id":"g1"},"progress":{"total":500,"done":120}}`)
		case p == "/campaigns/c2" && r.Method == http.MethodGet:
			answer(`{"id":"c2","status":"scheduled","template_name":"ornek","template_language":"tr","audience":{"group_id":"g1"},"progress":{"total":0,"done":0}}`)
		case p == "/campaigns/preflight":
			body, _ := io.ReadAll(r.Body)
			if !strings.Contains(string(body), `"group_id":"g1"`) || strings.Contains(string(body), "progress") {
				t.Errorf("preflight asks with %s", body)
			}
			answer(`{"total":500,"eligible":480}`)
		case p == "/campaigns/forecast": // stores nothing either
			answer(`{"eligible":480}`)
		case p == "/campaigns/c1/resume-preview":
			answer(`{"remaining":380,"eligible":370}`)
		case p == "/conversations/assignees":
			answer(`[{"id":"u1","open":12},{"id":"u2","open":3}]`)
		default:
			wrote = append(wrote, r.Method+" "+p)
		}
	}))
	for _, x := range []struct {
		tool string
		args map[string]any
		want int64
	}{
		{"schedule_campaign", map[string]any{"campaignId": "c1"}, 480},
		{"resume_campaign", map[string]any{"campaignId": "c1"}, 370},
		{"cancel_campaign", map[string]any{"campaignId": "c1"}, 380},
		// Not started yet: it has no recipients, but it has an audience.
		{"cancel_campaign", map[string]any{"campaignId": "c2"}, 480},
		{"tag_contacts", map[string]any{"action": "add_tag", "ids": []any{"a", "b", "a"}}, 2},
		{"group_contacts", map[string]any{"ids": []any{"a"}}, 1},
		{"restore_contacts", map[string]any{"ids": []any{"a", "b"}}, 2},
		{"record_contact_consent", map[string]any{"contactId": "a", "kind": "opt_out"}, 1},
		{"hand_over_conversations", map[string]any{"from_user_id": "u1", "to": "pool"}, 12},
	} {
		tool, ok := c.Tool(x.tool)
		if !ok {
			t.Fatalf("no tool %s", x.tool)
		}
		got := svc.Prepare(t.Context(), tool, x.args).People
		if got == nil || got.Count == nil || *got.Count != x.want {
			t.Errorf("%s: %+v, want %d", x.tool, got, x.want)
		}
	}
	broken = true
	for _, name := range []string{"schedule_campaign", "resume_campaign", "cancel_campaign", "hand_over_conversations"} {
		tool, _ := c.Tool(name)
		if got := svc.Prepare(t.Context(), tool, map[string]any{"campaignId": "c1", "from_user_id": "u1"}).People; got == nil || got.Count != nil {
			t.Errorf("%s: an unreadable number is %+v", name, got)
		}
	}
	other, _ := c.Tool("update_tag")
	if got := svc.Prepare(t.Context(), other, map[string]any{}).People; got != nil {
		t.Errorf("update_tag counts people: %+v", got)
	}
	if len(wrote) != 0 {
		t.Errorf("counting changed something: %v", wrote)
	}
}

// The estimate is asked for as the panel asks: the campaign's own settings
// and the time it is sent. What is not known is nil, never 0.
func TestCostOfStartingACampaign(t *testing.T) {
	c := catalogue(t)
	cost, asked := "", ""
	svc := &Service{}
	svc.SetAPI(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch p := strings.TrimPrefix(r.URL.Path, "/api/v1"); {
		case p == "/campaigns/c1":
			_, _ = w.Write([]byte(`{"data":{"id":"c1","name":"Örnek","template_name":"ornek","template_language":"tr","audience":{"group_id":"g1"},"priority":"high","max_mps":null,"scheduled_at":"2020-01-01T00:00:00Z"}}`))
		case p == "/campaigns/forecast" && cost != "":
			body, _ := io.ReadAll(r.Body)
			asked = string(body)
			_, _ = w.Write([]byte(`{"data":{"cost":` + cost + `}}`))
		default:
			w.WriteHeader(http.StatusForbidden)
			_, _ = w.Write([]byte(`{"error":{"code":"FORBIDDEN","message":"no"}}`))
		}
	}))
	tool, _ := c.Tool("schedule_campaign")
	for _, x := range []struct {
		cost, amount string
		unpriced     int64
	}{
		{"", "", 0},
		{`{"currency":"USD","amount":"44.690000","priced":4100,"free":0,"not_in_rate_card":0}`, "44.690000", 0},
		{`{"currency":"USD","amount":"44.690000","priced":4100,"free":0,"not_in_rate_card":65}`, "44.690000", 65},
		{`{"currency":"USD","amount":"0","priced":0,"free":0,"not_in_rate_card":65}`, "", 65},
		{`{"currency":"","amount":"0","priced":0,"free":0,"not_in_rate_card":0}`, "", 0},
		{`{"currency":"USD","amount":"0","priced":0,"free":12,"not_in_rate_card":0}`, "0", 0},
	} {
		cost = x.cost
		got := svc.Prepare(t.Context(), tool, map[string]any{"campaignId": "c1", "scheduled_at": "2027-01-02T10:00:00Z"}).Cost
		if got == nil || (got.Amount == nil) != (x.amount == "") || got.Amount != nil && *got.Amount != x.amount || got.Unpriced != x.unpriced {
			t.Errorf("%s: %+v", x.cost, got)
		}
	}
	if !strings.Contains(asked, `"priority":"high"`) || !strings.Contains(asked, "2027-01-02") || strings.Contains(asked, "max_mps") || strings.Contains(asked, "name\":\"Ö") {
		t.Errorf("asked with %s", asked)
	}
	other, _ := c.Tool("pause_campaign")
	if got := svc.Prepare(t.Context(), other, map[string]any{"campaignId": "c1"}).Cost; got != nil {
		t.Errorf("pause_campaign has a cost: %+v", got)
	}
}
