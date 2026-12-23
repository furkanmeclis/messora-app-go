package departments

import (
	"context"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// AIRouter is the AI module's part in routing (ai.Service).
type AIRouter interface {
	Access(ctx context.Context) (ai.AccessState, error)
	Route(ctx context.Context, in ai.RouteInput) (ai.RouteResult, error)
	SetRouteOutcome(ctx context.Context, usageID uuid.UUID, departmentID *uuid.UUID, outcome string) error
}

// AIMethod routes through the company's AI (D8, D24): skipped without AI
// access; a known department code at or above the threshold matches,
// anything else goes on to the next method.
type AIMethod struct {
	AI AIRouter
}

// Kind implements Method.
func (AIMethod) Kind() string { return MethodAI }

// Place implements Method.
func (m AIMethod) Place(ctx context.Context, _ *db.Queries, in RouteInput) (Decision, bool, error) {
	if m.AI == nil {
		return Decision{}, false, ErrSkipped
	}
	acc, err := m.AI.Access(ctx)
	if err != nil {
		return Decision{}, false, err
	}
	if !acc.OK {
		return Decision{Detail: map[string]any{"reason": acc.Reason}}, false, ErrSkipped
	}
	req := ai.RouteInput{ConversationID: in.Conversation.ID, ContactID: in.Conversation.ContactID}
	byCode := map[string]db.Department{}
	for _, d := range in.Departments {
		byCode[d.Code] = d
		req.Departments = append(req.Departments, ai.RouteDepartment{ID: d.ID, Code: d.Code, Name: d.Name, Description: d.Description})
	}
	for _, msg := range in.Messages {
		req.Messages = append(req.Messages, ai.Message{Role: ai.RoleUser, Text: msg.Body})
	}
	if len(req.Messages) == 0 && in.Message.Body != "" {
		req.Messages = append(req.Messages, ai.Message{Role: ai.RoleUser, Text: in.Message.Body})
	}
	res, err := m.AI.Route(ctx, req)
	if err != nil {
		if res.UsageID != nil && ai.KindOf(err) == ai.KindInvalidOutput {
			_ = m.AI.SetRouteOutcome(ctx, *res.UsageID, nil, ai.RouteInvalid)
		}
		return Decision{}, false, err
	}
	detail := map[string]any{"answer": res.DepartmentCode, "confidence": res.Confidence}
	d, known := byCode[res.DepartmentCode]
	outcome, matched := ai.RouteMatched, true
	var dept *uuid.UUID
	switch {
	case res.DepartmentCode == ai.RouteUnsure:
		outcome, matched = ai.RouteNotSure, false
	case !known:
		outcome, matched = ai.RouteInvalid, false
	case res.Confidence < in.AIThreshold:
		outcome, matched, dept = ai.RouteNotSure, false, &d.ID
	default:
		dept = &d.ID
	}
	detail["outcome"] = outcome
	if res.UsageID != nil {
		if err := m.AI.SetRouteOutcome(ctx, *res.UsageID, dept, outcome); err != nil {
			return Decision{Detail: detail}, false, err
		}
	}
	if !matched {
		return Decision{Detail: detail}, false, nil
	}
	return Decision{DepartmentID: d.ID, Detail: detail}, true, nil
}
