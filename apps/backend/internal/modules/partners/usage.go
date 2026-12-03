package partners

import (
	"context"
	"encoding/csv"
	"fmt"
	"maps"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Usage (docs/PARTNERS.md "Usage"): what the sub-customers sent and spent
// in a range of days, per period and per customer. The aggregation is in
// SQL (partner_usage.sql); this file fills the periods (also the empty
// ones), sums them and merges Meta's cost per currency.

const (
	// usageMaxDays bounds a report's range.
	usageMaxDays = 366
	// usageDefaultDays is the range without from: the last 30 days.
	usageDefaultDays = 30
	// usageCSVMax bounds the rows of a CSV export.
	usageCSVMax = 10000
	// expiringWindow is what "expiring soon" means.
	expiringWindow = 30 * 24 * time.Hour
)

// usageRange is a report's days in a time zone.
type usageRange struct {
	from, to     time.Time // the first and last day (midnight in loc)
	fromAt, toAt time.Time // [from, to+1 day) as instants
	unit         string    // day, week, month
	loc          *time.Location
}

func (r usageRange) tz() string { return r.loc.String() }

// newUsageRange validates a report's range: days of loc, to defaulting to
// today and from to 29 days before to, at most usageMaxDays.
func newUsageRange(from, to *openapi_types.Date, groupBy *api.PartnerUsageGroupBy, loc *time.Location, now time.Time) (usageRange, error) {
	r := usageRange{unit: "day", loc: loc}
	if groupBy != nil {
		switch *groupBy {
		case api.PartnerUsageGroupByDay, api.PartnerUsageGroupByWeek, api.PartnerUsageGroupByMonth:
			r.unit = string(*groupBy)
		default:
			return r, apperr.Validation("group_by", "group_by is day, week or month")
		}
	}
	day := func(t time.Time) time.Time { return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, loc) }
	r.to = day(now.In(loc))
	if to != nil {
		r.to = day(to.Time)
	}
	r.from = r.to.AddDate(0, 0, -(usageDefaultDays - 1))
	if from != nil {
		r.from = day(from.Time)
	}
	if r.from.After(r.to) {
		return r, apperr.Validation("from", "from is after to")
	}
	if r.to.Sub(r.from) > usageMaxDays*24*time.Hour {
		return r, apperr.Validation("to", fmt.Sprintf("The range is at most %d days", usageMaxDays))
	}
	r.fromAt, r.toAt = r.from, r.to.AddDate(0, 0, 1)
	return r, nil
}

// periodStart is the first day of t's period (a week starts on Monday,
// like PostgreSQL's date_trunc).
func periodStart(t time.Time, unit string) time.Time {
	t = time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
	switch unit {
	case "week":
		return t.AddDate(0, 0, -((int(t.Weekday()) + 6) % 7))
	case "month":
		return time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, time.UTC)
	}
	return t
}

// periodStarts lists every period of [from, to], oldest first (dates as
// UTC midnights).
func periodStarts(from, to time.Time, unit string) []time.Time {
	var out []time.Time
	end := periodStart(to, unit)
	for p := periodStart(from, unit); !p.After(end); {
		out = append(out, p)
		switch unit {
		case "week":
			p = p.AddDate(0, 0, 7)
		case "month":
			p = p.AddDate(0, 1, 0)
		default:
			p = p.AddDate(0, 0, 1)
		}
	}
	return out
}

// ── Figures ────────────────────────────────────────────────────────────────

// messageCounts are sends by current status.
type messageCounts struct{ Total, Queued, Sent, Delivered, Read, Failed, Unknown int64 }

func (a messageCounts) add(b messageCounts) messageCounts {
	return messageCounts{a.Total + b.Total, a.Queued + b.Queued, a.Sent + b.Sent, a.Delivered + b.Delivered, a.Read + b.Read,
		a.Failed + b.Failed, a.Unknown + b.Unknown}
}

func (a messageCounts) api() api.PartnerUsageMessages {
	return api.PartnerUsageMessages{Total: a.Total, Queued: a.Queued, Sent: a.Sent, Delivered: a.Delivered, Read: a.Read, Failed: a.Failed,
		Unknown: a.Unknown}
}

// creditSums are ledger entries by kind, and Unlimited: the cost of sends
// that were exempt from credits (no ledger entries).
type creditSums struct{ Granted, Consumed, Released, Reserved, Expired, Adjusted, Unlimited int64 }

func (a creditSums) add(b creditSums) creditSums {
	return creditSums{a.Granted + b.Granted, a.Consumed + b.Consumed, a.Released + b.Released, a.Reserved + b.Reserved,
		a.Expired + b.Expired, a.Adjusted + b.Adjusted, a.Unlimited + b.Unlimited}
}

func (a creditSums) api() api.PartnerUsageCredits {
	return api.PartnerUsageCredits{Granted: a.Granted, Consumed: a.Consumed, Released: a.Released, Reserved: a.Reserved, Expired: a.Expired,
		Adjusted: a.Adjusted, Unlimited: a.Unlimited}
}

// micros is an amount in millionths (Meta's cost, numeric(12,6) per
// message; sums may be larger than one message's).
type micros int64

// parseMicros reads a non-negative decimal ("12.345600", "0").
func parseMicros(s string) (micros, error) {
	s = strings.TrimSpace(s)
	whole, frac, _ := strings.Cut(s, ".")
	if whole == "" || len(frac) > 6 || strings.ContainsAny(whole+frac, "+-") {
		return 0, fmt.Errorf("partners: %q is not an amount", s)
	}
	w, err := strconv.ParseInt(whole, 10, 64)
	if err != nil {
		return 0, fmt.Errorf("partners: %q is not an amount: %w", s, err)
	}
	var f int64
	if frac != "" {
		if f, err = strconv.ParseInt(frac+strings.Repeat("0", 6-len(frac)), 10, 64); err != nil {
			return 0, fmt.Errorf("partners: %q is not an amount: %w", s, err)
		}
	}
	return micros(w*1_000_000 + f), nil
}

func (m micros) String() string {
	return fmt.Sprintf("%d.%06d", int64(m)/1_000_000, int64(m)%1_000_000)
}

// metaCost is Meta's estimated cost per currency.
type metaCost struct {
	amounts          map[string]micros
	priced, unpriced int64
}

// costRow is one (currency) row of the cost queries; a nil currency only
// counts unpriced sends.
type costRow struct {
	Currency         *string
	Cost             string
	Priced, Unpriced int64
}

func (c *metaCost) addRow(r costRow) error {
	c.priced += r.Priced
	c.unpriced += r.Unpriced
	if r.Currency == nil || *r.Currency == "" {
		return nil
	}
	v, err := parseMicros(r.Cost)
	if err != nil {
		return err
	}
	if c.amounts == nil {
		c.amounts = map[string]micros{}
	}
	c.amounts[*r.Currency] += v
	return nil
}

func (c *metaCost) merge(o metaCost) {
	c.priced += o.priced
	c.unpriced += o.unpriced
	for cur, v := range o.amounts {
		if c.amounts == nil {
			c.amounts = map[string]micros{}
		}
		c.amounts[cur] += v
	}
}

// api lists the amounts by currency (sorted).
func (c metaCost) api() api.PartnerMetaCost {
	out := api.PartnerMetaCost{Estimated: true, Priced: c.priced, Unpriced: c.unpriced}
	out.Amounts = []struct {
		Amount   string `json:"amount"`
		Currency string `json:"currency"`
	}{}
	for _, cur := range slices.Sorted(maps.Keys(c.amounts)) {
		out.Amounts = append(out.Amounts, struct {
			Amount   string `json:"amount"`
			Currency string `json:"currency"`
		}{Amount: c.amounts[cur].String(), Currency: cur})
	}
	return out
}

// figures are one period's or one customer's numbers.
type figures struct {
	messages messageCounts
	credits  creditSums
	cost     metaCost
}

func (f *figures) add(o figures) {
	f.messages = f.messages.add(o.messages)
	f.credits = f.credits.add(o.credits)
	f.cost.merge(o.cost)
}

// periodSeries fills every period of r with the rows of the three period
// queries (keyed by the period's first day) and returns them with their
// sum.
func periodSeries(r usageRange, msgs map[time.Time]messageCounts, credits map[time.Time]creditSums, costs map[time.Time]metaCost) ([]api.PartnerUsagePeriod, figures) {
	var total figures
	starts := periodStarts(r.from, r.to, r.unit)
	out := make([]api.PartnerUsagePeriod, 0, len(starts))
	for _, p := range starts {
		f := figures{messages: msgs[p], credits: credits[p], cost: costs[p]}
		total.add(f)
		out = append(out, api.PartnerUsagePeriod{Period: openapi_types.Date{Time: p}, Messages: f.messages.api(), Credits: f.credits.api(),
			MetaCost: f.cost.api()})
	}
	return out, total
}

func figuresAPI(f figures) api.PartnerUsageFigures {
	return api.PartnerUsageFigures{Messages: f.messages.api(), Credits: f.credits.api(), MetaCost: f.cost.api()}
}

// expiringSoon is the available credits that expire before now+window.
func expiringSoon(lots []lotState, now time.Time, window time.Duration) int64 {
	var n int64
	for _, l := range lots {
		if spendable(l, now) && l.ExpiresAt.Before(now.Add(window)) {
			n += l.Remaining
		}
	}
	return n
}

// ── Queries ────────────────────────────────────────────────────────────────

// usageFilter is the customer filter of a report.
type usageFilter struct {
	customer *uuid.UUID
	status   *string
	q        *string
}

// dayKey is a period's key: its first day as a UTC midnight.
func dayKey(t time.Time) time.Time {
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
}

// periods reads the series of r for the filter (ctx: the provider's
// tenant).
func (s *Service) periods(ctx context.Context, q *db.Queries, r usageRange, f usageFilter) ([]api.PartnerUsagePeriod, figures, error) {
	msgs := map[time.Time]messageCounts{}
	credits := map[time.Time]creditSums{}
	mrows, err := q.PartnerUsageMessagePeriods(ctx, db.PartnerUsageMessagePeriodsParams{Unit: r.unit, Tz: r.tz(), FromAt: r.fromAt, ToAt: r.toAt,
		CustomerID: f.customer, Status: f.status, Q: f.q})
	if err != nil {
		return nil, figures{}, err
	}
	for _, m := range mrows {
		msgs[dayKey(m.Period.Time)] = messageCounts{m.Total, m.Queued, m.Sent, m.Delivered, m.Read, m.Failed, m.Unknown}
		credits[dayKey(m.Period.Time)] = creditSums{Unlimited: m.UnlimitedCredits}
	}
	crows, err := q.PartnerUsageCreditPeriods(ctx, db.PartnerUsageCreditPeriodsParams{Unit: r.unit, Tz: r.tz(), FromAt: r.fromAt, ToAt: r.toAt,
		CustomerID: f.customer, Status: f.status, Q: f.q})
	if err != nil {
		return nil, figures{}, err
	}
	for _, c := range crows {
		key := dayKey(c.Period.Time)
		credits[key] = credits[key].add(creditSums{c.Granted, c.Consumed, c.Released, c.Reserved, c.Expired, c.Adjusted, 0})
	}
	costs := map[time.Time]metaCost{}
	krows, err := q.PartnerUsageCostPeriods(ctx, db.PartnerUsageCostPeriodsParams{Unit: r.unit, Tz: r.tz(), FromAt: r.fromAt, ToAt: r.toAt,
		CustomerID: f.customer, Status: f.status, Q: f.q})
	if err != nil {
		return nil, figures{}, err
	}
	for _, k := range krows {
		key := dayKey(k.Period.Time)
		c := costs[key]
		if err := c.addRow(costRow{k.Currency, k.Cost, k.Priced, k.Unpriced}); err != nil {
			return nil, figures{}, err
		}
		costs[key] = c
	}
	series, total := periodSeries(r, msgs, credits, costs)
	return series, total, nil
}

// customerRows reads the figures of customers in r (ctx: the provider's
// tenant), in the customers' order.
func (s *Service) customerRows(ctx context.Context, q *db.Queries, r usageRange, customers []db.PartnerCustomer) ([]api.PartnerUsageCustomer, error) {
	out := make([]api.PartnerUsageCustomer, 0, len(customers))
	if len(customers) == 0 {
		return out, nil
	}
	ids := make([]uuid.UUID, len(customers))
	for i, c := range customers {
		ids[i] = c.ID
	}
	figs := map[uuid.UUID]*figures{}
	get := func(id uuid.UUID) *figures {
		if figs[id] == nil {
			figs[id] = &figures{}
		}
		return figs[id]
	}
	mrows, err := q.PartnerUsageMessagesByCustomer(ctx, db.PartnerUsageMessagesByCustomerParams{Ids: ids, FromAt: r.fromAt, ToAt: r.toAt})
	if err != nil {
		return nil, err
	}
	for _, m := range mrows {
		f := get(m.CustomerID)
		f.messages = messageCounts{m.Total, m.Queued, m.Sent, m.Delivered, m.Read, m.Failed, m.Unknown}
		f.credits.Unlimited = m.UnlimitedCredits
	}
	crows, err := q.PartnerUsageCreditsByCustomer(ctx, db.PartnerUsageCreditsByCustomerParams{Ids: ids, FromAt: r.fromAt, ToAt: r.toAt})
	if err != nil {
		return nil, err
	}
	for _, c := range crows {
		f := get(c.CustomerID)
		f.credits = f.credits.add(creditSums{c.Granted, c.Consumed, c.Released, c.Reserved, c.Expired, c.Adjusted, 0})
	}
	krows, err := q.PartnerUsageCostByCustomer(ctx, db.PartnerUsageCostByCustomerParams{Ids: ids, FromAt: r.fromAt, ToAt: r.toAt})
	if err != nil {
		return nil, err
	}
	for _, k := range krows {
		if err := get(k.CustomerID).cost.addRow(costRow{k.Currency, k.Cost, k.Priced, k.Unpriced}); err != nil {
			return nil, err
		}
	}
	last := map[uuid.UUID]time.Time{}
	lrows, err := q.PartnerLastSends(ctx, ids)
	if err != nil {
		return nil, err
	}
	for _, l := range lrows {
		last[l.CustomerID] = l.LastSentAt
	}
	lots := map[uuid.UUID][]lotState{}
	open, err := q.ListOpenPartnerCreditLotsFor(ctx, ids)
	if err != nil {
		return nil, err
	}
	for _, l := range open {
		lots[l.CustomerID] = append(lots[l.CustomerID], lotState{ID: l.ID, ExpiresAt: l.ExpiresAt, Remaining: l.Remaining, Reserved: l.Reserved})
	}
	now := s.now()
	for _, c := range customers {
		f := get(c.ID)
		b := balanceOf(lots[c.ID], now)
		row := api.PartnerUsageCustomer{Customer: refToAPI(c), Name: c.Name, Status: api.PartnerCustomerStatus(c.Status),
			UnlimitedCredits: c.UnlimitedCredits, CreditLowThreshold: c.CreditLowThreshold,
			Balance: api.PartnerUsageBalance{Available: b.Available, Reserved: b.Reserved, NextExpiry: b.NextExpiry,
				NextExpiryAmount: b.NextExpiryAmount, ExpiringSoon: expiringSoon(lots[c.ID], now, expiringWindow)},
			Messages: f.messages.api(), Credits: f.credits.api(), MetaCost: f.cost.api()}
		if t, ok := last[c.ID]; ok {
			row.LastSentAt = &t
		}
		out = append(out, row)
	}
	return out, nil
}

// location is the workspace's time zone (UTC without one).
func (s *Service) location(ctx context.Context) *time.Location {
	if s.o.Timezone != nil {
		if tz := s.o.Timezone(ctx); tz != "" {
			if l, err := time.LoadLocation(tz); err == nil {
				return l
			}
		}
	}
	return time.UTC
}

// filterOf validates a report's customer filter.
func (s *Service) filterOf(ctx context.Context, id *uuid.UUID, ext, status, qs *string) (usageFilter, *db.PartnerCustomer, error) {
	var f usageFilter
	if id != nil || ext != nil {
		c, err := customerByRef(ctx, s.q, id, ext)
		if err != nil {
			return f, nil, err
		}
		f.customer = &c.ID
		return f, &c, nil
	}
	f.status = status
	if qs != nil {
		if v := strings.TrimSpace(*qs); v != "" {
			f.q = &v
		}
	}
	return f, nil, nil
}

// Usage is the report of GET /partner/usage and its next cursor.
func (s *Service) Usage(ctx context.Context, p api.GetPartnerUsageParams) (api.PartnerUsage, string, error) {
	var out api.PartnerUsage
	r, err := newUsageRange(p.From, p.To, p.GroupBy, s.location(ctx), s.now())
	if err != nil {
		return out, "", err
	}
	var status *string
	if p.Status != nil {
		status = ptr(string(*p.Status))
	}
	f, one, err := s.filterOf(ctx, p.CustomerId, p.ExternalId, status, p.Q)
	if err != nil {
		return out, "", err
	}
	out = api.PartnerUsage{From: openapi_types.Date{Time: r.from}, To: openapi_types.Date{Time: r.to}, GroupBy: api.PartnerUsageGroupBy(r.unit),
		Timezone: r.tz(), Periods: []api.PartnerUsagePeriod{}, Customers: []api.PartnerUsageCustomer{}}
	var total figures
	if out.Periods, total, err = s.periods(ctx, s.q, r, f); err != nil {
		return out, "", err
	}
	out.Totals = figuresAPI(total)
	counts, err := s.q.CountPartnerUsageCustomers(ctx, db.CountPartnerUsageCustomersParams{FromAt: r.fromAt, ToAt: r.toAt,
		CustomerID: f.customer, Status: f.status, Q: f.q})
	if err != nil {
		return out, "", err
	}
	out.CustomersTotal, out.CustomersActive = counts.Total, counts.Active
	var page []db.PartnerCustomer
	next := ""
	if one != nil {
		page = []db.PartnerCustomer{*one}
	} else {
		after, lim, err := paging(p.Cursor, p.Limit)
		if err != nil {
			return out, "", err
		}
		page, err = s.q.ListPartnerCustomers(ctx, db.ListPartnerCustomersParams{Status: f.status, Q: f.q, After: after, Lim: lim + 1})
		if err != nil {
			return out, "", err
		}
		if len(page) > int(lim) {
			page = page[:lim]
			next = page[len(page)-1].ID.String()
		}
	}
	if out.Customers, err = s.customerRows(ctx, s.q, r, page); err != nil {
		return out, "", err
	}
	return out, next, nil
}

// usageCSVHeader is the CSV export's header.
var usageCSVHeader = []string{"customer_id", "external_id", "name", "display_name", "status", "from", "to", "messages_total",
	"messages_queued", "messages_sent", "messages_delivered", "messages_read", "messages_failed", "messages_unknown", "credits_granted",
	"credits_consumed", "credits_released", "credits_reserved", "credits_expired", "credits_adjusted", "balance_available",
	"balance_reserved", "balance_expiring_soon", "next_expiry", "last_sent_at", "meta_cost_estimate", "meta_cost_currency",
	"meta_cost_unpriced", "unlimited_credits", "credits_unlimited"}

// WriteUsageCSV writes the report of p as CSV: one row per customer of the
// filter (at most usageCSVMax) and the totals row.
func (s *Service) WriteUsageCSV(ctx context.Context, w http.ResponseWriter, p api.GetPartnerUsageParams) error {
	p.Cursor, p.Limit = nil, nil
	r, err := newUsageRange(p.From, p.To, p.GroupBy, s.location(ctx), s.now())
	if err != nil {
		return err
	}
	var status *string
	if p.Status != nil {
		status = ptr(string(*p.Status))
	}
	f, one, err := s.filterOf(ctx, p.CustomerId, p.ExternalId, status, p.Q)
	if err != nil {
		return err
	}
	_, total, err := s.periods(ctx, s.q, r, f)
	if err != nil {
		return err
	}
	var customers []db.PartnerCustomer
	if one != nil {
		customers = []db.PartnerCustomer{*one}
	} else {
		var after *uuid.UUID
		for len(customers) < usageCSVMax {
			page, err := s.q.ListPartnerCustomers(ctx, db.ListPartnerCustomersParams{Status: f.status, Q: f.q, After: after, Lim: maxLimit})
			if err != nil {
				return err
			}
			customers = append(customers, page...)
			if len(page) < maxLimit {
				break
			}
			after = &page[len(page)-1].ID
		}
		if len(customers) > usageCSVMax {
			customers = customers[:usageCSVMax]
		}
	}
	var rows []api.PartnerUsageCustomer
	for chunk := range slices.Chunk(customers, 500) {
		part, err := s.customerRows(ctx, s.q, r, chunk)
		if err != nil {
			return err
		}
		rows = append(rows, part...)
	}
	from, to := r.from.Format(time.DateOnly), r.to.Format(time.DateOnly)
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="partner-usage-`+from+`-`+to+`.csv"`)
	w.Header().Set("Cache-Control", "no-store")
	cw := csv.NewWriter(w)
	if err := cw.Write(usageCSVHeader); err != nil {
		return err
	}
	for _, c := range rows {
		if err := cw.Write(usageCSVRow(c, from, to)); err != nil {
			return err
		}
	}
	tot := usageCSVRow(api.PartnerUsageCustomer{Messages: total.messages.api(), Credits: total.credits.api(), MetaCost: total.cost.api()}, from, to)
	tot[0], tot[4], tot[len(tot)-2] = "total", "", ""
	for i := 20; i <= 24; i++ { // balances are per customer
		tot[i] = ""
	}
	if err := cw.Write(tot); err != nil {
		return err
	}
	cw.Flush()
	return cw.Error()
}

// usageCSVRow is one customer's CSV row; several cost currencies are
// joined with "|".
func usageCSVRow(c api.PartnerUsageCustomer, from, to string) []string {
	i := func(v int64) string { return strconv.FormatInt(v, 10) }
	ts := func(t *time.Time) string {
		if t == nil {
			return ""
		}
		return t.UTC().Format(time.RFC3339)
	}
	var amounts, currencies []string
	for _, a := range c.MetaCost.Amounts {
		amounts, currencies = append(amounts, a.Amount), append(currencies, a.Currency)
	}
	id := ""
	if c.Customer.Id != uuid.Nil {
		id = c.Customer.Id.String()
	}
	m, k, b := c.Messages, c.Credits, c.Balance
	return []string{id, csvSafe(c.Customer.ExternalId), csvSafe(c.Name), csvSafe(c.Customer.DisplayName), string(c.Status), from, to,
		i(m.Total), i(m.Queued), i(m.Sent), i(m.Delivered), i(m.Read), i(m.Failed), i(m.Unknown),
		i(k.Granted), i(k.Consumed), i(k.Released), i(k.Reserved), i(k.Expired), i(k.Adjusted),
		i(b.Available), i(b.Reserved), i(b.ExpiringSoon), ts(b.NextExpiry), ts(c.LastSentAt),
		strings.Join(amounts, "|"), strings.Join(currencies, "|"), i(c.MetaCost.Unpriced),
		strconv.FormatBool(c.UnlimitedCredits), i(k.Unlimited)}
}

// csvSafe defuses spreadsheet formulas in values the provider chose.
func csvSafe(v string) string {
	if v != "" && strings.ContainsRune("=+-@\t\r", rune(v[0])) {
		return "'" + v
	}
	return v
}

// ── Sends ──────────────────────────────────────────────────────────────────

// apiStatuses are the message states of a Partner API status, and whether
// Meta must (not) have reported the send (nil: either; see apiStatus).
func apiStatuses(s api.PartnerMessageStatus) (states []string, reported *bool, err error) {
	switch s {
	case api.PartnerMessageStatusQueued:
		return []string{"pending", "sending", "held"}, nil, nil
	case api.PartnerMessageStatusAccepted:
		return []string{"accepted", "sent"}, ptr(false), nil
	case api.PartnerMessageStatusSent:
		return []string{"sent"}, ptr(true), nil
	case api.PartnerMessageStatusDelivered, api.PartnerMessageStatusRead, api.PartnerMessageStatusUnknown:
		return []string{string(s)}, nil, nil
	case api.PartnerMessageStatusFailed:
		return []string{"failed", "cancelled", "skipped"}, nil, nil
	}
	return nil, nil, apperr.Validation("status", "Unknown status")
}

// Messages lists sends, newest first, and the next cursor.
func (s *Service) Messages(ctx context.Context, p api.ListPartnerMessagesParams) ([]api.PartnerMessage, string, error) {
	after, lim, err := paging(p.Cursor, p.Limit)
	if err != nil {
		return nil, "", err
	}
	params := db.ListPartnerMessagesParams{After: after, Lim: lim + 1}
	customers := map[uuid.UUID]db.PartnerCustomer{}
	if p.CustomerId != nil || p.ExternalId != nil {
		c, err := customerByRef(ctx, s.q, p.CustomerId, p.ExternalId)
		if err != nil {
			return nil, "", err
		}
		params.CustomerID, customers[c.ID] = &c.ID, c
	}
	if p.Status != nil {
		if params.Statuses, params.Reported, err = apiStatuses(*p.Status); err != nil {
			return nil, "", err
		}
	}
	if p.From != nil || p.To != nil {
		loc := s.location(ctx)
		if p.From != nil {
			t := time.Date(p.From.Year(), p.From.Month(), p.From.Day(), 0, 0, 0, 0, loc)
			params.FromAt = &t
		}
		if p.To != nil {
			t := time.Date(p.To.Year(), p.To.Month(), p.To.Day(), 0, 0, 0, 0, loc).AddDate(0, 0, 1)
			params.ToAt = &t
		}
	}
	rows, err := s.q.ListPartnerMessages(ctx, params)
	if err != nil {
		return nil, "", err
	}
	next := ""
	if len(rows) > int(lim) {
		rows = rows[:lim]
		next = rows[len(rows)-1].PartnerMessage.MessageID.String()
	}
	var missing []uuid.UUID
	for _, r := range rows {
		if _, ok := customers[r.PartnerMessage.CustomerID]; !ok && !slices.Contains(missing, r.PartnerMessage.CustomerID) {
			missing = append(missing, r.PartnerMessage.CustomerID)
		}
	}
	if len(missing) > 0 {
		cs, err := s.q.ListPartnerCustomersByID(ctx, missing)
		if err != nil {
			return nil, "", err
		}
		for _, c := range cs {
			customers[c.ID] = c
		}
	}
	out := make([]api.PartnerMessage, len(rows))
	for i, r := range rows {
		out[i] = messageToAPI(r.Message, r.PartnerMessage, customers[r.PartnerMessage.CustomerID])
	}
	return out, next, nil
}
