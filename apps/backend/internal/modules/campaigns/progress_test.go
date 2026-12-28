package campaigns

import (
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
)

func TestProgressOf(t *testing.T) {
	type counts = map[string]int64
	for _, tc := range []struct {
		name, status string
		total        int64
		counts       counts
		want         realtime.CampaignProgress
	}{
		{"only resends left", "running", 1000, counts{"recipients": 1000, "a_pending": 11, "recipients_retry": 9, "deferred": 2},
			realtime.CampaignProgress{Total: 1000, Done: 989, RetryWaiting: 11, Percent: 100, ResendsOnly: true}},
		{"resends and people still to be sent", "running", 1000, counts{"recipients": 1000, "a_pending": 111, "recipients_retry": 11, "recipients_pending": 90, "pending": 10},
			realtime.CampaignProgress{Total: 1000, Done: 889, Pending: 100, RetryWaiting: 11, Percent: 89}},
		{"one person left is not 100", "running", 1000, counts{"recipients": 1000, "a_pending": 1, "sending": 1},
			realtime.CampaignProgress{Total: 1000, Done: 999, Pending: 1, Percent: 99}},
		{"all done", "completed", 1000, counts{"recipients": 1000, "a_pending": 0, "failed": 14, "a_failed": 3},
			realtime.CampaignProgress{Total: 1000, Done: 1000, Percent: 100}},
		{"paused with resends left", "paused", 1000, counts{"recipients": 1000, "a_pending": 11, "recipients_retry": 11},
			realtime.CampaignProgress{Total: 1000, Done: 989, RetryWaiting: 11, Percent: 100, ResendsOnly: true}},
		{"everybody was put off", "running", 5, counts{"recipients": 5, "a_pending": 5, "recipients_retry": 5},
			realtime.CampaignProgress{Total: 5, RetryWaiting: 5, Percent: 100, ResendsOnly: true}},
		{"recipients still collected", "preparing", 10, counts{"recipients": 4, "a_pending": 4},
			realtime.CampaignProgress{Total: 10, Pending: 10}},
		{"draft", "draft", 0, counts{"recipients": 0, "a_pending": 0}, realtime.CampaignProgress{}},
	} {
		got := ProgressOf(tc.status, tc.total, tc.counts)
		if got != tc.want {
			t.Errorf("%s: %+v, want %+v", tc.name, got, tc.want)
		}
		if got.Done+got.Pending+got.RetryWaiting != got.Total {
			t.Errorf("%s: the parts do not add up: %+v", tc.name, got)
		}
	}
	rate := 5.0
	if e := ETA("running", &rate, counts{"recipients_retry": 11}); e != nil {
		t.Errorf("only resends left, yet %d seconds", *e)
	}
	if e := ETA("running", &rate, counts{"recipients_retry": 11, "recipients_pending": 10}); e == nil || *e != 2 {
		t.Errorf("eta %v, want 2", e)
	}
}
