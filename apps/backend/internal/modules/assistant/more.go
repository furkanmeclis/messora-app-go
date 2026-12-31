package assistant

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// Reading on in a long result (docs/ASSISTANT.md "Long results"). A result
// is stored and given to the model up to a limit. What is cut says so, how
// long the whole is and how to read the rest: read_more runs the same read
// again as the member, with their rights at that moment, and answers the
// next piece.

// cutNote ends a cut result.
const cutNote = "\n… (cut: "

// readMoreTool is the assistant's own tool for the rest of a result.
var readMoreTool = ai.Tool{Name: toolReadMore,
	Description: "Reads on in a tool result that was cut (it ends with \"cut:\" and says the arguments). Use it when the answer needs what was left out; for a long list, narrowing the filters is often better.",
	Parameters: map[string]any{"type": "object", "additionalProperties": false, "required": []any{"result", "from"},
		"properties": map[string]any{
			"result": map[string]any{"type": "string", "description": "The result to read on, as its cut note names it."},
			"from":   map[string]any{"type": "integer", "minimum": 1, "description": "The character to start at, as the cut note says."},
		}}}

// piece is text from character from on, at most n characters; what follows
// is named in a note with the call id that read_more takes. note adds what a
// reader of the first piece should know (the list's total and next page).
func piece(text, id string, from, n int, note string) string {
	total := utf8.RuneCountInString(text)
	if from >= total {
		return errorJSON("END_OF_RESULT", fmt.Sprintf("The result has %d characters: there is nothing after them", total))
	}
	if from == 0 && total <= n {
		return text
	}
	r := []rune(text)
	end := min(from+n, total)
	if end == total {
		return string(r[from:])
	}
	args, _ := json.Marshal(map[string]any{"result": id, "from": end})
	return string(r[from:end]) + cutNote + fmt.Sprintf("characters %d to %d of %d%s. Read on with %s %s, or ask for less with limit and filters)",
		from+1, end, total, note, toolReadMore, args)
}

// listNote names a list's total and next page, which stand at the end of a
// result and are cut first.
func listNote(structured map[string]any) string {
	var b strings.Builder
	if t, ok := structured["total"]; ok {
		fmt.Fprintf(&b, "; the list has %v in all", t)
	}
	if c, ok := structured["next_cursor"].(string); ok && c != "" {
		fmt.Fprintf(&b, "; next_cursor %q", c)
	}
	return b.String()
}

// readMoreArgs are the arguments of a read_more call.
type readMoreArgs struct {
	Result string `json:"result"`
	From   int    `json:"from"`
}

// findCall is the tool call id names: the run's own first, the newest of the
// earlier turns else. A read_more names the call it read on from.
func findCall(id string, parts []Part, hist []ai.Message) (name string, args json.RawMessage, ok bool) {
	for range MaxSteps * 2 { // a chain of read_more calls, never a circle
		if name, args, ok = callByID(id, parts, hist); !ok || name != toolReadMore {
			return name, args, ok
		}
		var a readMoreArgs
		if json.Unmarshal(args, &a) != nil || a.Result == id {
			return "", nil, false
		}
		id = a.Result
	}
	return "", nil, false
}

func callByID(id string, parts []Part, hist []ai.Message) (string, json.RawMessage, bool) {
	for _, p := range slices.Backward(parts) {
		if p.Type == PartTool && p.ID == id && p.State != StateRunning {
			return p.Name, p.Args, true
		}
	}
	for _, m := range slices.Backward(hist) {
		for _, c := range slices.Backward(m.ToolCalls) {
			if c.ID == id {
				return c.Name, c.Arguments, true
			}
		}
	}
	return "", nil, false
}
