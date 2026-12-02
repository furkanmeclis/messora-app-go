package partners

import (
	"testing"
	"time"

	"github.com/google/uuid"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func date(y int, m time.Month, d int) *openapi_types.Date {
	return &openapi_types.Date{Time: time.Date(y, m, d, 0, 0, 0, 0, time.UTC)}
}

// The range is days of the workspace's zone: today and the 29 days before
// by default; from after to, more than 366 days or an unknown period are
// refused.
func TestNewUsageRange(t *testing.T) {
	ist, _ := time.LoadLocation("Europe/Istanbul")
	// 23:30 UTC is already the next day in Istanbul (UTC+3).
	now := time.Date(2026, 12, 1, 23, 30, 0, 0, time.UTC)
	r, err := newUsageRange(nil, nil, nil, ist, now)
	if err != nil {
		t.Fatal(err)
	}
	if got := r.to.Format(time.DateOnly); got != "2026-12-02" {
		t.Fatalf("to %s", got)
	}
	if got := r.from.Format(time.DateOnly); got != "2026-11-03" {
		t.Fatalf("from %s", got)
	}
	if r.unit != "day" || r.tz() != "Europe/Istanbul" {
		t.Fatalf("unit %s tz %s", r.unit, r.tz())
	}
	// The instants are the zone's midnights: [from 00:00, to+1 00:00).
	if !r.fromAt.Equal(time.Date(2026, 11, 2, 21, 0, 0, 0, time.UTC)) || !r.toAt.Equal(time.Date(2026, 12, 2, 21, 0, 0, 0, time.UTC)) {
		t.Fatalf("instants %s %s", r.fromAt, r.toAt)
	}
	week := api.PartnerUsageGroupByWeek
	if r, err = newUsageRange(date(2026, 1, 1), date(2026, 12, 31), &week, time.UTC, now); err != nil || r.unit != "week" {
		t.Fatalf("a year by week: %v %s", err, r.unit)
	}
	if _, err := newUsageRange(date(2026, 12, 2), date(2026, 12, 1), nil, time.UTC, now); err == nil {
		t.Fatal("from after to accepted")
	}
	if _, err := newUsageRange(date(2025, 1, 1), date(2026, 1, 3), nil, time.UTC, now); err == nil {
		t.Fatal("more than 366 days accepted")
	}
	bad := api.PartnerUsageGroupBy("year")
	if _, err := newUsageRange(nil, nil, &bad, time.UTC, now); err == nil {
		t.Fatal("unknown period accepted")
	}
}

// Weeks start on Monday (PostgreSQL's date_trunc), months on the 1st;
// every period of the range is listed, also partial ones at the ends.
func TestPeriodStarts(t *testing.T) {
	from, to := time.Date(2026, 11, 26, 0, 0, 0, 0, time.UTC), time.Date(2026, 12, 9, 0, 0, 0, 0, time.UTC) // Thu … Wed
	days := periodStarts(from, to, "day")
	if len(days) != 14 || !days[0].Equal(from) || !days[13].Equal(to) {
		t.Fatalf("days %v", days)
	}
	weeks := periodStarts(from, to, "week")
	want := []string{"2026-11-23", "2026-11-30", "2026-12-07"}
	if len(weeks) != len(want) {
		t.Fatalf("weeks %v", weeks)
	}
	for i, w := range weeks {
		if w.Format(time.DateOnly) != want[i] || w.Weekday() != time.Monday {
			t.Fatalf("week %d: %s", i, w)
		}
	}
	months := periodStarts(from, to, "month")
	if len(months) != 2 || months[0].Format(time.DateOnly) != "2026-11-01" || months[1].Format(time.DateOnly) != "2026-12-01" {
		t.Fatalf("months %v", months)
	}
	// A Sunday belongs to the week that began the Monday before.
	if got := periodStart(time.Date(2026, 12, 6, 0, 0, 0, 0, time.UTC), "week").Format(time.DateOnly); got != "2026-11-30" {
		t.Fatalf("sunday's week %s", got)
	}
}

// The series fills empty periods with zeros and the totals are the sum of
// the periods: messages by status, ledger entries and Meta's cost per
// currency.
func TestPeriodSeriesTotals(t *testing.T) {
	r, err := newUsageRange(date(2026, 12, 1), date(2026, 12, 3), nil, time.UTC, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	d1, d3 := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC), time.Date(2026, 12, 3, 0, 0, 0, 0, time.UTC)
	usd, eur := "USD", "EUR"
	var c1, c3 metaCost
	for _, row := range []costRow{{&usd, "0.012300", 3, 0}, {nil, "0", 0, 2}} {
		if err := c1.addRow(row); err != nil {
			t.Fatal(err)
		}
	}
	for _, row := range []costRow{{&usd, "999999.990000", 1, 0}, {&eur, "0.5", 1, 0}} {
		if err := c3.addRow(row); err != nil {
			t.Fatal(err)
		}
	}
	series, total := periodSeries(r,
		map[time.Time]messageCounts{d1: {Total: 5, Delivered: 3, Failed: 2}, d3: {Total: 2, Read: 1, Queued: 1}},
		map[time.Time]creditSums{d1: {Granted: 100, Reserved: 10, Consumed: 6, Released: 4}, d3: {Adjusted: -5, Expired: 7}},
		map[time.Time]metaCost{d1: c1, d3: c3})
	if len(series) != 3 || series[1].Messages.Total != 0 || series[1].MetaCost.Amounts == nil || len(series[1].MetaCost.Amounts) != 0 ||
		!series[1].MetaCost.Estimated {
		t.Fatalf("empty day: %+v", series[1])
	}
	m := total.messages
	if m.Total != 7 || m.Delivered != 3 || m.Failed != 2 || m.Read != 1 || m.Queued != 1 {
		t.Fatalf("messages %+v", m)
	}
	if m.Total != m.Queued+m.Sent+m.Delivered+m.Read+m.Failed+m.Unknown {
		t.Fatal("statuses do not add up to the total")
	}
	c := total.credits
	if c.Granted != 100 || c.Reserved != 10 || c.Consumed != 6 || c.Released != 4 || c.Adjusted != -5 || c.Expired != 7 {
		t.Fatalf("credits %+v", c)
	}
	cost := total.cost.api()
	if !cost.Estimated || cost.Priced != 5 || cost.Unpriced != 2 || len(cost.Amounts) != 2 ||
		cost.Amounts[0].Currency != "EUR" || cost.Amounts[0].Amount != "0.500000" ||
		cost.Amounts[1].Currency != "USD" || cost.Amounts[1].Amount != "1000000.002300" {
		t.Fatalf("cost %+v", cost)
	}
}

func TestParseMicros(t *testing.T) {
	for in, want := range map[string]micros{"0": 0, "1": 1_000_000, "0.0436": 43_600, "12345678.000001": 12_345_678_000_001} {
		if got, err := parseMicros(in); err != nil || got != want {
			t.Errorf("%s: %d %v", in, got, err)
		}
	}
	for _, in := range []string{"", "-1", "1.1234567", "x", ".5"} {
		if _, err := parseMicros(in); err == nil {
			t.Errorf("%q accepted", in)
		}
	}
	if s := micros(1_500_000).String(); s != "1.500000" {
		t.Fatal(s)
	}
}

// Expiring soon: available credits of unexpired lots that expire within
// the window; held and expired credits do not count.
func TestExpiringSoon(t *testing.T) {
	now := time.Date(2026, 12, 2, 12, 0, 0, 0, time.UTC)
	lots := []lotState{
		{ID: uuid.New(), ExpiresAt: now.Add(24 * time.Hour), Remaining: 10, Reserved: 5},
		{ID: uuid.New(), ExpiresAt: now.Add(29 * 24 * time.Hour), Remaining: 20},
		{ID: uuid.New(), ExpiresAt: now.Add(31 * 24 * time.Hour), Remaining: 40},
		{ID: uuid.New(), ExpiresAt: now.Add(-time.Hour), Remaining: 80},
	}
	if got := expiringSoon(lots, now, expiringWindow); got != 30 {
		t.Fatalf("expiring soon %d", got)
	}
}

// The seven-day rule: only a send still reserved seven days after it was
// made is released; a settled or free send never is.
func TestUnsettledStale(t *testing.T) {
	now := time.Date(2026, 12, 9, 12, 0, 0, 0, time.UTC)
	res := uuid.New()
	pm := db.PartnerMessage{Settlement: SettleReserved, ReservationID: &res, CreatedAt: now.Add(-UnsettledAfter)}
	if !unsettledStale(pm, now) {
		t.Fatal("a send reserved for exactly 7 days is due")
	}
	pm.CreatedAt = now.Add(-UnsettledAfter + time.Minute)
	if unsettledStale(pm, now) {
		t.Fatal("a send younger than 7 days is not due")
	}
	pm.CreatedAt = now.Add(-30 * 24 * time.Hour)
	for _, s := range []string{SettleConsumed, SettleReleased} {
		pm.Settlement = s
		if unsettledStale(pm, now) {
			t.Fatalf("a %s send is not due", s)
		}
	}
	if unsettledStale(db.PartnerMessage{Settlement: SettleFree, CreatedAt: pm.CreatedAt}, now) {
		t.Fatal("a free send is not due")
	}
	if UnsettledAfter != 7*24*time.Hour {
		t.Fatal("the rule is seven days")
	}
}

func TestWantsCSV(t *testing.T) {
	csv, js := api.GetPartnerUsageParamsFormatCsv, api.GetPartnerUsageParamsFormatJson
	cases := []struct {
		format *api.GetPartnerUsageParamsFormat
		accept string
		want   bool
	}{{nil, "", false}, {nil, "application/json", false}, {nil, "text/csv", true}, {nil, "Text/CSV;q=1", true},
		{&csv, "", true}, {&js, "text/csv", false}}
	for _, c := range cases {
		if got := wantsCSV(c.format, c.accept); got != c.want {
			t.Errorf("%v %q: %v", c.format, c.accept, got)
		}
	}
}

// A CSV row defuses spreadsheet formulas in the provider's own values and
// joins several currencies.
func TestUsageCSVRow(t *testing.T) {
	c := api.PartnerUsageCustomer{Customer: api.PartnerCustomerRef{Id: custA, ExternalId: "=cmd", DisplayName: "+Ltd"}, Name: "@x",
		Status: api.PartnerCustomerStatusActive}
	c.Messages.Total = 3
	c.MetaCost.Amounts = append(c.MetaCost.Amounts, struct {
		Amount   string `json:"amount"`
		Currency string `json:"currency"`
	}{"1.000000", "EUR"}, struct {
		Amount   string `json:"amount"`
		Currency string `json:"currency"`
	}{"2.000000", "USD"})
	row := usageCSVRow(c, "2026-12-01", "2026-12-31")
	if len(row) != len(usageCSVHeader) {
		t.Fatalf("%d columns, header has %d", len(row), len(usageCSVHeader))
	}
	if row[1] != "'=cmd" || row[2] != "'@x" || row[3] != "'+Ltd" || row[7] != "3" || row[25] != "1.000000|2.000000" || row[26] != "EUR|USD" {
		t.Fatalf("row %v", row)
	}
}

// Partner API statuses filter the message states they stand for.
func TestAPIStatuses(t *testing.T) {
	if s, _, err := apiStatuses(api.PartnerMessageStatusFailed); err != nil || len(s) != 3 {
		t.Fatalf("failed: %v %v", s, err)
	}
	if s, _, err := apiStatuses(api.PartnerMessageStatusQueued); err != nil || s[0] != "pending" {
		t.Fatalf("queued: %v %v", s, err)
	}
	// "sent" is Meta's report; a send Meta only took is "accepted".
	if s, reported, err := apiStatuses(api.PartnerMessageStatusAccepted); err != nil || len(s) != 2 || reported == nil || *reported {
		t.Fatalf("accepted: %v %v %v", s, reported, err)
	}
	if s, reported, err := apiStatuses(api.PartnerMessageStatusSent); err != nil || len(s) != 1 || reported == nil || !*reported {
		t.Fatalf("sent: %v %v %v", s, reported, err)
	}
	if _, _, err := apiStatuses("nope"); err == nil {
		t.Fatal("unknown status accepted")
	}
}
