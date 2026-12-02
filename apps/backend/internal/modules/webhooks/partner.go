package webhooks

import (
	"context"
	"errors"
	"fmt"
	"slices"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The Partner API's events live in an endpoint's event_types next to the
// workspace's other events, so fan-out and delivery treat them alike. The
// workspace's webhook operations show and change only the other events
// (their WebhookEventType enum); the /partner/webhook-endpoints
// operations change the Partner API's ones.

// SplitTypes returns an endpoint's standard and Partner API event types.
func SplitTypes(all []string) (standard, partner []string) {
	standard, partner = []string{}, []string{}
	for _, t := range all {
		if KnownPartner(t) {
			partner = append(partner, t)
		} else {
			standard = append(standard, t)
		}
	}
	return standard, partner
}

func sortedSet(in []string) []string {
	out := slices.Clone(in)
	slices.Sort(out)
	return slices.Compact(out)
}

// partnerTypes validates Partner API event types (may be empty).
func partnerTypes(in []string) ([]string, error) {
	for _, t := range in {
		if !KnownPartner(t) {
			return nil, apperr.Validation("event_types", fmt.Sprintf("Unknown Partner API event type %q.", t))
		}
	}
	return sortedSet(in), nil
}

// standardTypes validates the workspace's other event types (may be empty).
func standardTypes(in []string) ([]string, error) {
	for _, t := range in {
		if !Known(t) {
			return nil, apperr.Validation("standard_event_types", fmt.Sprintf("Unknown event type %q.", t))
		}
	}
	return sortedSet(in), nil
}

func (s *Service) requirePartner(ctx context.Context) error {
	plan, err := s.plan(ctx)
	if err != nil {
		return err
	}
	return plan.Require(entitlements.Partner)
}

// CreatePartner registers an endpoint for Partner API events (partner),
// the workspace's other events (standard) or both.
func (s *Service) CreatePartner(ctx context.Context, in EndpointInput, partner, standard []string, actor *uuid.UUID) (db.WebhookEndpoint, string, error) {
	if err := s.requirePartner(ctx); err != nil {
		return db.WebhookEndpoint{}, "", err
	}
	if in.URL == nil {
		return db.WebhookEndpoint{}, "", apperr.Validation("url", "url is required.")
	}
	pt, err := partnerTypes(partner)
	if err != nil {
		return db.WebhookEndpoint{}, "", err
	}
	st, err := standardTypes(standard)
	if err != nil {
		return db.WebhookEndpoint{}, "", err
	}
	all := sortedSet(append(pt, st...))
	if len(all) == 0 {
		return db.WebhookEndpoint{}, "", apperr.Validation("event_types", "Choose at least one event.")
	}
	return s.create(ctx, in, all, actor)
}

// SetPartnerEvents replaces an endpoint's Partner API events and, when
// standard is not nil, its other events too. At least one must remain.
func (s *Service) SetPartnerEvents(ctx context.Context, id uuid.UUID, partner []string, standard *[]string) (db.WebhookEndpoint, error) {
	if err := s.requirePartner(ctx); err != nil {
		return db.WebhookEndpoint{}, err
	}
	pt, err := partnerTypes(partner)
	if err != nil {
		return db.WebhookEndpoint{}, err
	}
	var st []string
	if standard != nil {
		if st, err = standardTypes(*standard); err != nil {
			return db.WebhookEndpoint{}, err
		}
	}
	var ep db.WebhookEndpoint
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		cur, err := q.GetWebhookEndpoint(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Webhook endpoint not found.")
		}
		if err != nil {
			return err
		}
		if standard == nil {
			st, _ = SplitTypes(cur.EventTypes)
		}
		all := sortedSet(append(slices.Clone(pt), st...))
		if len(all) == 0 {
			return apperr.Validation("event_types", "Choose at least one event.")
		}
		ep, err = q.UpdateWebhookEndpoint(ctx, db.UpdateWebhookEndpointParams{ID: id, EventTypes: all})
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "webhook.update", EntityType: "webhook_endpoint", EntityID: &id,
			Changes: map[string]any{"event_types": all}})
	})
	return ep, err
}
