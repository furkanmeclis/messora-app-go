package campaigns

import "testing"

func TestSuggestedThreshold(t *testing.T) {
	peak := func(p PreviewCampaign) float64 { return p.PeakDeferredPct }
	at := func(v ...float64) (out []PreviewCampaign) {
		for _, x := range v {
			out = append(out, PreviewCampaign{PeakDeferredPct: x})
		}
		return out
	}
	if v := suggest(at(24), 10, 50, peak); v != nil {
		t.Fatalf("one campaign is no history: %v", *v)
	}
	for _, c := range []struct{ a, b, want float64 }{{2, 4, 10}, {3, 13, 16.5}, {20, 24, 30}, {5, 60, 50}} {
		if v := suggest(at(c.a, c.b), 10, 50, peak); v == nil || *v != c.want {
			t.Errorf("peaks %v and %v: %v, want %v", c.a, c.b, v, c.want)
		}
	}
}
