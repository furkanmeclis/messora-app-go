package find

import (
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Question is a question prepared to be compared with others.
type Question struct {
	stems []string // Query
	// facts are its numbers, currencies and sizes in their order; negated
	// what it negates. Two questions that differ here are different.
	facts, negated []string
	words          []string // as written, without the common ones
}

var (
	factRe = regexp.MustCompile(`\d+(?:[.,:]\d+)*|[₺$€£%]|\p{L}+`)
	// Word endings that negate: Turkish -siz/-suz, -miyor, -maz, -madi,
	// -madan, -mayan; German -los; English -less.
	negatedRe = regexp.MustCompile(`..s[iu]z(?:l[aei].*|d[ae].*|m[iu].*)?$|m[iu]yor|m[ae]z|m[ae]d[iu]|m[ae]d[ae]n$|m[ae]y[ae]n|...los(?:e[nrs]?)?$|...less$`)
	shortNot  = regexp.MustCompile(`n['’]t\b`)
)

// negations are the words that negate on their own, in the six languages.
var negations = set("yok hic haric not no without never cannot nicht kein keine keinen keiner ohne nie pas sans jamais aucun sin nunca non senza")

// particles are the Turkish question words that carry a person ("yapıyor
// musunuz"), cut like every word: they say nothing about the question.
var particles = set("miyim muyum misin musun miyiz muyuz")

// facts are number words, currencies and sizes, by the one name they are
// compared under.
var facts = func() map[string]string {
	m := map[string]string{}
	for name, words := range map[string]string{
		"2": "iki two zwei deux dos due", "3": "uc three drei trois tres tre", "4": "dort four vier quatre cuatro quattro",
		"5": "bes five funf cinq cinco cinque", "6": "alti six sechs seis sei", "7": "yedi seven sieben sept siete sette",
		"8": "sekiz eight acht huit ocho otto", "9": "dokuz nine neun neuf nueve nove", "10": "on ten zehn dix diez dieci",
		"12": "twelve zwolf douze doce dodici", "20": "yirmi twenty zwanzig vingt veinte venti", "50": "elli fifty funfzig cinquante cincuenta cinquanta",
		"100": "yuz hundred hundert cent cien cento", "1000": "bin thousand tausend mille mil",
		"₺": "₺ tl lira try", "$": "$ dolar dollar dollars usd", "€": "€ euro euros avro eur", "£": "£ sterlin gbp pound pounds",
		"xs": "xs", "xl": "xl", "xxl": "xxl",
	} {
		for _, w := range strings.Fields(words) {
			m[w] = name
		}
	}
	return m
}()

func set(words string) map[string]bool {
	m := map[string]bool{}
	for _, w := range strings.Fields(words) {
		m[w] = true
	}
	return m
}

// ParseQuestion prepares a question for Alike.
func ParseQuestion(text string) Question {
	q := Question{stems: slices.DeleteFunc(Query(text), func(w string) bool { return particles[w] })}
	lower := strings.ToLower(strings.NewReplacer("I", "ı", "İ", "i").Replace(text))
	if shortNot.MatchString(lower) {
		q.negated = append(q.negated, "not")
	}
	for _, w := range factRe.FindAllString(strings.ToLower(fold.Replace(text)), -1) {
		r, _ := utf8.DecodeRuneInString(w)
		switch {
		case facts[w] != "":
			q.facts = append(q.facts, facts[w])
		case !unicode.IsLetter(r):
			q.facts = append(q.facts, w)
		case utf8.RuneCountInString(w) == 1 && !strings.Contains("aeiouy", w):
			q.facts = append(q.facts, w) // a size or a model: "M beden"
		case negations[w] || strings.HasPrefix(w, "degil"):
			q.negated = append(q.negated, "not")
		case negatedRe.MatchString(w):
			q.negated = append(q.negated, Words(w)...)
		}
	}
	slices.Sort(q.negated)
	q.negated = slices.Compact(q.negated)
	for _, w := range strings.FieldsFunc(lower, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) }) {
		if s := Words(w); len(s) > 0 && !particles[s[0]] && !slices.Contains(q.words, w) {
			q.words = append(q.words, w)
		}
	}
	return q
}

// Alike is how much of their words two questions share, from 0 to 1. It is
// 0 below a half, and when they name other numbers, currencies or sizes or
// one negates what the other does not: those are different questions,
// however alike they look. Another product is not recognised as such, which
// is why a person decides (Without shows them the words that differ).
func (q Question) Alike(o Question) float64 {
	if !slices.Equal(q.facts, o.facts) || !slices.Equal(q.negated, o.negated) {
		return 0
	}
	shared := 0
	for _, s := range q.stems {
		if _, ok := slices.BinarySearch(o.stems, s); ok {
			shared++
		}
	}
	all := len(q.stems) + len(o.stems) - shared
	if shared == 0 || shared < all && shared < 2 || 2*shared < all {
		return 0
	}
	return float64(shared) / float64(all)
}

// Without are q's words that o does not have, as they were written.
func (q Question) Without(o Question) []string {
	out := []string{}
	for _, w := range q.words {
		if _, ok := slices.BinarySearch(o.stems, Words(w)[0]); !ok {
			out = append(out, w)
		}
	}
	return out
}
