// Package conversionswitch holds the platform admin's switches of the public
// website's conversion measurement (docs/GOOGLE.md "Conversions"). Each one
// closes a part that may be challenged later at once, without a deploy. They
// live in the Google platform setting and are on unless turned off, so
// storing nothing keeps the measurement as built.
package conversionswitch

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"
)

// SettingKey is the platform setting that holds the switches (the Google
// section's).
const SettingKey = "google"

// Off is how the switches are stored: what is missing is on.
type Off struct {
	// AdsConversions closes the Google Ads part: the sign-up stores no ad
	// click id (gclid, gbraid, wbraid, fbclid) and the CSV files for the
	// offline conversion import are refused.
	AdsConversions bool `json:"ads_conversions_off,omitempty"`
	// SignupEvents closes the GA4 sign_up event: the sign-up stores no
	// Analytics id and the worker sends nothing; ids already stored are
	// still deleted on schedule.
	SignupEvents bool `json:"signup_events_off,omitempty"`
}

// Switches are the switches in effect.
type Switches struct {
	AdsConversions bool
	SignupEvents   bool
}

// On returns the switches of the stored value.
func (o Off) On() Switches {
	return Switches{AdsConversions: !o.AdsConversions, SignupEvents: !o.SignupEvents}
}

// Reader reads a platform setting (db.Queries).
type Reader interface {
	GetPlatformSetting(ctx context.Context, key string) ([]byte, error)
}

// Load reads the switches; with no setting everything is on. A value that
// cannot be read is an error: a switch someone turned off must not turn on
// by accident.
func Load(ctx context.Context, q Reader) (Switches, error) {
	raw, err := q.GetPlatformSetting(ctx, SettingKey)
	if errors.Is(err, pgx.ErrNoRows) {
		return Off{}.On(), nil
	}
	if err != nil {
		return Switches{}, err
	}
	var o Off
	if err := json.Unmarshal(raw, &o); err != nil {
		return Switches{}, err
	}
	return o.On(), nil
}
