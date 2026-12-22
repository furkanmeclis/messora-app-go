package automation

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Inbox is what the handoff, note and conversation-aware AI steps need
// from the conversations module. That module imports this one, so it is
// connected at start-up (SetInbox); conversations.Service implements it.
type Inbox interface {
	// AutomationHandOff gives the conversation to the AI or to a person
	// (the assignee, else the team's pool) in the run's transaction and
	// tells whoever may take it. A handoff that does not apply (the AI is
	// unavailable, the conversation already has that owner) is reported
	// as Skipped, not as an error.
	AutomationHandOff(ctx context.Context, tx pgx.Tx, q *db.Queries, conversationID uuid.UUID, h HandoffRequest) (HandoffResult, error)
	// AutomationNote adds an internal note written by the automation.
	AutomationNote(ctx context.Context, tx pgx.Tx, q *db.Queries, conversationID uuid.UUID, body string, forAI bool) (uuid.UUID, error)
	// ComposeAIReply asks the number's AI profile for one reply in the
	// conversation, as an AI turn would (disclosure, handoff rules); the
	// usage is recorded with purpose automation and the run's id. Config
	// problems are *StepError (ai_disabled, ai_no_profile …).
	ComposeAIReply(ctx context.Context, conversationID, runID uuid.UUID) (AIReply, error)
	// ComposeSummary is the handoff summary of the conversation (AI, or
	// built from the messages when the AI cannot).
	ComposeSummary(ctx context.Context, conversationID, runID uuid.UUID) (Summary, error)
	// AutomationTransfer moves the conversation to another department in
	// the run's transaction (Departments mode); an inactive extension is
	// an apperr with code EXTENSION_NOT_ACTIVE.
	AutomationTransfer(ctx context.Context, tx pgx.Tx, q *db.Queries, conversationID, departmentID uuid.UUID, note string) error
	// AutomationAssignAllowed reports whether the conversation may go to
	// assignee (Departments mode: members of its department only).
	AutomationAssignAllowed(ctx context.Context, q *db.Queries, c db.Conversation, assignee uuid.UUID) (bool, error)
}

// HandoffRequest is a handoff an automation step makes.
type HandoffRequest struct {
	To         string // ai | human
	Mode       string // to ai: auto_reply (default) | awaiting_approval
	AssigneeID *uuid.UUID
	Note       string
	Summary    *Summary
}

// HandoffResult is what a handoff did.
type HandoffResult struct {
	HandoffID *uuid.UUID
	// Skipped is why nothing changed (ai_unavailable, already_owner …).
	Skipped string
}

// Summary is a handoff summary.
type Summary struct {
	Text       string
	Need       string
	NextAction string
	Source     string // ai | fallback
}

// AIReply is one reply composed by the AI for ai_auto_reply.
type AIReply struct {
	Text       string
	UsageID    *uuid.UUID
	Intent     string
	Confidence float64
	// Disclose: the text starts with the AI disclosure; the conversation
	// is marked disclosed when the message is queued.
	Disclose bool
	// Escalate: the profile's handoff rules say a person should answer
	// (Reason, Summary); nothing is sent.
	Escalate bool
	Reason   string
	Summary  *Summary
	// Fields the AI collected (profile data collection).
	Fields map[string]string
	// Skipped is why no reply was composed: the AI already answers the
	// conversation (ai_owns_conversation), the window is closed, the AI is
	// disabled for the contact.
	Skipped string
}

// SourceAIUnverified is the provenance of contact fields AI steps write,
// as the run log and the timeline show it: collected by the AI, not
// confirmed by a person (contact_field_sources: source ai, verified false).
const SourceAIUnverified = "ai_unverified"

// CodeFieldKept is the apperr code a FieldWriter returns for a value it did
// not store because the field holds a value the AI may not replace (set by
// a person, an import or the API, or verified).
const CodeFieldKept = "FIELD_KEPT"

// FieldOrigin is where the values an AI step stores came from.
type FieldOrigin struct {
	// Source is SourceAIUnverified.
	Source string
	// UsageID is the AI request (ai_usage) that produced the values.
	UsageID *uuid.UUID
	// ConversationID is the conversation they were collected in.
	ConversationID *uuid.UUID
}

// FieldWriter stores contact fields with their provenance in the run's
// transaction. The conversations module implements it on top of the
// provenance store of AI customer intelligence (contact_field_sources,
// ai.MayAIWrite): it never overwrites a value a person, an import or the
// API set or one a person verified (apperr CodeFieldKept), and marks what
// it stores as collected by the AI, not verified. A value a field cannot
// take is an apperr validation error. Without a writer (SetFieldWriter)
// AI field steps fail.
type FieldWriter interface {
	SetFieldsWithSource(ctx context.Context, tx pgx.Tx, q *db.Queries, contactID uuid.UUID, fields map[string]string, origin FieldOrigin) error
}

// transferStep runs transfer_to_department: the conversation moves to the
// department as a transfer by the automation. A refusal fails the step
// (the run's error names it; the flow stays on).
func (s *Service) transferStep(ctx context.Context, tx pgx.Tx, q *db.Queries, st *Step, rc runCtx) stepResult {
	next := rc.pc + 1
	if s.inbox == nil {
		return stepResult{outcome: "skipped", next: next, detail: map[string]any{"reason": "inbox_unavailable"}}
	}
	conv, err := s.conversation(ctx, q, rc.ev, rc.contact)
	if err != nil {
		return stepResult{err: err}
	}
	if conv == nil {
		return stepResult{outcome: "skipped", next: next, detail: map[string]any{"reason": "no_conversation"}}
	}
	if err := s.inbox.AutomationTransfer(ctx, tx, q, conv.ID, *st.DepartmentID, truncateRunes(strings.TrimSpace(rc.fill(st.Note)), 2000)); err != nil {
		e, ok := apperr.As(err)
		if !ok {
			return stepResult{err: err}
		}
		code := strings.ToLower(e.Code)
		switch {
		case e.Code == "EXTENSION_NOT_ACTIVE":
			code = CodeExtensionInactive
		case len(e.Details) > 0 && e.Details[0].Code != "":
			code = e.Details[0].Code
		}
		return stepResult{err: &StepError{Code: code, Message: e.Message}, detail: map[string]any{"reason": code}}
	}
	return stepResult{outcome: "ok", next: next, detail: map[string]any{"department_id": st.DepartmentID}}
}
