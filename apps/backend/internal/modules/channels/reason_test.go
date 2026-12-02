package channels

import (
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

func TestReasonIn(t *testing.T) {
	// Every reason with a readable English text has a Turkish one.
	for _, e := range []whatsapp.APIError{{Code: 190, Subcode: 463}, {Code: 190, Subcode: 460}, {Code: 190}, {Code: 10}, {Code: 200},
		{Code: 368}, {Code: 131031}, {Code: 131045}} {
		en := whatsapp.AccountProblemReason(&e)
		if en == e.Error() {
			t.Fatalf("code %d has no readable reason", e.Code)
		}
		if ReasonIn("tr", en) == en {
			t.Errorf("not translated: %s", en)
		}
		if ReasonIn("en", en) != en {
			t.Errorf("English changed: %s", en)
		}
	}
	for en, want := range map[string]string{
		"The access token lacks the permission a and b.": "Erişim token’ında şu izin eksik: a and b.",
		"Something Meta wrote":                           "Something Meta wrote",
	} {
		if got := ReasonIn("tr", en); got != want {
			t.Errorf("%q: %q", en, got)
		}
	}
}
