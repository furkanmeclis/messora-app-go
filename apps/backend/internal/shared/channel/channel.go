// Package channel names the marketing channel of a visit the way analytics
// tools do, for every report of the platform admin panel alike.
package channel

// What is shown when a visit says nothing.
const (
	Direct = "(direct)"
	None   = "(none)"
)

// The ad networks, for visits that carry only their click id.
const (
	Google      = "google"
	GoogleAds   = "cpc"
	Facebook    = "facebook"
	FacebookAds = "social"
	referral    = "referral"
)

// Visit is what is known about a visit.
type Visit struct {
	Source, Medium, Campaign *string
	// GoogleClick and FacebookClick: it carried the network's click id.
	GoogleClick, FacebookClick bool
	Referrer                   *string
}

func pick(v *string, or string) string {
	if v != nil && *v != "" {
		return *v
	}
	return or
}

// Of returns the visit's source, medium and campaign.
func Of(v Visit) (source, medium, campaign string) {
	source, medium = Direct, None
	switch {
	case v.GoogleClick:
		source, medium = Google, GoogleAds
	case v.FacebookClick:
		source, medium = Facebook, FacebookAds
	case v.Referrer != nil:
		source, medium = *v.Referrer, referral
	}
	return pick(v.Source, source), pick(v.Medium, medium), pick(v.Campaign, None)
}
