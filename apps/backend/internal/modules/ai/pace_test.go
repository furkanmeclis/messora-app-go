package ai

import (
	"errors"
	"strings"
	"testing"
	"time"
)

func TestReplyPace(t *testing.T) {
	var none *ReplyPace
	off := DefaultReplyPace()
	if off.On() || none.On() || off.Wait("x") != 0 || none.Quiet(3*time.Second) != 3*time.Second || none.validate() != nil || off.validate() != nil {
		t.Fatal("off by default")
	}
	p := &ReplyPace{Enabled: true, MinSeconds: 10, MaxSeconds: 40}
	seen := map[time.Duration]bool{}
	for range 200 {
		d := p.Wait("Merhaba")
		if d < 10*time.Second || d > 40*time.Second {
			t.Fatalf("wait %s", d)
		}
		seen[d] = true
	}
	if len(seen) < 50 {
		t.Fatal("not random")
	}
	p.ByLength = true
	short, long := p.Wait("Merhaba"), p.Wait(strings.Repeat("a", 160))
	if short > 13*time.Second || long < 24*time.Second || long > 36*time.Second || p.Wait(strings.Repeat("a", 4000)) != 40*time.Second {
		t.Fatalf("by length: %s %s", short, long)
	}
	if p.Quiet(3*time.Second) != 10*time.Second {
		t.Fatal("quiet time")
	}
	p.MinSeconds, p.MaxSeconds = 60, 90
	if p.Quiet(3*time.Second) != maxQuiet {
		t.Fatal("quiet time is bounded")
	}
	for field, bad := range map[string]ReplyPace{
		"reply_pace.min_seconds": {MinSeconds: -1, MaxSeconds: 5},
		"reply_pace.max_seconds": {MinSeconds: 0, MaxSeconds: 121},
	} {
		var fe *FieldError
		if err := bad.validate(); !errors.As(err, &fe) || fe.Field != field {
			t.Errorf("%+v: %v", bad, err)
		}
	}
	if (&ReplyPace{MinSeconds: 9, MaxSeconds: 5}).validate() == nil {
		t.Fatal("max below min")
	}
}
