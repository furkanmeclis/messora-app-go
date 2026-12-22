package ops

import (
	"slices"
	"sort"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// testTenant is the tenant of the test users.
var testTenant = uuid.MustParse("0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e9f")

func user(perms ...string) *principal.Principal {
	sort.Strings(perms)
	return &principal.Principal{Kind: principal.KindUser, TenantID: testTenant, ID: uuid.New(), Permissions: perms}
}

func TestResolveFiltersSectionsByPermission(t *testing.T) {
	cases := []struct {
		name      string
		p         *principal.Principal
		requested []string
		want      []string
	}{
		{"agent", user("conversations.read", "conversations.reply", "contacts.read"), nil, []string{SectionConversations}},
		{"read all", user("conversations.read_all"), nil, []string{SectionConversations, SectionActivity, SectionPulse}},
		{"marketing", user("campaigns.read", "automations.read"), nil, []string{SectionCampaigns, SectionAutomations, SectionPulse}},
		{"admin", user("campaigns.read", "conversations.read", "conversations.read_all", "automations.read", "settings.read"), nil, AllSections},
		{"subset", user("campaigns.read", "settings.read"), []string{SectionAlerts, SectionConversations}, []string{SectionAlerts}},
		{"nothing", user("contacts.read"), nil, []string{}},
		{"api key", &principal.Principal{Kind: principal.KindAPIKey, Permissions: []string{"campaigns.read"}}, nil, []string{}},
		{"nobody", nil, nil, []string{}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := Resolve(c.p, c.requested); !slices.Equal(got, c.want) {
				t.Fatalf("Resolve = %v, want %v", got, c.want)
			}
		})
	}
}

// Whoever may read a section may subscribe to the hints (and only they).
func TestOpsChannelMatchesSections(t *testing.T) {
	for _, perm := range []string{"campaigns.read", "conversations.read", "conversations.read_all", "automations.read", "settings.read", "contacts.read", "templates.read"} {
		p := user(perm)
		sections := len(Resolve(p, nil)) > 0
		if got := realtime.Authorize(p, realtime.TenantChannel(testTenant, realtime.OpsChannel)) == nil; got != sections {
			t.Errorf("%s: may subscribe = %v, has a section = %v", perm, got, sections)
		}
	}
}

func TestSinceIDBoundsUUIDv7(t *testing.T) {
	at := time.Date(2026, 11, 26, 10, 0, 0, 0, time.UTC)
	lo := SinceID(at)
	if lo.Version() != 7 {
		t.Fatalf("version %d", lo.Version())
	}
	// A UUIDv7 made at the instant sorts at or above the bound; one made a
	// millisecond earlier sorts below it.
	cmp := func(a, b uuid.UUID) int { return slices.Compare(a[:], b[:]) }
	if cmp(SinceID(at.Add(-time.Millisecond)), lo) >= 0 || cmp(SinceID(at.Add(time.Millisecond)), lo) <= 0 {
		t.Fatal("bound is not ordered by time")
	}
	if ms := int64(lo[0])<<40 | int64(lo[1])<<32 | int64(lo[2])<<24 | int64(lo[3])<<16 | int64(lo[4])<<8 | int64(lo[5]); ms != at.UnixMilli() {
		t.Fatalf("timestamp %d, want %d", ms, at.UnixMilli())
	}
}

func TestStartOfDay(t *testing.T) {
	ist, _ := time.LoadLocation("Europe/Istanbul")
	got := StartOfDay(time.Date(2026, 11, 25, 22, 30, 0, 0, time.UTC), ist) // 01:30 on the 26th in Istanbul
	if want := time.Date(2026, 11, 26, 0, 0, 0, 0, ist); !got.Equal(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}

func TestPermittedPulse(t *testing.T) {
	cases := []struct {
		name                      string
		p                         *principal.Principal
		permitted                 bool
		conv, campaigns, aiOnlyOK bool
	}{
		// An agent sees only own conversations: no figures of the whole
		// workspace, so no pulse at all.
		{"agent", user("conversations.read"), false, false, false, false},
		{"read all", user("conversations.read", "conversations.read_all"), true, true, false, true},
		{"marketing", user("campaigns.read"), true, false, true, false},
		{"both", user("campaigns.read", "conversations.read_all"), true, true, true, true},
		{"api key", &principal.Principal{Kind: principal.KindAPIKey, Permissions: []string{"conversations.read_all"}}, false, false, false, false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := Permitted(c.p, SectionPulse); got != c.permitted {
				t.Fatalf("Permitted = %v, want %v", got, c.permitted)
			}
			if !c.permitted {
				return
			}
			conv, camp, aiOnly := pulseFields(c.p, true)
			if conv != c.conv || camp != c.campaigns || aiOnly != c.aiOnlyOK {
				t.Fatalf("pulseFields = %v %v %v, want %v %v %v", conv, camp, aiOnly, c.conv, c.campaigns, c.aiOnlyOK)
			}
		})
	}
}

// Without AI the figure is the closed conversations instead.
func TestPulseAIOnlyNilWithoutAI(t *testing.T) {
	conv, _, aiOnly := pulseFields(user("conversations.read_all"), false)
	if !conv || aiOnly {
		t.Fatalf("conv %v, aiOnly %v: want conversation figures without ai_only", conv, aiOnly)
	}
}

func TestPulseWindowBounds(t *testing.T) {
	now := time.Date(2026, 12, 13, 10, 0, 0, 0, time.UTC)
	from, mid, to := pulseWindow(now)
	if !to.Equal(now) || !mid.Equal(time.Date(2026, 12, 6, 10, 0, 0, 0, time.UTC)) || !from.Equal(time.Date(2026, 11, 29, 10, 0, 0, 0, time.UTC)) {
		t.Fatalf("window %v %v %v", from, mid, to)
	}
}

func TestReadRateBasisPoints(t *testing.T) {
	cases := []struct {
		sent, read, want int64
	}{{0, 0, 0}, {3, 2, 6667}, {200, 128, 6400}, {1, 1, 10000}}
	for _, c := range cases {
		if got := basisPoints(c.read, c.sent); got != c.want {
			t.Errorf("basisPoints(%d, %d) = %d, want %d", c.read, c.sent, got, c.want)
		}
	}
}

// A pulse with nothing in it is left out, as for a caller who may not read it.
func TestPulseToAPIOmitsEmpty(t *testing.T) {
	if got := pulseToAPI(Pulse{}); got != nil {
		t.Fatalf("empty pulse = %+v, want nil", got)
	}
	got := pulseToAPI(Pulse{Sent: &Metric{2, 0}, ReadRate: &Metric{5000, 0}})
	if got == nil || got.WindowDays != 7 || got.CampaignSent == nil || got.Inbound != nil {
		t.Fatalf("campaign-only pulse = %+v", got)
	}
}
