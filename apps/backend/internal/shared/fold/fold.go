// Package fold compares texts the way people type them, as the database
// function fold_text (migration 00255) does.
package fold

import (
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

// Text is s in lower case without accents, Turkish letters included:
// "İzmir" → "izmir", "Şikâyet" → "sikayet", "Straße" → "strasse".
func Text(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	for _, r := range norm.NFD.String(s) {
		switch {
		case unicode.Is(unicode.Mn, r):
		case r == 'ı':
			b.WriteByte('i')
		case r == 'ß':
			b.WriteString("ss")
		default:
			b.WriteRune(unicode.ToLower(r))
		}
	}
	return b.String()
}

// Equal reports whether a and b are the same text for a person.
func Equal(a, b string) bool { return Text(a) == Text(b) }

// Words is the folded text's words, letters and digits only.
func Words(s string) []string {
	return strings.FieldsFunc(Text(s), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) })
}
