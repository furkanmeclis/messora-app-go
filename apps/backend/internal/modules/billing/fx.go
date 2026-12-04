package billing

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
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

// The reference exchange rate (docs/BILLING.md "Exchange rate"). Prices,
// cards and message charges are in US dollars and use no rate; TCMB's USD
// and EUR rates are kept as a reference, e.g. for the lira equivalent of an
// official invoice. A platform job fetches TCMB's bulletin (today.xml) every
// hour and stores each bulletin once, with every field. With the daily rate
// on (the default) a new bulletin's USD rate becomes the reference; the
// field is ForexSelling (döviz satış) unless BanknoteSelling (cash) is
// chosen. TCMB publishes on business days only (around 15:30): on weekends
// and holidays today.xml keeps the last bulletin, so nothing changes; when
// the fetch fails the last rate stays. A platform admin can set a rate by
// hand at any time (kept in the history); the next bulletin replaces it.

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

// FetchFX fetches TCMB's bulletin, stores it once and, with the daily rate
// on, makes a new bulletin's USD rate the reference. It returns whether it
// did.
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
	if ferr != nil {
		s.o.Logger.WarnContext(ctx, "TCMB rates: the last rate stays in effect", "err", ferr)
	}
	return applied, ferr
}

// SetManualFX sets the reference rate by hand (platform admin).
func (s *Service) SetManualFX(ctx context.Context, admin *principal.Principal, value string) (api.FXOverview, error) {
	r, err := ParseRate(value)
	if err != nil || r.IsZero() {
		return api.FXOverview{}, apperr.Validation("usd_try", "Enter the USD → TL rate, e.g. 42.18.")
	}
	err = s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		if err := q.InsertManualRate(ctx, db.InsertManualRateParams{Day: pgDate(s.now()), Currency: "USD", Rate: r.String(), CreatedBy: actorID(admin)}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.fx_rate", EntityType: "platform_settings",
			Changes: map[string]any{"source": "manual", "usd_try": r.String()}})
	})
	if err != nil {
		return api.FXOverview{}, err
	}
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
	cur, err := s.q.LatestAppliedRate(pctx, USD)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return api.FXOverview{}, err
	}
	rows, err := s.q.ListFXRates(pctx, db.ListFXRatesParams{Lim: 120})
	if err != nil {
		return api.FXOverview{}, err
	}
	out := api.FXOverview{Settings: api.FXSettings{Auto: st.Auto, RateType: api.FXSettingsRateType(st.RateType)}, UsdTry: trimRate(cur.Rate),
		LastFetchError: st.LastError, History: make([]api.FXRate, len(rows))}
	if err == nil {
		out.UpdatedAt = &cur.CreatedAt
	}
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
