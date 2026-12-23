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
// may open the conversation (at least read-only, the inbox's one rule),
// except its author.
func (s *Service) notifyMentions(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, c db.Conversation, note db.ConversationNote) error {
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
		v, err := s.memberViewer(ctx, q, id, reads[id])
		if err != nil {
			return err
		}
		if a, err := accessOf(ctx, q, v, c); err != nil {
			return err
		} else if a == AccessNone {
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

// memberViewer is a member who can read conversations (readsAll: with
// read_all) as a viewer, without loading their principal.
func (s *Service) memberViewer(ctx context.Context, q *db.Queries, id uuid.UUID, readsAll bool) (Viewer, error) {
	v := Viewer{UserID: id, SeesAll: readsAll, CanRead: true}
	if readsAll {
		return v, nil
	}
	mode, err := s.DepartmentsMode(ctx)
	if err != nil || !mode {
		return v, err
	}
	v.DeptMode = true
	v.Departments, err = q.ListUserDepartmentIDs(ctx, id)
	return v, err
}

// SetMemberPrincipal installs how a member's principal is loaded
// (identity.Service.MemberPrincipal), for CanUserRead.
func (s *Service) SetMemberPrincipal(fn func(ctx context.Context, userID uuid.UUID) (*principal.Principal, error)) {
	s.memberPrincipal = fn
}

// CanUserRead reports whether the member may read the conversation (at
// least read-only). A member who cannot be loaded (left, suspended) may
// not. Push previews follow it (notify.Service.SetConversationCheck).
func (s *Service) CanUserRead(ctx context.Context, userID, conversationID uuid.UUID) (bool, error) {
	if s.memberPrincipal == nil {
		return true, nil
	}
	p, err := s.memberPrincipal(ctx, userID)
	if err != nil || p == nil {
		return false, nil //nolint:nilerr // an unknown member reads nothing
	}
	a, err := s.AccessTo(ctx, p, conversationID)
	return a != AccessNone, err
}

func notePreview(s string) string {
	r := []rune(s)
	if len(r) > 140 {
		return string(r[:139]) + "…"
	}
	return s
}
