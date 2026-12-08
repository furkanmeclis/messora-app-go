package automation

import (
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
)

func TestExtensionTrigger(t *testing.T) {
	store, other := uuid.New(), uuid.New()
	ev := trigger.Event{Type: trigger.ExtensionEvent, Extension: "woocommerce", Event: "order_status_changed", ConnectionID: &store,
		Data: map[string]string{"status": "Completed"}}
	cases := []struct {
		name string
		t    Trigger
		want bool
	}{
		{"any store", Trigger{Extension: "woocommerce", Event: "order_status_changed"}, true},
		{"this store", Trigger{Extension: "woocommerce", Event: "order_status_changed", ConnectionID: &store}, true},
		{"another store", Trigger{Extension: "woocommerce", Event: "order_status_changed", ConnectionID: &other}, false},
		{"param matches", Trigger{Extension: "woocommerce", Event: "order_status_changed", Params: map[string]string{"status": "completed"}}, true},
		{"param any", Trigger{Extension: "woocommerce", Event: "order_status_changed", Params: map[string]string{"status": "any"}}, true},
		{"param differs", Trigger{Extension: "woocommerce", Event: "order_status_changed", Params: map[string]string{"status": "processing"}}, false},
		{"another event", Trigger{Extension: "woocommerce", Event: "order_created"}, false},
		{"another extension", Trigger{Extension: "twenty", Event: "order_status_changed"}, false},
	}
	for _, c := range cases {
		if got := MatchTrigger(c.t, ev); got != c.want {
			t.Errorf("%s: %v, want %v", c.name, got, c.want)
		}
	}

	if err := ValidateTrigger(trigger.ExtensionEvent, Trigger{Extension: "woocommerce", Event: "order_created"}); err != nil {
		t.Fatal(err)
	}
	for name, bad := range map[string]Trigger{
		"no extension":  {Event: "order_created"},
		"no event":      {Extension: "woocommerce"},
		"bad extension": {Extension: "Woo Commerce", Event: "order_created"},
		"bad event":     {Extension: "woocommerce", Event: "Order Created"},
	} {
		if ValidateTrigger(trigger.ExtensionEvent, bad) == nil {
			t.Errorf("%s accepted", name)
		}
	}
}
