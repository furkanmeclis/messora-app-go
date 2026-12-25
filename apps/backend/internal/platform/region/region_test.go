package region

import "testing"

func TestValid(t *testing.T) {
	for c, want := range map[string]bool{"TR": true, "DE": true, "US": true, "tr": false, "XX": false, "EU": false, "": false, "TUR": false, " TR": false} {
		if Valid(c) != want {
			t.Errorf("Valid(%q) = %v", c, !want)
		}
	}
}

func TestNormalize(t *testing.T) {
	for in, want := range map[string]string{" tr ": "TR", "de": "DE", "xx": "", "": "", "Türkiye": ""} {
		if got := Normalize(in); got != want {
			t.Errorf("Normalize(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestFromLocale(t *testing.T) {
	for in, want := range map[string]string{"tr": "TR", "tr-TR": "TR", "TR": "TR", "de-AT": "AT", "de_CH": "CH", "en": "", "en-US": "US", "de": "", "": "", "zh-Hant-TW": "TW", "es-419": ""} {
		if got := FromLocale(in); got != want {
			t.Errorf("FromLocale(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestFromTimezone(t *testing.T) {
	for in, want := range map[string]string{"Europe/Istanbul": "TR", "Asia/Istanbul": "TR", "Europe/Berlin": "DE", "Europe/Paris": "FR",
		"America/New_York": "US", "UTC": "", "Etc/GMT+3": "", "": "", "Mars/Olympus": ""} {
		if got := FromTimezone(in); got != want {
			t.Errorf("FromTimezone(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestLegalFor(t *testing.T) {
	if !LegalFor("TR").KVKK {
		t.Error("TR shows the KVKK disclosure")
	}
	for _, c := range []string{"DE", "US", ""} {
		if LegalFor(c).KVKK {
			t.Errorf("%q shows no KVKK disclosure", c)
		}
	}
}

func TestDefaultsFor(t *testing.T) {
	for c, want := range map[string]Defaults{
		"TR": {"tr", "Europe/Istanbul"}, "DE": {"de", "Europe/Berlin"}, "AT": {"de", "Europe/Vienna"}, "CH": {"de", "Europe/Zurich"},
		"FR": {"fr", "Europe/Paris"}, "IT": {"it", "Europe/Rome"}, "ES": {"es", "Europe/Madrid"}, "US": {"en", "UTC"}, "": {"en", "UTC"},
	} {
		if got := DefaultsFor(c); got != want {
			t.Errorf("DefaultsFor(%q) = %+v, want %+v", c, got, want)
		}
	}
}

func TestTimezoneIn(t *testing.T) {
	for _, tc := range []struct{ country, tz, want string }{
		{"GB", "Europe/London", "Europe/London"},
		{"US", "America/Chicago", "America/Chicago"},
		// A person travelling: the company's region decides.
		{"TR", "Europe/Berlin", "Europe/Istanbul"},
		{"DE", "", "Europe/Berlin"},
		{"GB", "nonsense", "UTC"},
	} {
		if got := TimezoneIn(tc.country, tc.tz); got != tc.want {
			t.Errorf("TimezoneIn(%q, %q) = %q, want %q", tc.country, tc.tz, got, tc.want)
		}
	}
}

func TestFormats(t *testing.T) {
	for country, want := range map[string][2]string{
		"TR": {"dd.MM.yyyy", "24h"}, "DE": {"dd.MM.yyyy", "24h"}, "GB": {"dd/MM/yyyy", "24h"},
		"US": {"MM/dd/yyyy", "12h"}, "SE": {"yyyy-MM-dd", "24h"},
	} {
		if date, clock := Formats(country); date != want[0] || clock != want[1] {
			t.Errorf("Formats(%q) = %q, %q, want %v", country, date, clock, want)
		}
	}
}
