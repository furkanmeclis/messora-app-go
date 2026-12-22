package departments

import (
	"context"
	"strings"
	"unicode"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
)

// NotesActive implements conversations.DepartmentNotes: department notes
// and mentions run while departments-notes is active in Departments mode.
func (s *Service) NotesActive(ctx context.Context) (bool, error) {
	ok, err := s.gate.Active(ctx, KeyNotes)
	if err != nil || !ok {
		return false, err
	}
	return s.Mode(ctx)
}

// MentionDepartments implements conversations.DepartmentNotes: it records
// the active departments a note names by "@code" and returns them with
// their members.
func (s *Service) MentionDepartments(ctx context.Context, q *db.Queries, noteKind string, noteID uuid.UUID, body string) ([]conversations.MentionedDepartment, error) {
	codes := MentionedCodes(body)
	if len(codes) == 0 {
		return nil, nil
	}
	rows, err := q.DepartmentsByCodes(ctx, codes)
	if err != nil {
		return nil, err
	}
	out := make([]conversations.MentionedDepartment, 0, len(rows))
	for _, d := range rows {
		id := d.ID
		if err := q.InsertNoteMention(ctx, db.InsertNoteMentionParams{NoteKind: noteKind, NoteID: noteID, DepartmentID: &id}); err != nil {
			return nil, err
		}
		members, err := q.DepartmentMemberIDs(ctx, d.ID)
		if err != nil {
			return nil, err
		}
		out = append(out, conversations.MentionedDepartment{ID: d.ID, Name: d.Name, Members: members})
	}
	return out, nil
}

// codeChar reports whether r continues an @code.
func codeChar(r rune) bool {
	return r < unicode.MaxASCII && (unicode.IsLetter(r) || unicode.IsDigit(r) || r == '_' || r == '-')
}

// MentionedCodes returns the department codes a text names with "@code",
// lower-cased, each once. An e-mail address ("ayse@acme.com") names none.
func MentionedCodes(body string) []string {
	var out []string
	seen := map[string]bool{}
	rs := []rune(body)
	for i := 0; i < len(rs); i++ {
		if rs[i] != '@' || (i > 0 && (unicode.IsLetter(rs[i-1]) || unicode.IsDigit(rs[i-1]) || rs[i-1] == '.' || rs[i-1] == '_' || rs[i-1] == '-')) {
			continue
		}
		j := i + 1
		for j < len(rs) && codeChar(rs[j]) {
			j++
		}
		code := strings.ToLower(string(rs[i+1 : j]))
		if len(code) >= 2 && len(code) <= 32 && !seen[code] {
			seen[code] = true
			out = append(out, code)
		}
		i = j - 1
	}
	return out
}
