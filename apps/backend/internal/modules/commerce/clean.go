package commerce

import (
	"net/url"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/modules/search"
)

// What a store sends is checked before it is stored: amounts and
// currencies must be exact, texts are one line without control or
// invisible characters and bounded, links are web links.

var (
	decimalRe  = regexp.MustCompile(`^-?[0-9]{1,14}(\.[0-9]{1,10})?$`)
	currencyRe = regexp.MustCompile(`^[A-Z]{3}$`)
)

// text makes s one bounded line of n characters.
func text(s string, n int) string {
	s = strings.Map(func(r rune) rune {
		switch {
		case r == '\n' || r == '\r' || r == '\t':
			return ' '
		case r == '\u200d' || r == '\u200c': // joiners inside words and emoji
			return r
		case r == unicode.ReplacementChar || unicode.IsControl(r) || unicode.Is(unicode.Cf, r):
			return -1
		}
		return r
	}, strings.ToValidUTF8(s, ""))
	s = strings.Join(strings.Fields(s), " ")
	if r := []rune(s); len(r) > n {
		return strings.TrimSpace(string(r[:n-1])) + "…"
	}
	return s
}

// amount returns a decimal, nil for none; ok is false for anything else.
func amount(s string) (*string, bool) {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil, true
	}
	if !decimalRe.MatchString(s) {
		return nil, false
	}
	return &s, true
}

// currency returns an ISO code, or the store's for none.
func currency(s, store string) (string, bool) {
	s = strings.ToUpper(strings.TrimSpace(s))
	if s == "" {
		return store, true
	}
	return s, currencyRe.MatchString(s)
}

// link keeps an http(s) address without credentials, else "".
func link(s string) string {
	s = strings.TrimSpace(s)
	if len(s) > 2048 {
		return ""
	}
	u, err := url.Parse(s)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Hostname() == "" || u.User != nil {
		return ""
	}
	return u.String()
}

// ownLink keeps a link to the store itself: a product link given to a
// customer must not lead anywhere else.
func ownLink(s, store string) string {
	s = link(s)
	u, err := url.Parse(s)
	home, err2 := url.Parse(store)
	if s == "" || err != nil || err2 != nil {
		return ""
	}
	host := func(u *url.URL) string { return strings.TrimPrefix(strings.ToLower(u.Hostname()), "www.") }
	h, own := host(u), host(home)
	if own == "" || (h != own && !strings.HasSuffix(h, "."+own)) {
		return ""
	}
	return s
}

func at(t time.Time) *time.Time {
	if t.IsZero() {
		return nil
	}
	t = t.UTC()
	return &t
}

// oneOf returns v when it is among the known values, else def.
func oneOf[T ~string](v, def T, known ...T) string {
	if slices.Contains(known, v) {
		return string(v)
	}
	return string(def)
}

func stock(s sdk.StockStatus) string {
	return oneOf(s, sdk.StockUnknown, sdk.StockIn, sdk.StockOut, sdk.StockBackorder)
}

// searchText is what a search for a product reads: its name, SKU and
// variants, folded like the query.
func searchText(p sdk.Product) string {
	parts := []string{p.Name, p.SKU}
	for _, v := range p.Variants {
		parts = append(parts, v.Options, v.SKU)
	}
	seen := map[string]bool{}
	var b strings.Builder
	n := 0
	for _, w := range strings.Fields(search.Fold(text(strings.Join(parts, " "), 20_000))) {
		if seen[w] {
			continue
		}
		seen[w] = true
		if n += len([]rune(w)) + 1; n > 4000 {
			break
		}
		if b.Len() > 0 {
			b.WriteByte(' ')
		}
		b.WriteString(w)
	}
	return b.String()
}
