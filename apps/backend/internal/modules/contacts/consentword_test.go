package contacts

import "testing"

func TestConsentWord(t *testing.T) {
	for w, want := range map[string]string{"Evet": "opted_in", "EVET": "opted_in", "Ja": "opted_in", "sì": "opted_in", "1": "opted_in",
		"Hayır": "opted_out", "HAYIR": "opted_out", "nein": "opted_out", "no": "opted_out", "0": "opted_out", "İZİNLİ": "opted_in", "belki": ""} {
		if got, _ := consentWord(w); string(got) != want {
			t.Errorf("consentWord(%q) = %q; want %q", w, got, want)
		}
	}
}
