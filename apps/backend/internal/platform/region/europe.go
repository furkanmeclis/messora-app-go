package region

import "slices"

// europe are the countries whose law on the use of AI at work asks for more
// before a company may have its employees' work reviewed: the European
// Union, the rest of the European Economic Area, Switzerland and the United
// Kingdom. In order.
var europe = []string{"AT", "BE", "BG", "CH", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GB", "GR", "HR", "HU", "IE", "IS", "IT",
	"LI", "LT", "LU", "LV", "MT", "NL", "NO", "PL", "PT", "RO", "SE", "SI", "SK"}

// Europe reports whether country is one of them. An unknown region counts
// as one: nothing is allowed because a region is missing.
func Europe(country string) bool {
	_, found := slices.BinarySearch(europe, country)
	return found || !Valid(country)
}
