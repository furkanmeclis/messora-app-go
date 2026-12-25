package contacts

import "testing"

func TestPhoneIn(t *testing.T) {
	for _, c := range []struct{ raw, country, want string }{
		{"0532 555 01 01", "TR", "+905325550101"},
		{"(0532) 555-01-01", "TR", "+905325550101"},
		{"5325550101", "TR", "+905325550101"},
		{"905325550101", "TR", "+905325550101"},
		{"+90 532 555 01 01", "TR", "+905325550101"},
		{"0090 532 555 01 01", "TR", "+905325550101"},
		{"+49 151 55501005", "TR", "+4915155501005"},
		{"0532 555 01", "TR", ""},
		{"0032 555 01 019", "TR", "+3255501019"},
		{"0151 55501005", "DE", "+4915155501005"},
		{"15155501005", "DE", "+4915155501005"},
		{"07700 900123", "GB", "+447700900123"},
		{"06 12 34 56 78", "FR", "+33612345678"},
		{"0532 555 01 01", "", ""},
		{"905325550101", "", "+905325550101"},
		{"abc", "TR", ""},
		{"", "TR", ""},
	} {
		got, ok := PhoneIn(c.raw, c.country)
		if ok != (c.want != "") || (ok && got != c.want) {
			t.Errorf("PhoneIn(%q, %q) = %q, %v; want %q", c.raw, c.country, got, ok, c.want)
		}
	}
}

func TestConsentWord(t *testing.T) {
	for w, want := range map[string]string{"Evet": "opted_in", "EVET": "opted_in", "Ja": "opted_in", "sì": "opted_in", "1": "opted_in",
		"Hayır": "opted_out", "HAYIR": "opted_out", "nein": "opted_out", "no": "opted_out", "0": "opted_out", "İZİNLİ": "opted_in", "belki": ""} {
		if got, _ := consentWord(w); string(got) != want {
			t.Errorf("consentWord(%q) = %q; want %q", w, got, want)
		}
	}
}
