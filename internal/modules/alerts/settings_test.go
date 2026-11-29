package alerts

import (
	"testing"
	"time"
)

func TestQuietHours(t *testing.T) {
	ist := time.FixedZone("TRT", 3*3600)
	at := func(h, m int) time.Time { return time.Date(2026, 11, 28, h, m, 0, 0, ist) }
	night := QuietHours{Enabled: true, Start: "23:00", End: "08:00", Timezone: "Europe/Istanbul"}
	for _, c := range []struct {
		t    time.Time
		want bool
	}{{at(23, 0), true}, {at(2, 30), true}, {at(7, 59), true}, {at(8, 0), false}, {at(12, 0), false}, {at(22, 59), false}} {
		if got := night.InQuietHours(c.t); got != c.want {
			t.Errorf("%s: %v", c.t.Format("15:04"), got)
		}
	}
	day := QuietHours{Enabled: true, Start: "12:00", End: "13:00", Timezone: "Europe/Istanbul"}
	if !day.InQuietHours(at(12, 30)) || day.InQuietHours(at(13, 0)) {
		t.Fatal("same-day window")
	}
	night.Enabled = false
	if night.InQuietHours(at(2, 0)) {
		t.Fatal("disabled")
	}
}

func TestSettingsDefaultsAndValidate(t *testing.T) {
	s := DefaultSettings()
	if err := s.Validate(); err != nil {
		t.Fatal(err)
	}
	if r := s.Rule(ComponentDown); !r.Enabled || r.Severity != Critical {
		t.Fatalf("component_down: %+v", r)
	}
	if r := s.Rule(Test); !r.Enabled {
		t.Fatal("test alerts are always on")
	}
	if r := s.Rule("future_event"); !r.Enabled || r.Severity != Warning {
		t.Fatalf("an event without a rule: %+v", r)
	}
	if m := (Monitor{}).WithDefaults(); m.FailureThreshold != 2 || m.CertWarnDays != 14 || m.BackupStaleHours != 26 {
		t.Fatalf("monitor defaults: %+v", m)
	}
	bad := []func(*Settings){
		func(s *Settings) { s.Recipients = []string{"nope"} },
		func(s *Settings) { s.Recipients = []string{"a@b.co", "A@b.co"} },
		func(s *Settings) { s.CooldownMinutes = 0 },
		func(s *Settings) { s.QuietHours.Start = "25:00" },
		func(s *Settings) { s.QuietHours.Timezone = "Mars/Base" },
		func(s *Settings) { s.Rules["nope"] = Rule{Enabled: true, Severity: Info} },
		func(s *Settings) { s.Rules[ErrorNew] = Rule{Enabled: true, Severity: "loud"} },
		func(s *Settings) { s.Monitor.AppURL = "ftp://x" },
		func(s *Settings) { s.Monitor.CertHosts = []string{"https://app.example.com"} },
	}
	for i, mutate := range bad {
		s := DefaultSettings()
		mutate(&s)
		if s.Validate() == nil {
			t.Errorf("case %d accepted", i)
		}
	}
	// Stored settings without newer rules get them, switched on.
	old := Settings{Recipients: []string{"a@b.co"}, Rules: map[Kind]Rule{ComponentDown: {Enabled: false, Severity: Warning}}}.withDefaults()
	if old.Rule(ComponentDown).Enabled || !old.Rule(ErrorNew).Enabled || old.CooldownMinutes != DefaultCooldownMinutes {
		t.Fatalf("with defaults: %+v", old)
	}
}

func TestEventLabelsAndAPIRoundTrip(t *testing.T) {
	for _, k := range append(Kinds, Test) {
		if EventLabel(k, true) == string(k) || EventLabel(k, false) == string(k) {
			t.Errorf("%s has no label", k)
		}
	}
	s := DefaultSettings()
	s.Recipients = []string{"ops@example.com"}
	s.Monitor.CertHosts = []string{"app.example.com"}
	s.Rules[DiskLow] = Rule{Enabled: false, Severity: Info}
	back := FromAPI(ToAPI(s)).withDefaults()
	if back.Recipients[0] != "ops@example.com" || back.Rule(DiskLow).Enabled || back.Monitor.CertHosts[0] != "app.example.com" ||
		back.Monitor.QueueBacklog != DefaultQueueBacklog {
		t.Fatalf("round trip: %+v", back)
	}
}
