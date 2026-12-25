// Package region is the region (ISO 3166-1 alpha-2 country) of a company
// or a person: valid codes, a suggestion from a locale or a time zone, the
// legal texts a person of a region is shown and the suggested language and
// time zone of a region. The company's region decides how it is billed
// (docs/BILLING.md "Currency"); every other feature is open to every region.
package region

//go:generate go run gen_zones.go

import (
	"regexp"
	"strings"

	"golang.org/x/text/language"
)

// Turkey is the home region: lira, KDV and the KVKK disclosure.
const Turkey = "TR"

var shape = regexp.MustCompile(`^[A-Z]{2}$`)

// Valid reports whether c is an assigned ISO 3166-1 alpha-2 country code
// in canonical upper case.
func Valid(c string) bool {
	if !shape.MatchString(c) {
		return false
	}
	r, err := language.ParseRegion(c)
	return err == nil && r.IsCountry() && r.Canonicalize().String() == c
}

// Normalize upper-cases and trims c; "" when the result is not Valid.
func Normalize(c string) string {
	c = strings.ToUpper(strings.TrimSpace(c))
	if !Valid(c) {
		return ""
	}
	return c
}

// FromLocale derives a region from a locale tag: the tag's own region when
// it names a country ("de-AT" → AT), TR for a bare "tr", else "".
func FromLocale(tag string) string {
	parts := strings.FieldsFunc(strings.TrimSpace(tag), func(r rune) bool { return r == '-' || r == '_' })
	if len(parts) == 0 {
		return ""
	}
	for _, p := range parts[1:] {
		if len(p) == 2 {
			return Normalize(p)
		}
	}
	if len(parts) == 1 && strings.EqualFold(parts[0], "tr") {
		return Turkey
	}
	return ""
}

// FromTimezone derives a region from an IANA time zone ("Europe/Istanbul"
// → TR); "" for zones of no single country (UTC) and unknown names.
func FromTimezone(tz string) string {
	return zones[strings.TrimSpace(tz)]
}

// Legal is which legal texts a person of the region is shown: everyone the
// terms and the privacy policy, a person in Türkiye also the KVKK disclosure.
type Legal struct{ KVKK bool }

// LegalFor returns the legal set of a region.
func LegalFor(country string) Legal { return Legal{KVKK: country == Turkey} }

// Defaults are the suggested language and time zone of a region.
type Defaults struct{ Locale, Timezone string }

// defaults covers the regions of the panel's languages; any other region
// is suggested English and UTC.
var defaults = map[string]Defaults{
	"TR": {"tr", "Europe/Istanbul"},
	"DE": {"de", "Europe/Berlin"},
	"AT": {"de", "Europe/Vienna"},
	"CH": {"de", "Europe/Zurich"},
	"FR": {"fr", "Europe/Paris"},
	"IT": {"it", "Europe/Rome"},
	"ES": {"es", "Europe/Madrid"},
}

// DefaultsFor returns the suggested language and time zone of a region.
func DefaultsFor(country string) Defaults {
	if d, ok := defaults[country]; ok {
		return d
	}
	return Defaults{Locale: "en", Timezone: "UTC"}
}

// TimezoneIn returns tz, the zone a person's browser is in, when it belongs
// to the region; else the region's default.
func TimezoneIn(country, tz string) string {
	if tz = strings.TrimSpace(tz); tz != "" && FromTimezone(tz) == country {
		return tz
	}
	return DefaultsFor(country).Timezone
}

var (
	slashDates = map[string]bool{"AR": true, "AU": true, "BE": true, "BR": true, "CL": true, "CO": true, "EG": true, "ES": true,
		"FR": true, "GB": true, "GR": true, "IE": true, "IN": true, "IT": true, "MX": true, "MY": true, "NZ": true, "PT": true,
		"SG": true, "ZA": true}
	isoDates    = map[string]bool{"CA": true, "CN": true, "JP": true, "KR": true, "LT": true, "SE": true}
	twelveHours = map[string]bool{"AU": true, "CA": true, "EG": true, "IN": true, "NZ": true, "US": true}
)

// Formats returns how dates and times are usually written in the region, as
// the settings' date_format and time_format.
func Formats(country string) (date, clock string) {
	date, clock = "dd.MM.yyyy", "24h"
	switch {
	case country == "US":
		date = "MM/dd/yyyy"
	case slashDates[country]:
		date = "dd/MM/yyyy"
	case isoDates[country]:
		date = "yyyy-MM-dd"
	}
	if twelveHours[country] {
		clock = "12h"
	}
	return date, clock
}
