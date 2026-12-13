//go:build integration

package app

import (
	"slices"
	"testing"
	"time"
)

// The window filter classifies conversations by when the customer last
// wrote: open (all open windows), closing (open and ending within 4 h) and
// closed (expired or the customer never wrote).
func TestInboxWindowFilter(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()

	customers := map[string]string{ // phone -> hours since the last customer message
		"905550010021": "21 hours",          // closing: expires in 3 h
		"905550010010": "10 hours",          // open, not closing
		"905550010025": "25 hours",          // closed
		"905550010020": "20 hours 1 minute", // closing: expires in 3 h 59 m
		"905550010023": "23 hours 59 minutes",
	}
	for phone := range customers {
		h.inbound(phone, "wamid."+phone, "hi", time.Now())
	}
	for phone, ago := range customers {
		if _, err := h.pool.Exec(h.ctx(), `UPDATE conversations SET last_inbound_at = now() - $2::interval
			WHERE contact_id = (SELECT id FROM contacts WHERE phone_e164 = $1)`, "+"+phone, ago); err != nil {
			t.Fatal(err)
		}
	}
	// A conversation the customer never answered (business-initiated).
	h.expect(h.send(owner, map[string]any{"to": "+905550010099", "type": "template", "template": map[string]any{"name": "order_update", "language": "en"}}), 202, "")

	idsOf := func(q string) []string {
		var out []string
		for _, c := range h.conversations(owner, q) {
			out = append(out, c["contact"].(map[string]any)["phone"].(string))
		}
		slices.Sort(out)
		return out
	}
	eq := func(name string, got, want []string) {
		t.Helper()
		slices.Sort(want)
		if !slices.Equal(got, want) {
			t.Fatalf("%s: got %v, want %v", name, got, want)
		}
	}
	eq("closing", idsOf("?window=closing"), []string{"+905550010021", "+905550010020", "+905550010023"})
	eq("open", idsOf("?window=open"), []string{"+905550010021", "+905550010010", "+905550010020", "+905550010023"})
	eq("closed", idsOf("?window=closed"), []string{"+905550010025", "+905550010099"})
	if all := idsOf(""); len(all) != 6 {
		t.Fatalf("no filter must list everything: %v", all)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/conversations?window=soon", token: owner}), 422, "")
}
