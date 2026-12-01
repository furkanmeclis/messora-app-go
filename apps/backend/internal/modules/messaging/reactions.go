package messaging

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

// Reactions are stored as messages of type reaction, inbound from the
// webhook and outbound when queued. Both payloads carry the reacted-to
// message's wamid at reaction.message_id (Meta's webhook object and the
// Graph API request share the shape). WhatsApp keeps one reaction per side
// and message: a side's latest reaction counts, an empty emoji removes it.
// The API shows a message's current reactions on the message itself
// (ReactionsTo) and hides reaction rows whose target is stored from the
// inbox history (ListInboxThreadMessages).

// ReactionOf returns what a reaction message reacts to, nil for other
// messages or a payload without a target.
func ReactionOf(m db.Message) *whatsapp.Reaction {
	if m.Type != "reaction" {
		return nil
	}
	var p struct {
		Reaction *whatsapp.Reaction `json:"reaction"`
	}
	if json.Unmarshal(m.Payload, &p) != nil || p.Reaction == nil || p.Reaction.MessageID == "" {
		return nil
	}
	return p.Reaction
}

// ReactionsTo returns the current reactions to the messages with the given
// wamids, keyed by wamid: at most one per side, the customer's first.
// Removed reactions are left out.
func ReactionsTo(ctx context.Context, q *db.Queries, wamids []string) (map[string][]api.MessageReaction, error) {
	out := map[string][]api.MessageReaction{}
	if len(wamids) == 0 {
		return out, nil
	}
	rows, err := q.ListReactionsToWAMIDs(ctx, wamids)
	if err != nil {
		return nil, err
	}
	for _, r := range rows {
		if r.Emoji == "" {
			continue
		}
		out[r.TargetWamid] = append(out[r.TargetWamid], reactionToAPI(r))
	}
	return out, nil
}

func reactionToAPI(r db.ListReactionsToWAMIDsRow) api.MessageReaction {
	out := api.MessageReaction{Emoji: r.Emoji, Direction: api.MessageReactionDirection(r.Direction), At: r.OccurredAt}
	switch {
	case r.Direction == "inbound":
		name := r.ContactName
		out.By = api.ReactionAuthor{Type: api.ReactionAuthorTypeContact, Name: &name}
	case r.MemberName != nil:
		out.By = api.ReactionAuthor{Type: api.ReactionAuthorTypeMember, Name: r.MemberName, MemberId: r.CreatedBy}
	default:
		out.By = api.ReactionAuthor{Type: api.ReactionAuthorTypeSystem}
	}
	return out
}

// ReactionsOf returns the current reactions to m (never nil).
func ReactionsOf(ctx context.Context, q *db.Queries, m db.Message) ([]api.MessageReaction, error) {
	if m.Wamid == nil {
		return []api.MessageReaction{}, nil
	}
	all, err := ReactionsTo(ctx, q, []string{*m.Wamid})
	if err != nil {
		return nil, err
	}
	return orEmpty(all[*m.Wamid]), nil
}

// ReactionDetails describes what reaction message m reacts to, resolving
// the target to its message when it is stored; nil for other messages.
func ReactionDetails(ctx context.Context, q *db.Queries, m db.Message) (*api.ReactionDetails, error) {
	r := ReactionOf(m)
	if r == nil {
		return nil, nil
	}
	out := &api.ReactionDetails{TargetWamid: r.MessageID, Emoji: r.Emoji}
	t, err := q.GetMessageByWAMID(ctx, &r.MessageID)
	switch {
	case err == nil:
		out.TargetMessageId = &t.ID
	case !errors.Is(err, pgx.ErrNoRows):
		return nil, err
	}
	return out, nil
}

// UnresolvedReactionDetails describes reaction message m whose target is
// known not to be stored (the inbox history lists only those).
func UnresolvedReactionDetails(m db.Message) *api.ReactionDetails {
	r := ReactionOf(m)
	if r == nil {
		return nil
	}
	return &api.ReactionDetails{TargetWamid: r.MessageID, Emoji: r.Emoji}
}

// countsAsReaction reports whether a reaction in delivery state status is
// shown (ListReactionsToWAMIDs skips the others).
func countsAsReaction(status string) bool {
	return status != "failed" && status != "cancelled" && status != "skipped"
}

func orEmpty(r []api.MessageReaction) []api.MessageReaction {
	if r == nil {
		return []api.MessageReaction{}
	}
	return r
}

// announceReactionTarget publishes message.updated for the message that
// reaction m reacts to, when it is stored, so open threads redraw its
// reactions. c is the reaction's conversation.
func announceReactionTarget(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message, c *db.Conversation) error {
	r := ReactionOf(m)
	if r == nil {
		return nil
	}
	t, err := q.GetMessageByWAMID(ctx, &r.MessageID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // older than our history: the reaction is its own row
	}
	if err != nil {
		return err
	}
	ev := realtime.NewMessageEvent(realtime.TypeMessageUpdated, t)
	ev.Changed = realtime.ChangedReactions
	return realtime.PublishMessage(ctx, tx, ev, c)
}
