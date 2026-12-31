package answerreview

import (
	"cmp"
	"context"
	"errors"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// What a topic lacks.
const (
	IssueIncomplete  = "incomplete"  // the answers leave a part of the question open
	IssueContradicts = "contradicts" // they contradict the knowledge base
	IssueWording     = "wording"     // the wording can be clearer
)

// Topic is what answers about one thing have in common. It names no member,
// and nothing in it tells how many wrote them.
type Topic struct {
	Topic, Issue  string
	Conversations int
	Examples      []Example
}

// Example is a conversation worth a look.
type Example struct {
	ConversationID uuid.UUID
	Customer       string
	Reason         string
	At             time.Time
}

type finding struct {
	topic, issue string
	Example
}

func findings(rows []db.ListAnswerReviewFindingsRow) []finding {
	var out []finding
	for _, r := range rows {
		add := func(yes bool, issue, reason string) {
			if yes {
				out = append(out, finding{r.Topic, issue, Example{ConversationID: r.ConversationID, Reason: reason, At: r.AnsweredAt}})
			}
		}
		add(r.Helped == ai.HelpedPartly || r.Helped == ai.HelpedNo, IssueIncomplete, r.HelpedReason)
		add(r.Facts == ai.FactsContradict, IssueContradicts, r.FactsReason)
		add(r.Tone == ai.ToneAdjust, IssueWording, r.ToneReason)
	}
	return out
}

// group puts findings together, newest first in each topic. Fewer than
// topicLeast conversations make no topic: they would be about single answers.
func group(fs []finding) []Topic {
	type key struct{ topic, issue string }
	at := map[key]int{}
	var all []Topic
	seen := map[key]map[uuid.UUID]bool{}
	for _, f := range fs {
		k := key{f.topic, f.issue}
		i, ok := at[k]
		if !ok {
			i = len(all)
			at[k], seen[k] = i, map[uuid.UUID]bool{}
			all = append(all, Topic{Topic: f.topic, Issue: f.issue})
		}
		if seen[k][f.ConversationID] {
			continue
		}
		seen[k][f.ConversationID] = true
		all[i].Conversations++
		if len(all[i].Examples) < examples {
			all[i].Examples = append(all[i].Examples, f.Example)
		}
	}
	all = slices.DeleteFunc(all, func(t Topic) bool { return t.Conversations < topicLeast })
	slices.SortStableFunc(all, func(a, b Topic) int { return cmp.Compare(b.Conversations, a.Conversations) })
	return all
}

// Topics summarises the last 30 days for who decides, from conversations
// they may read. Empty while managers see nothing.
func (s *Service) Topics(ctx context.Context, p *principal.Principal) ([]Topic, error) {
	if err := allowed(p, PermDecide); err != nil {
		return nil, err
	}
	g, err := gate(ctx, s.q, tenant.ID(ctx))
	if err != nil || !g.Managers() {
		return []Topic{}, err
	}
	rows, err := s.q.ListAnswerReviewFindings(ctx, db.ListAnswerReviewFindingsParams{ManagersAt: *g.ManagersAt, Since: s.now().Add(-topicDays * day)})
	if err != nil {
		return nil, err
	}
	names := map[uuid.UUID]string{} // "" : not for the caller
	for _, r := range rows {
		if _, done := names[r.ConversationID]; done {
			continue
		}
		if names[r.ConversationID], err = s.customer(ctx, p, r.ConversationID); err != nil {
			return nil, err
		}
	}
	rows = slices.DeleteFunc(rows, func(r db.ListAnswerReviewFindingsRow) bool { return names[r.ConversationID] == "" })
	out := group(findings(rows))
	for _, t := range out {
		for i := range t.Examples {
			t.Examples[i].Customer = names[t.Examples[i].ConversationID]
		}
	}
	return out, nil
}

// customer names the customer of a conversation p may read, else "".
func (s *Service) customer(ctx context.Context, p *principal.Principal, conversation uuid.UUID) (string, error) {
	c, err := s.q.GetConversation(ctx, conversation)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	if ok, err := s.o.Sees(ctx, s.q, p, c); err != nil || !ok {
		return "", err
	}
	ct, err := s.q.GetContact(ctx, c.ContactID)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	return cmp.Or(messaging.ContactLabel(ctx, s.q, ct), "—"), nil
}
