package automation

import (
	"encoding/json"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
)

// An automation that answers a customer runs with the replies; the ones a
// campaign's delivery or a change in the address book starts do not.
func TestRunsForCustomersAreInteractive(t *testing.T) {
	for typ, want := range map[string]string{
		trigger.MessageReceived: queue.Critical, trigger.NewContact: queue.Critical, trigger.CampaignReply: queue.Critical,
		trigger.SubscriptionRequest: queue.Critical, trigger.Reaction: queue.Critical, trigger.AIEscalation: queue.Critical,
		"message_status": queue.Default, "tag_added": queue.Default, "extension_event": queue.Default,
	} {
		b, err := json.Marshal(RunPayload(uuid.New(), trigger.Event{Type: typ}.FromCustomer()))
		if err != nil {
			t.Fatal(err)
		}
		if got := queue.RouteTask(TypeRun, b); got != want {
			t.Errorf("a run for %s goes to %s, want %s", typ, got, want)
		}
	}
	// An event as it is written to the outbox.
	campaign := uuid.New()
	for want, e := range map[string]trigger.Event{
		queue.Campaigns: {Type: "message_status", CampaignID: &campaign},
		queue.Critical:  {Type: trigger.CampaignReply, CampaignID: &campaign},
	} {
		b, _ := json.Marshal(e)
		if got := queue.RouteTask(trigger.TypeEvaluate, b); got != want {
			t.Errorf("evaluating %s goes to %s, want %s", e.Type, got, want)
		}
	}
}
