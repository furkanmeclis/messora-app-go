package plans

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// PublicCacheControl lets browsers and CDNs keep the public catalogue for
// five minutes and serve it stale for ten more while revalidating.
const PublicCacheControl = "public, max-age=300, stale-while-revalidate=600"

// PublicCatalog is the public plan catalogue (GET /api/v1/plans): the
// active, public plans for the marketing website, without a tenant. It
// reads the database on every call (no server cache), so a platform
// admin's edit is served at once; HTTP caches see it within
// PublicCacheControl.
func (s *Service) PublicCatalog(r *http.Request) (api.PublicPlanCatalog, error) {
	ctx := r.Context()
	rows, err := s.q.ListPublicPlans(ctx)
	if err != nil {
		return api.PublicPlanCatalog{}, err
	}
	updated, err := s.q.PlansUpdatedAt(ctx)
	if err != nil {
		return api.PublicPlanCatalog{}, err
	}
	_, pricing, err := billing.ReadSettings(ctx, s.q)
	if err != nil {
		return api.PublicPlanCatalog{}, err
	}
	tax, _ := pricing.TaxFor("", time.Now())
	return publicCatalog(rows, updated, tax), nil
}

// publicCatalog maps catalogue rows to the public shape: only what a
// prospective customer needs, never overrides, tenants or internal flags.
func publicCatalog(rows []db.Plan, updated time.Time, tax billing.Tax) api.PublicPlanCatalog {
	out := api.PublicPlanCatalog{Data: make([]api.PublicPlan, 0, len(rows))}
	if updated.After(time.Unix(0, 0)) {
		u := updated.UTC().Truncate(time.Second)
		out.UpdatedAt = &u
	}
	for _, r := range rows {
		out.Data = append(out.Data, publicPlanToAPI(r, tax))
	}
	return out
}

func publicPlanToAPI(r db.Plan, tax billing.Tax) api.PublicPlan {
	p := catalogue(r.Limits, r.Features)
	// null = no limit (custom per offer on a custom-priced plan); 0 = the
	// plan lacks the feature the limit belongs to.
	limit := func(n int64, feature entitlements.Feature) *int64 {
		if feature != "" && !p.Has(feature) {
			return ptr(int64(0))
		}
		if n <= 0 {
			return nil
		}
		return ptr(n)
	}
	return api.PublicPlan{
		Key:         r.Key,
		Name:        api.LocalizedText{Tr: r.NameTr, En: r.NameEn},
		Description: api.LocalizedText{Tr: r.DescriptionTr, En: r.DescriptionEn},
		Prices: api.PublicPlanPrices{MonthlyUsd: amount(r.PriceMonthlyCents), YearlyUsd: amount(r.PriceYearlyCents),
			TaxRate: float64(tax.RateBP) / 10000, TaxName: tax.Name, TaxIncluded: tax.Included, Currency: "USD", CustomPricing: r.CustomPricing},
		Limits: api.PublicPlanLimits{
			PhoneNumbers:              limit(int64(p.PhoneNumbers), ""),
			Users:                     limit(int64(p.Users), ""),
			AiAgents:                  limit(int64(p.AIAgents), entitlements.AIAgents),
			AutomationFlows:           limit(int64(p.AutomationFlows), ""),
			AiCreditsPerMonth:         limit(p.AICreditsPerMonth, ""),
			ApiCallsPerMonth:          limit(p.APICallsPerMonth, entitlements.PublicAPI),
			WebhookEndpoints:          limit(int64(p.WebhookEndpoints), entitlements.Webhooks),
			StorageBytes:              limit(p.StorageBytes, ""),
			CampaignMessagesPerSecond: limit(int64(p.CampaignMessagesPerSecond), ""),
		},
		Features:     featuresToAPI(p),
		ContactTiers: publicTiers(r),
	}
}

// publicTiers are a plan's contact tiers for the website (prices as
// numbers; max null = no limit).
func publicTiers(r db.Plan) []api.PublicContactTier {
	tiers := billing.PlanTiers(r)
	out := make([]api.PublicContactTier, len(tiers))
	for i, t := range tiers {
		m, _ := billing.TierPrice(t, billing.CycleMonthly)
		y, _ := billing.TierPrice(t, billing.CycleYearly)
		out[i] = api.PublicContactTier{Key: t.Key, MinContacts: entitlements.TierMin(tiers, i), MonthlyUsd: float64(m) / 100, YearlyUsd: float64(y) / 100}
		if t.MaxContacts != entitlements.Unlimited {
			out[i].MaxContacts = ptr(t.MaxContacts)
		}
	}
	return out
}

// amount is cents as a number of dollars.
func amount(cents *int64) *float64 {
	if cents == nil {
		return nil
	}
	return ptr(float64(*cents) / 100)
}

// ListPublicPlans answers GET/HEAD /api/v1/plans with an ETag (of the
// body) and Last-Modified (the last plan change), and 304 on a match. It
// implements api.ServerInterface, but the operation is anonymous
// (x-messora-public): internal/app serves it outside the guarded API, with
// CORS and the per-address limit, without a tenant; through the guard it
// answers 404.
func (h *Handler) ListPublicPlans(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.PublicCatalog(r)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	body, err := json.Marshal(v)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	body = append(body, '\n')
	sum := sha256.Sum256(body)
	etag := `"` + hex.EncodeToString(sum[:12]) + `"`
	hd := w.Header()
	hd.Set("Content-Type", "application/json; charset=utf-8")
	hd.Set("Cache-Control", PublicCacheControl)
	hd.Set("ETag", etag)
	if v.UpdatedAt != nil {
		hd.Set("Last-Modified", v.UpdatedAt.Format(http.TimeFormat))
	}
	if notModified(r, etag, v.UpdatedAt) {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	hd.Set("Content-Length", strconv.Itoa(len(body)))
	w.WriteHeader(http.StatusOK)
	if r.Method != http.MethodHead {
		_, _ = w.Write(body)
	}
}

// notModified applies If-None-Match (weak comparison, "*" or a list) and,
// only without it, If-Modified-Since (RFC 9110 §13.2.2).
func notModified(r *http.Request, etag string, updated *time.Time) bool {
	if inm := r.Header.Get("If-None-Match"); inm != "" {
		for _, t := range strings.Split(inm, ",") {
			t = strings.TrimPrefix(strings.TrimSpace(t), "W/")
			if t == "*" || t == etag {
				return true
			}
		}
		return false
	}
	if ims := r.Header.Get("If-Modified-Since"); ims != "" && updated != nil {
		if t, err := http.ParseTime(ims); err == nil && !updated.After(t) {
			return true
		}
	}
	return false
}
