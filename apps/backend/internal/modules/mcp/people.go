package mcp

import (
	"context"
	"encoding/json"
	"strings"
)

// People is how many people a call reaches, for the approval card: starting,
// resuming or cancelling a campaign, changing a consent, and changes to many
// records at once.
type People struct {
	// Count is the number, nil when it could not be read: the card then says
	// that it is not known, instead of nothing.
	Count *int64 `json:"count"`
}

// Reads behind a count, called as the member.
var (
	campaignTool  = &Tool{Method: "GET", Path: "/campaigns/{campaignId}", pathParams: []string{"campaignId"}}
	preflightTool = &Tool{Method: "POST", Path: "/campaigns/preflight", bodyProps: []string{"audience", "phone_number_id", "template_name", "template_language"}}
	resumeTool    = &Tool{Method: "POST", Path: "/campaigns/{campaignId}/resume-preview", pathParams: []string{"campaignId"},
		bodyProps: []string{"priority", "max_mps", "clear_max_mps"}}
	assigneesTool = &Tool{Method: "GET", Path: "/conversations/assignees", queryParams: []string{"include_inactive"}}
)

// peopleOf counts the people a call of t with args reaches; nil for a tool
// whose card names its one record anyway.
func (s *Service) peopleOf(ctx context.Context, t *Tool, args map[string]any) *People {
	switch strings.ToLower(t.Op[:1]) + t.Op[1:] {
	case "bulkContacts", "restoreContacts":
		return &People{Count: distinct(args["ids"])}
	case "recordConsent":
		one := int64(1)
		return &People{Count: &one}
	case "startCampaign":
		return &People{Count: s.campaignStarts(ctx, args)}
	case "resumeCampaign":
		var p struct {
			Eligible *int64 `json:"eligible"`
		}
		s.ask(ctx, resumeTool, args, &p)
		return &People{Count: p.Eligible}
	case "cancelCampaign":
		var c struct {
			Status   string `json:"status"`
			Progress *struct {
				Total int64 `json:"total"`
				Done  int64 `json:"done"`
			} `json:"progress"`
		}
		if !s.ask(ctx, campaignTool, args, &c) {
			return &People{}
		}
		// Its recipients are only known once it starts: until then, those it
		// would be sent to.
		if c.Status == "draft" || c.Status == "scheduled" {
			return &People{Count: s.campaignStarts(ctx, args)}
		}
		if c.Progress == nil {
			return &People{}
		}
		left := max(c.Progress.Total-c.Progress.Done, 0)
		return &People{Count: &left}
	case "handOverConversations":
		return &People{Count: s.openConversations(ctx, args["from_user_id"])}
	}
	return nil
}

// campaignStarts is how many people a draft campaign would be sent to now.
func (s *Service) campaignStarts(ctx context.Context, args map[string]any) *int64 {
	var c map[string]any
	if !s.ask(ctx, campaignTool, args, &c) {
		return nil
	}
	var p struct {
		Eligible *int64 `json:"eligible"`
	}
	s.ask(ctx, preflightTool, c, &p)
	return p.Eligible
}

// openConversations is how many open conversations member has.
func (s *Service) openConversations(ctx context.Context, member any) *int64 {
	var list []struct {
		ID   string `json:"id"`
		Open int64  `json:"open"`
	}
	if !s.ask(ctx, assigneesTool, map[string]any{"include_inactive": true}, &list) {
		return nil
	}
	for _, a := range list {
		if a.ID == member {
			return &a.Open
		}
	}
	return nil
}

// ask reads data with t into dst.
func (s *Service) ask(ctx context.Context, t *Tool, args map[string]any, dst any) bool {
	out := s.Invoke(ctx, t, args)
	raw, ok := out.Structured["data"].(json.RawMessage)
	return !out.IsError && ok && json.Unmarshal(raw, dst) == nil
}

// distinct counts the different ids of a list.
func distinct(v any) *int64 {
	list, ok := v.([]any)
	if !ok {
		return nil
	}
	seen := map[any]bool{}
	for _, e := range list {
		if id, ok := e.(string); ok {
			seen[id] = true
		}
	}
	n := int64(len(seen))
	return &n
}
