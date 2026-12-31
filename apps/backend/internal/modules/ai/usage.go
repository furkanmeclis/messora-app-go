package ai

import (
	"context"
	"net/http"
	"slices"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// Usage summary groups.
var usageGroups = []string{"purpose", "campaign", "department", "day"}

// maxUsageRange bounds a summary's date range.
const maxUsageRange = 400 * 24 * time.Hour

// UsageGroup is one row of a usage summary.
type UsageGroup struct {
	Key, Label string
	Row        db.AIUsageSummaryRow
}

// UsageSummary is AI usage between two instants.
type UsageSummary struct {
	From, To    time.Time
	GroupBy     string
	Totals      db.AIUsageSummaryRow
	Escalations int64
	// Reasons say why the AI handed over, most frequent first.
	Reasons         []db.AIEscalationReasonsRow
	AIConversations int64
	// HandoffRate = Escalations / AIConversations (nil without AI
	// conversations).
	HandoffRate *float64
	Groups      []UsageGroup
}

// Summary computes the usage metrics of [from, to) grouped by groupBy in
// time zone tz (day groups).
func (s *Service) Summary(ctx context.Context, from, to time.Time, groupBy, tz string) (UsageSummary, error) {
	return s.SummaryOf(ctx, from, to, groupBy, tz, "")
}

// SummaryOf is Summary of one purpose ("" = all).
func (s *Service) SummaryOf(ctx context.Context, from, to time.Time, groupBy, tz, purpose string) (UsageSummary, error) {
	if groupBy == "" {
		groupBy = "day"
	}
	if !slices.Contains(usageGroups, groupBy) {
		return UsageSummary{}, &FieldError{"group_by", "Group by purpose, campaign, department or day."}
	}
	var only *string
	if purpose != "" {
		if !slices.Contains(purposes, purpose) {
			return UsageSummary{}, &FieldError{"purpose", "Unknown purpose."}
		}
		only = &purpose
	}
	if !to.After(from) || to.Sub(from) > maxUsageRange {
		return UsageSummary{}, &FieldError{"to", "to must be after from, at most 400 days later."}
	}
	if tz == "" {
		tz = "UTC"
	}
	if _, err := time.LoadLocation(tz); err != nil {
		return UsageSummary{}, &FieldError{"tz", "Unknown time zone."}
	}
	out := UsageSummary{From: from, To: to, GroupBy: groupBy}
	tot, err := s.q.AIUsageSummary(ctx, db.AIUsageSummaryParams{GroupBy: "total", TimeZone: tz, FromAt: from, ToAt: to, Purpose: only})
	if err != nil {
		return out, err
	}
	if len(tot) == 1 {
		out.Totals = tot[0]
	}
	out.AIConversations = out.Totals.AiConversations
	if out.Escalations, err = s.q.CountAIEscalations(ctx, db.CountAIEscalationsParams{FromAt: from, ToAt: to}); err != nil {
		return out, err
	}
	if out.Reasons, err = s.q.AIEscalationReasons(ctx, db.AIEscalationReasonsParams{FromAt: from, ToAt: to}); err != nil {
		return out, err
	}
	if out.AIConversations > 0 {
		r := float64(out.Escalations) / float64(out.AIConversations)
		out.HandoffRate = &r
	}
	rows, err := s.q.AIUsageSummary(ctx, db.AIUsageSummaryParams{GroupBy: groupBy, TimeZone: tz, FromAt: from, ToAt: to, Purpose: only})
	if err != nil {
		return out, err
	}
	labels, err := s.usageLabels(ctx, groupBy, rows)
	if err != nil {
		return out, err
	}
	for _, r := range rows {
		out.Groups = append(out.Groups, UsageGroup{Key: r.Key, Label: labels[r.Key], Row: r})
	}
	return out, nil
}

// usageLabels names the group keys: campaign and department names; other
// keys are their own label. An empty campaign key is AI work outside
// campaigns.
func (s *Service) usageLabels(ctx context.Context, groupBy string, rows []db.AIUsageSummaryRow) (map[string]string, error) {
	labels := map[string]string{}
	for _, r := range rows {
		labels[r.Key] = r.Key
	}
	switch groupBy {
	case "campaign":
		var ids []uuid.UUID
		for _, r := range rows {
			if id, err := uuid.Parse(r.Key); err == nil {
				ids = append(ids, id)
			}
		}
		names, err := s.q.CampaignNames(ctx, ids)
		if err != nil {
			return nil, err
		}
		for _, n := range names {
			labels[n.ID.String()] = n.Name
		}
		if _, ok := labels[""]; ok {
			labels[""] = "outside_campaigns"
		}
	case "department":
		var ids []uuid.UUID
		for _, r := range rows {
			if id, err := uuid.Parse(r.Key); err == nil {
				ids = append(ids, id)
			}
		}
		names, err := s.q.AIUsageDepartmentNames(ctx, ids)
		if err != nil {
			return nil, err
		}
		for _, n := range names {
			labels[n.ID.String()] = n.Name
		}
		if _, ok := labels[""]; ok {
			labels[""] = "no_department"
		}
	}
	return labels, nil
}

// totalsToAPI is what a company reads of its usage: requests and credits,
// never the model, tokens or cost.
func totalsToAPI(r db.AIUsageSummaryRow) api.AIUsageTotals {
	return api.AIUsageTotals{Requests: r.Requests, Replies: r.Replies, Failed: r.Failed,
		Credits: CreditsToAPI(r.Credits), AvgLatencyMs: float32(r.AvgLatencyMs), UnsureCount: r.UnsureCount}
}

// CreditsToAPI converts millicredits to AI credits.
func CreditsToAPI(m int64) float64 { return float64(m) / 1000 }

// GetAIUsageSummary implements api.ServerInterface.
func (h *Handler) GetAIUsageSummary(w http.ResponseWriter, r *http.Request, p api.GetAIUsageSummaryParams) {
	group, tz, purpose := "", "", ""
	if p.GroupBy != nil {
		group = string(*p.GroupBy)
	}
	if p.Purpose != nil {
		purpose = string(*p.Purpose)
	}
	if p.Tz != nil {
		tz = *p.Tz
	}
	sum, err := h.svc.SummaryOf(r.Context(), p.From, p.To, group, tz, purpose)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := api.AIUsageSummary{From: sum.From, To: sum.To, GroupBy: sum.GroupBy, Totals: totalsToAPI(sum.Totals),
		AiConversations: sum.AIConversations, Escalations: sum.Escalations, Groups: []api.AIUsageGroup{}}
	if sum.HandoffRate != nil {
		v := float32(*sum.HandoffRate)
		out.HandoffRate = &v
	}
	reasons := make([]api.AIEscalationReason, len(sum.Reasons))
	for i, r := range sum.Reasons {
		reasons[i] = api.AIEscalationReason{Reason: r.Reason, Count: r.Escalations}
	}
	out.EscalationReasons = &reasons
	for _, g := range sum.Groups {
		t := totalsToAPI(g.Row)
		out.Groups = append(out.Groups, api.AIUsageGroup{Key: g.Key, Label: g.Label, Requests: t.Requests, Replies: t.Replies,
			Failed: t.Failed, Credits: t.Credits, AvgLatencyMs: t.AvgLatencyMs, UnsureCount: t.UnsureCount})
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
