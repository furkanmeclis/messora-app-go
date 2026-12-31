package messaging

import (
	"slices"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
)

// lostStatus is what the log says about a delivery report whose message is
// not here. Nothing in it names the recipient or the message.
type lostStatus struct {
	number      uuid.UUID
	coexistence bool
	status      string
	category    string
	sender      string
	at          time.Time
}

// Whom the callback data of a report points to. Every message Messora sends
// carries its id there and Meta sends it back.
const (
	lostOurs   = "messora"   // an id like ours: the message is gone, or never was here
	lostOther  = "other_app" // another app's data
	lostNobody = "none"      // sent without any: another app, or the phone
)

func lostStatusOf(pn db.PhoneNumber, st *whatsapp.Status) lostStatus {
	l := lostStatus{number: pn.ID, coexistence: pn.Coexistence, status: st.Status, sender: lostNobody, at: st.Time()}
	if st.Pricing != nil {
		l.category = st.Pricing.Category
	}
	if d := st.BizOpaqueCallbackData; d != "" {
		l.sender = lostOther
		if _, err := uuid.Parse(d); err == nil {
			l.sender = lostOurs
		}
	}
	return l
}

// describeLost sums the reports of one event up for the log: which numbers,
// who sent the messages, what the reports say and how old the first one was
// when it arrived (Meta repeats what it could not deliver for days).
func describeLost(lost []lostStatus, received time.Time) []any {
	numbers, coexistence := []string{}, false
	senders, statuses, categories := map[string]int{}, map[string]int{}, map[string]int{}
	var age time.Duration
	for _, l := range lost {
		if n := l.number.String(); !slices.Contains(numbers, n) {
			numbers = append(numbers, n)
		}
		coexistence = coexistence || l.coexistence
		senders[l.sender]++
		statuses[l.status]++
		if l.category != "" {
			categories[logger.Safe(l.category)]++
		}
		if !l.at.IsZero() {
			age = max(age, received.Sub(l.at))
		}
	}
	return []any{"phone_number_ids", numbers, "coexistence", coexistence, "sent_by", senders, "statuses", statuses,
		"pricing_categories", categories, "oldest_seconds", int(age.Seconds())}
}
