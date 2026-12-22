package plans

import (
	"context"
	"encoding/json"
	"slices"
	"sync"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/builtin"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Modules as extensions (preflight F-05, F-10): the features that became
// built-in extensions stay in plans.features, frozen. Wherever a catalogue
// plan is shown (public plans, the workspace's comparison, the platform
// list, partner approvals) they are read from the plan × extension
// matrix instead; the plan editor no longer changes them.

// matrix is the plan × extension matrix: plan → extension → offer state.
// nil means "not read": the stored features stay.
type matrix map[string]map[string]string

// readMatrix reads the whole matrix (a few rows per plan).
func readMatrix(ctx context.Context, q *db.Queries) (matrix, error) {
	rows, err := q.ListAllPlanRules(ctx)
	if err != nil {
		return nil, err
	}
	m := matrix{}
	for _, r := range rows {
		if m[r.PlanKey] == nil {
			m[r.PlanKey] = map[string]string{}
		}
		m[r.PlanKey][r.ExtensionKey] = r.State
	}
	return m, nil
}

// overlay returns p (catalogue plan key) with every moved feature set from
// the matrix: on exactly when its extension is included. The features
// riding on mcp follow mcp. A missing row is not included (built-ins are
// sold, never free by default).
func (m matrix) overlay(key string, p entitlements.Plan) entitlements.Plan {
	if m == nil {
		return p
	}
	features := make(map[entitlements.Feature]bool, len(p.Features))
	for f, on := range p.Features {
		features[f] = on
	}
	for f, ext := range entitlements.ExtensionOf {
		features[f] = m[key][ext] == entitlements.OfferIncluded
	}
	p.Features = features
	return p
}

// moved reports whether f became a Market extension.
func moved(f string) bool {
	_, ok := entitlements.ExtensionOf[entitlements.Feature(f)]
	return ok
}

// builtinRequires are the built-ins' requires from the embedded manifests
// (empty if the copy cannot be read; TestBuiltinCopyIsCurrent guards it).
var builtinRequires = sync.OnceValue(func() map[string][]string {
	out := map[string][]string{}
	exts, err := builtin.Load()
	if err != nil {
		return out
	}
	for _, e := range exts {
		out[e.Key] = e.Requires
	}
	return out
})

// seedRules are a new plan's matrix rows from its stored features: one
// row per matrix key, included when its main feature is on, purchasable
// otherwise, and never better than what it requires (an MCP pack or the
// assistant without mcp is purchasable), as migration 00127 seeded the
// existing plans.
func seedRules(features []byte) map[string]string {
	on := map[string]bool{}
	_ = json.Unmarshal(features, &on)
	out := map[string]string{}
	for _, key := range entitlements.MatrixKeys() {
		f, _ := entitlements.MainFeature(key)
		out[key] = entitlements.OfferPurchasable
		if on[string(f)] {
			out[key] = entitlements.OfferIncluded
		}
	}
	entitlements.ClampRequires(out, builtinRequires())
	return out
}

// sortedKeys is m's keys in order (stable audit entries and inserts).
func sortedKeys(m map[string]string) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	slices.Sort(out)
	return out
}

// actorID is the signed-in user of ctx (the platform admin), nil
// otherwise.
func actorID(ctx context.Context) *uuid.UUID {
	p := principal.From(ctx)
	if p == nil || p.Kind != principal.KindUser || p.ID == uuid.Nil {
		return nil
	}
	id := p.ID
	return &id
}

// PlanFeatures is a catalogue plan's features as approvals read them: the
// moved ones from the matrix, and whether the plan may be assigned
// (active).
func (s *Service) PlanFeatures(ctx context.Context, key string) (map[string]bool, bool, error) {
	c := pctx(ctx)
	r, err := s.q.GetPlan(c, key)
	if err != nil {
		return nil, false, err
	}
	m, err := readMatrix(c, s.q)
	if err != nil {
		return nil, false, err
	}
	p := m.overlay(r.Key, catalogue(r.Limits, r.Features))
	out := make(map[string]bool, len(p.Features))
	for f, on := range p.Features {
		out[string(f)] = on
	}
	return out, r.Active, nil
}

// updateChanges is the plan.update audit entry of a PATCH: the request as
// sent, but the moved features it named (ignored, the matrix decides them)
// are listed under ignored_features instead of features.
func updateChanges(key string, in api.PlatformPlanPatch) map[string]any {
	b, _ := json.Marshal(in)
	var changes map[string]any
	_ = json.Unmarshal(b, &changes)
	if changes == nil {
		changes = map[string]any{}
	}
	changes["key"] = key
	f, _ := changes["features"].(map[string]any)
	var ignored []string
	for k := range f {
		if moved(k) {
			ignored = append(ignored, k)
			delete(f, k)
		}
	}
	if len(ignored) > 0 {
		slices.Sort(ignored)
		changes["ignored_features"] = ignored
	}
	if f != nil && len(f) == 0 {
		delete(changes, "features")
	}
	return changes
}
