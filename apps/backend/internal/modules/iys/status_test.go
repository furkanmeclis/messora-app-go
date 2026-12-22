package iys

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

type fakeCheck struct {
	calls  int
	asked  []string
	answer map[string]string
	err    error
}

func (f *fakeCheck) check(_ context.Context, rs []provider.Recipient) ([]provider.Status, error) {
	f.calls++
	var out []provider.Status
	if f.err != nil {
		return nil, f.err
	}
	for _, r := range rs {
		f.asked = append(f.asked, r.Phone)
		st := f.answer[r.Phone]
		if st == "" {
			st = provider.None
		}
		out = append(out, provider.Status{Phone: r.Phone, Message: st})
	}
	return out, nil
}

var now = time.Date(2026, 12, 22, 12, 0, 0, 0, time.UTC)

func TestRetBlocksUnknownWarns(t *testing.T) {
	f := &fakeCheck{answer: map[string]string{"+905320000001": "RET", "+905320000002": "NONE", "+905320000003": "ONAY"}}
	got, _, err := resolve(context.Background(), now, nil, []string{"+905320000001", "+905320000002", "+905320000003"}, 100, f.check)
	if err != nil {
		t.Fatal(err)
	}
	rule := consent.TurkeyRule{Required: true, ExtensionActive: true}
	want := map[string]struct {
		allow, warn bool
		reason      string
	}{
		"+905320000001": {false, false, "iys_ret"},
		"+905320000002": {true, true, "iys_unknown"},
		"+905320000003": {true, false, ""},
	}
	for p, w := range want {
		d := consent.DecideTurkey(consent.State{}, got[p], rule)
		if d.Allowed() != w.allow || (d.Verdict == consent.Warn) != w.warn || d.Reason != w.reason {
			t.Errorf("%s: %+v, want %+v", p, d, w)
		}
	}
}

func TestFreshCacheSkipsProvider(t *testing.T) {
	f := &fakeCheck{answer: map[string]string{"+905320000001": "RET"}}
	cached := []db.IysStatus{{PhoneE164: "+905320000001", MessageStatus: "ONAY", CheckedAt: now.Add(-2 * time.Hour)}}
	got, fresh, err := resolve(context.Background(), now, cached, []string{"+905320000001"}, 100, f.check)
	if err != nil || f.calls != 0 || got["+905320000001"] != consent.IYSOnay || len(fresh) != 0 {
		t.Fatalf("fresh: %v %d %v", got, f.calls, err)
	}
	cached[0].CheckedAt = now.Add(-25 * time.Hour)
	got, fresh, err = resolve(context.Background(), now, cached, []string{"+905320000001"}, 100, f.check)
	if err != nil || f.calls != 1 || got["+905320000001"] != consent.IYSRet || len(fresh) != 1 {
		t.Fatalf("stale: %v %d %v", got, f.calls, err)
	}
}

func TestCheckBatches(t *testing.T) {
	f := &fakeCheck{}
	phones := []string{"+905320000001", "+905320000002", "+905320000003"}
	if _, _, err := resolve(context.Background(), now, nil, phones, 2, f.check); err != nil || f.calls != 2 {
		t.Fatalf("%d calls, %v", f.calls, err)
	}
}

func TestOutageNeverSends(t *testing.T) {
	f := &fakeCheck{err: provider.ErrUnavailable}
	got, _, err := resolve(context.Background(), now, nil, []string{"+905320000001"}, 100, f.check)
	if !errors.Is(err, provider.ErrUnavailable) {
		t.Fatalf("err %v", err)
	}
	if _, ok := got["+905320000001"]; ok {
		t.Fatal("an outage answered a status")
	}
	d := consent.DecideTurkey(consent.State{}, got["+905320000001"], consent.TurkeyRule{Required: true, ExtensionActive: true})
	if d.Allowed() || d.Reason != "iys_unavailable" {
		t.Fatalf("%+v", d)
	}
	// A stale cache is no answer either.
	cached := []db.IysStatus{{PhoneE164: "+905320000001", MessageStatus: "ONAY", CheckedAt: now.Add(-48 * time.Hour)}}
	got, _, _ = resolve(context.Background(), now, cached, []string{"+905320000001"}, 100, f.check)
	if _, ok := got["+905320000001"]; ok {
		t.Fatal("a stale status was used during an outage")
	}
}

type fakeNotifier struct{ kinds []string }

func (f *fakeNotifier) NotifyIYS(_ context.Context, _ outbox.DBTX, kind string, _ []uuid.UUID, _ map[string]string, _ string) error {
	f.kinds = append(f.kinds, kind)
	return nil
}

func TestAuthFailureUnverifies(t *testing.T) {
	n := &fakeNotifier{}
	var unverified bool
	s := New(nil, Options{Notifier: n})
	s.onProviderError(context.Background(), nil, provider.ErrAuth, func() error { unverified = true; return nil })
	if !unverified || len(n.kinds) != 1 || n.kinds[0] != "iys.connection_failed" {
		t.Fatalf("auth: %v %v", unverified, n.kinds)
	}
	unverified, n.kinds = false, nil
	s.onProviderError(context.Background(), nil, provider.ErrUnavailable, func() error { unverified = true; return nil })
	if unverified || len(n.kinds) != 0 {
		t.Fatal("an outage unverified the settings")
	}
}

func TestBusinessDaysAfter(t *testing.T) {
	ist := provider.Istanbul
	fri := time.Date(2026, 12, 18, 18, 0, 0, 0, ist)
	if got := BusinessDaysAfter(fri, 3); !got.Equal(time.Date(2026, 12, 23, 18, 0, 0, 0, ist)) {
		t.Fatalf("Friday + 3: %s", got)
	}
	// 2026-12-31 Thursday + 1 skips New Year's Day (Friday) and the weekend.
	if got := BusinessDaysAfter(time.Date(2026, 12, 31, 10, 0, 0, 0, ist), 1); !got.Equal(time.Date(2027, 1, 4, 10, 0, 0, 0, ist)) {
		t.Fatalf("across New Year: %s", got)
	}
	// From a Saturday the first business day is Monday.
	if got := BusinessDaysAfter(time.Date(2026, 12, 19, 9, 0, 0, 0, ist), 1); !got.Equal(time.Date(2026, 12, 21, 9, 0, 0, 0, ist)) {
		t.Fatalf("from Saturday: %s", got)
	}
}

func TestHolidaysCoverNextYear(t *testing.T) {
	n := time.Now().In(provider.Istanbul)
	year := n.Year()
	if n.Month() == time.December {
		year++
	}
	if !holidaysCover(year) {
		t.Fatalf("Holidays lacks %d: add Türkiye's public holidays for it to days.go", year)
	}
}
