package conversations

import (
	"context"
	"slices"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// MentionedDepartment is a department an internal note mentions (@code),
// with its members.
type MentionedDepartment struct {
	ID      uuid.UUID
	Name    string
	Members []uuid.UUID
}

// DepartmentNotes is what departments-notes adds to internal notes: the
// department audience and @department mentions.
type DepartmentNotes interface {
	// NotesActive reports whether departments-notes is active and
	// Departments mode runs.
	NotesActive(ctx context.Context) (bool, error)
	// MentionDepartments records the departments a note mentions and
	// returns them.
	MentionDepartments(ctx context.Context, q *db.Queries, noteKind string, noteID uuid.UUID, body string) ([]MentionedDepartment, error)
}

// SetDepartmentNotes installs departments-notes.
func (s *Service) SetDepartmentNotes(d DepartmentNotes) { s.deptNotes = d }

func (s *Service) notesActive(ctx context.Context) (bool, error) {
	if s.deptNotes == nil {
		return false, nil
	}
	return s.deptNotes.NotesActive(ctx)
}

// visibleNotes leaves out the department notes p may not see while
// departments-notes is active: such a note is shown to its department's
// members, to members who read every conversation and to its author.
// Without the extension every note is shown to everyone who can read the
// conversation (nothing is lost).
func (s *Service) visibleNotes(ctx context.Context, p *principal.Principal, rows []db.ListConversationNotesRow) ([]db.ListConversationNotesRow, error) {
	if !slices.ContainsFunc(rows, func(r db.ListConversationNotesRow) bool { return r.Audience == "department" }) {
		return rows, nil
	}
	on, err := s.notesActive(ctx)
	if err != nil || !on {
		return rows, err
	}
	v, err := s.ViewerFor(ctx, s.q, p)
	if err != nil {
		return nil, err
	}
	out := rows[:0:0]
	for _, r := range rows {
		if r.Audience != "department" || r.DepartmentID == nil || v.SeesAll ||
			slices.Contains(v.Departments, *r.DepartmentID) || (r.AuthorID != nil && p != nil && *r.AuthorID == p.ID) {
			out = append(out, r)
		}
	}
	return out, nil
}

// notifyDepartmentMentions tells the members of the departments a note
// mentions (@code) who may open the conversation, except its author.
func (s *Service) notifyDepartmentMentions(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, c db.Conversation, note db.ConversationNote) error {
	depts, err := s.deptNotes.MentionDepartments(ctx, q, "conversation", note.ID, note.Body)
	if err != nil || len(depts) == 0 {
		return err
	}
	reads, err := s.readsAll(ctx, q)
	if err != nil {
		return err
	}
	seen := map[uuid.UUID]bool{}
	if p != nil && p.Kind == principal.KindUser {
		seen[p.ID] = true
	}
	for _, d := range depts {
		var users []uuid.UUID
		for _, id := range d.Members {
			if _, member := reads[id]; !member || seen[id] {
				continue
			}
			seen[id] = true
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
			continue
		}
		if err := notify.Send(ctx, tx, notify.Event{Kind: notify.NoteDepartmentMention, Users: users,
			Params: map[string]string{"actor": actorName(p), "department": d.Name, "preview": notePreview(note.Body)},
			Link:   conversationLink(c.ID), GroupKey: c.ID.String(), Key: "note:" + note.ID.String() + ":" + d.ID.String(),
			Data: map[string]string{"conversation_id": c.ID.String(), "note_id": note.ID.String(), "department_id": d.ID.String()}}); err != nil {
			return err
		}
	}
	return nil
}

// readsAll maps every member who may be mentioned to whether they read
// every conversation.
func (s *Service) readsAll(ctx context.Context, q *db.Queries) (map[uuid.UUID]bool, error) {
	rows, err := q.ListMentionCandidates(ctx)
	if err != nil {
		return nil, err
	}
	out := make(map[uuid.UUID]bool, len(rows))
	for _, r := range rows {
		out[r.ID] = r.ReadsAll
	}
	return out, nil
}

// noteDepartment is the department of a department note as the API shows
// it (nil for a company note or a department that no longer exists).
func (s *Service) noteDepartment(ctx context.Context, id *uuid.UUID) *api.DepartmentRef {
	if id == nil {
		return nil
	}
	d, err := s.q.GetDepartment(ctx, *id)
	if err != nil {
		return nil
	}
	return &api.DepartmentRef{Id: d.ID, Code: d.Code, Name: d.Name}
}
