package billing

import (
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"
)

// Money math (docs/BILLING.md "Money"). Amounts are integer minor units of
// their document's currency: cents, and kuruş on what was issued before the
// change to US dollars (names ending in Kurus hold either; the row's
// currency says which). The message balance is micro-dollars (1 USD =
// 1,000,000) because one message costs a fraction of a cent. Every division
// rounds half up (away from zero for the positive amounts billing uses):
// half a cent becomes a cent. Tax is computed once on a proforma's total,
// never per line.

// Currencies. Everything sold is in USD; TRY is the currency of the
// documents, credits and balances of before.
const (
	USD = "USD"
	TRY = "TRY"
)

// Money renders an amount with its currency ("69.00 USD").
func Money(minor int64, currency string) string { return FormatKurus(minor) + " " + currency }

// MicrosPerKurus converts minor units to micros (cents to micro-dollars).
const MicrosPerKurus = 10_000

// ErrAmount is an amount that is not a decimal with at most two decimals.
var ErrAmount = errors.New("billing: an amount is a number with at most two decimals, e.g. 29 or 29.50")

// roundHalfUp rounds r to the nearest integer, halves away from zero.
func roundHalfUp(r *big.Rat) int64 {
	num := new(big.Int).Set(r.Num())
	den := r.Denom()
	neg := num.Sign() < 0
	if neg {
		num.Neg(num)
	}
	// ⌊(2·num + den) / (2·den)⌋
	n := new(big.Int).Mul(num, big.NewInt(2))
	n.Add(n, den)
	d := new(big.Int).Mul(den, big.NewInt(2))
	q := new(big.Int).Quo(n, d)
	if neg {
		q.Neg(q)
	}
	if !q.IsInt64() {
		if neg {
			return -(1<<62 - 1)
		}
		return 1<<62 - 1
	}
	return q.Int64()
}

// ParseKurus parses a decimal ("29", "29.5", "29.50", "-12.30"; a comma is
// accepted as the decimal separator) into minor units.
func ParseKurus(s string) (int64, error) {
	s = strings.TrimSpace(strings.ReplaceAll(s, ",", "."))
	if s == "" {
		return 0, ErrAmount
	}
	if i := strings.IndexByte(s, '.'); i >= 0 && len(s)-i-1 > 2 {
		return 0, ErrAmount
	}
	r, ok := new(big.Rat).SetString(s)
	if !ok {
		return 0, ErrAmount
	}
	r.Mul(r, big.NewRat(100, 1))
	if !r.IsInt() || !r.Num().IsInt64() || r.Num().Int64() > 1e15 || r.Num().Int64() < -1e15 {
		return 0, ErrAmount
	}
	return r.Num().Int64(), nil
}

// FormatKurus renders minor units as a decimal with two decimals ("3588.00").
func FormatKurus(k int64) string {
	sign := ""
	if k < 0 {
		sign, k = "-", -k
	}
	return fmt.Sprintf("%s%d.%02d", sign, k/100, k%100)
}

// FormatMicros renders micros with six decimals ("1842.600000").
func FormatMicros(m int64) string {
	sign := ""
	if m < 0 {
		sign, m = "-", -m
	}
	return fmt.Sprintf("%s%d.%06d", sign, m/1_000_000, m%1_000_000)
}

// MicrosToKurus rounds micros to minor units (half up), for display.
func MicrosToKurus(m int64) int64 { return roundHalfUp(big.NewRat(m, MicrosPerKurus)) }

// Totals is a proforma's amount without tax, its tax and its total.
type Totals struct {
	Net, VAT, Total int64
	RateBP          int64
}

// Taxed is amount (the sum of the lines) with tax at rateBP basis points
// (2000 = 20 %). Prices without tax: tax = amount × rate, total = amount +
// tax. Prices that contain it (included): net = amount ÷ (1 + rate), total =
// amount, tax = what is left. One rounding, half up, in both directions; net
// + tax = total always.
func Taxed(amount, rateBP int64, included bool) Totals {
	if included {
		net := roundHalfUp(new(big.Rat).SetFrac(new(big.Int).Mul(big.NewInt(amount), big.NewInt(10_000)), big.NewInt(10_000+rateBP)))
		return Totals{Net: net, VAT: amount - net, Total: amount, RateBP: rateBP}
	}
	tax := roundHalfUp(new(big.Rat).SetFrac(new(big.Int).Mul(big.NewInt(amount), big.NewInt(rateBP)), big.NewInt(10_000)))
	return Totals{Net: amount, VAT: tax, Total: amount + tax, RateBP: rateBP}
}

// ToUSD converts an amount in minor units or micros of lira at rate (lira
// per dollar), half up. Only balances of before the change are converted.
func ToUSD(lira int64, rate Rate) int64 {
	if rate.IsZero() {
		return 0
	}
	return roundHalfUp(new(big.Rat).Quo(big.NewRat(lira, 1), rate.rat()))
}

// FormatRateBP renders basis points as a percentage ("20").
func FormatRateBP(bp int64) string {
	if bp%100 == 0 {
		return fmt.Sprintf("%d", bp/100)
	}
	return strings.TrimRight(fmt.Sprintf("%d.%02d", bp/100, bp%100), "0")
}

// ParseRateBP parses a percentage ("20", "20.5") into basis points.
func ParseRateBP(s string) (int64, error) {
	k, err := ParseKurus(s) // two decimals: the same shape
	if err != nil || k < 0 || k > 10_000 {
		return 0, fmt.Errorf("billing: a tax rate is a percentage between 0 and 100")
	}
	return k, nil
}

// Prorate is the part of diff (minor units per period) owed for what is left of
// the period: diff × remaining days ÷ period days, half up. Days are whole
// days: the remaining part of today counts as a full day, so an upgrade on
// the last day still costs a day; the period's length is its own (28–31
// days for a month, 365/366 for a year).
func Prorate(diff int64, now, start, end time.Time) int64 {
	if diff <= 0 || !end.After(now) || !end.After(start) {
		return 0
	}
	if now.Before(start) {
		now = start
	}
	total := wholeDays(end.Sub(start))
	left := min(wholeDays(end.Sub(now)), total)
	return roundHalfUp(new(big.Rat).SetFrac(big.NewInt(diff*left), big.NewInt(total)))
}

// wholeDays rounds a duration up to whole days (at least 1).
func wholeDays(d time.Duration) int64 {
	days := int64(d / (24 * time.Hour))
	if d%(24*time.Hour) > 0 {
		days++
	}
	return max(days, 1)
}

// Rate is a decimal factor such as a markup or an exchange rate.
type Rate struct{ r *big.Rat }

// ParseRate parses a non-negative decimal ("42.18", "1.20", "0.0006").
func ParseRate(s string) (Rate, error) {
	r, ok := new(big.Rat).SetString(strings.TrimSpace(strings.ReplaceAll(s, ",", ".")))
	if !ok || r.Sign() < 0 || r.Cmp(big.NewRat(1_000_000, 1)) > 0 {
		return Rate{}, fmt.Errorf("billing: %q is not a decimal number", s)
	}
	return Rate{r: r}, nil
}

func (r Rate) rat() *big.Rat {
	if r.r == nil {
		return new(big.Rat)
	}
	return r.r
}

// IsZero reports a zero (or unset) rate.
func (r Rate) IsZero() bool { return r.rat().Sign() == 0 }

// String renders the rate with up to six decimals.
func (r Rate) String() string {
	return strings.TrimRight(strings.TrimRight(r.rat().FloatString(6), "0"), ".")
}

// MessageCharge is the charge, in micro-dollars, of one message Meta billed
// at usdMicros (Meta's price in micro-dollars): marketing costs price ×
// marketingMarkup, every other category price + otherMarkupUSD, rounded half
// up.
func MessageCharge(usdMicros int64, category string, marketingMarkup, otherMarkupUSD Rate) int64 {
	if usdMicros <= 0 {
		return 0
	}
	usd := big.NewRat(usdMicros, 1) // micro-USD
	if strings.EqualFold(category, "marketing") || strings.EqualFold(category, "marketing_lite") {
		usd.Mul(usd, marketingMarkup.rat())
	} else {
		usd.Add(usd, new(big.Rat).Mul(otherMarkupUSD.rat(), big.NewRat(1_000_000, 1)))
	}
	return roundHalfUp(usd)
}
