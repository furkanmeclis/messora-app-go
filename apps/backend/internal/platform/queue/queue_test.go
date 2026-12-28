package queue

import (
	"errors"
	"fmt"
	"testing"
	"time"
)

func TestBackoffGrowsAndCaps(t *testing.T) {
	within := func(d, want time.Duration) bool {
		return d >= time.Duration(float64(want)*0.8) && d <= time.Duration(float64(want)*1.2)
	}
	for n, want := range map[int]time.Duration{0: 2 * time.Second, 1: 4 * time.Second, 3: 16 * time.Second, 20: 10 * time.Minute} {
		for range 50 {
			if d := RetryDelay(n, errors.New("x"), nil); !within(d, want) {
				t.Fatalf("n=%d: %s not within 20%% of %s", n, d, want)
			}
		}
	}
}

func TestRetryAfterIsNotAFailure(t *testing.T) {
	ra := fmt.Errorf("wrapped: %w", &RetryAfterError{After: 7 * time.Second, Reason: "rate limited"})
	if IsFailure(ra) {
		t.Fatal("deferral must not count as failure")
	}
	if RetryDelay(5, ra, nil) != 7*time.Second {
		t.Fatal("requested delay must be honoured")
	}
	if !IsFailure(errors.New("boom")) {
		t.Fatal("plain errors are failures")
	}
}

func TestRouting(t *testing.T) {
	if Route(TypeOutboxCleanup) != Default || Route("unknown:type") != Default {
		t.Fatal("routing")
	}
}

func TestCampaignSendsUseTheCampaignsQueue(t *testing.T) {
	for _, tc := range []struct {
		name, taskType, payload, want string
	}{
		{"campaign send", "whatsapp:send", `{"message_id":"0193a5a0-0000-7000-8000-000000000001","campaign_id":"0193a5a0-0000-7000-8000-000000000002"}`, Campaigns},
		{"inbox/API/automation send", "whatsapp:send", `{"message_id":"0193a5a0-0000-7000-8000-000000000001"}`, Critical},
		{"empty campaign id", "whatsapp:send", `{"message_id":"x","campaign_id":""}`, Critical},
		{"undecodable payload", "whatsapp:send", `not json`, Critical},
		{"other types ignore campaign_id", "campaign:dispatch", `{"campaign_id":"c"}`, Campaigns},
		{"webhook stays critical", "whatsapp:webhook", `{"campaign_id":"c"}`, Critical},
	} {
		if got := RouteTask(tc.taskType, []byte(tc.payload)); got != tc.want {
			t.Errorf("%s: routed to %q, want %q", tc.name, got, tc.want)
		}
	}
}

func TestPoliciesAreExplicitAndValid(t *testing.T) {
	known := map[string]bool{}
	for _, q := range AllQueues {
		known[q] = true
	}
	for typ, p := range Policies() {
		if !known[p.Queue] {
			t.Errorf("%s: unknown queue %q", typ, p.Queue)
		}
		if p.MaxRetry < 1 || p.MaxRetry > 25 {
			t.Errorf("%s: max retry %d out of range", typ, p.MaxRetry)
		}
	}
	if p := PolicyFor("unknown:type"); p.Queue != Default || p.MaxRetry != DefaultMaxRetry {
		t.Fatalf("fallback policy %+v", p)
	}
	if PolicyFor("whatsapp:send").MaxRetry != 10 {
		t.Fatal("send budget changed: update docs/ARCHITECTURE.md §11")
	}
}

// What a campaign causes waits behind what people wait for; a payload that
// says nothing, or cannot be read, keeps its type's queue.
func TestRouteTaskByPayload(t *testing.T) {
	for _, c := range []struct{ typ, payload, want string }{
		{"whatsapp:webhook", `{"event_id":"e","kind":"statuses"}`, Campaigns},
		{"whatsapp:webhook", `{"event_id":"e"}`, Critical},
		{"whatsapp:webhook", `{"event_id":"e","kind":"new"}`, Critical},
		{"whatsapp:webhook", `not json`, Critical},
		{"automation:evaluate", `{"type":"message_status","campaign_id":"c"}`, Campaigns},
		{"automation:evaluate", `{"type":"message_status"}`, Critical},
		{"automation:evaluate", `{"type":"campaign_reply","campaign_id":"c"}`, Critical},
		{"automation:run", `{"run_id":"r","reply":"yes"}`, Critical},
		{"automation:run", `{"run_id":"r"}`, Default},
	} {
		if got := RouteTask(c.typ, []byte(c.payload)); got != c.want {
			t.Errorf("%s %s runs in %s, want %s", c.typ, c.payload, got, c.want)
		}
	}
}
