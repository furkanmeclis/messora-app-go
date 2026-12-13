package notify

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/expopush"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// ── Widget refresh (docs/MOBILE-101.md) ───────────────────────────────────
//
// The mobile app's home screen widgets show the inbox counts. When they may
// have changed (a conversation event: a new message, an assignment, a read)
// the workspace's devices with widgets get a silent, data-only push
// {"type":"widget_refresh"} and the app reloads /mobile/widget-summary.
// Each device gets at most one per WidgetRefreshInterval; changes in a burst
// are gathered into one task per workspace (WidgetRefreshTaskID).

// TypeWidgetRefresh sends the silent widget_refresh push of one workspace.
const TypeWidgetRefresh = "notify:widget_refresh"

// WidgetRefreshInterval is the least time between two widget pushes to one
// device.
const WidgetRefreshInterval = 5 * time.Minute

// widgetRefreshWindow gathers a workspace's changes into one task.
const widgetRefreshWindow = time.Minute

// WidgetRefreshDelay is how long a widget refresh task waits, so the
// changes of a burst are in before the counts are read.
const WidgetRefreshDelay = 5 * time.Second

// WidgetRefreshTaskID names a workspace's widget refresh task of the
// current window: a second change in the same window finds it queued.
func WidgetRefreshTaskID(tenantID uuid.UUID, now time.Time) string {
	return fmt.Sprintf("widget_refresh:%s:%d", tenantID, now.Unix()/int64(widgetRefreshWindow/time.Second))
}

// IsWidgetChange reports whether an outbox event may change the widgets'
// counts: a conversation event on the inbox channel (every conversation
// change is published there exactly once).
func IsWidgetChange(e outbox.Event) bool {
	if e.Topic != realtime.TopicPrefix+realtime.InboxChannel || e.TenantID == uuid.Nil {
		return false
	}
	var head struct {
		Type string `json:"type"`
	}
	return json.Unmarshal(e.Payload, &head) == nil && head.Type == realtime.TypeConversationUpdated
}

// widgetRefreshMessage is the silent push to one device.
func widgetRefreshMessage(token string, tenantID uuid.UUID) expopush.Message {
	return expopush.Message{To: token, Data: map[string]string{"type": "widget_refresh", "tenant_id": tenantID.String()},
		ContentAvailable: true, Priority: "normal", TTL: int(WidgetRefreshInterval.Seconds()), CollapseID: "widget_refresh"}
}

// HandleWidgetRefresh sends the widget_refresh push to the workspace's
// devices with widgets that had none within WidgetRefreshInterval.
func (s *Service) HandleWidgetRefresh(ctx context.Context) (int, error) {
	client, err := s.expo(ctx)
	if err != nil || client == nil {
		return 0, err
	}
	targets, err := s.q.ClaimWidgetRefreshTargets(ctx, WidgetRefreshInterval.Seconds())
	if err != nil || len(targets) == 0 {
		return 0, err
	}
	tid := tenant.ID(ctx)
	msgs := make([]expopush.Message, 0, len(targets))
	for _, t := range targets {
		msgs = append(msgs, widgetRefreshMessage(t.PushToken, tid))
	}
	sent := 0
	for start := 0; start < len(msgs); start += expopush.MaxBatch {
		end := min(start+expopush.MaxBatch, len(msgs))
		tickets, err := client.Send(ctx, msgs[start:end])
		if err != nil {
			// Claimed already: the next change after the interval tries
			// again (a silent push is not worth a retry storm).
			s.log.WarnContext(ctx, "widget refresh push failed", "error", err)
			return sent, nil
		}
		for i, tk := range tickets {
			t := targets[start+i]
			s.ticketOutcome(ctx, t.ID, t.PushToken, tk)
			if tk.OK() {
				sent++
			}
		}
	}
	return sent, nil
}
