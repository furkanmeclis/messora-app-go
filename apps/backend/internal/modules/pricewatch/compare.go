package pricewatch

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"math/big"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// Why a difference is held: it is never part of "apply all" and needs the
// admin's own confirmation.
const (
	HeldBigChange    = "big_change"         // a rate more than doubled or halved
	HeldZero         = "zero"               // free input or output
	HeldOutput       = "output_below_input" // cheaper output than input
	HeldCache        = "cache_above_input"  // a cache read dearer than the input
	HeldThreshold    = "threshold_removed"  // the price for long requests is gone
	HeldNoDollars    = "currency"           // our price is not in US dollars
	ChangeNew        = "new"                // a model we may call has no price
	ChangeDifference = "changed"
)

// Proposal is a difference between our price of a model and the page.
type Proposal struct {
	Kind    ai.Kind
	Model   string
	Change  string
	Current *ai.PriceInput // nil for a new price
	Next    ai.PriceInput
	Held    []string
	// Digest names exactly this difference: applying it fails when either
	// side changed since the admin saw it.
	Digest string
}

// dated is the date some providers append to a model's id.
var dated = regexp.MustCompile(`-(\d{8}|\d{4}-\d{2}-\d{2})$`)

// compare finds the differences for the models we price or may call.
// unchecked are the models we price that the page does not (readably) list.
func compare(src Source, url string, models []ModelPrice, rows []db.GetAIPriceRow, catalogue []string, now time.Time) (out []Proposal, unchecked []string) {
	kind := ai.Kind(src)
	page := map[string]ModelPrice{}
	for _, m := range models {
		page[m.Model] = m
	}
	byID := map[string]ai.PriceInput{}
	var prices []ai.Price
	ids := slices.Clone(catalogue)
	for _, r := range rows {
		if ai.Kind(r.ProviderKind) != kind {
			continue
		}
		in := ai.PriceFromRow(r)
		p := ai.Price{ID: r.ID, Kind: kind, Pattern: in.Pattern, EffectiveFrom: in.EffectiveFrom, EffectiveTo: in.EffectiveTo}
		byID[r.ID.String()] = in
		prices = append(prices, p)
		if prefix, ok := strings.CutSuffix(p.Pattern, "*"); ok {
			for _, m := range models {
				if strings.HasPrefix(m.Model, prefix) {
					ids = append(ids, m.Model)
				}
			}
		} else if p.ValidAt(now) {
			ids = append(ids, p.Pattern)
		}
	}
	slices.Sort(ids)
	for _, id := range slices.Compact(ids) {
		p, priced := ai.SelectPrice(prices, kind, id, now)
		m, listed := page[id]
		if !listed {
			m, listed = page[dated.ReplaceAllString(id, "")]
		}
		if !listed {
			if priced {
				unchecked = append(unchecked, id)
			}
			continue
		}
		next := ai.PriceInput{Kind: kind, Pattern: id, Currency: "USD", Input: *m.Input, Output: *m.Output, CachedInput: m.CachedInput,
			CacheWrite5m: m.CacheWrite5m, CacheWrite1h: m.CacheWrite1h, Rules: ai.Rules{Thresholds: m.Thresholds},
			EffectiveFrom: now, SourceURL: url}
		pr := Proposal{Kind: kind, Model: id, Change: ChangeNew}
		if priced {
			cur := byID[p.ID.String()]
			_ = cur.Validate() // the same spelling of numbers on both sides
			pr.Change, pr.Current = ChangeDifference, &cur
			// What the page does not say stays as it is.
			next.CachedInput = orElse(next.CachedInput, cur.CachedInput)
			next.CacheWrite5m = orElse(next.CacheWrite5m, cur.CacheWrite5m)
			next.CacheWrite1h = orElse(next.CacheWrite1h, cur.CacheWrite1h)
			next.Rules.Windows = cur.Rules.Windows
		}
		if next.Validate() != nil {
			unchecked = append(unchecked, id)
			continue
		}
		pr.Next = next
		if pr.Current != nil && figures(*pr.Current) == figures(next) {
			continue
		}
		pr.Held = held(pr.Current, next)
		sum := sha256.Sum256([]byte(id + "\n" + figuresOf(pr.Current) + "\n" + figures(next)))
		pr.Digest = hex.EncodeToString(sum[:8])
		out = append(out, pr)
	}
	return out, unchecked
}

func orElse(v, old *string) *string {
	if v == nil {
		return old
	}
	return v
}

func figuresOf(p *ai.PriceInput) string {
	if p == nil {
		return ""
	}
	return figures(*p)
}

// figures is a price's amounts in one spelling.
func figures(p ai.PriceInput) string {
	type level struct {
		Over int64
		R    [5]string
	}
	num := func(s *string) string {
		if s == nil {
			return ""
		}
		r, err := ai.ParseAmount(*s)
		if err != nil {
			return *s
		}
		return r.RatString()
	}
	rates := func(r ai.Rates) [5]string {
		return [5]string{num(r.Input), num(r.CachedInput), num(r.CacheWrite5m), num(r.CacheWrite1h), num(r.Output)}
	}
	ls := []level{{0, rates(base(p))}}
	for _, t := range p.Rules.Thresholds {
		ls = append(ls, level{t.InputTokensOver, rates(t.Rates)})
	}
	slices.SortFunc(ls, func(a, b level) int { return int(a.Over - b.Over) })
	b, _ := json.Marshal(struct {
		Currency string
		L        []level
	}{p.Currency, ls})
	return string(b)
}

func base(p ai.PriceInput) ai.Rates {
	return ai.Rates{Input: &p.Input, CachedInput: p.CachedInput, CacheWrite5m: p.CacheWrite5m, CacheWrite1h: p.CacheWrite1h, Output: &p.Output}
}

// held names what is unusual about a new price.
func held(cur *ai.PriceInput, next ai.PriceInput) []string {
	out := []string{}
	add := func(why string, when bool) {
		if when && !slices.Contains(out, why) {
			out = append(out, why)
		}
	}
	amount := func(s *string) *big.Rat {
		if s == nil {
			return nil
		}
		r, _ := ai.ParseAmount(*s)
		return r
	}
	levels := []ai.Rates{base(next)}
	for _, t := range next.Rules.Thresholds {
		levels = append(levels, t.Rates)
	}
	for _, l := range levels {
		in, o, c := amount(l.Input), amount(l.Output), amount(l.CachedInput)
		add(HeldZero, in != nil && in.Sign() == 0 || o != nil && o.Sign() == 0)
		add(HeldOutput, in != nil && o != nil && o.Cmp(in) < 0)
		add(HeldCache, in != nil && c != nil && c.Cmp(in) > 0)
	}
	if cur == nil {
		return out
	}
	if cur.Currency != "USD" {
		add(HeldNoDollars, true)
		return out
	}
	add(HeldThreshold, len(cur.Rules.Thresholds) > 0 && len(next.Rules.Thresholds) == 0)
	two := big.NewRat(2, 1)
	old, now := base(*cur), base(next)
	for _, p := range [][2]*string{{old.Input, now.Input}, {old.Output, now.Output}, {old.CachedInput, now.CachedInput},
		{old.CacheWrite5m, now.CacheWrite5m}, {old.CacheWrite1h, now.CacheWrite1h}} {
		a, b := amount(p[0]), amount(p[1])
		if a == nil || b == nil {
			continue
		}
		add(HeldBigChange, b.Cmp(new(big.Rat).Mul(a, two)) > 0 || a.Cmp(new(big.Rat).Mul(b, two)) > 0)
	}
	return out
}
