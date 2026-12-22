package billing

import (
	"context"
	"encoding/csv"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/rewards"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The platform admin's side of codes: create and edit codes, generate
// batches, list redemptions and what the codes gave away, CSV export.

// codeRules are validated rules of a code (or of every code of a batch).
type codeRules struct {
	kind                             string
	percentBP, amount, credits, days *int64
	feature, duration                *string
	durationPeriods, maxRedemptions  *int64
	minAmount                        *int64
	planKeys, cycles                 []string
	startsAt, endsAt                 *time.Time
	perCompany                       int64
	firstPurchase                    bool
	note                             string
	// ext is the benefit of an extension code (nil otherwise).
	ext *extBenefit
}

// extFields are an extension code's columns (nil without a benefit).
func (r codeRules) extFields() (key, benefit *string, value, months *int64) {
	if r.ext == nil {
		return nil, nil, nil, nil
	}
	return &r.ext.key, &r.ext.benefit, r.ext.value, r.ext.months
}

// maxCodeAmountKurus bounds a fixed discount ($100,000 in cents).
const maxCodeAmountKurus = 100_000_00

func i64(v int) *int64 {
	x := int64(v)
	return &x
}

// rulesOf validates r.
func (s *Service) rulesOf(ctx context.Context, q *db.Queries, r api.PromoRules) (codeRules, error) {
	out := codeRules{kind: string(r.Kind), perCompany: 1, planKeys: []string{}, cycles: []string{}}
	if r.PerCompanyLimit != nil {
		out.perCompany = int64(*r.PerCompanyLimit)
	}
	if r.FirstPurchaseOnly != nil {
		out.firstPurchase = *r.FirstPurchaseOnly
	}
	if r.Note != nil {
		out.note = strings.TrimSpace(*r.Note)
	}
	if r.MaxRedemptions != nil {
		out.maxRedemptions = i64(*r.MaxRedemptions)
	}
	out.startsAt, out.endsAt = r.StartsAt, r.EndsAt
	if out.startsAt != nil && out.endsAt != nil && !out.endsAt.After(*out.startsAt) {
		return out, apperr.Validation("rules.ends_at", "The end must be after the start.")
	}
	amount := func(field string) (*int64, error) {
		if r.Amount == nil {
			return nil, apperr.Validation(field, "Enter the amount in dollars.")
		}
		k, err := ParseKurus(*r.Amount)
		if err != nil || k <= 0 || k > maxCodeAmountKurus {
			return nil, apperr.Validation(field, "Enter a dollar amount above zero.")
		}
		return &k, nil
	}
	days := func() (*int64, error) {
		if r.Days == nil || *r.Days < 1 || *r.Days > rewards.MaxDays {
			return nil, apperr.Validation("rules.days", fmt.Sprintf("Between 1 and %d days.", rewards.MaxDays))
		}
		return i64(*r.Days), nil
	}
	var err error
	switch out.kind {
	case PromoPercent, PromoFixed:
		if out.kind == PromoPercent {
			if r.Percent == nil {
				return out, apperr.Validation("rules.percent", "Enter the percentage.")
			}
			bp, perr := ParseRateBP(*r.Percent)
			if perr != nil || bp <= 0 {
				return out, apperr.Validation("rules.percent", "A percentage between 0.01 and 100.")
			}
			out.percentBP = &bp
		} else if out.amount, err = amount("rules.amount"); err != nil {
			return out, err
		}
		if r.Duration == nil {
			return out, apperr.Validation("rules.duration", "Choose once, repeating or forever.")
		}
		d := string(*r.Duration)
		out.duration = &d
		if d == DurationRepeating {
			if r.DurationPeriods == nil || *r.DurationPeriods < 1 || *r.DurationPeriods > 120 {
				return out, apperr.Validation("rules.duration_periods", "How many billing periods (1–120)?")
			}
			out.durationPeriods = i64(*r.DurationPeriods)
		}
		if r.PlanKeys != nil {
			for _, k := range *r.PlanKeys {
				if _, err := q.GetPlan(ctx, k); errors.Is(err, pgx.ErrNoRows) {
					return out, apperr.Validation("rules.plan_keys", fmt.Sprintf("There is no plan %q.", k))
				} else if err != nil {
					return out, err
				}
				out.planKeys = append(out.planKeys, k)
			}
		}
		if r.Cycles != nil {
			for _, c := range *r.Cycles {
				out.cycles = append(out.cycles, string(c))
			}
		}
		if r.MinAmount != nil {
			k, err := ParseKurus(*r.MinAmount)
			if err != nil || k <= 0 {
				return out, apperr.Validation("rules.min_amount", "Enter a dollar amount above zero, or leave it empty.")
			}
			out.minAmount = &k
		}
	case PromoAICredits:
		if r.Credits == nil || *r.Credits < 1 || *r.Credits > 100_000_000 {
			return out, apperr.Validation("rules.credits", "How many AI credits?")
		}
		out.credits = r.Credits
	case PromoMessageBalance:
		return out, apperr.Validation("rules.kind", "The message balance is retired: every company pays Meta for its messages itself.")
	case PromoTrialDays:
		if out.days, err = days(); err != nil {
			return out, err
		}
	case PromoFeature:
		if r.Feature == nil || !entitlements.Grantable(entitlements.Feature(*r.Feature)) {
			return out, apperr.Validation("rules.feature", "Choose a plan feature.")
		}
		out.feature = r.Feature
		if out.days, err = days(); err != nil {
			return out, err
		}
	case PromoExtension:
		b, err := extensionBenefitOf(r.ExtensionBenefit)
		if err != nil {
			return out, err
		}
		if err := checkExtensionKnown(ctx, q, b.key); err != nil {
			return out, err
		}
		out.ext = &b
	default:
		return out, apperr.Validation("rules.kind", "Choose the kind of code.")
	}
	return out, nil
}

func codeTaken(code string) error {
	return apperr.Conflict("CODE_EXISTS", fmt.Sprintf("The code %s exists already.", code))
}

// CreateCode creates a code (platform admin).
func (s *Service) CreateCode(ctx context.Context, admin *principal.Principal, in api.PromoCodeInput) (api.PromoCode, error) {
	code, ok := NormalizeCode(in.Code)
	if !ok {
		return api.PromoCode{}, apperr.Validation("code", "3–40 letters, digits, - or _, starting with a letter or digit.")
	}
	var out api.PromoCode
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		r, err := s.rulesOf(ctx, q, in.Rules)
		if err != nil {
			return err
		}
		ek, eb, ev, em := r.extFields()
		c, err := q.InsertPromoCode(ctx, db.InsertPromoCodeParams{Code: code, Kind: r.kind, PercentBp: r.percentBP, AmountCents: r.amount,
			Credits: r.credits, Days: r.days, Feature: r.feature, Duration: r.duration, DurationPeriods: r.durationPeriods, PlanKeys: r.planKeys,
			Cycles: r.cycles, StartsAt: r.startsAt, EndsAt: r.endsAt, MaxRedemptions: r.maxRedemptions, PerCompanyLimit: r.perCompany,
			FirstPurchaseOnly: r.firstPurchase, MinAmountCents: r.minAmount, Active: true, Note: r.note, CreatedBy: actorID(admin),
			ExtensionKey: ek, ExtensionBenefit: eb, ExtensionValue: ev, ExtensionMonths: em})
		if errors.Is(err, pgx.ErrNoRows) {
			return codeTaken(code)
		}
		if err != nil {
			return err
		}
		out = s.codeToAPI(c, nil, true, 0)
		return audit.Record(ctx, q, audit.Entry{Action: "platform.code_create", EntityType: "promo_code", EntityID: &c.ID,
			Changes: map[string]any{"code": c.Code, "kind": c.Kind}})
	})
	return out, err
}

// UpdateCode changes a code's rules (platform admin).
func (s *Service) UpdateCode(ctx context.Context, admin *principal.Principal, id uuid.UUID, in api.PromoCodeUpdate) (api.PromoCode, error) {
	var out api.PromoCode
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		c, err := q.LockPromoCode(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Code not found.")
		}
		if err != nil {
			return err
		}
		// The same validation as a new code, with the code's own value.
		rules := api.PromoRules{Kind: api.PromoCodeKind(c.Kind), Percent: percentPtr(c.PercentBp), Amount: amountPtr(c.AmountCents),
			Credits: c.Credits, Days: intPtr(c.Days), Feature: c.Feature, Duration: durationPtr(c.Duration), DurationPeriods: intPtr(c.DurationPeriods),
			ExtensionBenefit: benefitToAPI(c.ExtensionKey, c.ExtensionBenefit, c.ExtensionValue, c.ExtensionMonths),
			PlanKeys:         &in.PlanKeys, StartsAt: in.StartsAt, EndsAt: in.EndsAt, MaxRedemptions: in.MaxRedemptions, PerCompanyLimit: &in.PerCompanyLimit,
			FirstPurchaseOnly: &in.FirstPurchaseOnly, MinAmount: in.MinAmount, Note: &in.Note}
		cycles := in.Cycles
		rules.Cycles = &cycles
		r, err := s.rulesOf(ctx, q, rules)
		if err != nil {
			return err
		}
		if r.maxRedemptions != nil && *r.maxRedemptions < c.RedemptionCount {
			return apperr.Validation("max_redemptions", fmt.Sprintf("The code has %d redemptions already.", c.RedemptionCount))
		}
		n, err := q.UpdatePromoCode(ctx, db.UpdatePromoCodeParams{ID: id, PlanKeys: r.planKeys, Cycles: r.cycles, StartsAt: r.startsAt,
			EndsAt: r.endsAt, MaxRedemptions: r.maxRedemptions, PerCompanyLimit: r.perCompany, FirstPurchaseOnly: r.firstPurchase,
			MinAmountCents: r.minAmount, Active: in.Active, Note: r.note})
		if err != nil {
			return err
		}
		batchName, batchActive, err := batchOf(ctx, q, n.BatchID)
		if err != nil {
			return err
		}
		out = s.codeToAPI(n, batchName, batchActive, 0)
		if err := s.fillDiscountTotal(ctx, q, &out); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.code_update", EntityType: "promo_code", EntityID: &id,
			Changes: map[string]any{"code": c.Code, "active": []bool{c.Active, n.Active}, "ends_at": []any{c.EndsAt, n.EndsAt},
				"max_redemptions": []any{c.MaxRedemptions, n.MaxRedemptions}, "by": actorID(admin)}})
	})
	return out, err
}

func batchOf(ctx context.Context, q *db.Queries, id *uuid.UUID) (*string, bool, error) {
	if id == nil {
		return nil, true, nil
	}
	b, err := q.GetPromoBatch(ctx, *id)
	if err != nil {
		return nil, true, err
	}
	return &b.Name, b.Active, nil
}

func (s *Service) fillDiscountTotal(ctx context.Context, q *db.Queries, c *api.PromoCode) error {
	rows, err := q.ListPromoCodes(ctx, db.ListPromoCodesParams{Q: &c.Code, Lim: 50})
	if err != nil {
		return err
	}
	for _, r := range rows {
		if r.ID == c.Id {
			c.DiscountTotal = FormatKurus(r.DiscountTotalCents)
			c.DiscountTotalTry = FormatKurus(r.DiscountTotalKurus)
		}
	}
	return nil
}

func (s *Service) codeToAPI(c db.PromoCode, batchName *string, batchActive bool, discount int64) api.PromoCode {
	out := api.PromoCode{Id: c.ID, Code: c.Code, Kind: api.PromoCodeKind(c.Kind), Percent: percentPtr(c.PercentBp), Amount: amountPtr(c.AmountCents),
		Credits: c.Credits, Days: intPtr(c.Days), Feature: c.Feature, Duration: durationPtr(c.Duration), DurationPeriods: intPtr(c.DurationPeriods),
		PlanKeys: c.PlanKeys, Cycles: make([]api.BillingCycle, len(c.Cycles)), StartsAt: c.StartsAt, EndsAt: c.EndsAt,
		MaxRedemptions: c.MaxRedemptions, PerCompanyLimit: c.PerCompanyLimit, FirstPurchaseOnly: c.FirstPurchaseOnly,
		MinAmount: amountPtr(c.MinAmountCents), RedemptionCount: c.RedemptionCount, DiscountTotal: FormatKurus(discount), DiscountTotalTry: FormatKurus(0), Active: c.Active,
		State: api.PromoCodeState(CodeState(c, batchActive, s.now())), Note: c.Note, CreatedAt: c.CreatedAt,
		ExtensionBenefit: benefitToAPI(c.ExtensionKey, c.ExtensionBenefit, c.ExtensionValue, c.ExtensionMonths)}
	for i, x := range c.Cycles {
		out.Cycles[i] = api.BillingCycle(x)
	}
	if out.PlanKeys == nil {
		out.PlanKeys = []string{}
	}
	if c.BatchID != nil {
		name := ""
		if batchName != nil {
			name = *batchName
		}
		out.Batch = &api.PromoBatchRef{Id: *c.BatchID, Name: name}
	}
	return out
}

func listRowCode(r db.ListPromoCodesRow) db.PromoCode {
	return db.PromoCode{ID: r.ID, Code: r.Code, BatchID: r.BatchID, Kind: r.Kind, PercentBp: r.PercentBp, AmountCents: r.AmountCents,
		Credits: r.Credits, Days: r.Days, Feature: r.Feature, Duration: r.Duration, DurationPeriods: r.DurationPeriods, PlanKeys: r.PlanKeys,
		Cycles: r.Cycles, StartsAt: r.StartsAt, EndsAt: r.EndsAt, MaxRedemptions: r.MaxRedemptions, PerCompanyLimit: r.PerCompanyLimit,
		FirstPurchaseOnly: r.FirstPurchaseOnly, MinAmountCents: r.MinAmountCents, RedemptionCount: r.RedemptionCount, Active: r.Active,
		Note: r.Note, CreatedBy: r.CreatedBy, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
		ExtensionKey: r.ExtensionKey, ExtensionBenefit: r.ExtensionBenefit, ExtensionValue: r.ExtensionValue, ExtensionMonths: r.ExtensionMonths}
}

// ListCodes lists codes (platform admin).
func (s *Service) ListCodes(ctx context.Context, p api.ListPlatformPromoCodesParams) ([]api.PromoCode, error) {
	lim := int32(200)
	if p.Limit != nil {
		lim = int32(*p.Limit) //nolint:gosec // bounded by the spec
	}
	var kind, qs *string
	if p.Kind != nil {
		k := string(*p.Kind)
		kind = &k
	}
	if p.Q != nil && strings.TrimSpace(*p.Q) != "" {
		v := strings.TrimSpace(*p.Q)
		qs = &v
	}
	var out []api.PromoCode
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		rows, err := q.ListPromoCodes(ctx, db.ListPromoCodesParams{BatchID: p.BatchId, Kind: kind, Active: p.Active, Q: qs, Lim: lim})
		if err != nil {
			return err
		}
		out = make([]api.PromoCode, len(rows))
		for i, r := range rows {
			out[i] = s.codeToAPI(listRowCode(r), r.BatchName, r.BatchActive, r.DiscountTotalCents)
			out[i].DiscountTotalTry = FormatKurus(r.DiscountTotalKurus)
		}
		return nil
	})
	return out, err
}

// csvSafe keeps a spreadsheet from reading a cell as a formula.
func csvSafe(v string) string {
	if v != "" && strings.ContainsRune("=+-@\t\r", rune(v[0])) {
		return "'" + v
	}
	return v
}

var codesCSVHeader = []string{"code", "batch", "kind", "percent", "amount", "credits", "days", "feature", "duration", "duration_periods",
	"plan_keys", "cycles", "starts_at", "ends_at", "max_redemptions", "per_company_limit", "first_purchase_only", "min_amount",
	"redemptions", "active", "note", "created_at"}

// WriteCodesCSV writes codes (one batch's, or all) as CSV (platform admin).
func (s *Service) WriteCodesCSV(ctx context.Context, w http.ResponseWriter, batch *uuid.UUID) error {
	var rows []db.ListPromoCodesForExportRow
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		var err error
		if rows, err = q.ListPromoCodesForExport(ctx, batch); err != nil {
			return err
		}
		ch := map[string]any{"codes": len(rows)}
		if batch != nil {
			ch["batch_id"] = batch.String()
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.code_export", EntityType: "promo_code", Changes: ch})
	})
	if err != nil {
		return err
	}
	name := "messora-codes-" + s.now().UTC().Format("20060102") + ".csv"
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="`+name+`"`)
	w.Header().Set("Cache-Control", "no-store")
	cw := csv.NewWriter(w)
	if err := cw.Write(codesCSVHeader); err != nil {
		return err
	}
	str := func(p *string) string {
		if p == nil {
			return ""
		}
		return *p
	}
	num := func(p *int64) string {
		if p == nil {
			return ""
		}
		return strconv.FormatInt(*p, 10)
	}
	money := func(p *int64) string {
		if p == nil {
			return ""
		}
		return FormatKurus(*p)
	}
	ts := func(t *time.Time) string {
		if t == nil {
			return ""
		}
		return t.UTC().Format(time.RFC3339)
	}
	for _, r := range rows {
		rec := []string{r.Code, csvSafe(str(r.BatchName)), r.Kind, str(percentPtr(r.PercentBp)), money(r.AmountCents), num(r.Credits), num(r.Days),
			str(r.Feature), str(r.Duration), num(r.DurationPeriods), strings.Join(r.PlanKeys, " "), strings.Join(r.Cycles, " "), ts(r.StartsAt),
			ts(r.EndsAt), num(r.MaxRedemptions), strconv.FormatInt(r.PerCompanyLimit, 10), strconv.FormatBool(r.FirstPurchaseOnly),
			money(r.MinAmountCents), strconv.FormatInt(r.RedemptionCount, 10), strconv.FormatBool(r.Active), csvSafe(r.Note), ts(&r.CreatedAt)}
		if err := cw.Write(rec); err != nil {
			return err
		}
	}
	cw.Flush()
	return cw.Error()
}

// ── Batches ────────────────────────────────────────────────────────────────

func batchToAPI(b db.PromoBatch, codes, redemptions int64) api.PromoBatch {
	return api.PromoBatch{Id: b.ID, Name: b.Name, Prefix: b.Prefix, CodeCount: b.CodeCount, Codes: codes, Redemptions: redemptions,
		Active: b.Active, Note: b.Note, CreatedAt: b.CreatedAt}
}

// CreateBatch generates count unique codes with the same rules (platform
// admin).
func (s *Service) CreateBatch(ctx context.Context, admin *principal.Principal, in api.PromoBatchInput) (api.PromoBatch, error) {
	prefix := strings.ToUpper(strings.TrimSpace(in.Prefix))
	name := strings.TrimSpace(in.Name)
	if len(prefix) < 2 || len(prefix) > 12 {
		return api.PromoBatch{}, apperr.Validation("prefix", "2–12 letters or digits.")
	}
	if l := len([]rune(name)); l < 2 || l > 120 {
		return api.PromoBatch{}, apperr.Validation("name", "Name the batch (2–120 characters).")
	}
	if in.Count < 1 || in.Count > 10_000 {
		return api.PromoBatch{}, apperr.Validation("count", "Between 1 and 10,000 codes.")
	}
	var out api.PromoBatch
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		r, err := s.rulesOf(ctx, q, in.Rules)
		if err != nil {
			return err
		}
		b, err := q.InsertPromoBatch(ctx, db.InsertPromoBatchParams{Name: name, Prefix: prefix, CodeCount: int64(in.Count), Note: r.note,
			CreatedBy: actorID(admin)})
		if err != nil {
			return err
		}
		made := 0
		// Random codes rarely collide; a taken one is simply generated
		// again.
		for round := 0; made < in.Count; round++ {
			if round > 20 {
				return apperr.Conflict("BATCH_FAILED", "Could not generate unique codes; try another prefix.")
			}
			n := min(in.Count-made, 1000)
			codes := make([]string, 0, n)
			seen := map[string]bool{}
			for len(codes) < n {
				c, err := BatchCode(prefix)
				if err != nil {
					return err
				}
				if !seen[c] {
					seen[c] = true
					codes = append(codes, c)
				}
			}
			ek, eb, ev, em := r.extFields()
			got, err := q.InsertPromoBatchCodes(ctx, db.InsertPromoBatchCodesParams{BatchID: b.ID, Kind: r.kind, PercentBp: r.percentBP,
				ExtensionKey: ek, ExtensionBenefit: eb, ExtensionValue: ev, ExtensionMonths: em,
				AmountCents: r.amount, Credits: r.credits, Days: r.days, Feature: r.feature, Duration: r.duration, DurationPeriods: r.durationPeriods,
				PlanKeys: r.planKeys, Cycles: r.cycles, StartsAt: r.startsAt, EndsAt: r.endsAt, MaxRedemptions: r.maxRedemptions,
				PerCompanyLimit: r.perCompany, FirstPurchaseOnly: r.firstPurchase, MinAmountCents: r.minAmount, Note: r.note,
				CreatedBy: actorID(admin), Codes: codes})
			if err != nil {
				return err
			}
			made += len(got)
		}
		out = batchToAPI(b, int64(made), 0)
		return audit.Record(ctx, q, audit.Entry{Action: "platform.code_batch_create", EntityType: "promo_batch", EntityID: &b.ID,
			Changes: map[string]any{"name": b.Name, "prefix": b.Prefix, "count": made, "kind": r.kind}})
	})
	return out, err
}

// Batches lists batches (platform admin).
func (s *Service) Batches(ctx context.Context) ([]api.PromoBatch, error) {
	var out []api.PromoBatch
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		rows, err := q.ListPromoBatches(ctx, 500)
		if err != nil {
			return err
		}
		out = make([]api.PromoBatch, len(rows))
		for i, r := range rows {
			out[i] = batchToAPI(db.PromoBatch{ID: r.ID, Name: r.Name, Prefix: r.Prefix, CodeCount: r.CodeCount, Active: r.Active, Note: r.Note,
				CreatedAt: r.CreatedAt}, r.Codes, r.Redemptions)
		}
		return nil
	})
	return out, err
}

// SetBatchActive switches a batch's codes on or off (platform admin).
func (s *Service) SetBatchActive(ctx context.Context, id uuid.UUID, active bool) (api.PromoBatch, error) {
	var out api.PromoBatch
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		b, err := q.SetPromoBatchActive(ctx, db.SetPromoBatchActiveParams{ID: id, Active: active})
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Batch not found.")
		}
		if err != nil {
			return err
		}
		rows, err := q.ListPromoBatches(ctx, 500)
		if err != nil {
			return err
		}
		out = batchToAPI(b, 0, 0)
		for _, r := range rows {
			if r.ID == id {
				out.Codes, out.Redemptions = r.Codes, r.Redemptions
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.code_batch_update", EntityType: "promo_batch", EntityID: &id,
			Changes: map[string]any{"active": active}})
	})
	return out, err
}

// ── Redemptions and stats ──────────────────────────────────────────────────

// PlatformRedemptions lists redemptions of every company (platform admin).
func (s *Service) PlatformRedemptions(ctx context.Context, p api.ListPlatformPromoRedemptionsParams) ([]api.PromoRedemption, error) {
	lim := int32(200)
	if p.Limit != nil {
		lim = int32(*p.Limit) //nolint:gosec // bounded by the spec
	}
	var status *string
	if p.Status != nil {
		v := string(*p.Status)
		status = &v
	}
	var out []api.PromoRedemption
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		rows, err := q.ListPlatformPromoRedemptions(ctx, db.ListPlatformPromoRedemptionsParams{CodeID: p.CodeId, TenantID: p.TenantId,
			Status: status, Lim: lim})
		if err != nil {
			return err
		}
		codes := map[uuid.UUID]db.PromoCode{}
		out = make([]api.PromoRedemption, len(rows))
		for i, r := range rows {
			c, ok := codes[r.CodeID]
			if !ok {
				if c, err = q.GetPromoCode(ctx, r.CodeID); err != nil {
					return err
				}
				codes[r.CodeID] = c
			}
			v := redemptionToAPI(db.PromoRedemption{ID: r.ID, TenantID: r.TenantID, CodeID: r.CodeID, Code: r.Code, Kind: r.Kind, Status: r.Status,
				PeriodsTotal: r.PeriodsTotal, PeriodsUsed: r.PeriodsUsed, DiscountKurus: r.DiscountKurus, DiscountCents: r.DiscountCents, ProformaID: r.ProformaID, Reward: r.Reward,
				RedeemedBy: r.RedeemedBy, ReleasedAt: r.ReleasedAt, ReleaseReason: r.ReleaseReason, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt}, c)
			v.Tenant = &api.TenantRef{Id: r.TenantID, Slug: r.TenantSlug, Name: r.TenantName}
			v.RedeemedByEmail, v.ProformaNumber = r.RedeemedByEmail, r.ProformaNumber
			out[i] = v
		}
		return nil
	})
	return out, err
}

// ReleaseRedemption releases a redemption (platform admin): its place in
// the limits is free again and a discount stops for later periods; a
// bonus already granted stays.
func (s *Service) ReleaseRedemption(ctx context.Context, id uuid.UUID, reason string) (api.PromoRedemption, error) {
	reason = strings.TrimSpace(reason)
	if l := len([]rune(reason)); l < 3 || l > 500 {
		return api.PromoRedemption{}, apperr.Validation("reason", "Say why (3–500 characters).")
	}
	var red db.PromoRedemption
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		var err error
		red, err = q.GetPlatformPromoRedemption(ctx, id)
		return err
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return api.PromoRedemption{}, apperr.NotFound("Redemption not found.")
	}
	if err != nil {
		return api.PromoRedemption{}, err
	}
	var c db.PromoCode
	err = s.tenantTx(ctx, red.TenantID, func(ctx context.Context, q *db.Queries, _ *effects) error {
		cur, err := q.GetPromoRedemptionForUpdate(ctx, id)
		if err != nil {
			return err
		}
		if cur.Status == RedemptionReleased {
			return apperr.Conflict("REDEMPTION_RELEASED", "This redemption is released already.")
		}
		if red, err = s.release(ctx, q, cur, "admin: "+reason); err != nil {
			return err
		}
		c, err = q.GetPromoCode(ctx, red.CodeID)
		return err
	})
	if err != nil {
		return api.PromoRedemption{}, err
	}
	return redemptionToAPI(red, c), nil
}

// Stats is what the codes gave away (platform admin).
func (s *Service) Stats(ctx context.Context) (api.PromoStats, error) {
	var out api.PromoStats
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		st, err := q.PromoStats(ctx)
		if err != nil {
			return err
		}
		out = api.PromoStats{Redemptions: st.Redemptions, Released: st.Released, LiveDiscounts: st.LiveDiscounts,
			DiscountTotal: FormatKurus(st.DiscountTotalCents), DiscountTotalTry: FormatKurus(st.DiscountTotalKurus),
			CreditsTotal: st.CreditsTotal, BalanceTotal: FormatKurus(st.BalanceTotalCents), BalanceTotalTry: FormatKurus(st.BalanceTotalKurus),
			TrialExtensions: st.TrialExtensions, FeatureUnlocks: st.FeatureUnlocks}
		rows, err := q.PromoStatsByCode(ctx, 20)
		if err != nil {
			return err
		}
		type byCode = struct {
			Code             string            `json:"code"`
			CodeId           uuid.UUID         `json:"code_id"` //nolint:revive // the generated field name
			DiscountTotal    api.Amount        `json:"discount_total"`
			DiscountTotalTry api.Amount        `json:"discount_total_try"`
			Kind             api.PromoCodeKind `json:"kind"`
			Redemptions      int64             `json:"redemptions"`
		}
		out.ByCode = make([]byCode, 0, len(rows))
		for _, r := range rows {
			out.ByCode = append(out.ByCode, byCode{Code: r.Code, CodeId: r.CodeID, DiscountTotal: FormatKurus(r.DiscountTotalCents),
				DiscountTotalTry: FormatKurus(r.DiscountTotalKurus),
				Kind:             api.PromoCodeKind(r.Kind), Redemptions: r.Redemptions})
		}
		return nil
	})
	return out, err
}

// isOneDiscount reports the unique violation of one live discount per
// company (two discounts redeemed at the same moment).
func isOneDiscount(err error) bool {
	var pe *pgconn.PgError
	return errors.As(err, &pe) && pe.Code == "23505" && pe.ConstraintName == "promo_redemptions_one_discount"
}
