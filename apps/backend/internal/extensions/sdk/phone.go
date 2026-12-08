package sdk

import "strings"

// callingCodes are country calling codes by ISO 3166 code, with whether a
// national number starts with a trunk "0" that the international form
// drops (Italy keeps it).
var callingCodes = map[string]struct {
	code  string
	trunk bool
}{
	"TR": {"90", true}, "DE": {"49", true}, "FR": {"33", true}, "IT": {"39", false}, "ES": {"34", false},
	"GB": {"44", true}, "IE": {"353", true}, "NL": {"31", true}, "BE": {"32", true}, "AT": {"43", true},
	"CH": {"41", true}, "PT": {"351", false}, "PL": {"48", false}, "SE": {"46", true}, "NO": {"47", false},
	"DK": {"45", false}, "FI": {"358", true}, "GR": {"30", false}, "RO": {"40", true}, "BG": {"359", true},
	"CZ": {"420", false}, "HU": {"36", true}, "US": {"1", false}, "CA": {"1", false}, "MX": {"52", false},
	"BR": {"55", true}, "AR": {"54", true}, "AZ": {"994", true}, "GE": {"995", true}, "UA": {"380", true},
	"RU": {"7", true}, "KZ": {"7", true}, "AE": {"971", true}, "SA": {"966", true}, "QA": {"974", false},
	"KW": {"965", false}, "BH": {"973", false}, "OM": {"968", false}, "EG": {"20", true}, "MA": {"212", true},
	"TN": {"216", false}, "DZ": {"213", true}, "IN": {"91", true}, "PK": {"92", true}, "ID": {"62", true},
	"MY": {"60", true}, "SG": {"65", false}, "AU": {"61", true}, "NZ": {"64", true}, "ZA": {"27", true},
	"NG": {"234", true}, "IL": {"972", true}, "CY": {"357", false}, "IQ": {"964", true}, "IR": {"98", true},
}

// PhoneE164 turns a phone number as a shop has it into E.164: one with +
// or 00 is international; a national number becomes international with the
// country's calling code (and without its trunk 0). ok is false when the
// result is not a plausible number.
func PhoneE164(raw, country string) (string, bool) {
	raw = strings.TrimSpace(raw)
	var d strings.Builder
	for i, r := range raw {
		switch {
		case r >= '0' && r <= '9':
			d.WriteRune(r)
		case r == '+' && i == 0:
		case strings.ContainsRune(" -(). /", r):
		default:
			return "", false
		}
	}
	digits := d.String()
	switch {
	case strings.HasPrefix(raw, "+"):
	case strings.HasPrefix(digits, "00"):
		digits = digits[2:]
	default:
		cc, ok := callingCodes[strings.ToUpper(strings.TrimSpace(country))]
		if !ok {
			return "", false
		}
		switch {
		case strings.HasPrefix(digits, cc.code) && len(digits) > len(cc.code)+8:
			// Already international without the plus (905551112233).
		case cc.trunk:
			digits = cc.code + strings.TrimPrefix(digits, "0")
		default:
			digits = cc.code + digits
		}
	}
	if len(digits) < 7 || len(digits) > 15 || digits[0] == '0' {
		return "", false
	}
	return "+" + digits, true
}
