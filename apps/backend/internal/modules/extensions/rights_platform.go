package extensions

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The platform admin's per-company override (spec §5.1): a right of
// source admin for one company, with an optional end, and its early end.

var (
	errTenantNotFound = apperr.NotFound("Company not found.")
	errRightNotFound  = apperr.NotFound("No running right given by the admin with this id.")
)

// checkReason trims a reason and refuses one outside 3–500 characters.
func checkReason(reason string) (string, error) {
	r := strings.TrimSpace(reason)
	if n := len([]rune(r)); n < 3 || n > 500 {
		return "", apperr.Validation("reason", "A reason is 3 to 500 characters.")
	}
	return r, nil
}

// checkGrant refuses a grant of an unknown extension or one that ends
// before now (nil end: for good).
func checkGrant(key string, ends *time.Time, known map[string]version, now time.Time) error {
	if _, ok := known[key]; !ok {
		return apperr.Validation("extension", "No such extension.")
	}
	if ends != nil && !ends.After(now) {
		return apperr.Validation("ends_at", "The end must be in the future.")
	}
	return nil
}

func rightToAPI(r db.TenantExtensionRight, now time.Time) api.PlatformExtensionRight {
	out := api.PlatformExtensionRight{Id: r.ID, Extension: r.ExtensionKey, Source: api.PlatformExtensionRightSource(r.Source),
		StartsAt: r.StartsAt, EndsAt: r.EndsAt, CancelAtPeriodEnd: r.CancelAtPeriodEnd, Note: r.Note, CreatedAt: r.CreatedAt,
		Active: !r.StartsAt.After(now) && (r.EndsAt == nil || r.EndsAt.After(now))}
	if r.Model != nil {
		m := api.PlatformExtensionRightModel(*r.Model)
		out.Model = &m
	}
	return out
}

// TenantRights lists one company's rights, newest first.
func (s *Service) TenantRights(ctx context.Context, tenantID uuid.UUID) ([]api.PlatformExtensionRight, error) {
	ctx = tenant.Platform(ctx)
	if _, err := s.q.GetTenant(ctx, tenantID); errors.Is(err, pgx.ErrNoRows) {
		return nil, errTenantNotFound
	} else if err != nil {
		return nil, err
	}
	rows, err := s.q.ListTenantRightsPlatform(ctx, tenantID)
	if err != nil {
		return nil, err
	}
	now := time.Now()
	out := make([]api.PlatformExtensionRight, 0, len(rows))
	for _, r := range rows {
		out = append(out, rightToAPI(r, now))
	}
	return out, nil
}

// GrantRight gives one company an extension from now until ends (nil: for
// good), whatever its plan offers. Both audit logs record it with the
// reason; the company's cached plan is dropped at once.
func (s *Service) GrantRight(ctx context.Context, tenantID uuid.UUID, req api.GrantExtensionRightRequest) (api.PlatformExtensionRight, error) {
	ctx = tenant.Platform(ctx)
	reason, err := checkReason(req.Reason)
	if err != nil {
		return api.PlatformExtensionRight{}, err
	}
	now := time.Now()
	actor := memberID(principal.From(ctx))
	var out api.PlatformExtensionRight
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		if _, err := q.GetTenant(ctx, tenantID); errors.Is(err, pgx.ErrNoRows) {
			return errTenantNotFound
		} else if err != nil {
			return err
		}
		known, err := liveManifests(ctx, q)
		if err != nil {
			return err
		}
		if err := checkGrant(req.Extension, req.EndsAt, known, now); err != nil {
			return err
		}
		if err := q.SetTenantLocal(ctx, tenantID.String()); err != nil {
			return err
		}
		right, err := q.InsertRight(ctx, db.InsertRightParams{ExtensionKey: req.Extension, Source: "admin", StartsAt: now, EndsAt: req.EndsAt,
			Discount: []byte(`{}`), Note: reason, CreatedBy: actor})
		if err != nil {
			return err
		}
		ch := map[string]any{"extension": req.Extension, "ends_at": req.EndsAt, "reason": reason}
		if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: "extension.admin_grant", EntityType: "extension_right", EntityID: &right.ID,
			Changes: ch}); err != nil {
			return err
		}
		if err := q.SetTenantLocal(ctx, ""); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "tenant.extension_grant", EntityType: "extension_right", EntityID: &right.ID,
			Tenant: &tenantID, Changes: ch}); err != nil {
			return err
		}
		out = rightToAPI(right, now)
		return nil
	})
	if err != nil {
		return api.PlatformExtensionRight{}, err
	}
	s.invalidateTenant(tenantID)
	return out, nil
}

// RevokeRight ends a running right of source admin now (the row stays).
func (s *Service) RevokeRight(ctx context.Context, tenantID, rightID uuid.UUID, req api.RevokeExtensionRightRequest) (api.PlatformExtensionRight, error) {
	ctx = tenant.Platform(ctx)
	reason, err := checkReason(req.Reason)
	if err != nil {
		return api.PlatformExtensionRight{}, err
	}
	now := time.Now()
	var out api.PlatformExtensionRight
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		if _, err := q.GetTenant(ctx, tenantID); errors.Is(err, pgx.ErrNoRows) {
			return errTenantNotFound
		} else if err != nil {
			return err
		}
		if err := q.SetTenantLocal(ctx, tenantID.String()); err != nil {
			return err
		}
		right, err := q.EndAdminRight(ctx, db.EndAdminRightParams{ID: rightID, At: now})
		if errors.Is(err, pgx.ErrNoRows) {
			return errRightNotFound
		}
		if err != nil {
			return err
		}
		ch := map[string]any{"extension": right.ExtensionKey, "ends_at": right.EndsAt, "reason": reason}
		if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: "extension.admin_revoke", EntityType: "extension_right", EntityID: &right.ID,
			Changes: ch}); err != nil {
			return err
		}
		if err := q.SetTenantLocal(ctx, ""); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "tenant.extension_revoke", EntityType: "extension_right", EntityID: &right.ID,
			Tenant: &tenantID, Changes: ch}); err != nil {
			return err
		}
		out = rightToAPI(right, now)
		return nil
	})
	if err != nil {
		return api.PlatformExtensionRight{}, err
	}
	s.invalidateTenant(tenantID)
	return out, nil
}

// invalidateTenant drops one company's cached plan (entitlements
// DBProvider.Invalidate), as every other write of its rights does.
func (s *Service) invalidateTenant(id uuid.UUID) {
	if s.invalidatePlan != nil {
		s.invalidatePlan(id)
	}
}

// PlanExtensions is a plan's matrix row as the companies see it: the
// stored cell, else the manifest's default, for every published
// extension.
func (s *Service) PlanExtensions(ctx context.Context, planKey string) (api.PlatformPlanExtensions, error) {
	ctx = tenant.Platform(ctx)
	if _, err := s.q.GetPlan(ctx, planKey); errors.Is(err, pgx.ErrNoRows) {
		return api.PlatformPlanExtensions{}, errPlanNotFound
	} else if err != nil {
		return api.PlatformPlanExtensions{}, err
	}
	manifests, err := liveManifests(ctx, s.q)
	if err != nil {
		return api.PlatformPlanExtensions{}, err
	}
	rows, err := s.q.ListPlanRules(ctx, planKey)
	if err != nil {
		return api.PlatformPlanExtensions{}, err
	}
	return planRow(planKey, manifests, rows), nil
}

// planRow is the plan's cells as the companies see them (effectiveCell):
// the stored row (purchasable on a free extension reads as included),
// else the manifest's default. A stored row of an extension no longer
// published is kept.
func planRow(planKey string, manifests map[string]version, rows []db.ExtensionPlanRule) api.PlatformPlanExtensions {
	out := api.PlatformPlanExtensions{PlanKey: planKey, Rules: map[string]api.PlanExtensionState{}, Grace: []api.PlatformPlanExtensionGrace{}}
	stored := make(map[string]string, len(rows))
	for _, r := range rows {
		stored[r.ExtensionKey] = r.State
	}
	for k := range manifests {
		out.Rules[k] = api.PlanExtensionState(effectiveCell(planKey, stored, k, manifests))
	}
	for k, st := range stored {
		if _, ok := manifests[k]; !ok {
			out.Rules[k] = api.PlanExtensionState(st)
		}
	}
	return out
}

// GetPlatformPlanExtensions implements api.ServerInterface.
func (h *Handler) GetPlatformPlanExtensions(w http.ResponseWriter, r *http.Request, planKey api.PlanKey) {
	out, err := h.svc.PlanExtensions(r.Context(), planKey)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListPlatformTenantExtensionRights implements api.ServerInterface.
func (h *Handler) ListPlatformTenantExtensionRights(w http.ResponseWriter, r *http.Request, tenantID api.TenantId) {
	out, err := h.svc.TenantRights(r.Context(), tenantID)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// GrantPlatformTenantExtensionRight implements api.ServerInterface.
func (h *Handler) GrantPlatformTenantExtensionRight(w http.ResponseWriter, r *http.Request, tenantID api.TenantId) {
	var req api.GrantExtensionRightRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out, err := h.svc.GrantRight(r.Context(), tenantID, req)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, out)
}

// RevokePlatformTenantExtensionRight implements api.ServerInterface.
func (h *Handler) RevokePlatformTenantExtensionRight(w http.ResponseWriter, r *http.Request, tenantID api.TenantId, rightID uuid.UUID) {
	var req api.RevokeExtensionRightRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out, err := h.svc.RevokeRight(r.Context(), tenantID, rightID, req)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
