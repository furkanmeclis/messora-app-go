package webhooks

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func TestDepartmentFieldOnlyWhenActive(t *testing.T) {
	d := ConversationData{ConversationID: uuid.New(), Status: "open"}
	raw, _ := json.Marshal(d)
	if strings.Contains(string(raw), `"department"`) || strings.Contains(string(raw), `"routing_reason"`) {
		t.Fatalf("inactive payload has department fields: %s", raw)
	}
	d.Department, d.RoutingReason = &DepartmentRef{ID: uuid.New(), Code: "support", Name: "Destek"}, "number"
	raw, _ = json.Marshal(d)
	if !strings.Contains(string(raw), `"department":{"id"`) || !strings.Contains(string(raw), `"routing_reason":"number"`) {
		t.Fatalf("active payload: %s", raw)
	}
	m := MessageData{MessageID: uuid.New()}
	raw, _ = json.Marshal(m)
	if strings.Contains(string(raw), `"department"`) {
		t.Fatalf("message payload: %s", raw)
	}
}

func TestEventTypesMarkUnavailable(t *testing.T) {
	h := NewHandler(nil, nil)
	h.SetExtensionActive(func(_ context.Context, key string) (bool, error) { return key != ExtDepartments, nil })
	w := httptest.NewRecorder()
	h.ListWebhookEventTypes(w, httptest.NewRequest(http.MethodGet, "/api/v1/webhook-events", nil))
	var body struct {
		Data []struct {
			Type      string  `json:"type"`
			Available bool    `json:"available"`
			Extension *string `json:"extension"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	seen := 0
	for _, e := range body.Data {
		switch e.Type {
		case TypeConversationRouted, TypeConversationTransferred, TypeDepartmentCreated:
			seen++
			if e.Available || e.Extension == nil || *e.Extension != ExtDepartments {
				t.Errorf("%s: %+v", e.Type, e)
			}
		case TypeMessageReceived:
			if !e.Available || e.Extension != nil {
				t.Errorf("%s: %+v", e.Type, e)
			}
		}
	}
	if seen != 3 {
		t.Fatalf("listed %d department events", seen)
	}
}
