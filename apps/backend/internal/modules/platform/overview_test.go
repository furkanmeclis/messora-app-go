package platform

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func kinds(items []api.PlatformAttention) []api.PlatformAttentionKind {
	out := make([]api.PlatformAttentionKind, len(items))
	for i, it := range items {
		out[i] = it.Kind
	}
	return out
}

func TestAttentionMyTicketsFirstWithinLevel(t *testing.T) {
	epoch := time.Unix(0, 0).UTC()
	base := db.OverviewAttentionRow{LastErrorAt: epoch, NextTrialEnd: epoch, DataRequestDue: epoch, LastMobileErrorAt: epoch}

	// One of the admin's tickets is past its deadline: critical, before
	// every other critical row.
	a := base
	a.MyTickets, a.MyTicketsOverdue, a.FailedCards, a.OverdueTickets = 2, 1, 1, 1
	got := attention(a)
	if len(got) < 2 || got[0].Kind != api.PlatformAttentionKindMyTickets || got[0].Level != api.PlatformAttentionLevelCritical ||
		got[0].Count != 2 || got[1].Kind != api.PlatformAttentionKindFailedCards {
		t.Fatalf("overdue own tickets: %v", kinds(got))
	}

	// None past the deadline: warning, before every other warning row and
	// after the critical ones.
	a = base
	a.MyTickets, a.FailedCards, a.ReadOnly = 1, 1, 1
	got = attention(a)
	if want := []api.PlatformAttentionKind{api.PlatformAttentionKindFailedCards, api.PlatformAttentionKindMyTickets, api.PlatformAttentionKindReadOnly}; !equalKinds(kinds(got), want) ||
		got[1].Level != api.PlatformAttentionLevelWarning {
		t.Fatalf("own tickets in time: %v", kinds(got))
	}

	// No tickets of the admin: no row.
	a = base
	a.OpenTickets = 3
	for _, it := range attention(a) {
		if it.Kind == api.PlatformAttentionKindMyTickets {
			t.Fatalf("my_tickets without tickets: %v", kinds(attention(a)))
		}
	}
}

func TestAttentionMobileErrors(t *testing.T) {
	epoch := time.Unix(0, 0).UTC()
	seen := time.Date(2026, 12, 20, 9, 30, 0, 0, time.UTC)
	a := db.OverviewAttentionRow{LastErrorAt: epoch, NextTrialEnd: epoch, DataRequestDue: epoch, OpenMobileErrors: 3, LastMobileErrorAt: seen}
	got := attention(a)
	if len(got) != 1 || got[0].Kind != api.PlatformAttentionKindMobileErrors || got[0].Level != api.PlatformAttentionLevelWarning ||
		got[0].Count != 3 || got[0].At == nil || !got[0].At.Equal(seen) {
		t.Fatalf("mobile errors: %+v", got)
	}
	a.OpenMobileErrors, a.LastMobileErrorAt = 0, epoch
	if got := attention(a); len(got) != 0 {
		t.Fatalf("no open mobile errors: %v", kinds(got))
	}
}

func equalKinds(a, b []api.PlatformAttentionKind) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}
