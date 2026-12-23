package iys

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// ExtensionInstalled reports whether the İYS extension is installed (the
// campaign preflight's suggestion).
func (s *Service) ExtensionInstalled(ctx context.Context) (bool, error) {
	st, err := s.extensionState(ctx, tenant.ID(ctx))
	return st != entitlements.ExtNotInstalled, err
}

// RecordGateChoice records a member's answer to the İYS dialog in the
// company's audit log.
func (s *Service) RecordGateChoice(ctx context.Context, in api.IysGateChoiceRequest) error {
	switch in.Choice {
	case "install", "consented_only", "dismissed":
	default:
		return apperr.Validation("choice", "Choose install, consented_only or dismissed")
	}
	version := strings.TrimSpace(in.TextVersion)
	if version == "" {
		return apperr.Validation("text_version", "Required")
	}
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		changes := map[string]any{"choice": string(in.Choice), "text_version": version}
		if in.Unconsented != nil {
			changes["unconsented"] = *in.Unconsented
		}
		var entity *uuid.UUID
		if in.CampaignId != nil {
			if _, err := q.GetCampaign(ctx, *in.CampaignId); errors.Is(err, pgx.ErrNoRows) {
				return apperr.NotFound("Campaign not found.")
			} else if err != nil {
				return err
			}
			changes["campaign_id"] = in.CampaignId.String()
			entity = in.CampaignId
		}
		return audit.Record(ctx, q, audit.Entry{Action: "iys.gate_choice", EntityType: "campaign", EntityID: entity, Changes: changes})
	})
}
