package search

import (
	"strings"
	"unicode"
	"unicode/utf16"

	"golang.org/x/text/unicode/norm"
)

// turkish maps the letters Unicode decomposition does not reduce to their
// plain Latin forms (ı has no combining mark; İ decomposes to I + dot).
var turkish = strings.NewReplacer("ı", "i", "İ", "i", "I", "i")

// Fold lower-cases s and removes diacritics, so that "Oğuz Işık Çağrı"
// becomes "oguz isik cagri". Documents carry a folded copy of their texts
// (the `folded` attribute) so a query typed without Turkish letters finds
// them even where the engine's own normalisation does not (ı ↔ i).
func Fold(s string) string {
	s = turkish.Replace(s)
	var b strings.Builder
	b.Grow(len(s))
	for _, r := range norm.NFD.String(s) {
		if unicode.Is(unicode.Mn, r) {
			continue
		}
		b.WriteRune(unicode.ToLower(r))
	}
	return b.String()
}

// foldRune folds one rune the way Fold folds a string (one rune in, at
// most one rune out; combining marks vanish).
func foldRune(r rune) (rune, bool) {
	switch r {
	case 'ı', 'İ', 'I':
		return 'i', true
	}
	d := []rune(norm.NFD.String(string(r)))
	for _, x := range d {
		if !unicode.Is(unicode.Mn, x) {
			return unicode.ToLower(x), true
		}
	}
	return 0, false
}

// Range is a highlighted part of a text, in UTF-16 code units (the offsets
// JavaScript uses).
type Range struct{ Start, Length int }

// Highlight returns the ranges of text where any word of query occurs,
// compared folded (so "oguz" marks "Oğuz"). Words shorter than two letters
// are ignored except when the whole query is one.
func Highlight(text, query string) []Range {
	words := strings.Fields(Fold(query))
	if len(words) == 0 || text == "" {
		return nil
	}
	// Fold text rune by rune, remembering each folded rune's UTF-16 start.
	runes := []rune(text)
	folded := make([]rune, 0, len(runes))
	starts := make([]int, 0, len(runes))
	ends := make([]int, 0, len(runes))
	pos := 0
	for _, r := range runes {
		w := len(utf16.Encode([]rune{r}))
		if f, ok := foldRune(r); ok {
			folded = append(folded, f)
			starts = append(starts, pos)
			ends = append(ends, pos+w)
		} else if len(ends) > 0 {
			ends[len(ends)-1] = pos + w // a combining mark belongs to the letter before it
		}
		pos += w
	}
	marked := make([]bool, len(folded))
	for _, w := range words {
		q := []rune(w)
		if len(q) < 2 && len(words) > 1 {
			continue
		}
		for i := 0; i+len(q) <= len(folded); i++ {
			if string(folded[i:i+len(q)]) == w {
				for j := i; j < i+len(q); j++ {
					marked[j] = true
				}
			}
		}
	}
	var out []Range
	for i := 0; i < len(marked); i++ {
		if !marked[i] {
			continue
		}
		j := i
		for j+1 < len(marked) && marked[j+1] {
			j++
		}
		out = append(out, Range{Start: starts[i], Length: ends[j] - starts[i]})
		i = j
	}
	return out
}

// Tagged markers the engine puts around matches (highlightPreTag and
// highlightPostTag): control characters no stored text contains.
const (
	preTag  = "\x02"
	postTag = "\x03"
)

// parseTagged strips the engine's match markers from s and returns the
// plain text with the marked ranges in UTF-16 code units.
func parseTagged(s string) (string, []Range) {
	if !strings.Contains(s, preTag) {
		return s, nil
	}
	var b strings.Builder
	var out []Range
	pos, start := 0, -1
	for _, r := range s {
		switch string(r) {
		case preTag:
			start = pos
			continue
		case postTag:
			if start >= 0 && pos > start {
				out = append(out, Range{Start: start, Length: pos - start})
			}
			start = -1
			continue
		}
		b.WriteRune(r)
		pos += len(utf16.Encode([]rune{r}))
	}
	return b.String(), out
}

// digits keeps the decimal digits of s.
func digits(s string) string {
	var b strings.Builder
	for _, r := range s {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

// phoneForms are the ways people type a number, so a prefix search finds
// it: E.164 digits (905551234567), national (5551234567) and with the
// trunk prefix (05551234567) for Turkish numbers.
func phoneForms(e164 string) []string {
	d := digits(e164)
	if d == "" {
		return nil
	}
	out := []string{d}
	if strings.HasPrefix(d, "90") && len(d) == 12 {
		out = append(out, d[2:], "0"+d[2:])
	}
	return out
}
