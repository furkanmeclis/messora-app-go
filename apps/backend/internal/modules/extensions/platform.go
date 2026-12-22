package extensions

import (
	"context"
	"errors"
	"net/http"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// maxRolloutWorkspaces caps the workspaces of a rollout list.
const maxRolloutWorkspaces = 1000

// PlatformList is every published extension for the admin panel, by key.
func (s *Service) PlatformList(ctx context.Context) ([]api.PlatformExtension, error) {
	ctx = tenant.Platform(ctx)
	return s.platformList(ctx, s.q)
}

func (s *Service) platformList(ctx context.Context, q *db.Queries) ([]api.PlatformExtension, error) {
	rows, err := q.ListExtensionVersions(ctx)
	if err != nil {
		return nil, err
	}
	settings, err := q.ListExtensionSettings(ctx)
	if err != nil {
		return nil, err
	}
	counts, err := q.CountExtensionInstallations(ctx)
	if err != nil {
		return nil, err
	}
	installs := map[string]int64{}
	for _, c := range counts {
		installs[c.ExtensionKey+"@"+c.Version] = c.Installs
	}
	byKey := map[string]db.ExtensionSetting{}
	ids := []uuid.UUID{}
	for _, st := range settings {
		byKey[st.Key] = st
		ids = append(ids, st.WorkspaceIds...)
	}
	names := map[uuid.UUID]string{}
	if len(ids) > 0 {
		tenants, err := q.ExtensionRolloutTenants(ctx, ids)
		if err != nil {
			return nil, err
		}
		for _, t := range tenants {
			names[t.ID] = t.Name
		}
	}
	out := []api.PlatformExtension{}
	for _, row := range rows {
		n := installs[row.Key+"@"+row.Version]
		ver := api.PlatformExtensionVersion{Version: row.Version, State: api.ExtensionVersionState(row.State), ContentHash: row.ContentHash,
			PublishedAt: row.PublishedAt, StateChangedAt: row.StateChangedAt, Installs: n}
		if len(out) > 0 && out[len(out)-1].Key == row.Key {
			last := &out[len(out)-1]
			last.Versions = append(last.Versions, ver)
			last.Installs += n
			continue
		}
		// The newest version names the extension.
		e := api.PlatformExtension{Key: row.Key, Name: row.Key, Kind: api.ExtensionKind(row.Kind),
			Runtime: api.PlatformExtensionRuntime(row.Runtime), Rollout: api.PlatformExtensionRollout("all"),
			Workspaces: []api.PlatformExtensionWorkspace{}, Installs: n, Versions: []api.PlatformExtensionVersion{ver}}
		if row.Icon != "" {
			icon := row.Icon
			e.IconSvg = &icon
		}
		e.Requires = []string{}
		if v, err := decode(row); err == nil {
			e.Name = v.text(registry.Fallback, v.manifest.Name)
			e.Requires = append(e.Requires, v.manifest.Requires...)
			if v.manifest.Package != "" {
				pkg := v.manifest.Package
				e.Package = &pkg
			}
		}
		e.Pricing = api.PlatformExtensionPricing{Model: api.PlatformExtensionPricingModelFree}
		if st, ok := byKey[row.Key]; ok {
			e.Featured, e.Rollout = st.Featured, api.PlatformExtensionRollout(st.Rollout)
			e.Pricing = api.PlatformExtensionPricing{Model: api.PlatformExtensionPricingModel(st.PriceModel), PriceMonthCents: st.PriceMonthCents,
				PriceYearCents: st.PriceYearCents, PriceOnceCents: st.PriceOnceCents}
			e.TrialDays = int(st.TrialDays)
			for _, id := range st.WorkspaceIds {
				e.Workspaces = append(e.Workspaces, api.PlatformExtensionWorkspace{Id: id, Name: names[id]})
			}
		}
		out = append(out, e)
	}
	return out, nil
}

func (s *Service) platformOne(ctx context.Context, q *db.Queries, key string) (api.PlatformExtension, error) {
	list, err := s.platformList(ctx, q)
	if err != nil {
		return api.PlatformExtension{}, err
	}
	for _, e := range list {
		if e.Key == key {
			return e, nil
		}
	}
	return api.PlatformExtension{}, errNotFound
}

// maxTrialDays is the longest trial the admin may set (spec §5.5).
const maxTrialDays = 60

// pricing is an extension's price (US cents; Turkish companies pay it in
// TL at try_price_rates) and trial length, set by the platform admin
// (migration 00129, spec §5.3–5.5).
type pricing struct {
	Model             string
	Month, Year, Once *int64
	TrialDays         int
}

// check refuses a price the billing could not charge: a subscription
// without a monthly price, a one-time extension without its price, a
// negative amount, a trial outside 0–60 days or on a free extension. A
// free extension may keep the amounts of an earlier model. The amounts
// are checked only when the price is being set (amounts): a model seeded
// from the manifest without amounts is a valid stored state (billing
// answers EXTENSION_NOT_PRICED), so editing only the rollout or the
// trial must still save.
func (p pricing) check(amounts bool) error {
	switch p.Model {
	case "free", "one_time", "subscription":
	default:
		return apperr.Validation("pricing.model", "Model is free, one_time or subscription.")
	}
	for _, a := range []struct {
		field string
		v     *int64
	}{{"pricing.price_month_cents", p.Month}, {"pricing.price_year_cents", p.Year}, {"pricing.price_once_cents", p.Once}} {
		if a.v != nil && *a.v < 0 {
			return apperr.Validation(a.field, "A price cannot be negative.")
		}
	}
	if amounts && p.Model == "subscription" && (p.Month == nil || *p.Month <= 0) {
		return apperr.Validation("pricing.price_month_cents", "A subscription needs a monthly price.")
	}
	if amounts && p.Model == "one_time" && (p.Once == nil || *p.Once <= 0) {
		return apperr.Validation("pricing.price_once_cents", "A one-time extension needs a price.")
	}
	if p.TrialDays < 0 || p.TrialDays > maxTrialDays {
		return apperr.Validation("trial_days", "A trial is 0 to 60 days.")
	}
	if p.Model == "free" && p.TrialDays > 0 {
		return apperr.Validation("trial_days", "A free extension has no trial.")
	}
	return nil
}

// UpdateSettings features an extension, changes its rollout, its price or
// its trial length.
func (s *Service) UpdateSettings(ctx context.Context, key string, req api.UpdatePlatformExtensionRequest) (api.PlatformExtension, error) {
	ctx = tenant.Platform(ctx)
	var out api.PlatformExtension
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		old, err := q.GetExtensionSettings(ctx, key)
		if errors.Is(err, pgx.ErrNoRows) {
			return errNotFound
		}
		if err != nil {
			return err
		}
		p := db.UpdateExtensionSettingsParams{Key: key, Featured: old.Featured, Rollout: old.Rollout, WorkspaceIds: old.WorkspaceIds,
			PriceModel: old.PriceModel, PriceMonthCents: old.PriceMonthCents, PriceYearCents: old.PriceYearCents,
			PriceOnceCents: old.PriceOnceCents, TrialDays: old.TrialDays, UpdatedBy: memberID(principal.From(ctx))}
		// The price is replaced as a whole; the trial length alone.
		if req.Pricing != nil {
			p.PriceModel, p.PriceMonthCents, p.PriceYearCents, p.PriceOnceCents = string(req.Pricing.Model), req.Pricing.PriceMonthCents,
				req.Pricing.PriceYearCents, req.Pricing.PriceOnceCents
			// A free extension has no trial: setting the price to free
			// clears the stored one (an explicit trial_days still counts).
			if p.PriceModel == "free" {
				p.TrialDays = 0
			}
		}
		if req.TrialDays != nil {
			if *req.TrialDays < 0 || *req.TrialDays > maxTrialDays {
				return apperr.Validation("trial_days", "A trial is 0 to 60 days.")
			}
			p.TrialDays = int32(*req.TrialDays) //nolint:gosec // G115: 0–60, checked above
		}
		if err := (pricing{Model: p.PriceModel, Month: p.PriceMonthCents, Year: p.PriceYearCents, Once: p.PriceOnceCents,
			TrialDays: int(p.TrialDays)}).check(req.Pricing != nil); err != nil {
			return err
		}
		if req.Featured != nil {
			p.Featured = *req.Featured
		}
		if req.Rollout != nil {
			p.Rollout = string(*req.Rollout)
		}
		if req.WorkspaceIds != nil {
			if len(*req.WorkspaceIds) > maxRolloutWorkspaces {
				return apperr.Validation("workspace_ids", "At most 1000 workspaces.")
			}
			seen := map[uuid.UUID]bool{}
			p.WorkspaceIds = []uuid.UUID{}
			for _, id := range *req.WorkspaceIds {
				if !seen[id] {
					seen[id] = true
					p.WorkspaceIds = append(p.WorkspaceIds, id)
				}
			}
			if len(p.WorkspaceIds) > 0 {
				found, err := q.ExtensionRolloutTenants(ctx, p.WorkspaceIds)
				if err != nil {
					return err
				}
				if len(found) != len(p.WorkspaceIds) {
					return apperr.Validation("workspace_ids", "A workspace does not exist.")
				}
			}
		}
		if p.WorkspaceIds == nil {
			p.WorkspaceIds = []uuid.UUID{}
		}
		if p.Rollout != "all" && p.Rollout != "workspaces" {
			return apperr.Validation("rollout", "Rollout is all or workspaces.")
		}
		pinned, err := pinDefaultIncluded(ctx, q, key, old.PriceModel, p.PriceModel, p.UpdatedBy)
		if err != nil {
			return err
		}
		if _, err := q.UpdateExtensionSettings(ctx, p); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "platform.extension_settings", EntityType: "extension",
			Changes: map[string]any{"extension": key, "featured": []any{old.Featured, p.Featured}, "rollout": []any{old.Rollout, p.Rollout},
				"workspaces": []any{len(old.WorkspaceIds), len(p.WorkspaceIds)},
				"pricing": []any{priceAudit(old.PriceModel, old.PriceMonthCents, old.PriceYearCents, old.PriceOnceCents),
					priceAudit(p.PriceModel, p.PriceMonthCents, p.PriceYearCents, p.PriceOnceCents)},
				"trial_days": []any{old.TrialDays, p.TrialDays}, "pinned_included": pinned}}); err != nil {
			return err
		}
		out, err = s.platformOne(ctx, q, key)
		return err
	})
	if err == nil && s.invalidateAll != nil {
		// The price model decides the offers of plans without a matrix row.
		s.invalidateAll()
	}
	return out, err
}

// pinDefaultIncluded keeps what a price change would take away mid-period
// (review M-1): a plan without a matrix row includes a free extension by
// default; when the admin makes it paid, each such plan whose default cell
// stops being included gets an explicit included row first. The admin
// takes it out of a plan with the matrix editor, whose downgrade path
// gives the companies on it a grace right. It returns the plans pinned.
func pinDefaultIncluded(ctx context.Context, q *db.Queries, key, oldModel, newModel string, by *uuid.UUID) ([]string, error) {
	pinned := []string{}
	if oldModel != "free" || newModel == "free" {
		return pinned, nil
	}
	manifests, err := liveManifests(ctx, q)
	if err != nil {
		return nil, err
	}
	v, ok := manifests[key]
	if !ok {
		return pinned, nil
	}
	before, after := v, v
	before.priceModel, after.priceModel = oldModel, newModel
	plans, err := q.ListPlans(ctx)
	if err != nil {
		return nil, err
	}
	// Each plan's matrix lock (as a matrix edit takes it), so an edit
	// running meanwhile is neither read stale nor overwritten.
	for _, pl := range plans {
		if err := q.LockPlanMatrix(ctx, pl.Key); err != nil {
			return nil, err
		}
	}
	rows, err := q.ListAllPlanRules(ctx)
	if err != nil {
		return nil, err
	}
	hasRow := map[string]bool{}
	for _, r := range rows {
		if r.ExtensionKey == key {
			hasRow[r.PlanKey] = true
		}
	}
	for _, pl := range plans {
		if hasRow[pl.Key] {
			continue
		}
		if entitlements.DefaultOffer(pl.Key, before.offerManifest()) == entitlements.OfferIncluded &&
			entitlements.DefaultOffer(pl.Key, after.offerManifest()) != entitlements.OfferIncluded {
			if _, err := q.UpsertPlanRule(ctx, db.UpsertPlanRuleParams{PlanKey: pl.Key, ExtensionKey: key, State: entitlements.OfferIncluded,
				UpdatedBy: by}); err != nil {
				return nil, err
			}
			pinned = append(pinned, pl.Key)
		}
	}
	return pinned, nil
}

// priceAudit is a price in the audit log.
func priceAudit(model string, month, year, once *int64) map[string]any {
	return map[string]any{"model": model, "month_cents": month, "year_cents": year, "once_cents": once}
}

// SetState sets a version draft, live or disabled.
func (s *Service) SetState(ctx context.Context, key, ver string, state api.ExtensionVersionState) (api.PlatformExtension, error) {
	ctx = tenant.Platform(ctx)
	switch state {
	case api.ExtensionVersionStateDraft, api.ExtensionVersionStateLive, api.ExtensionVersionStateDisabled:
	default:
		return api.PlatformExtension{}, apperr.Validation("state", "State is draft, live or disabled.")
	}
	var out api.PlatformExtension
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		old, err := q.GetExtensionVersion(ctx, db.GetExtensionVersionParams{Key: key, Version: ver})
		if errors.Is(err, pgx.ErrNoRows) {
			return errNotFound
		}
		if err != nil {
			return err
		}
		if _, err := q.SetExtensionVersionState(ctx, db.SetExtensionVersionStateParams{State: string(state),
			ChangedBy: memberID(principal.From(ctx)), Key: key, Version: ver}); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "platform.extension_state", EntityType: "extension",
			Changes: map[string]any{"extension": key, "version": ver, "state": []any{old.State, string(state)}}}); err != nil {
			return err
		}
		out, err = s.platformOne(ctx, q, key)
		return err
	})
	return out, err
}

// ListPlatformExtensions implements api.ServerInterface.
func (h *Handler) ListPlatformExtensions(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.PlatformList(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// UpdatePlatformExtension implements api.ServerInterface.
func (h *Handler) UpdatePlatformExtension(w http.ResponseWriter, r *http.Request, key api.ExtensionKey) {
	var req api.UpdatePlatformExtensionRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out, err := h.svc.UpdateSettings(r.Context(), key, req)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// SetPlatformExtensionVersionState implements api.ServerInterface.
func (h *Handler) SetPlatformExtensionVersionState(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, ver api.ExtensionVersion) {
	var req api.SetExtensionVersionStateRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out, err := h.svc.SetState(r.Context(), key, ver, req.State)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
