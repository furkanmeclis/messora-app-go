package messaging

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

// The log tells who sent the unknown messages, without naming anybody.
func TestDescribeLostStatuses(t *testing.T) {
	received := time.Unix(1_800_000_100, 0)
	pn := db.PhoneNumber{ID: uuid.New(), Coexistence: true}
	var lost []lostStatus
	for _, st := range []whatsapp.Status{
		{ID: "wamid.secret", Status: "sent", Timestamp: "1800000000", RecipientID: "905550001001", BizOpaqueCallbackData: uuid.NewString(),
			Pricing: &whatsapp.Pricing{Category: "marketing"}},
		{ID: "wamid.secret", Status: "delivered", Timestamp: "1800000090", RecipientID: "905550001001", BizOpaqueCallbackData: "order-77"},
		{ID: "wamid.secret", Status: "delivered", RecipientID: "905550001001"},
	} {
		lost = append(lost, lostStatusOf(pn, &st))
	}
	got := fmt.Sprint(describeLost(lost, received)...)
	want := fmt.Sprint("phone_number_ids", []string{pn.ID.String()}, "coexistence", true,
		"sent_by", map[string]int{lostOurs: 1, lostOther: 1, lostNobody: 1}, "statuses", map[string]int{"sent": 1, "delivered": 2},
		"pricing_categories", map[string]int{"marketing": 1}, "oldest_seconds", 100)
	if got != want {
		t.Fatalf("got  %s\nwant %s", got, want)
	}
	for _, s := range []string{"wamid", "905550001001", "order-77"} {
		if strings.Contains(got, s) {
			t.Errorf("the log names %q", s)
		}
	}
}
