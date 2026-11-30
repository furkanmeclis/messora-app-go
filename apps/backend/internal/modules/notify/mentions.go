package notify

import (
	"strings"
	"unicode"

	"github.com/google/uuid"
	"golang.org/x/text/cases"
	"golang.org/x/text/language"
)

// Candidate is a member who may be mentioned in an internal note.
type Candidate struct {
	ID    uuid.UUID
	Name  string
	Email string
}

var fold = cases.Fold()

// handles are the words a person is mentioned by: the e-mail's local
// part, the first name and the whole name without spaces, compared
// case-insensitively (Turkish letters fold: "@Ayşe" = "@ayşe").
func handles(c Candidate) []string {
	var out []string
	add := func(s string) {
		s = fold.String(strings.TrimSpace(s))
		if s != "" {
			out = append(out, s)
		}
	}
	if local, _, ok := strings.Cut(c.Email, "@"); ok {
		add(local)
	}
	f := strings.Fields(c.Name)
	if len(f) > 0 {
		add(f[0])
		add(strings.Join(f, ""))
		add(strings.Join(f, "."))
	}
	return out
}

// mentionChar reports whether r continues an @mention.
func mentionChar(r rune) bool {
	return unicode.IsLetter(r) || unicode.IsDigit(r) || r == '.' || r == '_' || r == '-'
}

// Mentioned returns the candidates an internal note mentions with
// "@handle" (see handles), each once, in candidate order. An e-mail
// address in the text ("ayse@acme.com") is not a mention.
func Mentioned(body string, candidates []Candidate) []uuid.UUID {
	words := map[string]bool{}
	rs := []rune(body)
	for i := 0; i < len(rs); i++ {
		if rs[i] != '@' || (i > 0 && mentionChar(rs[i-1])) {
			continue
		}
		j := i + 1
		for j < len(rs) && mentionChar(rs[j]) {
			j++
		}
		w := strings.TrimRight(string(rs[i+1:j]), ".-_")
		if w != "" {
			words[fold.String(w)] = true
		}
		i = j - 1
	}
	if len(words) == 0 {
		return nil
	}
	var out []uuid.UUID
	for _, c := range candidates {
		for _, h := range handles(c) {
			if words[h] {
				out = append(out, c.ID)
				break
			}
		}
	}
	return out
}

// lowerTR lower-cases for Turkish display matching (unused by Mentioned,
// which folds; kept for callers that build handles for the UI).
var lowerTR = cases.Lower(language.Turkish)

// Handle is the suggested @handle of a member (first name, lower-case).
func Handle(c Candidate) string {
	if f := strings.Fields(c.Name); len(f) > 0 {
		return lowerTR.String(f[0])
	}
	local, _, _ := strings.Cut(c.Email, "@")
	return local
}
