package settings

import (
	"context"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/region"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The company's region (Settings › Language and time). It decides how the
// company is billed, so the owner may change it only until the company's
// first proforma or invoice; after that only the platform admin can
// (platform.Service.UpdateTenant).

// ErrRegionLocked refuses a region change after the first billing document.
var ErrRegionLocked = &apperr.Error{Status: http.StatusConflict, Code: "REGION_LOCKED",
	Message: "The region decides billing and this company already has billing documents; ask Messora support to change it."}

var errRegionCountry = apperr.Validation("country", "Choose a country.")

// RegionBilling tells what a region means for payment (billing.Service
// RegionBilling; settings cannot import billing).
type RegionBilling func(ctx context.Context, country string) (api.WorkspaceRegionBilling, error)

// RegionService reads and changes the company's region.
type RegionService struct {
	pool    *pgxpool.Pool
	billing RegionBilling
}

// NewRegionService returns the service; billing may be nil (tests).
func NewRegionService(pool *pgxpool.Pool, billing RegionBilling) *RegionService {
	return &RegionService{pool: pool, billing: billing}
}

func (r *RegionService) view(ctx context.Context, country, source string, locked bool) (api.WorkspaceRegion, error) {
	out := api.WorkspaceRegion{Country: country, Source: api.CountrySource(source), Locked: locked}
	if r.billing != nil {
		b, err := r.billing(ctx, country)
		if err != nil {
			return out, err
		}
		out.Billing = b
	}
	return out, nil
}

// Get returns the region of the context's company.
func (r *RegionService) Get(ctx context.Context) (api.WorkspaceRegion, error) {
	q := db.New(r.pool)
	t, err := q.GetTenant(ctx, tenant.ID(ctx))
	if err != nil {
		return api.WorkspaceRegion{}, err
	}
	locked, err := q.TenantHasBillingDocuments(ctx)
	if err != nil {
		return api.WorkspaceRegion{}, err
	}
	return r.view(ctx, t.Country, t.CountrySource, locked)
}

// Set changes the region of the context's company as its owner or admin.
func (r *RegionService) Set(ctx context.Context, p *principal.Principal, country string) (api.WorkspaceRegion, error) {
	if !region.Valid(country) {
		return api.WorkspaceRegion{}, errRegionCountry
	}
	id := tenant.ID(ctx)
	// The tenants table is platform work; the transaction is scoped to the
	// company for its documents and its audit log.
	pctx := tenant.Platform(ctx)
	var after db.Tenant
	err := database.InTx(pctx, r.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		if err := q.SetTenantLocal(pctx, id.String()); err != nil {
			return err
		}
		before, err := q.GetTenantForUpdate(pctx, id)
		if err != nil {
			return err
		}
		locked, err := q.TenantHasBillingDocuments(pctx)
		if err != nil {
			return err
		}
		if locked {
			return ErrRegionLocked
		}
		if after, err = q.SetTenantCountry(pctx, db.SetTenantCountryParams{ID: id, Country: country, CountrySource: "owner"}); err != nil {
			return err
		}
		return audit.RecordInTenant(pctx, q, audit.Entry{Action: "tenant.region_update", EntityType: "tenant", EntityID: &id, Actor: p,
			Changes: map[string]any{"country": []string{before.Country, after.Country}}})
	})
	if err != nil {
		return api.WorkspaceRegion{}, err
	}
	return r.view(ctx, after.Country, after.CountrySource, false)
}

// SetRegion installs the region service.
func (h *Handler) SetRegion(r *RegionService) { h.region = r }

// GetWorkspaceRegion implements api.ServerInterface.
func (h *Handler) GetWorkspaceRegion(w http.ResponseWriter, r *http.Request) {
	v, err := h.region.Get(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, v)
}

// UpdateWorkspaceRegion implements api.ServerInterface.
func (h *Handler) UpdateWorkspaceRegion(w http.ResponseWriter, r *http.Request) {
	var req api.UpdateWorkspaceRegionRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.region.Set(r.Context(), principal.From(r.Context()), req.Country)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, v)
}
