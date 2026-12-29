package campaigns

import (
	"context"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
)

// ProgressOf says how far the current sending round is. Every recipient is
// in one part only: done, pending, or waiting for a later resend because
// Meta put the message off (131049, about a day). Those who wait do not hold
// the percentage back: with nobody else left it is 100 and ResendsOnly is
// set, while the campaign itself goes on until they were tried again.
func ProgressOf(status string, total int64, counts map[string]int64) realtime.CampaignProgress {
	open := counts["a_pending"]
	p := realtime.CampaignProgress{Total: max(counts["recipients"], total), Done: counts["recipients"] - open,
		RetryWaiting: min(counts["recipients_retry"]+counts["deferred"], open)}
	p.Pending = p.Total - p.Done - p.RetryWaiting
	if p.Total == 0 {
		return p
	}
	if p.Pending == 0 {
		p.Percent = 100
	} else {
		p.Percent = min(p.Done*100/(p.Done+p.Pending), 99)
	}
	switch status {
	case "completed", "cancelled", "failed":
	default:
		p.ResendsOnly = p.Pending == 0 && p.RetryWaiting > 0
	}
	return p
}

// progressPage is ProgressOf for several campaigns, with the time of the
// next resend where somebody waits for one.
func progressPage(ctx context.Context, q *db.Queries, cs []db.Campaign, counts map[uuid.UUID]map[string]int64) (map[uuid.UUID]realtime.CampaignProgress, error) {
	out := make(map[uuid.UUID]realtime.CampaignProgress, len(cs))
	var waiting []uuid.UUID
	for _, c := range cs {
		p := ProgressOf(c.Status, c.TotalRecipients, counts[c.ID])
		out[c.ID] = p
		if p.RetryWaiting > 0 {
			waiting = append(waiting, c.ID)
		}
	}
	if len(waiting) == 0 {
		return out, nil
	}
	next, err := q.CampaignNextResends(ctx, waiting)
	if err != nil {
		return nil, err
	}
	for _, n := range next {
		p, at, ready := out[n.CampaignID], n.NextAt.UTC(), n.ReadyAt.UTC()
		p.NextRetryAt, p.RetryReadyAt = &at, &ready
		out[n.CampaignID] = p
	}
	return out, nil
}

func progress(ctx context.Context, q *db.Queries, c db.Campaign, counts map[string]int64) (realtime.CampaignProgress, error) {
	out, err := progressPage(ctx, q, []db.Campaign{c}, map[uuid.UUID]map[string]int64{c.ID: counts})
	return out[c.ID], err
}

// Progress is how far campaign id is, with the time of its next resend.
func (s *Service) Progress(ctx context.Context, id uuid.UUID, status string, total int64, counts map[string]int64) (realtime.CampaignProgress, error) {
	return progress(ctx, s.q, db.Campaign{ID: id, Status: status, TotalRecipients: total}, counts)
}

// ProgressToAPI converts p for the REST API.
func ProgressToAPI(p realtime.CampaignProgress) *api.CampaignProgress {
	return &api.CampaignProgress{Total: p.Total, Done: p.Done, Pending: p.Pending, RetryWaiting: p.RetryWaiting,
		Percent: int(p.Percent), ResendsOnly: p.ResendsOnly, NextRetryAt: p.NextRetryAt, RetryReadyAt: p.RetryReadyAt}
}
