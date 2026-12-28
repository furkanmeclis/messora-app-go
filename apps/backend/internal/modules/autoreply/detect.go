package autoreply

import (
	"crypto/sha256"
	"encoding/hex"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
)

const (
	// notReadWithin: "our message was not read" says something only about a
	// reply that came at once; many people hide their read receipts.
	notReadWithin = 2 * time.Minute
	// deliveryExpected is how old our message may be for its missing
	// delivery report to be on its way still.
	deliveryExpected = 2 * time.Minute
	// repeatedMin is how long a text must be for its repetition to count
	// ("ok" is said often).
	repeatedMin = 20
	// talking: who wrote within this time before our message is in a
	// conversation with us, where a fast reply is nothing special.
	talking = 10 * time.Minute
	// lookBack is how far back a thread is read.
	lookBack = 90 * 24 * time.Hour
	// threadLimit is how many messages of a person are read.
	threadLimit = 120
)

// maybeDelivered are the states of a message whose delivery report may
// still come; the others were never sent, or did not arrive.
var maybeDelivered = []string{"sending", "unknown", "sent"}

// Reading is what the signals say about one message.
type Reading struct {
	// Signals that spoke for an automatic message.
	Signals []string
	Phrase  *string
	// Delay is the time between the delivery of our message and the reply.
	Delay *int64
	// Reference is our message the reply was measured against, or, while
	// Awaiting, the one whose delivery is not known yet.
	Reference *uuid.UUID
	Awaiting  bool
	// possible is how many signals there may be once the delivery is known.
	possible int
}

// automatic reports whether enough signals agree.
func (r Reading) automatic(s Settings) bool { return len(r.Signals) >= s.Detection.MinSignals }

// undecided: some signals, not enough of them.
func (r Reading) undecided(s Settings) bool { return len(r.Signals) > 0 && !r.automatic(s) }

// worthWaiting: the delivery report on its way may make it automatic.
func (r Reading) worthWaiting(s Settings) bool {
	return r.Awaiting && !r.automatic(s) && r.possible >= s.Detection.MinSignals
}

// hashOf identifies a text regardless of case, accents and punctuation. A
// text of symbols alone is compared as it is.
func hashOf(text string) string {
	n := consent.Normalize(text)
	if n == "" {
		n = strings.TrimSpace(text)
	}
	h := sha256.Sum256([]byte(n))
	return hex.EncodeToString(h[:])
}

// eligible reports whether a message may ever count as automatic: a plain
// text the person typed or their app sent, never a button, list, reaction or
// file, never an answer to a certain message or an ad, and never something
// about their consent.
func eligible(typ, body string, quoted bool, k consent.Keywords) bool {
	if typ != "text" || quoted || strings.TrimSpace(body) == "" {
		return false
	}
	if k.Match(body) != "" {
		return false
	}
	// A long message is no opt-out request to the consent rules, but it is
	// not automatic either when it says so.
	n := " " + consent.Normalize(body) + " "
	return !slices.ContainsFunc(k.Request, func(p string) bool {
		p = consent.Normalize(p)
		return p != "" && strings.Contains(n, " "+p+" ")
	})
}

// read looks at message m within thread, the person's latest messages on
// every number, newest first (m may be among them). Only the times Meta
// reports for the events count, never the order they arrived in.
func read(s Settings, m db.AutoReplyThreadsRow, thread []db.AutoReplyThreadsRow) Reading {
	r := Reading{Signals: []string{}}
	d := s.Detection
	folded := consent.Normalize(m.Body)

	var ref, open, read *db.AutoReplyThreadsRow
	for i := range thread {
		o := &thread[i]
		if o.Direction != "outbound" || o.PhoneNumberID != m.PhoneNumberID || o.Type == "reaction" {
			continue
		}
		switch {
		case o.DeliveredAt != nil:
			if !o.DeliveredAt.After(m.OccurredAt) && (ref == nil || o.DeliveredAt.After(*ref.DeliveredAt)) {
				ref = o
			}
			// Meta reported it read, not delivered: the report with the
			// earlier time may still come.
			if o.DeliveredAt.After(m.OccurredAt) && sameTime(o.DeliveredAt, o.ReadAt) && !o.SentAt.After(m.OccurredAt.Add(time.Second)) &&
				m.OccurredAt.Sub(o.SentAt) <= deliveryExpected && (read == nil || o.SentAt.After(read.SentAt)) {
				read = o
			}
		case slices.Contains(maybeDelivered, o.Status) && !o.SentAt.After(m.OccurredAt.Add(time.Second)) &&
			m.OccurredAt.Sub(o.SentAt) <= deliveryExpected && (open == nil || o.SentAt.After(open.SentAt)):
			open = o
		}
	}
	// The report still missing is of a message sent after the one measured.
	if open != nil && (ref == nil || open.SentAt.After(ref.SentAt)) {
		r.Awaiting, r.Reference = true, &open.ID
	} else if read != nil && (ref == nil || read.SentAt.After(ref.SentAt)) {
		r.Reference = &read.ID
	}
	if ref != nil {
		secs := int64(m.OccurredAt.Truncate(time.Second).Sub(ref.DeliveredAt.Truncate(time.Second)) / time.Second)
		r.Delay = &secs
		if r.Reference == nil {
			r.Reference = &ref.ID
		}
		if !inConversation(m, *ref, thread) {
			if d.Timing.Enabled && secs >= int64(d.Timing.MinSeconds) && secs <= int64(d.Timing.MaxSeconds) {
				r.Signals = append(r.Signals, SignalTiming)
			}
			if d.NotRead && m.OccurredAt.Sub(*ref.DeliveredAt) <= notReadWithin && (ref.ReadAt == nil || ref.ReadAt.After(m.OccurredAt)) {
				r.Signals = append(r.Signals, SignalNotRead)
			}
		}
	}
	if d.Phrases.Enabled {
		text := " " + folded
		for _, p := range s.phrases {
			if strings.Contains(text, p.folded) {
				r.Signals, r.Phrase = append(r.Signals, SignalPhrase), &p.text
				break
			}
		}
	}
	if d.Repeated && utf8.RuneCountInString(folded) >= repeatedMin && repeated(m, folded, thread) {
		r.Signals = append(r.Signals, SignalRepeated)
	}
	r.possible = len(r.Signals)
	if r.Awaiting && !inConversation(m, *open, thread) {
		if d.Timing.Enabled && !slices.Contains(r.Signals, SignalTiming) {
			r.possible++
		}
		if d.NotRead && !slices.Contains(r.Signals, SignalNotRead) {
			r.possible++
		}
	}
	return r
}

func sameTime(a, b *time.Time) bool { return a != nil && b != nil && a.Equal(*b) }

// inConversation reports whether the person had written shortly before our
// message o, with something that was not automatic.
func inConversation(m, o db.AutoReplyThreadsRow, thread []db.AutoReplyThreadsRow) bool {
	return slices.ContainsFunc(thread, func(x db.AutoReplyThreadsRow) bool {
		return x.Direction == "inbound" && x.ID != m.ID && x.PhoneNumberID == m.PhoneNumberID && x.Verdict != Automatic &&
			!x.OccurredAt.After(o.SentAt) && o.SentAt.Sub(x.OccurredAt) <= talking
	})
}

// repeated reports whether the person sent the same text before, to an
// earlier message of ours: writing it twice in a row is impatience.
func repeated(m db.AutoReplyThreadsRow, folded string, thread []db.AutoReplyThreadsRow) bool {
	for _, x := range thread {
		if x.Direction != "inbound" || x.ID == m.ID || x.Type != "text" || !x.OccurredAt.Before(m.OccurredAt) || consent.Normalize(x.Body) != folded {
			continue
		}
		if slices.ContainsFunc(thread, func(o db.AutoReplyThreadsRow) bool {
			return o.Direction == "outbound" && o.SentAt.After(x.OccurredAt) && !o.SentAt.After(m.OccurredAt.Add(time.Second))
		}) {
			return true
		}
	}
	return false
}
