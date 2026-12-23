package approvals

import (
	"context"
	"encoding/json"

	"github.com/furkanmeclis/messora-app-go/internal/api"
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
