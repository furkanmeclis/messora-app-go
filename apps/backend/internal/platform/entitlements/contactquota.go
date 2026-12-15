package entitlements

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The contact quota (docs/ENTITLEMENTS.md "Contact tiers and
// quota"). The plan's contact limit counts the unique contacts of the
// current billing period: those that existed when the period opened plus
// every contact created during it, deleted or not. Deleting contacts gives
// no quota back within the period, so "import 20k, send, delete, import
// another 20k" stops at the limit; a new period starts from the contacts
// that exist then. Phone numbers count once per period (a number deleted
// and created again is the same contact).
//
// Storage: contact_quota_periods (one open row per tenant) and
// contact_quota_members (sha256 of each counted phone number). A trigger
// on contacts adds every new contact to the tenant's newest period,
// whatever created it (panel, import, API, automation, inbound message),
// so the count never misses a path; the creating paths that may refuse
// check the quota first (ReserveContacts). Inbound messages are never
// refused: a customer writing in is always stored (and counted).

// QuotaPeriod is a contact quota period [Start, End).
type QuotaPeriod struct{ Start, End time.Time }

var istanbul = func() *time.Location {
	l, err := time.LoadLocation("Europe/Istanbul")
	if err != nil {
		return time.FixedZone("TRT", 3*3600)
	}
	return l
}()

// PeriodAt is the quota period of a subscription at now: its paid billing
// period while now is inside it, otherwise the calendar month (Istanbul)
// containing now (trials, companies without a period, a lapsed period).
func PeriodAt(start, end *time.Time, now time.Time) QuotaPeriod {
	if start != nil && end != nil && !now.Before(*start) && now.Before(*end) {
		return QuotaPeriod{Start: start.UTC(), End: end.UTC()}
	}
	t := now.In(istanbul)
	first := time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, istanbul)
	return QuotaPeriod{Start: first.UTC(), End: first.AddDate(0, 1, 0).UTC()}
}

// CurrentQuotaPeriod reads the context tenant's subscription (q in the
// tenant's context) and returns its quota period at now.
func CurrentQuotaPeriod(ctx context.Context, q db.Querier, now time.Time) (QuotaPeriod, error) {
	sub, err := q.GetSubscription(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return PeriodAt(nil, nil, now), nil
	}
	if err != nil {
		return QuotaPeriod{}, err
	}
	return PeriodAt(sub.PeriodStart, sub.PeriodEnd, now), nil
}

// ContactUsage is the context tenant's contacts counted in the current
// period, without writing anything (the plan page): a period not opened
// yet would start with the contacts that exist now.
func ContactUsage(ctx context.Context, q db.Querier, now time.Time) (int64, QuotaPeriod, error) {
	per, err := CurrentQuotaPeriod(ctx, q, now)
	if err != nil {
		return 0, per, err
	}
	open, err := q.HasContactQuotaPeriod(ctx, per.Start)
	if err != nil {
		return 0, per, err
	}
	if !open {
		n, err := q.CountContactsForPlan(ctx)
		return n, per, err
	}
	n, err := q.CountContactQuota(ctx, per.Start)
	return n, per, err
}

// openPeriod opens per (seeded with the existing contacts) unless it is
// open; the other periods are dropped. The caller holds the tenant's
// contacts lock.
func openPeriod(ctx context.Context, q db.Querier, per QuotaPeriod) error {
	n, err := q.OpenContactQuotaPeriod(ctx, db.OpenContactQuotaPeriodParams{PeriodStart: per.Start, PeriodEnd: per.End})
	if err != nil || n == 0 {
		return err
	}
	if err := q.SeedContactQuota(ctx, per.Start); err != nil {
		return err
	}
	return q.DropOtherContactQuotaPeriods(ctx, per.Start)
}

// ContactReservation is the quota state for contacts about to be created
// in the caller's transaction.
type ContactReservation struct {
	// Limited is false without a contact limit (nothing was counted).
	Limited bool
	Limit   int64
	// Used is what the period counts so far; Take raises it.
	Used int64
	// Period is the quota period counted (set when Limited).
	Period QuotaPeriod
	// known phones count already (existing contacts, or created earlier in
	// the period and deleted since): creating them again is free.
	known map[string]bool
}

// QuotaKey is how the quota knows a contact: by its phone, or by its id
// while it has none (as contact_quota_track counts it).
func QuotaKey(phone *string, id uuid.UUID) string {
	if phone != nil && *phone != "" {
		return *phone
	}
	return "contact:" + id.String()
}

// Take reports whether a contact for phone (a QuotaKey) may be created and
// counts it: a phone the period knows is free; a new one needs a free slot.
func (r *ContactReservation) Take(phone string) bool {
	if !r.Limited || r.known[phone] {
		return true
	}
	if r.Used >= r.Limit {
		return false
	}
	r.Used++
	r.known[phone] = true
	return true
}

// Err is the 409 PLAN_LIMIT_REACHED of the contact limit (current = the
// period's count), as a *Refusal that names the period.
func (r *ContactReservation) Err() error {
	return &Refusal{Err: ErrLimitAt(Contacts, r.Limit, r.Used), Resource: Contacts, Used: r.Used, Limit: r.Limit, Period: r.Period.Start}
}

// Refusal is a request refused at a plan limit, with what the limit's
// notification needs (docs/NOTIFICATIONS.md): the 409 it answers with,
// the resource, the use, the limit and the start of the counted period.
// The refusing transaction usually rolls back, so whoever owns it reports
// the refusal once it ended (errors.As finds it).
type Refusal struct {
	Err         *apperr.Error
	Resource    Resource
	Used, Limit int64
	Period      time.Time
}

func (r *Refusal) Error() string { return r.Err.Error() }

// Unwrap gives the API error (the response stays PLAN_LIMIT_REACHED).
func (r *Refusal) Unwrap() error { return r.Err }

// AsRefusal finds a plan limit refusal in err.
func AsRefusal(err error) (*Refusal, bool) {
	var r *Refusal
	ok := errors.As(err, &r)
	return r, ok
}

// ReserveContacts prepares creating contacts for phones in the caller's
// transaction q (the tenant's context): with a contact limit it takes the
// tenant's contacts lock (concurrent creations count one after the other),
// opens the current period and learns which phones count already.
func ReserveContacts(ctx context.Context, q db.Querier, p Provider, phones []string, now time.Time) (*ContactReservation, error) {
	plan, err := For(ctx, p)
	if err != nil {
		return nil, err
	}
	r := &ContactReservation{Limit: plan.Contacts, known: map[string]bool{}}
	if !plan.Limited(Contacts) {
		return r, nil
	}
	r.Limited = true
	if err := q.LockTenantPlanCounter(ctx, string(Contacts)); err != nil {
		return nil, err
	}
	per, err := CurrentQuotaPeriod(ctx, q, now)
	if err != nil {
		return nil, err
	}
	if err := openPeriod(ctx, q, per); err != nil {
		return nil, err
	}
	r.Period = per
	if r.Used, err = q.CountContactQuota(ctx, per.Start); err != nil {
		return nil, err
	}
	if len(phones) > 0 {
		known, err := q.KnownQuotaPhones(ctx, db.KnownQuotaPhonesParams{Phones: phones, PeriodStart: per.Start})
		if err != nil {
			return nil, err
		}
		for _, k := range known {
			r.known[k] = true
		}
	}
	return r, nil
}

// CampaignRoom is the context tenant's contact use as campaigns meet it:
// Err refuses one that would reach people beyond the limit.
type CampaignRoom struct {
	// Limited is false without a contact limit (nothing was counted).
	Limited     bool
	Used, Limit int64
}

// RoomForCampaign reads the context tenant's CampaignRoom.
func RoomForCampaign(ctx context.Context, q db.Querier, p Provider, now time.Time) (CampaignRoom, error) {
	plan, err := For(ctx, p)
	if err != nil || !plan.Limited(Contacts) {
		return CampaignRoom{}, err
	}
	used, _, err := ContactUsage(ctx, q, now)
	return CampaignRoom{Limited: true, Used: used, Limit: plan.Contacts}, err
}

// Err is the 409 PLAN_LIMIT_REACHED of a campaign when the period counts
// more contacts than the plan allows (after inbound contacts or a lower
// tier), or would with the added new ones, whose number is then a detail
// (field "new_contacts").
func (r CampaignRoom) Err(added int64) error {
	if !r.Limited || (r.Used <= r.Limit && (added <= 0 || r.Used+added <= r.Limit)) {
		return nil
	}
	e := ErrLimitAt(Contacts, r.Limit, r.Used)
	if added > 0 {
		n := strconv.FormatInt(added, 10)
		e.Message += fmt.Sprintf("; %d count already and this campaign would add %s new ones", r.Used, n)
		e.Details = append(e.Details, apperr.Detail{Field: "new_contacts", Code: string(Contacts), Message: n})
	}
	return e
}
