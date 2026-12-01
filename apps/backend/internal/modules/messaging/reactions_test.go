package messaging

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

func TestReactionOf(t *testing.T) {
	// Both directions store the target at reaction.message_id: the
	// webhook's message object and the Graph API request.
	in, _ := json.Marshal(whatsapp.InboundMessage{ID: "wamid.r", Type: "reaction", Reaction: &whatsapp.Reaction{MessageID: "wamid.t", Emoji: "👍"}})
	out, _ := json.Marshal(whatsapp.Message{Type: "reaction", Reaction: &whatsapp.Reaction{MessageID: "wamid.t"}})
	for _, tc := range []struct {
		m         db.Message
		want      string
		wantEmoji string
	}{
		{db.Message{Type: "reaction", Payload: in}, "wamid.t", "👍"},
		{db.Message{Type: "reaction", Payload: out}, "wamid.t", ""},
		{db.Message{Type: "reaction", Payload: []byte(`{}`)}, "", ""},
		{db.Message{Type: "reaction", Payload: []byte(`not json`)}, "", ""},
		{db.Message{Type: "text", Payload: in}, "", ""},
	} {
		r := ReactionOf(tc.m)
		switch {
		case tc.want == "" && r != nil:
			t.Errorf("%s %s: got %+v, want none", tc.m.Type, tc.m.Payload, r)
		case tc.want != "" && (r == nil || r.MessageID != tc.want || r.Emoji != tc.wantEmoji):
			t.Errorf("%s %s: got %+v", tc.m.Type, tc.m.Payload, r)
		}
	}
	if d := UnresolvedReactionDetails(db.Message{Type: "reaction", Payload: in}); d == nil || d.TargetMessageId != nil || d.TargetWamid != "wamid.t" || d.Emoji != "👍" {
		t.Errorf("unresolved details %+v", d)
	}
	if UnresolvedReactionDetails(db.Message{Type: "text"}) != nil {
		t.Error("details for a text message")
	}
}

func TestReactionAuthor(t *testing.T) {
	at := time.Now()
	member := uuid.New()
	name := "Mehmet"
	c := reactionToAPI(db.ListReactionsToWAMIDsRow{Direction: "inbound", Emoji: "👍", OccurredAt: at, ContactName: "Ayşe"})
	if c.By.Type != api.ReactionAuthorTypeContact || *c.By.Name != "Ayşe" || c.By.MemberId != nil || c.Direction != "inbound" || !c.At.Equal(at) {
		t.Errorf("contact %+v", c)
	}
	m := reactionToAPI(db.ListReactionsToWAMIDsRow{Direction: "outbound", Emoji: "❤️", CreatedBy: &member, MemberName: &name})
	if m.By.Type != api.ReactionAuthorTypeMember || *m.By.Name != name || *m.By.MemberId != member {
		t.Errorf("member %+v", m)
	}
	// An API key, an automation or the AI: no person.
	s := reactionToAPI(db.ListReactionsToWAMIDsRow{Direction: "outbound", Emoji: "👌", CreatedBy: &member})
	if s.By.Type != api.ReactionAuthorTypeSystem || s.By.Name != nil || s.By.MemberId != nil {
		t.Errorf("system %+v", s)
	}
}

func TestCountsAsReaction(t *testing.T) {
	for status, want := range map[string]bool{"pending": true, "sent": true, "read": true, "received": true,
		"failed": false, "cancelled": false, "skipped": false} {
		if countsAsReaction(status) != want {
			t.Errorf("%s: want %v", status, want)
		}
	}
}
