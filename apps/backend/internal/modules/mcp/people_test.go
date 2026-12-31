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
