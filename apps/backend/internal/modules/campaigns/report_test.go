package campaigns

import "testing"

func TestReportLanguage(t *testing.T) {
	for locale, want := range map[string][3]string{
		"tr":    {"Özet", "Teslim edildi", "Duraklatıldı"},
		"en":    {"Summary", "Delivered", "Paused"},
		"de-DE": {"Summary", "Delivered", "Paused"},
	} {
		l := reportLang(locale)
		if got := [3]string{ReportSheets(locale)[0], l.name("delivered"), l.name("paused")}; got != want {
			t.Errorf("%s: %v, want %v", locale, got, want)
		}
	}
	// Excel refuses longer sheet names.
	for _, locale := range []string{"tr", "en"} {
		for _, n := range ReportSheets(locale) {
			if len([]rune(n)) > 31 {
				t.Errorf("sheet name %q is too long", n)
			}
		}
	}
	if got := reportLang("tr").name("made_up"); got != "made_up" {
		t.Errorf("unknown key %q", got)
	}
	// Every metric of the report has a name.
	for _, k := range []string{"audience", "eligible", "blocked", "pending", "sent", "delivered", "read", "failed", "rejected", "unknown",
		"replied", "positive", "negative", "neutral", "opted_out", "err_131048", "err_131049", "err_131050", "total", "cost", "duration_seconds"} {
		if _, ok := reportNames[k]; !ok {
			t.Errorf("no name for %s", k)
		}
	}
}
