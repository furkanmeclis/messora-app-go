package conversations

import (
	"bytes"
	"slices"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
)

// after reports whether message a was stored after message b: message ids
// follow insertion order.
func after(a, b uuid.UUID) bool { return bytes.Compare(a[:], b[:]) > 0 }

// handled reports whether the AI is done with message id of c: it acted on
// it, or on a later one.
func handled(c db.Conversation, id uuid.UUID) bool {
	return c.AiHandledMessageID != nil && !after(id, *c.AiHandledMessageID)
}

// byTeam reports whether m was written by somebody of the team, in
// the panel, on the phone or in ClickFix (another API key may be a system
// that only informs).
func byTeam(m db.Message) bool {
	return m.Direction != "inbound" && (m.Source == "panel" || m.Source == "phone" ||
		(m.SenderKind != nil && *m.SenderKind == webhooks.KindAgent))
}

// answeredByPerson reports whether somebody of the team wrote after message
// id of a thread (oldest first).
func answeredByPerson(msgs []db.Message, id uuid.UUID) bool {
	return slices.ContainsFunc(msgs, func(m db.Message) bool { return byTeam(m) && after(m.ID, id) })
}

// unansweredLast orders a thread (oldest first) the way a turn reads it: the
// customer messages it has to answer come last.
//
// They are not always the newest ones. The customer writes again while a
// reply to the message before is still being composed, so that reply is
// stored after a message it does not know; an automation or a campaign may
// write at the same moment too. Read in that order, the thread would end with
// the business's own message, which providers refuse, and the customer's
// message would look answered. last is the last message the AI acted on.
func unansweredLast(msgs []db.Message, last *uuid.UUID) []db.Message {
	end := len(msgs)
	for end > 0 && msgs[end-1].Direction != "inbound" {
		end--
	}
	if end == 0 {
		return msgs
	}
	open := make([]bool, len(msgs))
	n := 0
	for i := end - 1; i >= 0; i-- {
		m := msgs[i]
		if m.Direction == "inbound" {
			if last != nil && !after(m.ID, *last) {
				break
			}
			open[i] = true
			n++
			continue
		}
		// A reply of the AI answered the messages up to last only; any
		// other message of the business answered what is before it.
		if last == nil || m.Source != "ai" {
			break
		}
	}
	if n == 0 {
		return msgs
	}
	out := make([]db.Message, 0, len(msgs))
	for i, m := range msgs {
		if !open[i] {
			out = append(out, m)
		}
	}
	for i, m := range msgs {
		if open[i] {
			out = append(out, m)
		}
	}
	return out
}

// burstStart is when the oldest of the customer messages at the end of a
// thread was stored.
func burstStart(msgs []db.Message) time.Time {
	var at time.Time
	for i := len(msgs) - 1; i >= 0 && msgs[i].Direction == "inbound"; i-- {
		at = msgs[i].CreatedAt
	}
	return at
}
