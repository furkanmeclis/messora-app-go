package ai

import (
	"fmt"
	"strings"

	"github.com/google/uuid"
)

// HandoffOptions are what a profile adds to its handoffs (docs/AI.md
// "Handoff options"). The zero value adds nothing.
type HandoffOptions struct {
	// Message is sent to the customer once when the AI hands the
	// conversation over ("" = none).
	Message string `json:"message"`
	// AssignTo becomes responsible for a conversation nobody is (nil: the
	// team's pool).
	AssignTo *uuid.UUID `json:"assign_to"`
	// AskFirst lets the AI ask one question back before it hands over
	// because it does not know.
	AskFirst bool `json:"ask_first"`
}

// maxHandoffMessage bounds HandoffOptions.Message (characters).
const maxHandoffMessage = 500

func (o *HandoffOptions) normalize() error {
	if o == nil {
		return nil
	}
	o.Message = strings.TrimSpace(o.Message)
	if len([]rune(o.Message)) > maxHandoffMessage {
		return &FieldError{"handoff_options.message", fmt.Sprintf("The handoff message is limited to %d characters.", maxHandoffMessage)}
	}
	return nil
}

// AsksFirst reports whether the AI may ask back before it hands over.
func (p Profile) AsksFirst() bool { return p.HandoffOptions != nil && p.HandoffOptions.AskFirst }

const askFirstRule = "- Before you hand over only because you do not know the answer or are not sure what the customer means: when one short question to the customer could settle it, " +
	"write that question in reply, set asking_back to true and escalate to false. Ask one question only, never guess and promise nothing. " +
	"If your last message was already such a question and you still cannot answer, set escalate to true. " +
	"Never ask back when the customer asks for a person or the matter always needs one.\n"

// SchemaFor is the reply schema of a turn of p: ReplySchema with what p's
// options add.
func SchemaFor(p Profile) map[string]any {
	var fields []DataField
	if p.DataCollection.Enabled {
		fields = p.DataCollection.Fields
	}
	s := ReplySchema(fields)
	if p.AsksFirst() {
		s["properties"].(map[string]any)["asking_back"] = map[string]any{"type": "boolean",
			"description": "true when reply is a question back to the customer because you cannot answer yet."}
		s["required"] = append(s["required"].([]any), "asking_back")
	}
	return s
}
