package sdk

import "testing"

func TestPhoneE164(t *testing.T) {
	cases := []struct{ raw, country, want string }{
		{"0532 111 22 33", "TR", "+905321112233"},
		{"532 111 22 33", "TR", "+905321112233"},
		{"+90 (532) 111-22-33", "", "+905321112233"},
		{"0090 532 111 22 33", "DE", "+905321112233"},
		{"030 1234567", "DE", "+49301234567"},
		{"06 12 34 56 78", "FR", "+33612345678"},
		{"06 1234 5678", "IT", "+390612345678"},
		{"612 345 678", "ES", "+34612345678"},
		{"(415) 555-0100", "US", "+14155550100"},
	}
	for _, c := range cases {
		got, ok := PhoneE164(c.raw, c.country)
		if !ok || got != c.want {
			t.Errorf("%q/%s → %q %v, want %q", c.raw, c.country, got, ok, c.want)
		}
	}
	for _, c := range []struct{ raw, country string }{{"", "TR"}, {"abc", "TR"}, {"12", "TR"}, {"0532 111 22 33", ""}, {"0532 111 22 33", "XX"}, {"+1234567890123456", ""}} {
		if got, ok := PhoneE164(c.raw, c.country); ok {
			t.Errorf("%q/%s accepted as %q", c.raw, c.country, got)
		}
	}
}
