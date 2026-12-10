package identity

import (
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/shared/conversionswitch"
)

func TestAttributionParamsSwitches(t *testing.T) {
	s := func(v string) *string { return &v }
	yes := true
	a := &api.SignupAttribution{MarketingConsent: &yes, GaClientId: s("1234567890.1764700000"), GaSessionId: s("1764700000"),
		LastTouch: &api.AttributionTouch{Gclid: s("Cj0KCQiAexample"), Fbclid: s("IwAR0example"), Campaign: s("spring")}}
	now := time.Now()
	all := conversionswitch.Switches{AdsConversions: true, SignupEvents: true}

	p := attributionParams(uuid.New(), a, now, all)
	if p.LtGclid == nil || p.LtFbclid == nil || p.GaClientID == nil || p.GaSessionID == nil || !p.MarketingConsent {
		t.Fatalf("all on: %+v", p)
	}

	// Google Ads conversions off: no click id, the network's name and the
	// visitor's consent stay.
	p = attributionParams(uuid.New(), a, now, conversionswitch.Switches{SignupEvents: true})
	if p.LtGclid != nil || p.LtGbraid != nil || p.LtWbraid != nil || p.LtFbclid != nil || p.FtGclid != nil || p.FtFbclid != nil {
		t.Fatalf("a click id was kept: %+v", p)
	}
	if p.LtSource == nil || *p.LtSource != "google" || p.LtCampaign == nil || !p.MarketingConsent || p.GaClientID == nil {
		t.Fatalf("ads off: %+v", p)
	}

	// The sign_up event off: no Analytics id.
	p = attributionParams(uuid.New(), a, now, conversionswitch.Switches{AdsConversions: true})
	if p.GaClientID != nil || p.GaSessionID != nil || p.LtGclid == nil {
		t.Fatalf("events off: %+v", p)
	}
}
