package approvals

import (
	"context"
	"encoding/json"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// TemplateCreate is the template.create action: an approved request
// submits the stored template to Meta's review as the requester.
type TemplateCreate struct {
	// Submit sends the template (the channels handler's SubmitTemplate);
	// ctx carries the requester's principal.
	Submit func(ctx context.Context, in api.CreateTemplateRequest) (api.Template, error)
}

// Type implements Action.
func (TemplateCreate) Type() string { return TypeTemplateCreate }

// Execute implements Action.
func (a TemplateCreate) Execute(ctx context.Context, _ *principal.Principal, payload json.RawMessage) (json.RawMessage, error) {
	var in api.CreateTemplateRequest
	if err := json.Unmarshal(payload, &in); err != nil {
		return nil, err
	}
	t, err := a.Submit(ctx, in)
	if err != nil {
		return nil, err
	}
	return json.Marshal(t)
}

// TemplateApproval is the check of template creation (the channels
// handler's TemplateApproval): when p needs approval the template is
// recorded as a pending request and returned; nil when p may submit.
func (s *Service) TemplateApproval(ctx context.Context, p *principal.Principal, in api.CreateTemplateRequest) (*api.ApprovalRequest, error) {
	need, err := s.Needed(ctx, p, TypeTemplateCreate)
	if err != nil || !need {
		return nil, err
	}
	payload, err := json.Marshal(in)
	if err != nil {
		return nil, err
	}
	r, err := s.RequestNow(ctx, p, TypeTemplateCreate, in.Name+" ("+in.Language+")", payload)
	if err != nil {
		return nil, err
	}
	out, err := s.ToAPI(ctx, r)
	return &out, err
}

// TemplateUpdate is the template.update action: an approved request sends
// the stored edit of a submitted template to Meta as the requester.
type TemplateUpdate struct {
	// Submit sends the edit (the channels handler's ResubmitTemplate).
	Submit func(ctx context.Context, id uuid.UUID, in api.UpdateTemplateRequest) (api.Template, error)
}

// templateUpdatePayload is what a template.update request stores. The
// name, language and category are for whoever decides.
type templateUpdatePayload struct {
	TemplateID uuid.UUID `json:"template_id"`
	Name       string    `json:"name"`
	Language   string    `json:"language"`
	api.UpdateTemplateRequest
}

// Type implements Action.
func (TemplateUpdate) Type() string { return TypeTemplateUpdate }

// Execute implements Action.
func (a TemplateUpdate) Execute(ctx context.Context, _ *principal.Principal, payload json.RawMessage) (json.RawMessage, error) {
	var in templateUpdatePayload
	if err := json.Unmarshal(payload, &in); err != nil {
		return nil, err
	}
	t, err := a.Submit(ctx, in.TemplateID, in.UpdateTemplateRequest)
	if err != nil {
		return nil, err
	}
	return json.Marshal(t)
}

// TemplateEditApproval is TemplateApproval for the edit of the submitted
// template t. "Always allow" is one rule for creating and editing: it is
// kept under template.create.
func (s *Service) TemplateEditApproval(ctx context.Context, p *principal.Principal, t db.MessageTemplate, in api.UpdateTemplateRequest) (*api.ApprovalRequest, error) {
	need, err := s.Needed(ctx, p, TypeTemplateCreate)
	if err != nil || !need {
		return nil, err
	}
	if in.Category == nil {
		c := api.UpdateTemplateRequestCategory(t.Category)
		in.Category = &c
	}
	payload, err := json.Marshal(templateUpdatePayload{TemplateID: t.ID, Name: t.Name, Language: t.Language, UpdateTemplateRequest: in})
	if err != nil {
		return nil, err
	}
	r, err := s.RequestNow(ctx, p, TypeTemplateUpdate, t.Name+" ("+t.Language+")", payload)
	if err != nil {
		return nil, err
	}
	out, err := s.ToAPI(ctx, r)
	return &out, err
}
