package answerreview

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/region"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The platform admin's side: the switch for everybody and the permits of
// companies in Europe.

func reasonOf(reason string) (string, error) {
	reason = strings.TrimSpace(reason)
	if reason == "" || len([]rune(reason)) > 500 {
		return "", apperr.Validation("reason", "Say why (1–500 characters)")
	}
	return reason, nil
}

// Platform is the switch and the companies with a permit.
func (s *Service) Platform(ctx context.Context) (api.PlatformAnswerReviews, error) {
	var out api.PlatformAnswerReviews
	err := s.o.PlatformTx(ctx, func(q *db.Queries) error {
		ctx := tenant.Platform(ctx)
		raw, err := q.GetPlatformSetting(ctx, platformKey)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		out.EnabledAt = readSwitch(raw)
		out.Enabled = out.EnabledAt != nil
		rows, err := q.ListAnswerReviewPermits(ctx)
		if err != nil {
			return err
		}
		out.Permits = make([]api.PlatformAnswerReviewPermit, len(rows))
		for i, r := range rows {
			out.Permits[i] = api.PlatformAnswerReviewPermit{TenantId: r.TenantID, TenantName: r.TenantName, TenantSlug: r.TenantSlug, Country: r.Country,
				Reason: r.Reason, CreatedAt: r.CreatedAt}
		}
		return nil
	})
	return out, err
}

// SetPlatform switches the reviews for every company. Answers written while
// they were off are never reviewed.
func (s *Service) SetPlatform(ctx context.Context, on bool, reason string) (api.PlatformAnswerReviews, error) {
	reason, err := reasonOf(reason)
	if err != nil {
		return api.PlatformAnswerReviews{}, err
	}
	err = s.o.PlatformTx(ctx, func(q *db.Queries) error {
		ctx := tenant.Platform(ctx)
		raw, err := q.GetPlatformSetting(ctx, platformKey)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		was := readSwitch(raw) != nil
		if was == on {
			return nil
		}
		var v platformSwitch
		if on {
			now := s.now()
			v.EnabledAt = &now
		}
		b, err := json.Marshal(v)
		if err != nil {
			return err
		}
		if err := q.UpsertPlatformSetting(ctx, db.UpsertPlatformSettingParams{Key: platformKey, Value: b}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "answer_review.platform_update", EntityType: "platform_settings",
			Changes: map[string]any{"enabled": []bool{was, on}, "reason": reason}})
	})
	if err != nil {
		return api.PlatformAnswerReviews{}, err
	}
	return s.Platform(ctx)
}

// TenantState is a company's switches and permit.
func (s *Service) TenantState(ctx context.Context, company uuid.UUID) (api.PlatformTenantAnswerReviews, error) {
	var out api.PlatformTenantAnswerReviews
	err := s.o.PlatformTx(ctx, func(q *db.Queries) error {
		ctx := tenant.Platform(ctx)
		if err := q.SetTenantLocal(ctx, company.String()); err != nil {
			return err
		}
		r, err := q.AnswerReviewGate(ctx, company)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("No such company")
		}
		out = api.PlatformTenantAnswerReviews{Country: r.Country, PermitNeeded: region.Europe(r.Country), Permitted: r.PermittedAt != nil,
			PermittedAt: r.PermittedAt, Enabled: r.EnabledAt != nil, Managers: r.ManagersAt != nil}
		return err
	})
	return out, err
}

// Permit gives or ends a company's permit, in both audit logs.
func (s *Service) Permit(ctx context.Context, company uuid.UUID, permitted bool, reason string) (api.PlatformTenantAnswerReviews, error) {
	reason, err := reasonOf(reason)
	if err != nil {
		return api.PlatformTenantAnswerReviews{}, err
	}
	before, err := s.TenantState(ctx, company)
	if err != nil || before.Permitted == permitted {
		return before, err
	}
	err = s.o.PlatformTx(ctx, func(q *db.Queries) error {
		ctx := tenant.Platform(ctx)
		if permitted {
			var by *uuid.UUID
			if p := principal.From(ctx); p != nil {
				by = &p.ID
			}
			if err := q.PermitAnswerReviews(ctx, db.PermitAnswerReviewsParams{TenantID: company, Reason: reason, CreatedBy: by}); err != nil {
				return err
			}
		} else if _, err := q.EndAnswerReviewPermit(ctx, company); err != nil {
			return err
		}
		e := audit.Entry{Action: "answer_review.permit_update", EntityType: "tenant", EntityID: &company,
			Changes: map[string]any{"permitted": permitted, "reason": reason}}
		if err := q.SetTenantLocal(ctx, company.String()); err != nil {
			return err
		}
		if err := audit.RecordInTenant(ctx, q, e); err != nil {
			return err
		}
		e.Tenant = &company
		return audit.Record(ctx, q, e)
	})
	if err != nil {
		return api.PlatformTenantAnswerReviews{}, err
	}
	return s.TenantState(ctx, company)
}
