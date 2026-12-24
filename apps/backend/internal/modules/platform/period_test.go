package platform

import (
	"testing"
	"time"

	"github.com/google/uuid"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func TestPeriod(t *testing.T) {
	// 22:30 UTC is already the next day in Istanbul.
	s := &Service{now: func() time.Time { return time.Date(2026, 3, 9, 22, 30, 0, 0, time.UTC) }}
	p, err := s.period(nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	if p.days != 30 || p.to.Format(time.DateOnly) != "2026-03-10" || p.from.Format(time.DateOnly) != "2026-02-09" || p.before.Format(time.DateOnly) != "2026-01-10" {
		t.Fatalf("default: %+v", p)
	}
	if i := p.index(p.before); i != -30 {
		t.Fatalf("first day before: %d", i)
	}
	if i := p.index(p.to); i != 29 {
		t.Fatalf("last day: %d", i)
	}
	d := func(v string) *openapi_types.Date {
		x, err := time.Parse(time.DateOnly, v)
		if err != nil {
			t.Fatal(err)
		}
		return &openapi_types.Date{Time: x}
	}
	p, err = s.period(d("2026-03-01"), d("2026-03-01"))
	if err != nil || p.days != 1 || p.before.Format(time.DateOnly) != "2026-02-28" {
		t.Fatalf("one day: %+v %v", p, err)
	}
	for _, r := range [][2]*openapi_types.Date{{d("2026-03-02"), d("2026-03-01")}, {d("2020-01-01"), nil}} {
		if _, err := s.period(r[0], r[1]); err == nil {
			t.Fatalf("%v: accepted", r)
		}
	}
}

func TestRevenueCurrenciesStayApart(t *testing.T) {
	a, b := uuid.New(), uuid.New()
	rows := []db.RevenuePartsRow{
		{Currency: "USD", Source: "card", Kind: "subscription", TenantID: a, TenantName: "A", Amount: 1000, Payments: 1},
		{Currency: "USD", Source: "transfer", Kind: "subscription", TenantID: b, TenantName: "B", Amount: 3000, Before: 500, Payments: 2, PaymentsBefore: 1},
		{Currency: "TRY", Source: "transfer", Kind: "ai_credits", TenantID: a, TenantName: "A", Before: 700, PaymentsBefore: 1},
	}
	got := revenueCurrencies(rows, nil)
	if len(got) != 2 || got[0].Collected != "40.00" || got[0].PreviousCollected != "5.00" || got[0].Companies.Value != 2 || got[0].Companies.Previous != 1 {
		t.Fatalf("dollars: %+v", got)
	}
	if got[0].Sources[0].Key != "transfer" || got[0].TopCompanies[0].Tenant.Id != b {
		t.Fatalf("order: %+v", got[0])
	}
	if got[1].Collected != "0.00" || got[1].PreviousCollected != "7.00" || len(got[1].TopCompanies) != 0 {
		t.Fatalf("lira: %+v", got[1])
	}
	if got := revenueCurrencies(nil, nil); len(got) != 1 || got[0].Currency != "USD" || got[0].Collected != "0.00" {
		t.Fatalf("nothing received: %+v", got)
	}
}
