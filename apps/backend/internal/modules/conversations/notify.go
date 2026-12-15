package conversations

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Notifications of the inbox (docs/NOTIFICATIONS.md): written in the
// transaction of the change, delivered by the worker.

// ContactLabel is how a contact appears in notifications: its name, the
// WhatsApp profile name, the number, or the @username.
func ContactLabel(ctx context.Context, q *db.Queries, id uuid.UUID) string {
	c, err := q.GetContact(ctx, id)
	if err != nil {
		return ""
	}
	return messaging.ContactLabel(ctx, q, c)
}

func conversationLink(id uuid.UUID) string { return "/inbox?status=all&c=" + id.String() }

func actorName(p *principal.Principal) string {
	if p == nil || p.Name == "" {
		return "Messora"
	}
	return p.Name
}

// notifyAssigned tells the new assignee, unless they assigned it to
// themself.
func notifyAssigned(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, c db.Conversation) error {
	if c.AssigneeID == nil || (p != nil && p.Kind == principal.KindUser && p.ID == *c.AssigneeID) {
		return nil
	}
	return notify.Send(ctx, tx, notify.Event{Kind: notify.ConversationAssigned, Users: []uuid.UUID{*c.AssigneeID},
		Params: map[string]string{"actor": actorName(p), "contact": ContactLabel(ctx, q, c.ContactID)},
		Link:   conversationLink(c.ID), GroupKey: c.ID.String(), Data: map[string]string{"conversation_id": c.ID.String()}})
}

// notifyHandedOver tells the person a conversation was handed to (by the
// AI's escalation or by a colleague).
func notifyHandedOver(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, users []uuid.UUID) error {
	if len(users) == 0 {
		return nil
	}
	return notify.Send(ctx, tx, notify.Event{Kind: notify.HandoffToMe, Users: users,
		Params: map[string]string{"contact": ContactLabel(ctx, q, c.ContactID)},
		Link:   conversationLink(c.ID), GroupKey: c.ID.String(), Data: map[string]string{"conversation_id": c.ID.String()}})
}

// notifyMentions tells the members an internal note mentions (@name) who
// may open the conversation, except its author.
func notifyMentions(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, c db.Conversation, note db.ConversationNote) error {
	rows, err := q.ListMentionCandidates(ctx)
	if err != nil {
		return err
	}
	cands := make([]notify.Candidate, 0, len(rows))
	reads := map[uuid.UUID]bool{}
	for _, r := range rows {
		cands = append(cands, notify.Candidate{ID: r.ID, Name: r.Name, Email: r.Email})
		reads[r.ID] = r.ReadsAll
	}
	var users []uuid.UUID
	for _, id := range notify.Mentioned(note.Body, cands) {
		if p != nil && p.Kind == principal.KindUser && id == p.ID {
			continue
		}
		// Agents see unassigned conversations and their own only.
		if !reads[id] && c.AssigneeID != nil && *c.AssigneeID != id {
			continue
		}
		users = append(users, id)
	}
	if len(users) == 0 {
		return nil
	}
	return notify.Send(ctx, tx, notify.Event{Kind: notify.NoteMention, Users: users,
		Params: map[string]string{"actor": actorName(p), "preview": notePreview(note.Body)},
		Link:   conversationLink(c.ID), GroupKey: c.ID.String(), Key: "note:" + note.ID.String(),
		Data: map[string]string{"conversation_id": c.ID.String(), "note_id": note.ID.String()}})
}

func notePreview(s string) string {
	r := []rune(s)
	if len(r) > 140 {
		return string(r[:139]) + "…"
	}
	return s
}
