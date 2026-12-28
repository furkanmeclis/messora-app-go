package campaigns

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func rule(t *Trip) string {
	if t == nil {
		return ""
	}
	return t.Rule
}

// Every signal on its own.
func TestSpamThresholds(t *testing.T) {
	def := DefaultAnalyticsSettings()
	with := func(f func(*AnalyticsSettings)) AnalyticsSettings { s := def; f(&s); return s }
	deferredStops := with(func(s *AnalyticsSettings) { s.StopOnDeferred = true })
	cases := []struct {
		name string
		st   AnalyticsSettings
		sg   Signals
		rule string
	}{
		{"quiet", def, Signals{Window: Rate{Attempts: 200, Deferred: 10, OptedOut: 2}, NumberQuality: "GREEN", NumberQualityBase: "GREEN", TemplateStatus: "APPROVED"}, ""},
		{"131048 at once", def, Signals{Saw131048: true}, RuleSpamRateLimit},
		{"131048 rule off", with(func(s *AnalyticsSettings) { s.StopOn131048 = false }), Signals{Saw131048: true}, ""},
		{"restriction", def, Signals{AccountRestriction: "ACCOUNT_RESTRICTION"}, RuleAccountRestriction},
		{"restriction rule off", with(func(s *AnalyticsSettings) { s.StopOnAccountRestriction = false }), Signals{AccountRestriction: "ACCOUNT_RESTRICTION"}, ""},
		{"template paused", def, Signals{TemplateStatus: "PAUSED"}, RuleTemplatePaused},
		{"template disabled", def, Signals{TemplateStatus: "DISABLED"}, RuleTemplatePaused},
		{"template rule off", with(func(s *AnalyticsSettings) { s.StopOnTemplatePaused = false }), Signals{TemplateStatus: "PAUSED"}, ""},

		{"put off never stops by default", def, Signals{Window: Rate{Attempts: 200, Deferred: 199}, Total: Rate{Attempts: 5000, Deferred: 4000}}, ""},
		{"put off stops when asked", deferredStops, Signals{Window: Rate{Attempts: 200, Deferred: 21}}, RuleDeferredRate},
		{"put off at the threshold", deferredStops, Signals{Window: Rate{Attempts: 200, Deferred: 20}}, ""},
		{"put off with its own rate", with(func(s *AnalyticsSettings) { s.StopOnDeferred, s.EcosystemRatePct = true, 30 }), Signals{Window: Rate{Attempts: 200, Deferred: 50}}, ""},
		{"too few attempts", deferredStops, Signals{Window: Rate{Attempts: 49, Deferred: 49, OptedOut: 49}}, ""},
		{"marketing off before is no reason", deferredStops, Signals{Window: Rate{Attempts: 200, MarketingOff: 200}}, ""},

		{"opt-out above 2%", def, Signals{Window: Rate{Attempts: 100, OptedOut: 3}}, RuleOptOutRate},
		{"opt-out at 2%", def, Signals{Window: Rate{Attempts: 100, OptedOut: 2}}, ""},
		{"opt-outs behind the window", def, Signals{Window: Rate{Attempts: 200}, Total: Rate{Attempts: 1000, OptedOut: 30}}, RuleOptOutRate},

		{"number red", def, Signals{NumberQuality: "RED"}, RuleNumberQuality},
		{"flagged counts as red", def, Signals{NumberQuality: "flagged"}, RuleNumberQuality},
		{"number yellow from the start", def, Signals{NumberQuality: "YELLOW", NumberQualityBase: "YELLOW"}, ""},
		{"number fell to yellow", def, Signals{NumberQuality: "YELLOW", NumberQualityBase: "GREEN"}, RuleNumberQuality},
		{"number rose to yellow", def, Signals{NumberQuality: "YELLOW", NumberQualityBase: "RED"}, ""},
		{"a fall allowed", with(func(s *AnalyticsSettings) { s.StopOnQualityDrop = false }), Signals{NumberQuality: "YELLOW", NumberQualityBase: "GREEN"}, ""},
		{"yellow level", with(func(s *AnalyticsSettings) { s.QualityStop = QualityStopYellow }), Signals{NumberQuality: "YELLOW", NumberQualityBase: "YELLOW"}, RuleNumberQuality},
		{"quality off", with(func(s *AnalyticsSettings) { s.QualityStop = QualityStopOff }), Signals{NumberQuality: "RED", NumberQualityBase: "GREEN"}, ""},
		{"unknown quality", def, Signals{NumberQuality: "UNKNOWN", NumberQualityBase: "GREEN"}, ""},
		{"template quality red", def, Signals{TemplateQuality: "RED"}, RuleTemplateQuality},
		{"template quality fell", def, Signals{TemplateQuality: "YELLOW", TemplateQualityBase: "GREEN"}, RuleTemplateQuality},

		{"disabled protection never trips", with(func(s *AnalyticsSettings) { s.Enabled = false }), Signals{Saw131048: true, NumberQuality: "RED"}, ""},
	}
	for _, c := range cases {
		if got := rule(Evaluate(c.st, c.sg)); got != c.rule {
			t.Errorf("%s: got %q want %q", c.name, got, c.rule)
		}
	}
	d := Evaluate(deferredStops, Signals{Window: Rate{Attempts: 200, Deferred: 30}}).Detail
	if d["rate_pct"] != 15.0 || d["threshold_pct"] != 10.0 || d["count"] != int64(30) || d["attempts"] != int64(200) || d["scope"] != "window" {
		t.Fatalf("detail %v", d)
	}
	d = Evaluate(def, Signals{NumberQuality: "yellow", NumberQualityBase: "GREEN"}).Detail
	if d["quality"] != "YELLOW" || d["from"] != "GREEN" {
		t.Fatalf("detail %v", d)
	}
	for r, want := range map[string]string{RuleDeferredRate: SeverityWarning, RuleEcosystemRate: SeverityWarning, RuleSpamRateLimit: SeverityDanger,
		RuleOptOutRate: SeverityDanger, RuleNumberQuality: SeverityDanger, RuleTemplatePaused: SeverityDanger} {
		if RuleSeverity(r) != want {
			t.Errorf("severity of %s: %s", r, RuleSeverity(r))
		}
	}
}

func TestProtectionSettingsValidate(t *testing.T) {
	s := DefaultAnalyticsSettings()
	if err := s.Validate(); err != nil {
		t.Fatal(err)
	}
	for _, mut := range []func(*AnalyticsSettings){
		func(s *AnalyticsSettings) { s.Window = 10 },
		func(s *AnalyticsSettings) { s.MinAttempts = 500 },
		func(s *AnalyticsSettings) { s.EcosystemRatePct = 0 },
		func(s *AnalyticsSettings) { s.QualityStop = "green" },
		func(s *AnalyticsSettings) { s.AttributionDays = 31 },
	} {
		c := DefaultAnalyticsSettings()
		mut(&c)
		if c.Validate() == nil {
			t.Fatalf("invalid settings accepted: %+v", c)
		}
	}
}

// Settings saved before the 131049 switch existed keep what was changed by
// hand; the old default becomes a warning.
func TestProtectionSettingsSavedBefore(t *testing.T) {
	for raw, want := range map[string]struct {
		stop bool
		pct  float64
	}{
		`{"enabled":true,"window":300,"ecosystem_rate_pct":10}`:           {false, 10},
		`{"enabled":true,"window":300,"ecosystem_rate_pct":25}`:           {true, 25},
		`{"window":300,"ecosystem_rate_pct":4.5}`:                         {true, 4.5},
		`{"window":300,"ecosystem_rate_pct":25,"stop_on_deferred":false}`: {false, 25},
		`{"window":300,"ecosystem_rate_pct":10,"stop_on_deferred":true}`:  {true, 10},
	} {
		s, err := decodeAnalyticsSettings([]byte(raw))
		if err != nil {
			t.Fatal(err)
		}
		if s.StopOnDeferred != want.stop || s.EcosystemRatePct != want.pct || s.Window != 300 || !s.StopOnQualityDrop {
			t.Errorf("%s: %+v", raw, s)
		}
	}
}

func TestSignalHistory(t *testing.T) {
	row := func(attempts, deferred int64) db.CampaignsWithSignalsRow {
		return db.CampaignsWithSignalsRow{Attempts: attempts, Deferred: deferred}
	}
	if h := historyOf(nil); h.Enough || h.Totals != nil {
		t.Fatalf("no campaigns: %+v", h)
	}
	if h := historyOf([]db.CampaignsWithSignalsRow{row(1000, 20), row(49, 40)}); h.Enough || h.Campaigns != 1 || h.Totals != nil {
		t.Fatalf("one usable campaign: %+v", h)
	}
	// 10 of 100 and 10 of 900 are 2 % together, not the average of 10 % and 1.1 %.
	h := historyOf([]db.CampaignsWithSignalsRow{row(100, 10), row(900, 10)})
	if !h.Enough || h.Totals.Attempts != 1000 || *h.Totals.Deferred.RatePct != 2 {
		t.Fatalf("history %+v", h)
	}
}

func TestReplay(t *testing.T) {
	st := DefaultAnalyticsSettings()
	st.Window, st.MinAttempts = 50, 20
	at := time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)
	ms := func(sec int) int64 { return at.Add(time.Duration(sec) * time.Second).UnixMilli() }
	attempts := func(n int, f func(i int, r *db.CampaignAttemptsRow)) []db.CampaignAttemptsRow {
		out := make([]db.CampaignAttemptsRow, n)
		for i := range out {
			out[i].Attempted = ms(i)
			if f != nil {
				f(i, &out[i])
			}
		}
		return out
	}

	if r := replay(st, nil, nil); r.Trip != nil || r.Warned {
		t.Fatalf("nothing sent: %+v", r)
	}
	// 20 % put off: a warning, and a stop only when asked for.
	putOff := attempts(100, func(i int, r *db.CampaignAttemptsRow) {
		if i%5 == 0 {
			r.Deferred = ms(i)
		}
	})
	if r := replay(st, putOff, nil); r.Trip != nil || !r.Warned || r.PeakDeferred < 20 {
		t.Fatalf("put off: %+v", r)
	}
	stops := st
	stops.StopOnDeferred = true
	if r := replay(stops, putOff, nil); rule(r.Trip) != RuleDeferredRate || r.After != 20 {
		t.Fatalf("put off with the stop on: %+v", r)
	}
	// Opt-outs that come an hour later count over the whole campaign.
	late := attempts(200, func(i int, r *db.CampaignAttemptsRow) {
		if i < 10 {
			r.OptedOut = ms(3600 + i)
		}
	})
	if r := replay(st, late, nil); rule(r.Trip) != RuleOptOutRate || r.After != 200 || r.Trip.Detail["count"] != int64(5) || r.Trip.Detail["scope"] != "campaign" {
		t.Fatalf("late opt-outs: %+v %v", r, r.Trip)
	}
	// 131048 on the 11th.
	if r := replay(st, attempts(30, func(i int, r *db.CampaignAttemptsRow) {
		if i == 10 {
			r.SpamLimited = ms(i)
		}
	}), nil); rule(r.Trip) != RuleSpamRateLimit || r.After != 11 {
		t.Fatalf("131048: %+v", r)
	}
	// A quality that fell while it was sending.
	state := []timedSignal{{At: at.Add(30*time.Second + time.Millisecond), Signals: Signals{NumberQuality: "YELLOW", NumberQualityBase: "GREEN"}}}
	if r := replay(st, attempts(60, nil), state); rule(r.Trip) != RuleNumberQuality || r.After != 31 {
		t.Fatalf("quality: %+v", r)
	}
	// Marketing turned off before is no signal of the campaign.
	if r := replay(stops, attempts(60, func(i int, r *db.CampaignAttemptsRow) {}), nil); r.Trip != nil || r.PeakDeferred != 0 {
		t.Fatalf("quiet: %+v", r)
	}
}

func TestSuggest(t *testing.T) {
	of := func(p PreviewCampaign) float64 { return p.PeakDeferredPct }
	ps := func(v ...float64) (out []PreviewCampaign) {
		for _, x := range v {
			out = append(out, PreviewCampaign{PeakDeferredPct: x})
		}
		return out
	}
	for _, c := range []struct {
		peaks []float64
		want  float64
	}{{[]float64{1, 2}, 10}, {[]float64{2, 14.5}, 18.5}, {[]float64{60, 3}, 50}} {
		if got := *suggest(ps(c.peaks...), 10, 50, of); got != c.want {
			t.Errorf("%v: %v want %v", c.peaks, got, c.want)
		}
	}
}

func TestQualityBase(t *testing.T) {
	at := time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)
	cs := changes{{At: at, From: "UNKNOWN", To: "GREEN"}, {At: at.Add(time.Hour), From: "GREEN", To: "YELLOW"}}
	if b := cs.base("YELLOW"); b != "GREEN" {
		t.Fatalf("base %s", b)
	}
	if b := (changes)(nil).base("YELLOW"); b != "YELLOW" {
		t.Fatalf("unchanged base %s", b)
	}
	if v := cs.at(at.Add(time.Minute), "YELLOW"); v != "GREEN" {
		t.Fatalf("at %s", v)
	}
	if v := cs.at(at.Add(2*time.Hour), "RED"); v != "RED" {
		t.Fatalf("after the last change %s", v)
	}
}
