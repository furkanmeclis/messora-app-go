// Package extract turns a company's web pages and files into plain text for
// the AI knowledge base (docs/KNOWLEDGE.md). Nothing in it touches the
// network or the database.
//
// Files come from outside, so they are read in a child process (Run) with a
// memory and a time limit and without the server's environment: a file that
// is broken, huge once unpacked or built to exhaust memory ends the child,
// never the worker.
package extract

import (
	"errors"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Text is what was read.
type Text struct {
	Title string `json:"title"`
	Body  string `json:"body"`
	// Truncated: the text was longer than the limit and ends early.
	Truncated bool `json:"truncated"`
}

// MaxText is how many bytes of text one page or file gives at most.
const MaxText = 2 << 20

// MaxTitle is the longest title in characters.
const MaxTitle = 300

// Errors of files that cannot be read.
var (
	// ErrType is content that is none of PDF, DOCX and plain text.
	ErrType = errors.New("extract: not a PDF, DOCX or text file")
	// ErrBroken is a file that cannot be parsed.
	ErrBroken = errors.New("extract: the file is damaged")
	// ErrPassword is a file that opens only with a password.
	ErrPassword = errors.New("extract: the file is protected by a password")
	// ErrEmpty is a file without text, such as a scan.
	ErrEmpty = errors.New("extract: no text in the file")
	// ErrTooBig is a file whose reading passed the time or memory limit.
	ErrTooBig = errors.New("extract: the file is too large to read")
)

// builder collects text up to MaxText.
type builder struct {
	b    strings.Builder
	full bool
}

func (w *builder) write(s string) {
	if w.full || s == "" {
		return
	}
	if w.b.Len()+len(s) > MaxText {
		s = cut(s, MaxText-w.b.Len())
		w.full = true
	}
	w.b.WriteString(s)
}

// cut shortens s to at most n bytes at a character boundary.
func cut(s string, n int) string {
	if len(s) <= n {
		return s
	}
	for n > 0 && !utf8.RuneStart(s[n]) {
		n--
	}
	return s[:max(n, 0)]
}

// Clean tidies text for people and for the search: no control, zero-width
// or direction characters (they can hide instructions from a reader), one
// space between words, at most one blank line between paragraphs.
func Clean(s string) string {
	var out strings.Builder
	out.Grow(len(s))
	blank, any := 0, false
	for line := range strings.Lines(strings.ToValidUTF8(s, "")) {
		line = cleanLine(line)
		if line == "" {
			blank++
			continue
		}
		if any {
			out.WriteByte('\n')
			if blank > 0 {
				out.WriteByte('\n')
			}
		}
		out.WriteString(line)
		any, blank = true, 0
	}
	return out.String()
}

func cleanLine(s string) string {
	var out strings.Builder
	space := false
	for _, r := range s {
		switch {
		case unicode.IsSpace(r):
			space = out.Len() > 0
			continue
		case r == '\u00ad' || unicode.Is(unicode.Cf, r) || unicode.IsControl(r) || r == unicode.ReplacementChar || unicode.Is(unicode.Co, r):
			continue
		}
		if space {
			out.WriteByte(' ')
			space = false
		}
		out.WriteRune(r)
	}
	return out.String()
}

// CleanTitle is a title on one line, at most MaxTitle characters.
func CleanTitle(s string) string {
	s = cleanLine(s)
	if utf8.RuneCountInString(s) > MaxTitle {
		s = string([]rune(s)[:MaxTitle])
	}
	return s
}

func finish(title string, w *builder) (Text, error) {
	t := Text{Title: CleanTitle(title), Body: Clean(w.b.String()), Truncated: w.full}
	if t.Body == "" {
		return Text{}, ErrEmpty
	}
	return t, nil
}
