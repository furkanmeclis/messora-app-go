package privacy

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The platform admin panel's side: reads across companies with the
// platform role; every decision runs in a transaction scoped to the
// request's company and is recorded in both audit logs.

func admin(ctx context.Context) (*principal.Principal, error) {
	p := principal.From(ctx)
	if p == nil || !p.Platform {
		return nil, apperr.Unauthorized("UNAUTHORIZED", "Authentication required")
	}
	return p, nil
}

// PlatformList lists the requests of every company.
func (s *Service) PlatformList(ctx context.Context, p api.ListPlatformDataRequestsParams) ([]api.DataRequest, error) {
	if _, err := admin(ctx); err != nil {
		return nil, err
	}
	c := pctx(ctx)
	var params db.PlatformListDataRequestsParams
	if p.Status != nil {
		params.Status = ptr(string(*p.Status))
	}
	if p.Kind != nil {
		params.Kind = ptr(string(*p.Kind))
	}
	params.TenantID = p.TenantId
	rows, err := s.q.PlatformListDataRequests(c, params)
	if err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, len(rows))
	for i, r := range rows {
		ids[i] = r.DataRequest.ID
	}
	events, err := s.q.ListDataRequestEvents(c, ids)
	if err != nil {
		return nil, err
	}
	out := make([]api.DataRequest, len(rows))
	for i, r := range rows {
		out[i] = s.view(r.DataRequest, events, true, r.TenantName, r.TenantSlug)
	}
	return out, nil
}

// PlatformGet returns one request.
func (s *Service) PlatformGet(ctx context.Context, id uuid.UUID) (api.DataRequest, error) {
	if _, err := admin(ctx); err != nil {
		return api.DataRequest{}, err
	}
	c := pctx(ctx)
	r, err := s.q.PlatformGetDataRequest(c, id)
	if noRows(err) {
		return api.DataRequest{}, notFound()
	}
	if err != nil {
		return api.DataRequest{}, err
	}
	events, err := s.q.ListDataRequestEvents(c, []uuid.UUID{id})
	if err != nil {
		return api.DataRequest{}, err
	}
	return s.view(r.DataRequest, events, true, r.TenantName, r.TenantSlug), nil
}

// Approve approves a waiting request: an export is queued, an
// anonymization or deletion starts its cooling-off period.
func (s *Service) Approve(ctx context.Context, id uuid.UUID, note string) (api.DataRequest, error) {
	return s.decide(ctx, id, true, strings.TrimSpace(note))
}

// Reject rejects a waiting request with a reason the company sees.
func (s *Service) Reject(ctx context.Context, id uuid.UUID, reason string) (api.DataRequest, error) {
	reason = strings.TrimSpace(reason)
	if len([]rune(reason)) < 3 {
		return api.DataRequest{}, apperr.Validation("reason", "Give the company a reason")
	}
	return s.decide(ctx, id, false, reason)
}

func (s *Service) decide(ctx context.Context, id uuid.UUID, approve bool, note string) (api.DataRequest, error) {
	p, err := admin(ctx)
	if err != nil {
		return api.DataRequest{}, err
	}
	c := pctx(ctx)
	cur, err := s.q.PlatformGetDataRequest(c, id)
	if noRows(err) {
		return api.DataRequest{}, notFound()
	}
	if err != nil {
		return api.DataRequest{}, err
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.DataRequest{}, err
	}
	now := s.now()
	params := db.DecideDataRequestParams{ID: id, DecidedBy: &p.ID, DecisionReason: clip(note, 2000), Status: StatusRejected}
	if approve {
		params.Status, params.RunAfter = StatusQueued, &now
		if cur.DataRequest.Kind != KindExport {
			end := now.Add(time.Duration(st.CoolingOffDays) * 24 * time.Hour)
			params.Status, params.RunAfter = StatusCoolingOff, &end
		}
	}
	var r db.DataRequest
	err = s.tenantTx(ctx, cur.DataRequest.TenantID, func(ctx context.Context, q *db.Queries) error {
		var err error
		r, err = q.DecideDataRequest(ctx, params)
		if noRows(err) {
			return apperr.Conflict("DATA_REQUEST_DECIDED", "The request is no longer waiting for a decision.")
		}
		if err != nil {
			return err
		}
		if !approve {
			return event(ctx, q, r, "rejected", "admin", p, note, nil)
		}
		if err := event(ctx, q, r, "approved", "admin", p, note, nil); err != nil {
			return err
		}
		if r.Status == StatusCoolingOff {
			return event(ctx, q, r, "cooling_off_started", "system", nil, "", map[string]any{"run_after": r.RunAfter, "days": st.CoolingOffDays})
		}
		return nil
	})
	if err != nil {
		return api.DataRequest{}, err
	}
	switch {
	case !approve:
		s.mailCustomer(ctx, r, templates.DataRequestRejected, note)
	case r.Status == StatusCoolingOff:
		s.mailCustomer(ctx, r, templates.DataRequestCoolingOff, "")
	default:
		s.mailCustomer(ctx, r, templates.DataRequestApproved, "")
		s.start(ctx, r)
	}
	return s.PlatformGet(ctx, id)
}

// SaveSettings replaces the data request settings.
func (s *Service) SaveSettings(ctx context.Context, v api.DataRequestSettings) (api.DataRequestSettings, error) {
	if _, err := admin(ctx); err != nil {
		return v, err
	}
	if err := validateSettings(v); err != nil {
		return v, err
	}
	raw, _ := json.Marshal(v)
	c := pctx(ctx)
	err := s.tx(c, func(q *db.Queries) error {
		if err := q.UpsertPlatformSetting(c, db.UpsertPlatformSettingParams{Key: SettingKey, Value: raw}); err != nil {
			return err
		}
		return audit.Record(c, q, audit.Entry{Action: "platform.data_request_settings_update", EntityType: "platform_settings",
			Changes: map[string]any{"auto_approve_exports": v.AutoApproveExports, "cooling_off_days": v.CoolingOffDays,
				"export_link_days": v.ExportLinkDays}})
	})
	return v, err
}

// PlatformSettings are the settings for the admin panel.
func (s *Service) PlatformSettings(ctx context.Context) (api.DataRequestSettings, error) {
	if _, err := admin(ctx); err != nil {
		return api.DataRequestSettings{}, err
	}
	return s.Settings(pctx(ctx))
}
