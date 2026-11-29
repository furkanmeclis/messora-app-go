package billing

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing/tcmb"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The exchange rate (Phase 18 P1, docs/BILLING.md "Exchange rate"). The
// message balance converts Meta's USD prices at the rate in effect,
// pricing.fx_usd_try. With the daily rate on (the default) a platform job
// fetches TCMB's bulletin (today.xml) every hour, stores each bulletin
// once (USD and EUR, every field) and applies the new bulletin's USD rate.
// The field is TCMB's ForexSelling (döviz satış) by default: Messora
// buys the dollars it pays Meta with by transfer, so the forex selling
// rate is its cost; BanknoteSelling (cash) may be chosen. TCMB publishes
// on business days only (around 15:30): on weekends and holidays today.xml
// keeps the last bulletin, which is already stored, so nothing changes;
// when the fetch fails the last rate stays in effect. A platform admin can
// set a rate by hand at any time (kept in the history); with the daily
// rate on, the next bulletin replaces it.

// FXSettingKey is the platform_settings key of the daily rate.
const FXSettingKey = "billing_fx"

// TypeFXFetch is the platform job that fetches TCMB's bulletin.
const TypeFXFetch = "billing:fx_fetch"

// Rate fields of a TCMB bulletin.
const (
	RateForexSelling    = "forex_selling"
	RateBanknoteSelling = "banknote_selling"
)

type fxStored struct {
	Auto        bool       `json:"auto"`
	RateType    string     `json:"rate_type"`
	LastError   string     `json:"last_error"`
	LastFetchAt *time.Time `json:"last_fetch_at,omitempty"`
}

func defaultFX() fxStored { return fxStored{Auto: true, RateType: RateForexSelling} }

func (s *Service) fxSettings(ctx context.Context, q db.Querier) (fxStored, error) {
	st, err := readSetting(ctx, q, FXSettingKey, defaultFX())
	if st.RateType != RateBanknoteSelling {
		st.RateType = RateForexSelling
	}
	return st, err
}

func pick(r tcmb.Rate, field string) string {
	if field == RateBanknoteSelling && r.BanknoteSelling != "" {
		return r.BanknoteSelling
	}
	return r.ForexSelling
}

func nonEmpty(v string) *string {
	if v == "" {
		return nil
	}
	return &v
}

// applyRate makes r the USD → TL rate in effect (q in a platform
// transaction).
func (s *Service) applyRate(ctx context.Context, q *db.Queries, r Rate) error {
	_, cur, err := ReadSettings(ctx, q)
	if err != nil {
		return err
	}
	in := cur.API
	in.FxUsdTry = r.String()
	now := s.now()
	in.FxUpdatedAt = &now
	return saveSetting(ctx, q, PricingKey, in)
}

// FetchFX fetches TCMB's bulletin, stores it once and, with the daily rate
// on, applies a new bulletin's USD rate. It returns whether a new rate was
// applied.
func (s *Service) FetchFX(ctx context.Context) (bool, error) {
	url := s.o.TCMBURL
	if url == "" {
		url = tcmb.TodayURL
	}
	b, ferr := tcmb.Fetch(ctx, s.o.TCMBHTTP, url)
	applied := false
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		st, err := s.fxSettings(ctx, q)
		if err != nil {
			return err
		}
		now := s.now()
		st.LastFetchAt = &now
		if ferr != nil {
			st.LastError = truncate(ferr.Error(), 300)
			return saveSetting(ctx, q, FXSettingKey, st)
		}
		st.LastError = ""
		day := pgtype.Date{Time: b.Day, Valid: true}
		var usdNew bool
		for _, code := range []string{"USD", "EUR"} {
			r, ok := b.Rates[code]
			if !ok || pick(r, st.RateType) == "" {
				continue
			}
			n, err := q.InsertTCMBRate(ctx, db.InsertTCMBRateParams{Day: day, Currency: code, ForexBuying: nonEmpty(r.ForexBuying),
				ForexSelling: nonEmpty(r.ForexSelling), BanknoteBuying: nonEmpty(r.BanknoteBuying), BanknoteSelling: nonEmpty(r.BanknoteSelling),
				Rate: pick(r, st.RateType), Bulletin: b.Number})
			if err != nil {
				return err
			}
			if code == "USD" && n == 1 {
				usdNew = true
			}
		}
		if usdNew && st.Auto {
			rate, err := ParseRate(pick(b.Rates["USD"], st.RateType))
			if err != nil || rate.IsZero() {
				st.LastError = "the bulletin's USD rate is not a number"
				return saveSetting(ctx, q, FXSettingKey, st)
			}
			if err := s.applyRate(ctx, q, rate); err != nil {
				return err
			}
			if err := q.MarkRateApplied(ctx, db.MarkRateAppliedParams{Day: day, Currency: "USD"}); err != nil {
				return err
			}
			applied = true
			if err := audit.Record(ctx, q, audit.Entry{Action: "platform.fx_rate", EntityType: "platform_settings",
				Changes: map[string]any{"source": "tcmb", "usd_try": rate.String(), "bulletin": b.Number, "day": b.Day.Format(time.DateOnly)}}); err != nil {
				return err
			}
		}
		return saveSetting(ctx, q, FXSettingKey, st)
	})
	if err != nil {
		return false, err
	}
	if applied {
		s.InvalidateSettings()
	}
	if ferr != nil {
		s.o.Logger.WarnContext(ctx, "TCMB rates: the last rate stays in effect", "err", ferr)
	}
	return applied, ferr
}

// SetManualFX sets the USD → TL rate by hand (platform admin).
func (s *Service) SetManualFX(ctx context.Context, admin *principal.Principal, value string) (api.FXOverview, error) {
	r, err := ParseRate(value)
	if err != nil || r.IsZero() {
		return api.FXOverview{}, apperr.Validation("usd_try", "Enter the USD → TL rate, e.g. 42.18.")
	}
	err = s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		if err := s.applyRate(ctx, q, r); err != nil {
			return err
		}
		if err := q.InsertManualRate(ctx, db.InsertManualRateParams{Day: pgDate(s.now()), Currency: "USD", Rate: r.String(), CreatedBy: actorID(admin)}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.fx_rate", EntityType: "platform_settings",
			Changes: map[string]any{"source": "manual", "usd_try": r.String()}})
	})
	if err != nil {
		return api.FXOverview{}, err
	}
	s.InvalidateSettings()
	return s.FXOverview(ctx)
}

// UpdateFXSettings switches the daily rate and chooses its field.
func (s *Service) UpdateFXSettings(ctx context.Context, in api.FXSettings) (api.FXOverview, error) {
	if in.RateType != RateForexSelling && in.RateType != RateBanknoteSelling {
		return api.FXOverview{}, apperr.Validation("rate_type", "Choose forex_selling or banknote_selling.")
	}
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		st, err := s.fxSettings(ctx, q)
		if err != nil {
			return err
		}
		st.Auto, st.RateType = in.Auto, string(in.RateType)
		if err := saveSetting(ctx, q, FXSettingKey, st); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.fx_settings", EntityType: "platform_settings",
			Changes: map[string]any{"auto": st.Auto, "rate_type": st.RateType}})
	})
	if err != nil {
		return api.FXOverview{}, err
	}
	return s.FXOverview(ctx)
}

// FXOverview is the platform panel's exchange rate page.
func (s *Service) FXOverview(ctx context.Context) (api.FXOverview, error) {
	pctx := tenant.Platform(ctx)
	st, err := s.fxSettings(pctx, s.q)
	if err != nil {
		return api.FXOverview{}, err
	}
	_, pricing, err := ReadSettings(pctx, s.q)
	if err != nil {
		return api.FXOverview{}, err
	}
	rows, err := s.q.ListFXRates(pctx, db.ListFXRatesParams{Lim: 120})
	if err != nil {
		return api.FXOverview{}, err
	}
	out := api.FXOverview{Settings: api.FXSettings{Auto: st.Auto, RateType: api.FXSettingsRateType(st.RateType)}, UsdTry: pricing.FX.String(),
		UpdatedAt: pricing.API.FxUpdatedAt, LastFetchError: st.LastError, History: make([]api.FXRate, len(rows))}
	for i, r := range rows {
		out.History[i] = api.FXRate{Id: r.ID, Day: openapi_types.Date{Time: r.Day.Time}, Currency: r.Currency, Source: api.FXRateSource(r.Source),
			ForexBuying: trimRate(r.ForexBuying), ForexSelling: trimRate(r.ForexSelling), BanknoteBuying: trimRate(r.BanknoteBuying),
			BanknoteSelling: trimRate(r.BanknoteSelling), Rate: trimRate(r.Rate), Bulletin: r.Bulletin, Applied: r.Applied, CreatedAt: r.CreatedAt}
		if out.LastBulletinDay == nil && r.Source == "tcmb" {
			d := openapi_types.Date{Time: r.Day.Time}
			out.LastBulletinDay = &d
		}
	}
	return out, nil
}

func trimRate(v string) string {
	if !strings.Contains(v, ".") {
		return v
	}
	return strings.TrimRight(strings.TrimRight(v, "0"), ".")
}

// TCMBSource is the FXSource of the stored TCMB bulletins: the newest USD
// rate on or before day (the last known one over weekends and holidays).
type TCMBSource struct{ S *Service }

// Rate implements FXSource.
func (t TCMBSource) Rate(ctx context.Context, day time.Time) (Rate, error) {
	rows, err := t.S.q.ListFXRates(tenant.Platform(ctx), db.ListFXRatesParams{Currency: ptrTo("USD"), Lim: 400})
	if err != nil {
		return Rate{}, err
	}
	for _, r := range rows {
		if r.Source == "tcmb" && !r.Day.Time.After(day) {
			return ParseRate(r.Rate)
		}
	}
	return Rate{}, errors.New("billing: no TCMB rate stored yet")
}

func ptrTo[T any](v T) *T { return &v }

var _ FXSource = TCMBSource{}
