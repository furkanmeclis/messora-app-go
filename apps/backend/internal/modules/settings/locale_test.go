package settings

import "testing"

func TestLocale(t *testing.T) {
	for in, want := range map[string]string{
		"de":        "de",
		"de-DE":     "de",
		" FR_fr ":   "fr",
		"es-419":    "es",
		"it;q=0.8":  "it",
		"tr":        "tr",
		"en-US":     "en",
		"nl":        "en",
		"":          "en",
		"português": "en",
	} {
		if got := Locale(in); got != want {
			t.Errorf("Locale(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestApplyAcceptsEveryPanelLanguage(t *testing.T) {
	for _, l := range Locales {
		loc := l
		if _, err := Defaults().Apply(Patch{DefaultLocale: &loc}); err != nil {
			t.Errorf("default locale %q: %v", l, err)
		}
	}
	bad := "nl"
	if _, err := Defaults().Apply(Patch{DefaultLocale: &bad}); err == nil {
		t.Error("default locale nl was accepted")
	}
}
