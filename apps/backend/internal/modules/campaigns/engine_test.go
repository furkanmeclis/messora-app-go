package campaigns

import (
	"bytes"
	"log/slog"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

func TestPreviousCampaignClasses(t *testing.T) {
	id := uuid.New()
	ok := []string{ClassTemporary, ClassEcosystemLimit, ClassNeverSent}
	if err := (&PreviousCampaign{CampaignID: id, Classes: ok}).validate(); err != nil {
		t.Fatal(err)
	}
	for _, bad := range [][]string{nil, {ClassUserStoppedMarketing}, {ClassBlockedByConsent}, {"reached"}, {ClassTemporary, ClassTemporary}} {
		if err := (&PreviousCampaign{CampaignID: id, Classes: bad}).validate(); err == nil {
			t.Errorf("%v accepted", bad)
		}
	}
	if err := (&PreviousCampaign{Classes: ok}).validate(); err == nil {
		t.Error("missing campaign accepted")
	}
	// An audience is exactly one kind.
	if err := (Audience{All: true, PreviousCampaign: &PreviousCampaign{CampaignID: id, Classes: ok}}).validate(); err == nil {
		t.Error("two audiences accepted")
	}
}

func TestOutcome(t *testing.T) {
	s := func(v string) *string { return &v }
	for _, tc := range []struct {
		state  string
		status *string
		want   string
	}{
		{"pending", nil, "pending"}, {"retry", s("failed"), "retry_scheduled"}, {"skipped", nil, "skipped"},
		{"queued", s("held"), "in_flight"}, {"queued", s("sending"), "in_flight"}, {"queued", s("delivered"), "delivered"},
		{"queued", s("failed"), "failed"}, {"queued", s("deferred"), "deferred"}, {"cancelled", nil, "cancelled"},
	} {
		if got := Outcome(tc.state, tc.status); got != tc.want {
			t.Errorf("%s/%v: %s, want %s", tc.state, tc.status, got, tc.want)
		}
	}
}

func TestETAAndRemaining(t *testing.T) {
	rate := 4.0
	c := db.Campaign{Status: "running", SendRate: &rate}
	counts := map[string]int64{"recipients_pending": 30, "recipients_retry": 2, "pending": 5, "sending": 1, "held": 2, "sent": 100}
	if remaining(counts) != 38 {
		t.Fatalf("remaining %d", remaining(counts))
	}
	if e := eta(c, counts); e == nil || *e != 10 {
		t.Fatalf("eta %v", e)
	}
	c.Status = "paused"
	if eta(c, counts) != nil {
		t.Fatal("paused campaigns have no ETA")
	}
}

func TestSettingsValidation(t *testing.T) {
	p := func(s string) *string { return &s }
	f := func(v float64) *float64 { return &v }
	if (Settings{Priority: p("high"), MaxMPS: f(12.5)}).validate() != nil {
		t.Fatal("valid settings refused")
	}
	for _, st := range []Settings{{Priority: p("urgent")}, {MaxMPS: f(0)}, {MaxMPS: f(5000)}, {Name: p("  ")}} {
		if st.validate() == nil {
			t.Errorf("%+v accepted", st)
		}
	}
	if !IsPaused("paused_limit") || !IsPaused("paused") || IsPaused("running") {
		t.Fatal("IsPaused")
	}
}

// A tier Messora cannot read is worth one line, not one per tick.
func TestUnreadableTierIsLoggedOnce(t *testing.T) {
	var out bytes.Buffer
	s := &Service{log: slog.New(slog.NewTextHandler(&out, nil))}
	a, b := uuid.New(), uuid.New()
	for range 3 {
		s.unreadableTier(t.Context(), a, "TIER_NOT_SET", whatsapp.CampaignLimit{Limit: 250, Assumed: true})
	}
	s.unreadableTier(t.Context(), a, "OTHER", whatsapp.CampaignLimit{Limit: 250, Assumed: true})
	s.unreadableTier(t.Context(), b, "OTHER", whatsapp.CampaignLimit{Limit: 250, Assumed: true})
	if n := strings.Count(out.String(), "unreadable messaging limit"); n != 3 {
		t.Fatalf("%d lines, want one per number and value:\n%s", n, out.String())
	}
}
