package campaigns

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Drafts another system leaves with an API key: a person checks and starts
// them (docs/CAMPAIGN_ANALYTICS.md "Drafts from another system").

// creator is who makes a campaign: a member or an API key.
func creator(ctx context.Context) (member, key *uuid.UUID) {
	p := principal.From(ctx)
	switch {
	case p == nil:
		return nil, nil
	case p.Kind == principal.KindAPIKey:
		return nil, &p.ID
	}
	return &p.ID, nil
}

// creatorKeys names the API keys that created cs, by campaign.
func creatorKeys(ctx context.Context, q *db.Queries, cs []db.Campaign) (map[uuid.UUID]*api.CampaignCreatorKey, error) {
	var ids []uuid.UUID
	for _, c := range cs {
		if c.CreatedByApiKey != nil {
			ids = append(ids, *c.CreatedByApiKey)
		}
	}
	if len(ids) == 0 {
		return nil, nil
	}
	rows, err := q.APIKeyNames(ctx, ids)
	if err != nil {
		return nil, err
	}
	names := make(map[uuid.UUID]string, len(rows))
	for _, k := range rows {
		names[k.ID] = k.Name
	}
	out := make(map[uuid.UUID]*api.CampaignCreatorKey, len(ids))
	for _, c := range cs {
		if c.CreatedByApiKey != nil {
			out[c.ID] = &api.CampaignCreatorKey{Id: *c.CreatedByApiKey, Name: names[*c.CreatedByApiKey]}
		}
	}
	return out, nil
}

// notifyDraft tells the people who may start campaigns that an API key left
// a draft (docs/NOTIFICATIONS.md).
func notifyDraft(ctx context.Context, tx pgx.Tx, c db.Campaign) error {
	p := principal.From(ctx)
	if c.CreatedByApiKey == nil || p == nil {
		return nil
	}
	return notify.Send(ctx, tx, notify.Event{Kind: notify.CampaignAwaitingApproval, Permission: "campaigns.start",
		Link: "/campaigns/" + c.ID.String(), Key: "campaign:awaiting_approval:" + c.ID.String(),
		Data:   map[string]string{"campaign_id": c.ID.String()},
		Params: map[string]string{"campaign": c.Name, "key": p.Name}})
}

// approvedByPerson refuses an API key without campaigns.start that changes a
// campaign somebody already scheduled or started: what goes out is what they
// saw. It locks the campaign, so nobody schedules it meanwhile.
func approvedByPerson(ctx context.Context, q *db.Queries, id uuid.UUID) error {
	p := principal.From(ctx)
	if p == nil || p.Kind != principal.KindAPIKey || p.Has("campaigns.start") {
		return nil
	}
	c, err := q.LockCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound("Campaign not found.")
	}
	if err != nil {
		return err
	}
	switch c.Status {
	case "scheduled", "preparing", "running", "paused", "paused_limit":
		return apperr.Conflict("CAMPAIGN_APPROVED", "The campaign was already scheduled or started; changing it needs an API key with campaigns.start.")
	}
	return nil
}

// announce emits the webhook event of a status change: scheduled,
// unscheduled or the end. campaign.started goes out with the first message
// (Dispatch).
func announce(ctx context.Context, tx pgx.Tx, c db.Campaign, kind string) error {
	switch kind {
	case "scheduled":
		return webhooks.CampaignChanged(ctx, tx, webhooks.TypeCampaignScheduled, c)
	case "unscheduled":
		return webhooks.CampaignChanged(ctx, tx, webhooks.TypeCampaignUnscheduled, c)
	}
	return webhooks.CampaignFinished(ctx, tx, c)
}
