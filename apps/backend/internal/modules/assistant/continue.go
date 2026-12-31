package assistant

import (
	"encoding/json"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// Answers that reach a model call's output limit (docs/ASSISTANT.md "Long
// answers"). The model is asked to go on from where it stopped and its text
// joins the same part; a tool call that was cut never runs and never waits
// for approval: the model makes it again, with more room. The continuations
// of a run are bounded, and an answer that is still not finished says so.

const (
	// maxContinuations bounds how often a run goes on after the output limit.
	maxContinuations = 3
	// maxCallOutput is the output limit of the call after a cut tool call:
	// long arguments (an automation, a template) would be cut again at the
	// usual limit. Only what the model writes is paid.
	maxCallOutput = 4 * maxStepOutput

	// maxOverlap is how much of the text before the cut a continuation is
	// checked against; minOverlapLetters is how many letters make a
	// repetition (a table's rules and zeros repeat for good reasons).
	maxOverlap        = 400
	minOverlapLetters = 8

	codeOutputLimit = "OUTPUT_LIMIT"
)

// What the model reads after its answer was cut. It is not stored and nobody
// sees it.
const (
	goOnText = "(Automatic note, not from the member: your answer reached the length limit and stops in the middle. " +
		"Go on exactly where it stops, from the next character. Do not repeat anything, do not start again and do not mention this note.)"
	goOnCall = "(Automatic note, not from the member: your answer reached the length limit inside a tool call. No tool ran. " +
		"Make the call again with complete arguments, as short as they can be. Do not repeat the text you already wrote and do not mention this note.)"
)

// unfinished is an answer that was cut and goes on in the next model call.
type unfinished struct {
	// text is the part the next text joins (-1: none).
	text int
	// call says that a tool call was cut.
	call bool
}

func (u *unfinished) note() string {
	if u.call {
		return goOnCall
	}
	return goOnText
}

// output is the output limit of the next model call.
func (u *unfinished) output() int64 {
	if u != nil && u.call {
		return maxCallOutput
	}
	return maxStepOutput
}

// joiner hands on a continuation's text without what it repeats of the text
// before. It holds the beginning back until it is clear how much that is.
type joiner struct {
	before string
	held   strings.Builder
	open   bool // the beginning is decided
}

func newJoiner(before string) *joiner {
	return &joiner{before: before, open: before == ""}
}

// write takes the next piece and returns what may be shown now.
func (j *joiner) write(d string) string {
	if j.open {
		return d
	}
	j.held.WriteString(d)
	if h := j.held.String(); mayRepeat(j.before, h) {
		return ""
	}
	return j.flush()
}

// flush returns what is still held back.
func (j *joiner) flush() string {
	if j.open {
		return ""
	}
	j.open = true
	return withoutRepetition(j.before, j.held.String())
}

func tailOf(s string, n int) string {
	for i := len(s); i > 0; {
		_, size := utf8.DecodeLastRuneInString(s[:i])
		i -= size
		if n--; n == 0 {
			return s[i:]
		}
	}
	return s
}

// mayRepeat reports whether more text could still make next a repetition of
// the end of before.
func mayRepeat(before, next string) bool {
	if w := lastWord(before); w != "" && strings.HasPrefix(w, next) {
		return true
	}
	return strings.Contains(tailOf(before, maxOverlap), next)
}

// withoutRepetition is next without the end of before it starts with: a
// passage of some length, or the word that was cut in the middle.
func withoutRepetition(before, next string) string {
	tail := tailOf(before, maxOverlap)
	for i := range tail {
		if s := tail[i:]; strings.HasPrefix(next, s) && letters(s) >= minOverlapLetters {
			return next[len(s):]
		}
	}
	if w := lastWord(before); letters(w) >= 3 && strings.HasPrefix(next, w) {
		return next[len(w):]
	}
	return next
}

func letters(s string) int {
	n := 0
	for _, r := range s {
		if unicode.IsLetter(r) {
			n++
		}
	}
	return n
}

// lastWord is the word s ends in the middle of ("" after a space or a mark).
func lastWord(s string) string {
	i := strings.LastIndexFunc(s, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) })
	if i < 0 {
		return s
	}
	_, size := utf8.DecodeRuneInString(s[i:])
	return s[i+size:]
}

// brokenCall reports a call whose arguments are not a whole JSON object: it
// is never run and never shown for approval.
func brokenCall(c ai.ToolCall) bool {
	if c.Broken {
		return true
	}
	if len(c.Arguments) == 0 {
		return false // a tool without arguments
	}
	var v map[string]any
	return json.Unmarshal(c.Arguments, &v) != nil
}

// closeFence ends a code block that a cut left open, so that the note after
// it is read as a note.
func closeFence(parts []Part) string {
	n := 0
	for _, p := range parts {
		if p.Type == PartText {
			n += strings.Count(p.Text, "```")
		}
	}
	if n%2 == 1 {
		return "\n```"
	}
	return ""
}
