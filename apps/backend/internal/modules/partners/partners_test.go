package partners

import (
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

var t0 = time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC)

func lot(n int, expiresIn time.Duration, remaining, reserved int64) lotState {
	id := uuid.MustParse("019a8c2e-4f1b-7a00-9c3d-5e7a100000" + string(rune('0'+n/10)) + string(rune('0'+n%10)))
	return lotState{ID: id, ExpiresAt: t0.Add(expiresIn), Remaining: remaining, Reserved: reserved}
}

// Credits are taken from the lot that expires first; a reservation larger
// than one lot spans the next ones in expiry order, expired lots are never
// spent and nothing is taken without enough credits.
func TestAllocateFEFO(t *testing.T) {
	late := lot(1, 30*24*time.Hour, 100, 0)
	soon := lot(2, 24*time.Hour, 40, 5)
	gone := lot(3, -time.Minute, 500, 0)
	mid := lot(4, 7*24*time.Hour, 60, 0)
	lots := []lotState{late, soon, gone, mid}

	takes, avail, ok := allocate(lots, 30, t0)
	if !ok || avail != 200 || len(takes) != 1 || takes[0] != (take{soon.ID, 30}) {
		t.Fatalf("30: %v %d %v", takes, avail, ok)
	}
	takes, _, ok = allocate(lots, 120, t0)
	want := []take{{soon.ID, 40}, {mid.ID, 60}, {late.ID, 20}}
	if !ok || len(takes) != len(want) {
		t.Fatalf("120: %v", takes)
	}
	for i := range want {
		if takes[i] != want[i] {
			t.Fatalf("120: take %d = %v, want %v", i, takes[i], want[i])
		}
	}
	if takes, avail, ok = allocate(lots, 201, t0); ok || takes != nil || avail != 200 {
		t.Fatalf("201: %v %d %v", takes, avail, ok)
	}
	if _, _, ok = allocate(lots, 0, t0); ok {
		t.Fatal("0 allocated")
	}
	// Exactly at its expiry a lot is no longer spendable.
	edge := lot(5, 0, 10, 0)
	if _, avail, ok = allocate([]lotState{edge}, 1, t0); ok || avail != 0 {
		t.Fatalf("at expiry: %d %v", avail, ok)
	}
	// Equal expiries: the older lot (smaller id) first.
	a, b := lot(6, time.Hour, 5, 0), lot(7, time.Hour, 5, 0)
	takes, _, _ = allocate([]lotState{b, a}, 7, t0)
	if takes[0] != (take{a.ID, 5}) || takes[1] != (take{b.ID, 2}) {
		t.Fatalf("tie: %v", takes)
	}
}

// The balance: available counts unexpired remainders only, reserved every
// held credit (also of an expired lot), and the next expiry sums the lots
// that expire at the same moment.
func TestBalance(t *testing.T) {
	lots := []lotState{
		lot(1, 48*time.Hour, 10, 0),
		lot(2, 24*time.Hour, 7, 3),
		lot(3, 24*time.Hour, 5, 0),
		lot(4, -time.Hour, 50, 2),
		lot(5, time.Hour, 0, 4),
	}
	b := balanceOf(lots, t0)
	if b.Available != 22 || b.Reserved != 9 || b.NextExpiry == nil || !b.NextExpiry.Equal(t0.Add(24*time.Hour)) || b.NextExpiryAmount != 12 {
		t.Fatalf("%+v", b)
	}
	if e := balanceOf(nil, t0); e.Available != 0 || e.Reserved != 0 || e.NextExpiry != nil || e.NextExpiryAmount != 0 {
		t.Fatalf("empty: %+v", e)
	}
}

// The expiry job writes off exactly the remainders of lots past their
// expiry; held credits stay held.
func TestExpired(t *testing.T) {
	lots := []lotState{lot(1, -time.Hour, 10, 3), lot(2, time.Hour, 5, 0), lot(3, 0, 7, 0), lot(4, -time.Minute, 0, 2)}
	got := expired(lots, t0)
	if len(got) != 2 || got[0] != (take{lots[0].ID, 10}) || got[1] != (take{lots[2].ID, 7}) {
		t.Fatalf("%v", got)
	}
}

// A template's language cost wins over its cost for every language; a
// template without either costs 1.
func TestCostOf(t *testing.T) {
	rows := []db.PartnerTemplateCost{
		{TemplateName: "invoice_ready", Language: "", Credits: 2},
		{TemplateName: "invoice_ready", Language: "en", Credits: 3},
		{TemplateName: "free_note", Language: "", Credits: 0},
	}
	for _, c := range []struct {
		name, lang string
		want       int64
		src        string
	}{
		{"invoice_ready", "tr", 2, SourceTemplate},
		{"invoice_ready", "en", 3, SourceLanguage},
		{"free_note", "tr", 0, SourceTemplate},
		{"other", "tr", DefaultCost, SourceDefault},
	} {
		if got, src := costOf(rows, c.name, c.lang); got != c.want || src != c.src {
			t.Errorf("%s/%s: %d %s, want %d %s", c.name, c.lang, got, src, c.want, c.src)
		}
	}
}

func TestPaging(t *testing.T) {
	if _, lim, err := paging(nil, nil); err != nil || lim != defaultLimit {
		t.Fatal(lim, err)
	}
	big := 5000
	if _, lim, _ := paging(nil, &big); lim != maxLimit {
		t.Fatal(lim)
	}
	bad := "nope"
	if _, _, err := paging(&bad, nil); err == nil {
		t.Fatal("bad cursor accepted")
	}
}

func TestReference(t *testing.T) {
	seen := map[string]bool{}
	for range 200 {
		r := newReference()
		if len(r) != 11 || r[:3] != "PA-" || seen[r] {
			t.Fatalf("reference %q", r)
		}
		seen[r] = true
	}
}
