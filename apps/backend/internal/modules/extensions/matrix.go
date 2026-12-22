package extensions

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The platform admin's plan × extension matrix editor (spec §5.1, §5.6;
// docs/EXTENSIONS.md §15.2).

// maxMatrixCells caps the cells of one edit.
const maxMatrixCells = 100

var errPlanNotFound = apperr.NotFound("Plan not found.")

// checkMatrix refuses a plan row (extension → cell) that includes an
// extension where one it requires is hidden (spec §5.1). A requirement
// without a cell leaves the cell alone, as entitlements.ClampRequires does.
func checkMatrix(rules map[string]string, requires map[string][]string) error {
	keys := make([]string, 0, len(rules))
	for k := range rules {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	for _, key := range keys {
		if rules[key] != entitlements.OfferIncluded {
			continue
		}
		for _, r := range requires[key] {
			if rules[r] == entitlements.OfferHidden {
				return apperr.Validation("rules."+key, fmt.Sprintf("%s can be included only where %s is included or purchasable.", key, r))
			}
		}
	}
	return nil
}

// downgraded reports whether a cell change takes an extension out of the
// plan: the companies on it lose what they had for free.
func downgraded(old, next string) bool {
	return old == entitlements.OfferIncluded && next != entitlements.OfferIncluded
}

// graceCandidate is a company on the plan with the extension installed.
type graceCandidate struct {
	tenant               uuid.UUID
	status               string
	periodEnd, trialEnds *time.Time
}

// graceGrant is a grace right to create: the company keeps the extension
// until its period ends.
type graceGrant struct {
	tenant uuid.UUID
	ends   time.Time
}

// graceEnd is when the company's current period ends: its paid period,
// else Messora's trial for a company on trial. nil: no current period.
func graceEnd(c graceCandidate, now time.Time) *time.Time {
	if c.periodEnd != nil && c.periodEnd.After(now) {
		return c.periodEnd
	}
	if c.status == "trial" && c.trialEnds != nil && c.trialEnds.After(now) {
		return c.trialEnds
	}
	return nil
}

// planGrace returns the grace rights a matrix change gives (spec §5.6:
// never mid-period): one per company until its period ends, unless a
// right valid now already reaches that far. without counts the companies
// with no current period (no paid period, no running trial): nothing to
// keep to, the change applies to them at once.
func planGrace(cands []graceCandidate, rights []db.ListRightsOfExtensionAtRow, now time.Time) (grants []graceGrant, without int) {
	permanent := map[uuid.UUID]bool{}
	reach := map[uuid.UUID]time.Time{}
	for _, r := range rights {
		if r.EndsAt == nil {
			permanent[r.TenantID] = true
		} else if r.EndsAt.After(reach[r.TenantID]) {
			reach[r.TenantID] = *r.EndsAt
		}
	}
	for _, c := range cands {
		end := graceEnd(c, now)
		if end == nil {
			without++
			continue
		}
		if permanent[c.tenant] || !reach[c.tenant].Before(*end) {
			continue
		}
		grants = append(grants, graceGrant{tenant: c.tenant, ends: *end})
	}
	return grants, without
}

// newestManifests is the newest published version of every extension, by
// key (any state: a draft or disabled extension keeps its cells).
func newestManifests(ctx context.Context, q *db.Queries) (map[string]version, error) {
	rows, err := q.ListExtensionVersions(ctx)
	if err != nil {
		return nil, err
	}
	out := map[string]version{}
	for _, row := range rows {
		if _, ok := out[row.Key]; ok {
			continue // newest first per key
		}
		v, err := decode(row)
		if err != nil {
			return nil, err
		}
		out[row.Key] = v
	}
	return out, nil
}

// UpdatePlanExtensions sets cells of a plan's matrix row. A cell that
// takes an extension out of the plan gives every company on the plan with
// it installed a grace right until its period ends. Every cached plan is
// dropped: the companies on the plan follow at once on this replica,
// within the cache's 30 seconds elsewhere.
func (s *Service) UpdatePlanExtensions(ctx context.Context, planKey string, req api.PlatformPlanExtensionsPatch) (api.PlatformPlanExtensions, error) {
	ctx = tenant.Platform(ctx)
	if len(req.Rules) == 0 || len(req.Rules) > maxMatrixCells {
		return api.PlatformPlanExtensions{}, apperr.Validation("rules", "Set 1 to 100 cells.")
	}
	now := time.Now()
	actor := memberID(principal.From(ctx))
	var out api.PlatformPlanExtensions
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		if _, err := q.GetPlan(ctx, planKey); errors.Is(err, pgx.ErrNoRows) {
			return errPlanNotFound
		} else if err != nil {
			return err
		}
		manifests, err := newestManifests(ctx, q)
		if err != nil {
			return err
		}
		keys := make([]string, 0, len(req.Rules))
		for k, st := range req.Rules {
			if _, ok := manifests[k]; !ok {
				return apperr.Validation("rules."+k, "No such extension.")
			}
			switch string(st) {
			case entitlements.OfferIncluded, entitlements.OfferPurchasable, entitlements.OfferHidden:
			default:
				return apperr.Validation("rules."+k, "A cell is included, purchasable or hidden.")
			}
			keys = append(keys, k)
		}
		slices.Sort(keys)
		rows, err := q.ListPlanRules(ctx, planKey)
		if err != nil {
			return err
		}
		stored := map[string]string{}
		for _, r := range rows {
			stored[r.ExtensionKey] = r.State
		}
		// The cell a company sees: the row, else the manifest's default.
		effective := func(rules map[string]string, key string) string {
			if st, ok := rules[key]; ok {
				return st
			}
			if v, ok := manifests[key]; ok {
				return entitlements.DefaultOffer(planKey, v.offerManifest())
			}
			return ""
		}
		next := make(map[string]string, len(stored)+len(keys))
		for k, st := range stored {
			next[k] = st
		}
		for _, k := range keys {
			next[k] = string(req.Rules[k])
		}
		// The rule looks at the cells set, the extensions requiring one of
		// them, and their requirements (defaults included); cells the edit
		// does not touch are left as they are.
		requires := map[string][]string{}
		subjects := map[string]bool{}
		for _, k := range keys {
			subjects[k] = true
		}
		for k, v := range manifests {
			if len(v.manifest.Requires) == 0 {
				continue
			}
			requires[k] = v.manifest.Requires
			for _, r := range v.manifest.Requires {
				if _, set := req.Rules[r]; set {
					subjects[k] = true
				}
			}
		}
		check := map[string]string{}
		for k := range subjects {
			for _, x := range append([]string{k}, requires[k]...) {
				if st := effective(next, x); st != "" {
					check[x] = st
				}
			}
		}
		subjectRequires := map[string][]string{}
		for k := range subjects {
			subjectRequires[k] = requires[k]
		}
		if err := checkMatrix(check, subjectRequires); err != nil {
			return err
		}

		cells := map[string]any{}
		out = api.PlatformPlanExtensions{PlanKey: planKey, Grace: []api.PlatformPlanExtensionGrace{}}
		for _, k := range keys {
			old, nxt := effective(stored, k), next[k]
			if _, err := q.UpsertPlanRule(ctx, db.UpsertPlanRuleParams{PlanKey: planKey, ExtensionKey: k, State: nxt, UpdatedBy: actor}); err != nil {
				return err
			}
			cells[k] = []any{old, nxt}
			if !downgraded(old, nxt) {
				continue
			}
			granted, without, err := s.grantGrace(ctx, q, planKey, k, fmt.Sprintf("plan %s: %s %s → %s", planKey, k, old, nxt), actor, now)
			if err != nil {
				return err
			}
			out.Grace = append(out.Grace, api.PlatformPlanExtensionGrace{Extension: k, Granted: granted, WithoutPeriod: without})
		}
		grace := map[string]any{}
		for _, g := range out.Grace {
			grace[g.Extension] = map[string]any{"granted": g.Granted, "without_period": g.WithoutPeriod}
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "platform.plan_extensions", EntityType: "plan",
			Changes: map[string]any{"plan": planKey, "extensions": cells, "grace": grace}}); err != nil {
			return err
		}
		rows, err = q.ListPlanRules(ctx, planKey)
		if err != nil {
			return err
		}
		out.Rules = map[string]api.PlanExtensionState{}
		for _, r := range rows {
			out.Rules[r.ExtensionKey] = api.PlanExtensionState(r.State)
		}
		return nil
	})
	if err != nil {
		return api.PlatformPlanExtensions{}, err
	}
	// The matrix and the new rights change every company's plan on it
	// (parked Stage 1 item 1.3 M-3).
	if s.invalidateAll != nil {
		s.invalidateAll()
	}
	return out, nil
}

// grantGrace gives each company on planKey with key installed a grace
// right until its period ends (planGrace). The transaction is scoped to
// each company in turn for its row and back to the platform after.
func (s *Service) grantGrace(ctx context.Context, q *db.Queries, planKey, key, note string, actor *uuid.UUID,
	now time.Time) (granted, without int, err error) {
	rows, err := q.ListGraceCandidates(ctx, db.ListGraceCandidatesParams{ExtensionKey: key, PlanKey: &planKey})
	if err != nil {
		return 0, 0, err
	}
	cands := make([]graceCandidate, 0, len(rows))
	for _, r := range rows {
		cands = append(cands, graceCandidate{tenant: r.ID, status: r.SubscriptionStatus, periodEnd: r.PeriodEnd, trialEnds: r.TrialEndsAt})
	}
	rights, err := q.ListRightsOfExtensionAt(ctx, db.ListRightsOfExtensionAtParams{ExtensionKey: key, At: now})
	if err != nil {
		return 0, 0, err
	}
	grants, without := planGrace(cands, rights, now)
	for _, g := range grants {
		if err := q.SetTenantLocal(ctx, g.tenant.String()); err != nil {
			return 0, 0, err
		}
		ends := g.ends
		if _, err := q.InsertRight(ctx, db.InsertRightParams{ExtensionKey: key, Source: "grace", StartsAt: now, EndsAt: &ends,
			Discount: []byte(`{}`), Note: note, CreatedBy: actor}); err != nil {
			return 0, 0, err
		}
	}
	if len(grants) > 0 {
		if err := q.SetTenantLocal(ctx, ""); err != nil {
			return 0, 0, err
		}
	}
	return len(grants), without, nil
}

// UpdatePlatformPlanExtensions implements api.ServerInterface.
func (h *Handler) UpdatePlatformPlanExtensions(w http.ResponseWriter, r *http.Request, planKey api.PlanKey) {
	var req api.PlatformPlanExtensionsPatch
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out, err := h.svc.UpdatePlanExtensions(r.Context(), planKey, req)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
