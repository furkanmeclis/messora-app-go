package feedback

import (
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

func at(t *testing.T, s string) time.Time {
	t.Helper()
	v, err := time.Parse(time.RFC3339, s)
	if err != nil {
		t.Fatal(err)
	}
	return v
}

func TestDue(t *testing.T) {
	ist, ny := zone("Europe/Istanbul"), zone("America/New_York")
	old := at(t, "2026-01-01T00:00:00Z")
	ago := func(s string) *time.Time { return ptr(at(t, s)) }
	for name, c := range map[string]struct {
		p       db.FeedbackPreference
		created time.Time
		now     string
		loc     *time.Location
		want    bool
	}{
		"never asked":               {db.FeedbackPreference{Frequency: monthly}, old, "2026-06-10T09:00:00Z", ist, true},
		"never":                     {db.FeedbackPreference{Frequency: never}, old, "2026-06-10T09:00:00Z", ist, false},
		"account six days old":      {db.FeedbackPreference{Frequency: daily}, at(t, "2026-06-04T09:00:01Z"), "2026-06-11T09:00:00Z", ist, false},
		"account seven days old":    {db.FeedbackPreference{Frequency: daily}, at(t, "2026-06-04T09:00:00Z"), "2026-06-11T09:00:00Z", ist, true},
		"daily, the same day":       {db.FeedbackPreference{Frequency: daily, LastInvitedAt: ago("2026-06-10T05:00:00Z")}, old, "2026-06-10T20:59:00Z", ist, false},
		"daily, midnight Istanbul":  {db.FeedbackPreference{Frequency: daily, LastInvitedAt: ago("2026-06-10T05:00:00Z")}, old, "2026-06-10T21:00:00Z", ist, true},
		"daily, still day New York": {db.FeedbackPreference{Frequency: daily, LastInvitedAt: ago("2026-06-10T05:00:00Z")}, old, "2026-06-10T21:00:00Z", ny, false},
		"weekly, sixth day":         {db.FeedbackPreference{Frequency: weekly, LastInvitedAt: ago("2026-06-01T09:00:00Z")}, old, "2026-06-07T20:00:00Z", ist, false},
		"weekly, seventh day":       {db.FeedbackPreference{Frequency: weekly, LastInvitedAt: ago("2026-06-01T09:00:00Z")}, old, "2026-06-08T05:00:00Z", ist, true},
		"monthly, day 29":           {db.FeedbackPreference{Frequency: monthly, LastInvitedAt: ago("2026-06-01T09:00:00Z")}, old, "2026-06-30T09:00:00Z", ist, false},
		"monthly, day 30":           {db.FeedbackPreference{Frequency: monthly, LastInvitedAt: ago("2026-06-01T09:00:00Z")}, old, "2026-07-01T09:00:00Z", ist, true},
		"answered on one's own":     {db.FeedbackPreference{Frequency: weekly, LastAnsweredAt: ago("2026-06-05T09:00:00Z"), LastInvitedAt: ago("2026-06-01T09:00:00Z")}, old, "2026-06-09T09:00:00Z", ist, false},
		"later, under three days": {db.FeedbackPreference{Frequency: monthly, LastInvitedAt: ago("2026-06-01T09:00:00Z"), SnoozedUntil: ago("2026-06-04T09:00:00Z")},
			old, "2026-06-04T08:59:00Z", ist, false},
		"later, three days": {db.FeedbackPreference{Frequency: monthly, LastInvitedAt: ago("2026-06-01T09:00:00Z"), SnoozedUntil: ago("2026-06-04T09:00:00Z")},
			old, "2026-06-04T09:00:00Z", ist, true},
		"later, daily too": {db.FeedbackPreference{Frequency: daily, LastInvitedAt: ago("2026-06-01T09:00:00Z"), SnoozedUntil: ago("2026-06-04T09:00:00Z")},
			old, "2026-06-03T09:00:00Z", ist, false},
	} {
		if got := due(c.p, c.created, at(t, c.now), c.loc); got != c.want {
			t.Errorf("%s: due %v, want %v", name, got, c.want)
		}
	}
}

func pick(keys ...string) []module {
	out := []module{}
	for _, m := range modules {
		if slices.Contains(keys, m.key) {
			out = append(out, m)
		}
	}
	return out
}

func TestPeriodicModules(t *testing.T) {
	open := pick("inbox", "contacts", "campaigns", "webhooks")
	often := usage{known: true, modules: []used{{"inbox", 20}, {"tickets", 9}, {"contacts", 4}}}
	for name, c := range map[string]struct {
		u      usage
		asked  []string
		used   []string
		unused string
	}{
		"one used, one not":              {often, nil, []string{"inbox"}, "campaigns"},
		"asked lately":                   {often, []string{"inbox", "campaigns"}, []string{"contacts"}, ""},
		"too little known: two used":     {usage{modules: often.modules}, nil, []string{"inbox", "contacts"}, ""},
		"nothing counted":                {usage{}, nil, nil, ""},
		"opened once is not used often":  {usage{modules: []used{{"inbox", 1}}}, nil, nil, ""},
		"opened once is not unused":      {usage{known: true, modules: []used{{"inbox", 9}, {"contacts", 1}, {"campaigns", 1}}}, nil, []string{"inbox"}, ""},
		"a module the member can't open": {usage{known: true, modules: []used{{"tickets", 20}, {"inbox", 1}, {"contacts", 1}, {"campaigns", 1}}}, nil, nil, ""},
	} {
		used, unused := periodic(open, c.u, c.asked)
		if !slices.Equal(used, c.used) || unused != c.unused {
			t.Errorf("%s: %v and %q, want %v and %q", name, used, unused, c.used, c.unused)
		}
	}
}

func TestRotation(t *testing.T) {
	if got := rotation(ptr(setPeriodic)); !slices.Equal(got, []string{setGeneral, setListing, setModule, setPeriodic}) {
		t.Fatalf("%v", got)
	}
	if got := rotation(ptr(setListing)); got[0] != setModule || len(got) != 4 {
		t.Fatalf("%v", got)
	}
}

func TestModuleOpen(t *testing.T) {
	agent := &principal.Principal{Permissions: []string{"conversations.read", "departments.read"}}
	plan := entitlements.Plan{Extensions: map[string]entitlements.ExtState{"departments": entitlements.ExtActive}}
	for key, want := range map[string]bool{"inbox": true, "campaigns": false, "departments": true, "ai-assistant": false} {
		if m, _ := moduleOf(key); m.open(agent, plan) != want {
			t.Errorf("%s: open %v, want %v", key, !want, want)
		}
	}
	plan.Extensions["departments"] = entitlements.ExtNotEntitled
	if m, _ := moduleOf("departments"); m.open(agent, plan) {
		t.Error("an extension the plan does not give is open")
	}
}

// Every extension of the registry is a module, or named as part of one.
func TestEveryExtensionIsDecided(t *testing.T) {
	dirs, err := os.ReadDir("../../../../../extensions")
	if err != nil {
		t.Fatal(err)
	}
	seen := 0
	for _, d := range dirs {
		if !d.IsDir() || d.Name() == "schema" || strings.HasPrefix(d.Name(), "automation-") || strings.HasPrefix(d.Name(), "mcp-") {
			continue
		}
		seen++
		_, part := partOf[d.Name()]
		if slices.ContainsFunc(modules, func(m module) bool { return m.extension == d.Name() }) == part {
			t.Errorf("%s: list it in modules or in partOf (one of them)", d.Name())
		}
	}
	if seen < 15 {
		t.Fatalf("only %d extensions found", seen)
	}
}

func TestBuiltinTexts(t *testing.T) {
	for _, key := range setOrder {
		got, err := checkTexts(key, builtin[key])
		if err != nil {
			t.Errorf("%s: %v", key, err)
		}
		if len(got) != len(Locales) {
			t.Errorf("%s: %d languages", key, len(got))
		}
	}
}

func TestCheckTexts(t *testing.T) {
	change := func(l, k, v string) texts {
		out := texts{}
		for lang, m := range builtin[setModule] {
			out[lang] = map[string]string{}
			for key, s := range m {
				out[lang][key] = s
			}
		}
		out[l][k] = v
		return out
	}
	for name, in := range map[string]texts{
		"empty": change("it", "wish", " "), "no module name": change("de", "liked", "Was war gut?"), "a stray name": change("en", "wish", "More {module}?"),
		"unknown question": change("fr", "extra", "?"), "too long": change("tr", "wish", strings.Repeat("a", maxText+1)), "one language": {"tr": builtin[setModule]["tr"]},
	} {
		if _, err := checkTexts(setModule, in); err == nil {
			t.Errorf("%s accepted", name)
		}
	}
	if _, err := checkTexts(setModule, change("tr", "wish", "Ne ekleyelim?")); err != nil {
		t.Error(err)
	}
}

func TestStats(t *testing.T) {
	week := func(s string) pgtype.Date { return pgtype.Date{Time: at(t, s+"T00:00:00Z"), Valid: true} }
	s := stats([]db.PlatformFeedbackStatsRow{
		{Module: ptr("inbox"), Week: week("2026-06-01"), Responses: 2, Scored: 2, Total: 10},
		{Module: ptr("inbox"), Week: week("2026-06-08"), Responses: 1, Scored: 1, Total: 8},
		{Module: ptr("contacts"), Week: week("2026-06-08"), Responses: 1},
		{Week: week("2026-06-08"), Responses: 1, Scored: 1, Total: 2},
	})
	if s.Responses != 5 || s.Scored != 4 || *s.Average != 5 {
		t.Fatalf("all: %+v", s)
	}
	if len(s.Modules) != 3 || *s.Modules[0].Module != "inbox" || *s.Modules[0].Average != 6 || s.Modules[1].Average != nil || s.Modules[2].Module != nil {
		t.Fatalf("modules: %+v", s.Modules)
	}
	if len(s.Weeks) != 2 || s.Weeks[0].Week != "2026-06-01" || *s.Weeks[0].Average != 5 || s.Weeks[1].Responses != 3 || *s.Weeks[1].Average != 5 {
		t.Fatalf("weeks: %+v", s.Weeks)
	}
}
