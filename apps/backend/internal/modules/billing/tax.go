package billing

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	openapi_types "github.com/oapi-codegen/runtime/types"
	"golang.org/x/text/language"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Taxes (docs/BILLING.md "Taxes"). The platform admin keeps the rates
// (tax_rates): per country, with the days they are valid. The buyer's
// country picks one; the rate, its name and the amount are copied to the
// proforma and the invoice, so a later change touches nothing issued. The
// code knows no tax law: a country that is exempt is a 0 % rate an admin
// enters.

// HomeCountry is the country of an unknown buyer.
const HomeCountry = "TR"

// Tax is the tax of one buyer on one day.
type Tax struct {
	// Country is the rate's (nil: the rate of every other country).
	Country *string
	Name    string
	RateBP  int64
	// Included: the prices contain it.
	Included bool
	// ExemptionCode and ExemptionNote are an exemption's code on the
	// e-invoice (302: service export) and the note printed on documents.
	ExemptionCode *string
	ExemptionNote string
}

// validOn reports whether the rate is in effect on day (both ends are
// inclusive days of the Istanbul calendar).
func validOn(r db.TaxRate, day time.Time) bool {
	return (!r.ValidFrom.Valid || !day.Before(r.ValidFrom.Time)) && (!r.ValidTo.Valid || !day.After(r.ValidTo.Time))
}

// TaxFor is the tax of a buyer in country at now: the country's rate, else
// the rate of every other country, else the default. country "" (not known
// yet) is the default. Without any rate in effect ok is false and nothing
// is sold: no tax is something an admin decides, not a fallback.
func (p Pricing) TaxFor(country string, now time.Time) (Tax, bool) {
	day := pgDate(now).Time
	best, rank := db.TaxRate{}, 0
	for _, r := range p.TaxRates {
		if !validOn(r, day) {
			continue
		}
		n := 0
		switch {
		case country != "" && r.Country != nil && *r.Country == country:
			n = 3
		case country != "" && r.Country == nil:
			n = 2
		case r.IsDefault:
			n = 1
		}
		if n > rank {
			best, rank = r, n
		}
	}
	if rank == 0 {
		return Tax{Included: p.API.PricesIncludeTax}, false
	}
	return Tax{Country: best.Country, Name: best.Name, RateBP: best.RateBp, Included: p.API.PricesIncludeTax, ExemptionCode: best.ExemptionCode,
		ExemptionNote: best.ExemptionNote}, true
}

func hasTax(p Pricing, now time.Time) bool {
	_, ok := p.TaxFor("", now)
	return ok
}

// Error codes of taxes.
const (
	CodeTaxOverlap  = "TAX_RATE_OVERLAP"
	CodeTaxRequired = "TAX_RATE_REQUIRED"
)

func errNoTax() error {
	return apperr.Conflict(CodeTaxRequired, "Billing is not set up yet: no tax rate is in effect for this country.")
}

func taxToAPI(t Tax) api.Tax {
	return api.Tax{Country: t.Country, Name: t.Name, RatePercent: FormatRateBP(t.RateBP), Included: t.Included, ExemptionCode: t.ExemptionCode,
		ExemptionNote: t.ExemptionNote}
}

// buyerTax is the context tenant's tax (the default without invoice
// details).
func buyerTax(ctx context.Context, q *db.Queries, p Pricing, now time.Time) (Tax, error) {
	country := ""
	prof, err := q.GetBillingProfile(ctx)
	if err == nil {
		country = prof.Country
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return Tax{}, err
	}
	t, _ := p.TaxFor(country, now)
	return t, nil
}

// ── Rates (platform admin) ─────────────────────────────────────────────────

func taxRateToAPI(r db.TaxRate, now time.Time) api.TaxRate {
	return api.TaxRate{Id: r.ID, Country: r.Country, Name: r.Name, RatePercent: FormatRateBP(r.RateBp), ValidFrom: datePtr(r.ValidFrom),
		ValidTo: datePtr(r.ValidTo), IsDefault: r.IsDefault, Active: validOn(r, pgDate(now).Time), CreatedAt: r.CreatedAt,
		ExemptionCode: r.ExemptionCode, ExemptionNote: r.ExemptionNote}
}

// TaxRates lists every rate.
func (s *Service) TaxRates(ctx context.Context) ([]api.TaxRate, error) {
	rows, err := s.q.ListTaxRates(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]api.TaxRate, len(rows))
	for i, r := range rows {
		out[i] = taxRateToAPI(r, s.now())
	}
	return out, nil
}

// ValidCountry reports an assigned ISO 3166-1 alpha-2 code.
func ValidCountry(c string) bool {
	if !countryShape.MatchString(c) {
		return false
	}
	r, err := language.ParseRegion(c)
	return err == nil && r.IsCountry() && r.Canonicalize().String() == c
}

var (
	countryShape  = regexp.MustCompile(`^[A-Z]{2}$`)
	exemptionCode = regexp.MustCompile(`^[0-9]{3}$`)
)

func optionalDate(d *openapi_types.Date) pgtype.Date {
	if d == nil {
		return pgtype.Date{}
	}
	return dateOnly(d.Time)
}

// taxRateOf validates an input (ID and times stay empty).
func taxRateOf(in api.TaxRateInput) (db.TaxRate, error) {
	r := db.TaxRate{Name: strings.TrimSpace(in.Name), ValidFrom: optionalDate(in.ValidFrom), ValidTo: optionalDate(in.ValidTo), IsDefault: in.IsDefault}
	if in.Country != nil {
		c := strings.ToUpper(strings.TrimSpace(*in.Country))
		if !ValidCountry(c) {
			return r, apperr.Validation("country", "Choose a country.")
		}
		r.Country = &c
	}
	if n := len([]rune(r.Name)); n < 1 || n > 40 {
		return r, apperr.Validation("name", "Name the tax as it is printed on documents, e.g. KDV or VAT.")
	}
	var err error
	if r.RateBp, err = ParseRateBP(in.RatePercent); err != nil {
		return r, apperr.Validation("rate_percent", "Enter a percentage between 0 and 100, e.g. 20.")
	}
	if r.ValidFrom.Valid && r.ValidTo.Valid && r.ValidTo.Time.Before(r.ValidFrom.Time) {
		return r, apperr.Validation("valid_to", "The last day is before the first one.")
	}
	if c := strings.TrimSpace(deref(in.ExemptionCode, "")); c != "" {
		if !exemptionCode.MatchString(c) {
			return r, apperr.Validation("exemption_code", "An exemption code has three digits, e.g. 302 (service export).")
		}
		if r.RateBp != 0 {
			return r, apperr.Validation("exemption_code", "An exempt rate is 0 %.")
		}
		r.ExemptionCode = &c
	}
	r.ExemptionNote = strings.TrimSpace(deref(in.ExemptionNote, ""))
	if len([]rune(r.ExemptionNote)) > 200 {
		return r, apperr.Validation("exemption_note", "At most 200 characters.")
	}
	return r, nil
}

// overlap reports whether two validity windows share a day.
func overlap(a, b db.TaxRate) bool {
	return (!a.ValidTo.Valid || !b.ValidFrom.Valid || !b.ValidFrom.Time.After(a.ValidTo.Time)) &&
		(!b.ValidTo.Valid || !a.ValidFrom.Valid || !a.ValidFrom.Time.After(b.ValidTo.Time))
}

// checkTaxRates checks r against the other rates: one rate per country and
// one default on any day.
func checkTaxRates(others []db.TaxRate, r db.TaxRate) error {
	for _, o := range others {
		if o.ID == r.ID || !overlap(o, r) {
			continue
		}
		if deref(o.Country, "") == deref(r.Country, "") {
			return apperr.Conflict(CodeTaxOverlap, "This country already has a rate on some of these days; end that one first.")
		}
		if o.IsDefault && r.IsDefault {
			return apperr.Conflict(CodeTaxOverlap, "Another default rate is in effect on some of these days; end it or clear its default first.")
		}
	}
	return nil
}

// changeTaxRate runs fn with the current rates under the lock and checks
// that a default is still in effect today.
func (s *Service) changeTaxRate(ctx context.Context, action string, fn func(ctx context.Context, q *db.Queries, cur []db.TaxRate) (db.TaxRate, error)) (api.TaxRate, error) {
	var out db.TaxRate
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		if err := q.LockTaxRates(ctx); err != nil {
			return err
		}
		cur, err := q.ListTaxRates(ctx)
		if err != nil {
			return err
		}
		if out, err = fn(ctx, q, cur); err != nil {
			return err
		}
		after, err := q.ListTaxRates(ctx)
		if err != nil {
			return err
		}
		if hasTax(Pricing{TaxRates: cur}, s.now()) && !hasTax(Pricing{TaxRates: after}, s.now()) {
			return apperr.Conflict(CodeTaxRequired, "One default rate must be in effect: nothing can be sold without one. Add or choose another default first.")
		}
		return audit.Record(ctx, q, audit.Entry{Action: action, EntityType: "tax_rate", EntityID: &out.ID, Changes: map[string]any{
			"country": out.Country, "name": out.Name, "rate_percent": FormatRateBP(out.RateBp), "valid_from": datePtr(out.ValidFrom),
			"valid_to": datePtr(out.ValidTo), "is_default": out.IsDefault}})
	})
	if err != nil {
		return api.TaxRate{}, err
	}
	s.InvalidateSettings()
	return taxRateToAPI(out, s.now()), nil
}

// CreateTaxRate adds a rate.
func (s *Service) CreateTaxRate(ctx context.Context, in api.TaxRateInput) (api.TaxRate, error) {
	r, err := taxRateOf(in)
	if err != nil {
		return api.TaxRate{}, err
	}
	return s.changeTaxRate(ctx, "platform.tax_rate_create", func(ctx context.Context, q *db.Queries, cur []db.TaxRate) (db.TaxRate, error) {
		if err := checkTaxRates(cur, r); err != nil {
			return r, err
		}
		return q.InsertTaxRate(ctx, db.InsertTaxRateParams{Country: r.Country, Name: r.Name, RateBp: r.RateBp, ValidFrom: r.ValidFrom, ValidTo: r.ValidTo,
			IsDefault: r.IsDefault, CreatedBy: actorID(principal.From(ctx)), ExemptionCode: r.ExemptionCode, ExemptionNote: r.ExemptionNote})
	})
}

// UpdateTaxRate replaces a rate.
func (s *Service) UpdateTaxRate(ctx context.Context, id uuid.UUID, in api.TaxRateInput) (api.TaxRate, error) {
	r, err := taxRateOf(in)
	if err != nil {
		return api.TaxRate{}, err
	}
	r.ID = id
	return s.changeTaxRate(ctx, "platform.tax_rate_update", func(ctx context.Context, q *db.Queries, cur []db.TaxRate) (db.TaxRate, error) {
		if err := checkTaxRates(cur, r); err != nil {
			return r, err
		}
		out, err := q.UpdateTaxRate(ctx, db.UpdateTaxRateParams{ID: id, Country: r.Country, Name: r.Name, RateBp: r.RateBp, ValidFrom: r.ValidFrom,
			ValidTo: r.ValidTo, IsDefault: r.IsDefault, ExemptionCode: r.ExemptionCode, ExemptionNote: r.ExemptionNote})
		if errors.Is(err, pgx.ErrNoRows) {
			return out, apperr.NotFound("Tax rate not found.")
		}
		return out, err
	})
}

// DeleteTaxRate deletes a rate (documents keep their copy).
func (s *Service) DeleteTaxRate(ctx context.Context, id uuid.UUID) error {
	_, err := s.changeTaxRate(ctx, "platform.tax_rate_delete", func(ctx context.Context, q *db.Queries, _ []db.TaxRate) (db.TaxRate, error) {
		out, err := q.DeleteTaxRate(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return out, apperr.NotFound("Tax rate not found.")
		}
		return out, err
	})
	return err
}

// ── The buyer's tax number ─────────────────────────────────────────────────

// vatNumbers are the formats of VAT numbers by country, after the country
// prefix. Only the format is checked: no register is asked whether the
// number exists.
var vatNumbers = map[string]*regexp.Regexp{
	"AT": regexp.MustCompile(`^U[0-9]{8}$`), "BE": regexp.MustCompile(`^[01][0-9]{9}$`), "BG": regexp.MustCompile(`^[0-9]{9,10}$`),
	"CY": regexp.MustCompile(`^[0-9]{8}[A-Z]$`), "CZ": regexp.MustCompile(`^[0-9]{8,10}$`), "DE": regexp.MustCompile(`^[0-9]{9}$`),
	"DK": regexp.MustCompile(`^[0-9]{8}$`), "EE": regexp.MustCompile(`^[0-9]{9}$`), "ES": regexp.MustCompile(`^[0-9A-Z][0-9]{7}[0-9A-Z]$`),
	"FI": regexp.MustCompile(`^[0-9]{8}$`), "FR": regexp.MustCompile(`^[0-9A-Z]{2}[0-9]{9}$`), "GR": regexp.MustCompile(`^[0-9]{9}$`),
	"HR": regexp.MustCompile(`^[0-9]{11}$`), "HU": regexp.MustCompile(`^[0-9]{8}$`), "IE": regexp.MustCompile(`^[0-9][0-9A-Z][0-9]{5}[A-Z]{1,2}$`),
	"IT": regexp.MustCompile(`^[0-9]{11}$`), "LT": regexp.MustCompile(`^([0-9]{9}|[0-9]{12})$`), "LU": regexp.MustCompile(`^[0-9]{8}$`),
	"LV": regexp.MustCompile(`^[0-9]{11}$`), "MT": regexp.MustCompile(`^[0-9]{8}$`), "NL": regexp.MustCompile(`^[0-9]{9}B[0-9]{2}$`),
	"PL": regexp.MustCompile(`^[0-9]{10}$`), "PT": regexp.MustCompile(`^[0-9]{9}$`), "RO": regexp.MustCompile(`^[0-9]{2,10}$`),
	"SE": regexp.MustCompile(`^[0-9]{12}$`), "SI": regexp.MustCompile(`^[0-9]{8}$`), "SK": regexp.MustCompile(`^[0-9]{10}$`),
	"GB": regexp.MustCompile(`^([0-9]{9}|[0-9]{12}|GD[0-9]{3}|HA[0-9]{3})$`), "CH": regexp.MustCompile(`^E?[0-9]{9}(MWST|TVA|IVA)?$`),
}

var anyTaxNumber = regexp.MustCompile(`^[0-9A-Z]{4,20}$`)

// NormalizeTaxNumber drops separators and upper-cases a tax number.
func NormalizeTaxNumber(s string) string {
	return strings.Map(func(r rune) rune {
		switch {
		case r >= 'a' && r <= 'z':
			return r - 'a' + 'A'
		case strings.ContainsRune(" .-/\t ", r):
			return -1
		}
		return r
	}, s)
}

// CheckTaxNumber checks a normalized tax number of a buyer in country
// (company or individual). In Türkiye it is required: a company's VKN (10
// digits), an individual's TCKN with its check digits. Elsewhere it is
// optional; a company's number has the country's VAT format where it is
// known.
func CheckTaxNumber(country, kind, number string) error {
	if country == HomeCountry {
		if kind == "company" && !digits(number, 10) {
			return apperr.Validation("tax_number", "A company's tax number (VKN) has 10 digits.")
		}
		if kind != "company" && !validTCKN(number) {
			return apperr.Validation("tax_number", "Enter a valid 11-digit Turkish identity number (TCKN).")
		}
		return nil
	}
	if number == "" {
		return nil
	}
	prefix := country
	if country == "GR" {
		prefix = "EL"
	}
	if re, ok := vatNumbers[country]; ok && kind == "company" {
		if !re.MatchString(strings.TrimPrefix(number, prefix)) && !re.MatchString(number) {
			return apperr.Validation("tax_number", "This is not a VAT number of the chosen country; leave it empty when you have none.")
		}
		return nil
	}
	if !anyTaxNumber.MatchString(number) {
		return apperr.Validation("tax_number", "A tax number has 4 to 20 letters and digits; leave it empty when you have none.")
	}
	return nil
}

// ForeignTax is the tax of a buyer abroad without a rate of its own country
// (the website's dollar prices): the rate of "other countries", else the
// default.
func (p Pricing) ForeignTax(now time.Time) (Tax, bool) { return p.TaxFor("ZZ", now) }
