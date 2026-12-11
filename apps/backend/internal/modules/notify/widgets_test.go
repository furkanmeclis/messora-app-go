package notify

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

func TestIsWidgetChange(t *testing.T) {
	tid := uuid.New()
	conv, _ := json.Marshal(realtime.ConversationEvent{Envelope: realtime.NewEnvelope(realtime.TypeConversationUpdated)})
	msg, _ := json.Marshal(realtime.Envelope{Type: realtime.TypeMessageCreated})
	inbox := realtime.TopicPrefix + realtime.InboxChannel
	cases := []struct {
		name string
		e    outbox.Event
		want bool
	}{
		{"conversation on the inbox channel", outbox.Event{Topic: inbox, TenantID: tid, Payload: conv}, true},
		{"other channel (no double count)", outbox.Event{Topic: realtime.TopicPrefix + realtime.UnassignedChannel, TenantID: tid, Payload: conv}, false},
		{"other event", outbox.Event{Topic: inbox, TenantID: tid, Payload: msg}, false},
		{"no tenant", outbox.Event{Topic: inbox, Payload: conv}, false},
		{"bad payload", outbox.Event{Topic: inbox, TenantID: tid, Payload: []byte("{")}, false},
	}
	for _, c := range cases {
		if got := IsWidgetChange(c.e); got != c.want {
			t.Errorf("%s: got %v", c.name, got)
		}
	}
}

func TestWidgetRefreshTaskIDGathersAMinute(t *testing.T) {
	tid := uuid.New()
	at := time.Date(2026, 12, 11, 15, 0, 0, 0, time.UTC)
	if WidgetRefreshTaskID(tid, at) != WidgetRefreshTaskID(tid, at.Add(59*time.Second)) {
		t.Fatal("changes within a minute should share a task")
	}
	if WidgetRefreshTaskID(tid, at) == WidgetRefreshTaskID(tid, at.Add(time.Minute)) {
		t.Fatal("the next minute should get its own task")
	}
	if WidgetRefreshTaskID(tid, at) == WidgetRefreshTaskID(uuid.New(), at) {
		t.Fatal("workspaces should not share a task")
	}
}

func TestWidgetRefreshMessageIsSilent(t *testing.T) {
	tid := uuid.New()
	raw, _ := json.Marshal(widgetRefreshMessage("ExponentPushToken[x]", tid))
	var m map[string]any
	_ = json.Unmarshal(raw, &m)
	for _, k := range []string{"title", "body", "sound", "badge"} {
		if _, ok := m[k]; ok {
			t.Errorf("silent push carries %q: %s", k, raw)
		}
	}
	if m["_contentAvailable"] != true || m["priority"] != "normal" {
		t.Errorf("not a background push: %s", raw)
	}
	data := m["data"].(map[string]any)
	if data["type"] != "widget_refresh" || data["tenant_id"] != tid.String() {
		t.Errorf("data: %v", data)
	}
}
