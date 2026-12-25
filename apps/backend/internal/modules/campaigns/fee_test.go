package campaigns

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/metacost"
)

func TestFeeOf(t *testing.T) {
	at := time.Date(2026, 6, 1, 12, 0, 0, 0, time.UTC)
	for name, tc := range map[string]struct {
		currency, category, country string
		open                        bool
		status, amount, reason      string
	}{
		"utility inside the window": {"USD", "utility", "TR", true, FeeFree, "0", ""},
		"no rate":                   {"USD", "marketing", "TR", false, FeeUnknown, "", FeeNoRate},
		"no phone number":           {"USD", "marketing", "", false, FeeUnknown, "", FeeNoCountry},
		"no currency":               {"", "marketing", "TR", false, FeeUnknown, "", FeeNoCurrency},
	} {
		f := feeOf(metacost.Card{Currency: tc.currency}, tc.currency, tc.category, tc.country, tc.open, at)
		if f.Status != tc.status || f.Amount != tc.amount || f.Reason != tc.reason || f.Currency != tc.currency {
			t.Errorf("%s: %+v", name, f)
		}
	}
	for in, want := range map[string]string{"0.015000": "0.015", "2.000000": "2", "10": "10"} {
		if got := trimZeros(in); got != want {
			t.Errorf("trimZeros(%s) = %s", in, got)
		}
	}
}
