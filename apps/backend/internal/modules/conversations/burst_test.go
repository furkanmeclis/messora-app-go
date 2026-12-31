package conversations

import (
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

func TestUnansweredLast(t *testing.T) {
	id := func(n byte) uuid.UUID { return uuid.UUID{15: n} }
	// thread builds messages from words: "c:text" is the customer's, any
	// other prefix the source of the business's message.
	thread := func(words ...string) []db.Message {
		out := make([]db.Message, len(words))
		for i, w := range words {
			from, body, _ := strings.Cut(w, ":")
			out[i] = db.Message{ID: id(byte(i + 1)), Direction: "outbound", Source: from, Type: "text", Body: body}
			if from == "c" {
				out[i].Direction, out[i].Source = "inbound", "webhook"
			}
		}
		return out
	}
	for name, c := range map[string]struct {
		in    []db.Message
		last  byte // the last message the AI acted on
		want  string
		burst string
	}{
		"in order":                        {thread("c:a", "ai:A", "c:b"), 1, "a A b", "b"},
		"written while the AI composed":   {thread("c:a", "c:b", "ai:A"), 1, "a A b", "b"},
		"and once more after its reply":   {thread("c:a", "c:b", "ai:A", "c:d"), 1, "a A b d", "b\nd"},
		"two at the same moment":          {thread("campaign:t", "c:a", "c:b", "c:d", "ai:A"), 2, "t a A b d", "b\nd"},
		"a draft was not sent":            {thread("c:a", "c:b"), 1, "a b", "a\nb"},
		"an automation wrote":             {thread("c:a", "automation:hi"), 0, "hi a", "a"},
		"an older automation is history":  {thread("c:a", "automation:hi", "c:b"), 0, "a hi b", "b"},
		"a campaign after the question":   {thread("c:a", "ai:A", "c:b", "campaign:t"), 1, "a A t b", "b"},
		"a person answered what is older": {thread("c:a", "panel:P", "c:b", "campaign:t"), 0, "a P t b", "b"},
		"nothing to answer":               {thread("c:a", "ai:A"), 1, "a A", ""},
		"no customer message":             {thread("campaign:t"), 0, "t", ""},
	} {
		var last *uuid.UUID
		if c.last > 0 {
			v := id(c.last)
			last = &v
		}
		got := unansweredLast(c.in, last)
		var bodies []string
		for _, m := range got {
			bodies = append(bodies, m.Body)
		}
		if s := strings.Join(bodies, " "); s != c.want {
			t.Errorf("%s: %q, want %q", name, s, c.want)
		}
		if b := customerBurst(got); b != c.burst {
			t.Errorf("%s: burst %q, want %q", name, b, c.burst)
		}
		req := BuildTurn(TurnInput{Settings: ai.DefaultSettings(), Messages: got})
		if m := req.Messages[len(req.Messages)-1]; m.Role != ai.RoleUser {
			t.Errorf("%s: the request ends with %s", name, m.Role)
		}
	}
}

func TestAnsweredByPerson(t *testing.T) {
	a, b := uuid.UUID{15: 1}, uuid.UUID{15: 2}
	for source, want := range map[string]bool{"panel": true, "phone": true, "automation": false, "campaign": false, "ai": false} {
		msgs := []db.Message{{ID: a, Direction: "inbound"}, {ID: b, Direction: "outbound", Source: source}}
		if answeredByPerson(msgs, a) != want || answeredByPerson(msgs, b) {
			t.Errorf("%s", source)
		}
	}
}
