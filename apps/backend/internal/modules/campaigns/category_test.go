package campaigns

import (
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func TestDearerCategoryWins(t *testing.T) {
	billed := func(s string) db.Campaign { return db.Campaign{BilledCategory: &s} }
	for _, c := range []struct {
		campaign       db.Campaign
		template, want string
	}{
		{db.Campaign{}, "utility", "UTILITY"},
		{billed("MARKETING"), "UTILITY", "MARKETING"},
		{billed("UTILITY"), "MARKETING", "MARKETING"},
		{billed("AUTHENTICATION"), "UTILITY", "AUTHENTICATION"},
	} {
		if got := campaignCategory(c.campaign, c.template); got != c.want {
			t.Errorf("template %s: %s, want %s", c.template, got, c.want)
		}
	}
	// Free-form and unknown prices say nothing about the template.
	for in, want := range map[string]string{"marketing_lite": "MARKETING", "authentication-international": "AUTHENTICATION", "service": "", "": "", "new_one": ""} {
		if got := pricedCategory(in); got != want {
			t.Errorf("priced %q: %q, want %q", in, got, want)
		}
	}
}

func TestCategoryWordsInEveryLanguage(t *testing.T) {
	cost, before := "6.000000", "1.000000"
	ch := CategoryChange{Approved: "UTILITY", Current: "MARKETING", Spent: "0.500000", Currency: "USD", Remaining: 40, RemainingCost: &cost, RemainingCostBefore: &before}
	for _, words := range []map[string]string{categoryChangedWords(ch), categoryUnreadWords} {
		for _, lang := range []string{"tr", "en", "de", "es", "fr", "it"} {
			if words[lang] == "" || strings.Contains(words[lang], "%!") {
				t.Errorf("%s: %q", lang, words[lang])
			}
		}
	}
	if tr := categoryChangedWords(ch)["tr"]; !strings.Contains(tr, "Hizmet → Pazarlama") || !strings.Contains(tr, "40") {
		t.Errorf("tr: %s", tr)
	}
	ch.RemainingCost = nil
	if en := categoryChangedWords(ch)["en"]; !strings.Contains(en, "could not be estimated") {
		t.Errorf("an unknown cost: %s", en)
	}
}
