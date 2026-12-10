package conversionswitch

import (
	"context"
	"errors"
	"testing"

	"github.com/jackc/pgx/v5"
)

type reader struct {
	raw []byte
	err error
}

func (r reader) GetPlatformSetting(context.Context, string) ([]byte, error) { return r.raw, r.err }

func TestLoad(t *testing.T) {
	all := Switches{AdsConversions: true, SignupEvents: true}
	for _, c := range []struct {
		name string
		r    reader
		want Switches
		err  bool
	}{
		{"no setting", reader{err: pgx.ErrNoRows}, all, false},
		{"connection without switches", reader{raw: []byte(`{"ga4_measurement_id":"G-ABC1234567"}`)}, all, false},
		{"ads off", reader{raw: []byte(`{"ads_conversions_off":true}`)}, Switches{SignupEvents: true}, false},
		{"events off", reader{raw: []byte(`{"signup_events_off":true}`)}, Switches{AdsConversions: true}, false},
		{"unreadable", reader{raw: []byte(`{`)}, Switches{}, true},
		{"database", reader{err: errors.New("down")}, Switches{}, true},
	} {
		got, err := Load(context.Background(), c.r)
		if (err != nil) != c.err || got != c.want {
			t.Errorf("%s: %+v %v", c.name, got, err)
		}
	}
}
