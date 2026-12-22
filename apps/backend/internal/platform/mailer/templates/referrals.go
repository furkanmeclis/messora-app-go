package templates

import "time"

// The referral programme (internal/modules/referrals): what happened to a
// workspace's invitations, e-mailed to its owners. The invited company is
// named only masked ("Ac** Gı**"); nothing else about it is told.

// Stages of ReferralUpdateData.
const (
	// ReferralJoined: a company signed up with the workspace's code.
	ReferralJoined = "joined"
	// ReferralRewarded: a reward tier was reached and granted.
	ReferralRewarded = "rewarded"
)

// Reward kinds of ReferralUpdateData (rewards.Reward kinds).
const (
	RewardAICredits       = "ai_credits"
	RewardTrialDays       = "trial_days"
	RewardFeature         = "feature"
	RewardPeriodExtension = "period_extension"
	// RewardExtension: Feature is the extension's name, Off what it takes
	// off ("20%", "$5.00"; empty: free), Months how long (0: for good).
	RewardExtension = "extension"
)

// ReferralUpdateData is the payload of a referral programme e-mail.
type ReferralUpdateData struct {
	Common
	Stage string
	// Company is the invited company's masked name (joined).
	Company string
	// HoldDays is how long after its first payment the referral counts
	// (joined).
	HoldDays int
	// Referrals is the number of paying referrals the reward is for
	// (rewarded).
	Referrals int
	// RewardKind and its values describe the reward (rewarded): Credits
	// AI credits, Days trial or feature days or free days, Months free
	// months, Feature the plan feature's name; Until is when the credits
	// expire, the feature ends or the extended period (or trial) ends.
	RewardKind string
	Credits    int64
	Days       int
	Months     int
	Feature    string
	// FeatureNames are the extension's names per language (an extension
	// reward; optional, a missing language uses Feature).
	FeatureNames map[string]string
	Off          string
	Until        time.Time
	// PanelURL opens the workspace's referrals page.
	PanelURL string
}

func (ReferralUpdateData) kind() Kind { return ReferralUpdate }

// FeatureIn is Feature in lang (the template's language).
func (d ReferralUpdateData) FeatureIn(lang string) string {
	if n := d.FeatureNames[lang]; n != "" {
		return n
	}
	return d.Feature
}

func (d ReferralUpdateData) validate(v *validator) {
	switch d.Stage {
	case ReferralJoined:
		v.str("Company", d.Company)
	case ReferralRewarded:
		if d.Referrals < 1 {
			v.fail("Referrals must be at least 1")
		}
		switch d.RewardKind {
		case RewardAICredits:
			if d.Credits < 1 {
				v.fail("Credits must be at least 1")
			}
		case RewardTrialDays:
			if d.Days < 1 {
				v.fail("Days must be at least 1")
			}
		case RewardFeature:
			v.str("Feature", d.Feature)
			if d.Days < 1 {
				v.fail("Days must be at least 1")
			}
		case RewardPeriodExtension:
			if d.Days < 1 && d.Months < 1 {
				v.fail("Days or Months must be at least 1")
			}
			v.time("Until", d.Until)
		case RewardExtension:
			v.str("Feature", d.Feature)
		default:
			v.fail("RewardKind is unknown")
		}
	default:
		v.fail("Stage is unknown")
	}
	v.url("PanelURL", d.PanelURL, true)
}
