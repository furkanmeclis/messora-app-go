package iys

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/platformcfg"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

func pctx(ctx context.Context) context.Context { return tenant.Platform(ctx) }

var errTenantNotFound = apperr.NotFound("No such company")

// requiredIn reads the stored requirement fresh (not the 30 s cache).
func requiredIn(ctx context.Context, q *db.Queries) (bool, error) {
	raw, err := q.GetPlatformSetting(ctx, platformcfg.KeyIYS)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return platformcfg.Decode(map[string][]byte{platformcfg.KeyIYS: raw}).IYS.Required, nil
}

func cleanReason(reason string) (string, error) {
	reason = strings.TrimSpace(reason)
	if reason == "" || len([]rune(reason)) > 500 {
		return "", apperr.Validation("reason", "Say why (1–500 characters)")
	}
	return reason, nil
}

func actorOf(ctx context.Context) *uuid.UUID {
	if p := principal.From(ctx); p != nil {
		id := p.ID
		return &id
	}
	return nil
}

// PlatformSettings is the requirement and the number of exemptions.
func (s *Service) PlatformSettings(ctx context.Context) (api.PlatformIysSettings, error) {
	var out api.PlatformIysSettings
	err := s.o.PlatformTx(ctx, func(q *db.Queries) error {
		on, err := requiredIn(pctx(ctx), q)
		if err != nil {
			return err
		}
		out.Required = on
		n, err := q.CountIysExemptions(pctx(ctx))
		out.Exemptions = int(n)
		return err
	})
	return out, err
}

// SetRequired turns the requirement on or off, with a reason, in the
// platform audit log.
func (s *Service) SetRequired(ctx context.Context, required bool, reason string) (api.PlatformIysSettings, error) {
	reason, err := cleanReason(reason)
	if err != nil {
		return api.PlatformIysSettings{}, err
	}
	err = s.o.PlatformTx(ctx, func(q *db.Queries) error {
		old, err := requiredIn(pctx(ctx), q)
		if err != nil {
			return err
		}
		b, err := json.Marshal(platformcfg.IYS{Required: required})
		if err != nil {
			return err
		}
		if err := q.UpsertPlatformSetting(pctx(ctx), db.UpsertPlatformSettingParams{Key: platformcfg.KeyIYS, Value: b}); err != nil {
			return err
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "iys.requirement_update", EntityType: "platform_settings",
			Changes: map[string]any{"required": []bool{old, required}, "reason": reason}})
	})
	if err != nil {
		return api.PlatformIysSettings{}, err
	}
	if s.o.InvalidateRuntime != nil {
		s.o.InvalidateRuntime()
	}
	s.enf.InvalidateAll()
	return s.PlatformSettings(ctx)
}

// Exemptions lists the exempted companies.
func (s *Service) Exemptions(ctx context.Context) ([]api.PlatformIysExemption, error) {
	var out []api.PlatformIysExemption
	err := s.o.PlatformTx(ctx, func(q *db.Queries) error {
		rows, err := q.ListIysExemptions(pctx(ctx))
		if err != nil {
			return err
		}
		out = make([]api.PlatformIysExemption, len(rows))
		for i, r := range rows {
			e := api.PlatformIysExemption{Reason: r.Reason, CreatedAt: r.CreatedAt}
			e.Tenant.Id, e.Tenant.Name, e.Tenant.Slug = r.TenantID, r.TenantName, r.TenantSlug
			if r.CreatedBy != nil {
				e.CreatedBy = &struct {
					Id   uuid.UUID `json:"id"`
					Name string    `json:"name"`
				}{Id: *r.CreatedBy, Name: r.CreatedByName}
			}
			out[i] = e
		}
		return nil
	})
	return out, err
}

// SetExemption exempts a company (add) or ends its exemption, in both
// audit logs.
func (s *Service) SetExemption(ctx context.Context, tenantID uuid.UUID, exempt bool, reason string) (api.PlatformTenantIys, error) {
	reason, err := cleanReason(reason)
	if err != nil {
		return api.PlatformTenantIys{}, err
	}
	action := "iys.exemption_add"
	if !exempt {
		action = "iys.exemption_remove"
	}
	err = s.o.PlatformTx(ctx, func(q *db.Queries) error {
		if _, err := q.GetTenant(pctx(ctx), tenantID); errors.Is(err, pgx.ErrNoRows) {
			return errTenantNotFound
		} else if err != nil {
			return err
		}
		if exempt {
			if _, err := q.InsertIysExemption(pctx(ctx), db.InsertIysExemptionParams{TenantID: tenantID, Reason: reason, CreatedBy: actorOf(ctx)}); err != nil {
				return err
			}
		} else {
			n, err := q.DeleteIysExemption(pctx(ctx), tenantID)
			if err != nil {
				return err
			}
			if n == 0 {
				return apperr.Conflict("IYS_NOT_EXEMPT", "The company is not exempt")
			}
		}
		ch := map[string]any{"reason": reason}
		if err := audit.Record(pctx(ctx), q, audit.Entry{Action: action, EntityType: "tenant", EntityID: &tenantID, Tenant: &tenantID, Changes: ch}); err != nil {
			return err
		}
		if err := q.SetTenantLocal(pctx(ctx), tenantID.String()); err != nil {
			return err
		}
		return audit.RecordInTenant(pctx(ctx), q, audit.Entry{Action: action, EntityType: "tenant", EntityID: &tenantID, Changes: ch})
	})
	if err != nil {
		return api.PlatformTenantIys{}, err
	}
	s.enf.Invalidate(tenantID)
	return s.TenantState(ctx, tenantID)
}

// TenantState is a company's İYS state for the platform admin.
func (s *Service) TenantState(ctx context.Context, tenantID uuid.UUID) (api.PlatformTenantIys, error) {
	var out api.PlatformTenantIys
	err := s.o.PlatformTx(ctx, func(q *db.Queries) error {
		on, err := requiredIn(pctx(ctx), q)
		if err != nil {
			return err
		}
		ex, err := q.IsIysExempt(pctx(ctx), tenantID)
		if err != nil {
			return err
		}
		out.Exempt, out.Required = ex, on && !ex
		if ex {
			list, err := q.ListIysExemptions(pctx(ctx))
			if err != nil {
				return err
			}
			for _, e := range list {
				if e.TenantID == tenantID {
					r := e.Reason
					out.ExemptionReason = &r
				}
			}
		}
		if err := q.SetTenantLocal(pctx(ctx), tenantID.String()); err != nil {
			return err
		}
		set, err := q.GetIysSettings(pctx(ctx))
		configured := err == nil && configuredOf(set)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		out.Configured = &configured
		return nil
	})
	if err != nil {
		return out, err
	}
	st, err := s.extensionState(ctx, tenantID)
	out.ExtensionState = string(st)
	return out, err
}

// configuredOf: credentials saved and the connection test passed.
func configuredOf(set db.IysSetting) bool {
	return len(set.CredentialsEnc) > 0 && set.VerifiedAt != nil
}


// GetPlatformIysSettings implements api.ServerInterface.
func (h *Handler) GetPlatformIysSettings(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.PlatformSettings(r.Context())
	h.respond(w, r, http.StatusOK, v, err)
}

// UpdatePlatformIysSettings implements api.ServerInterface.
func (h *Handler) UpdatePlatformIysSettings(w http.ResponseWriter, r *http.Request) {
	var req api.UpdatePlatformIysSettingsRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.svc.SetRequired(r.Context(), req.Required, req.Reason)
	h.respond(w, r, http.StatusOK, v, err)
}

// ListPlatformIysExemptions implements api.ServerInterface.
func (h *Handler) ListPlatformIysExemptions(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Exemptions(r.Context())
	h.respond(w, r, http.StatusOK, v, err)
}

// SetPlatformTenantIysExemption implements api.ServerInterface.
func (h *Handler) SetPlatformTenantIysExemption(w http.ResponseWriter, r *http.Request, id api.TenantId) {
	var req api.IysExemptionRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.svc.SetExemption(r.Context(), id, true, req.Reason)
	h.respond(w, r, http.StatusOK, v, err)
}

// DeletePlatformTenantIysExemption implements api.ServerInterface.
func (h *Handler) DeletePlatformTenantIysExemption(w http.ResponseWriter, r *http.Request, id api.TenantId, params api.DeletePlatformTenantIysExemptionParams) {
	v, err := h.svc.SetExemption(r.Context(), id, false, params.Reason)
	h.respond(w, r, http.StatusOK, v, err)
}
