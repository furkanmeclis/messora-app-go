package contacts

import (
	"regexp"
	"strings"
)

// dialPlan is how numbers are written inside a country.
type dialPlan struct {
	code string // calling code without "+"
	// trunk is dialled before a national number and left out abroad; ""
	// where numbers are always written in full.
	trunk string
	// national is a complete national number (without trunk), mobile a
	// mobile one: written bare, only a mobile number is taken for national.
	national, mobile *regexp.Regexp
}

func plan(code, trunk, national, mobile string) dialPlan {
	return dialPlan{code: code, trunk: trunk, national: regexp.MustCompile("^(?:" + national + ")$"), mobile: regexp.MustCompile("^(?:" + mobile + ")$")}
}

// dialPlans are the countries whose own way of writing numbers is
// understood. Italian landlines keep their leading 0 abroad.
var dialPlans = map[string]dialPlan{
	"TR": plan("90", "0", `[2-589]\d{9}`, `5\d{9}`),
	"DE": plan("49", "0", `[1-9]\d{6,11}`, `1[567]\d{8,9}`),
	"AT": plan("43", "0", `[1-9]\d{5,12}`, `6[5-9]\d{8,9}`),
	"CH": plan("41", "0", `[1-9]\d{8}`, `7[4-9]\d{7}`),
	"FR": plan("33", "0", `[1-9]\d{8}`, `[67]\d{8}`),
	"IT": plan("39", "", `0\d{5,10}|3\d{8,9}`, `3\d{8,9}|0\d{5,10}`),
	"ES": plan("34", "", `[5-9]\d{8}`, `[67]\d{8}`),
	"GB": plan("44", "0", `[1-9]\d{8,9}`, `7\d{9}`),
	"NL": plan("31", "0", `[1-9]\d{8}`, `6\d{8}`),
	"BE": plan("32", "0", `[1-9]\d{7,8}`, `4\d{8}`),
	"US": plan("1", "1", `[2-9]\d{2}[2-9]\d{6}`, `[2-9]\d{2}[2-9]\d{6}`),
	"CA": plan("1", "1", `[2-9]\d{2}[2-9]\d{6}`, `[2-9]\d{2}[2-9]\d{6}`),
}

// LocalPhone turns a number as people in country (ISO 3166-1 alpha-2) type
// it into E.164: "0532 410 01 37" and "532-410-01-37" are +905324100137 in
// a Turkish company. Numbers with + or 00 are international; what is no
// national number is read with its calling code, as NormalizePhone does.
// WhatsApp payloads are always international: they use NormalizePhone.
func LocalPhone(s, country string) (string, bool) {
	e, ok := NormalizePhone(s)
	s = strings.TrimSpace(s)
	d := digits(s)
	if strings.HasPrefix(s, "+") || strings.HasPrefix(d, "00") || !phoneLike(s) {
		return e, ok
	}
	if p, known := dialPlans[country]; known {
		if rest, has := strings.CutPrefix(d, p.code); has && p.national.MatchString(rest) {
			return "+" + d, true
		}
		if rest, has := strings.CutPrefix(d, p.trunk); has && p.trunk == "0" {
			return "+" + p.code + rest, p.national.MatchString(rest)
		}
		if p.mobile.MatchString(d) {
			return "+" + p.code + d, true
		}
	}
	return e, ok // a leading 0 is no calling code: refused
}

// digits are the digits of s.
func digits(s string) string {
	return strings.Map(func(r rune) rune {
		if r < '0' || r > '9' {
			return -1
		}
		return r
	}, s)
}

// phoneLike reports whether s has only what a phone number is written with.
func phoneLike(s string) bool {
	return strings.Trim(s, "0123456789+-(). \u00a0") == "" && digits(s) != ""
}
