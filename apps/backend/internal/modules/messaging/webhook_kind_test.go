package messaging

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// Only a body that holds delivery reports and nothing else may wait behind
// customers' messages.
func TestOnlyStatuses(t *testing.T) {
	now := time.Now()
	const st, msg = `"statuses":[{"id":"w","status":"read"}]`, `"messages":[{"id":"w","type":"text"}]`
	change := func(field, value string) string {
		return `{"changes":[{"field":"` + field + `","value":{"messaging_product":"whatsapp","metadata":{"phone_number_id":"1"},` + value + `}}]}`
	}
	body := func(entries string) []byte {
		return []byte(`{"object":"whatsapp_business_account","entry":[` + entries + `]}`)
	}
	for name, c := range map[string]struct {
		body []byte
		want bool
	}{
		"a status":                  {whatsapptest.StatusUpdate("1", "w", "delivered", "900000000001", "", now, 0), true},
		"a failed status":           {whatsapptest.StatusUpdate("1", "w", "failed", "900000000001", "", now, 131026), true},
		"a priced status":           {whatsapptest.StatusUpdate("1", "w", "sent", "900000000001", "", now, 0, whatsapp.Pricing{}), true},
		"a status with a user id":   {whatsapptest.StatusForUser("1", "w", "sent", "", "u", "", "", now), true},
		"statuses of two entries":   {body(change("messages", st) + "," + change("messages", st)), true},
		"a message":                 {whatsapptest.InboundText("1", "900000000001", "w", "hi", "", now), false},
		"a reaction":                {whatsapptest.InboundReaction("1", "900000000001", "w", "x", "👍", now), false},
		"an echo":                   {whatsapptest.EchoMessage("1", "900000000001", "w", "hi", now), false},
		"history":                   {whatsapptest.HistoryChunk("1", 0, 1, 10), false},
		"both in one change":        {body(change("messages", st+","+msg)), false},
		"both in two entries":       {body(change("messages", st) + "," + change("messages", msg)), false},
		"a status and a quality":    {body(change("messages", st) + "," + change("phone_number_quality_update", st)), false},
		"a status and errors":       {body(change("messages", st+`,"errors":[{"code":1}]`)), false},
		"a status and new content":  {body(change("messages", st+`,"calls":[{}]`)), false},
		"an empty list of statuses": {body(change("messages", `"statuses":[]`)), false},
		"statuses of another shape": {body(change("messages", `"statuses":{"id":"w"}`)), false},
		"nothing":                   {body(""), false},
		"no JSON":                   {[]byte("x"), false},
	} {
		if got := onlyStatuses(c.body); got != c.want {
			t.Errorf("%s: %v, want %v (%s)", name, got, c.want, c.body)
		}
	}
}
