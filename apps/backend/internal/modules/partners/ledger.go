package partners

import (
	"context"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The credit ledger (docs/PARTNERS.md "Credit ledger").
//
// Every operation on a customer's credits locks the customer's row first
// and then its lots (FOR UPDATE, soonest expiry first), so concurrent
// operations on one customer run one after the other and can never spend
// the same credit twice. Each change of a lot writes one entry; the
// entries are append-only.

// Entry kinds.
const (
	KindGrant   = "grant"
	KindReserve = "reserve"
	KindConsume = "consume"
	KindRelease = "release"
	KindExpire  = "expire"
	KindAdjust  = "adjust"
)

// Reservation statuses.
const (
	ReservationReserved = "reserved"
	ReservationConsumed = "consumed"
	ReservationReleased = "released"
)

// Limits of one grant or adjustment.
const (
	MaxAmount = 1_000_000_000
	// MaxExpiry is how far ahead a lot may expire.
	MaxExpiry = 10 * 366 * 24 * time.Hour
)

// Reservation is credits held for a send in flight: Consume charges them,
// Release gives them back.
type Reservation struct {
	ID         uuid.UUID
	CustomerID uuid.UUID
	Amount     int64
	Reference  string
	Status     string
	// Lots are the lots the credits are held from, in spending order.
	Lots []ReservedLot
}

// ReservedLot is the part of a reservation held from one lot.
type ReservedLot struct {
	LotID  uuid.UUID
	Amount int64
}

// InTx runs fn in a transaction of ctx's tenant (the sending path reserves
// and charges in its own transactions; tests and simple callers use this).
func (s *Service) InTx(ctx context.Context, fn func(tx pgx.Tx) error) error {
	return s.tx(ctx, func(tx pgx.Tx, _ *db.Queries) error { return fn(tx) })
}

// Reserve holds amount credits of customer for a send (ref: what it is
// for, e.g. the message), from the lots that expire first, in tx (the
// caller's transaction, of the provider's tenant). It returns
// INSUFFICIENT_CREDITS (402) when fewer are available, and refuses a
// suspended customer. A template that costs 0 credits needs no
// reservation.
func (s *Service) Reserve(ctx context.Context, tx pgx.Tx, customerID uuid.UUID, amount int64, ref string) (Reservation, error) {
	if amount < 1 || amount > MaxAmount {
		return Reservation{}, apperr.Validation("amount", "Reserve between 1 and 1,000,000,000 credits")
	}
	if utf8.RuneCountInString(ref) > 200 {
		return Reservation{}, apperr.Validation("reference", "At most 200 characters")
	}
	q := s.q.WithTx(tx)
	c, err := q.LockPartnerCustomer(ctx, customerID)
	if noRows(err) {
		return Reservation{}, errCustomerNotFound
	}
	if err != nil {
		return Reservation{}, err
	}
	if c.Status != CustomerActive {
		return Reservation{}, apperr.Conflict(CodeSuspended, "The customer is suspended")
	}
	lots, err := q.LockPartnerCreditLots(ctx, customerID)
	if err != nil {
		return Reservation{}, err
	}
	takes, available, ok := allocate(states(lots), amount, s.now())
	if !ok {
		return Reservation{}, ErrInsufficient(available)
	}
	r, err := q.InsertPartnerCreditReservation(ctx, db.InsertPartnerCreditReservationParams{CustomerID: customerID, Amount: amount, Reference: ref})
	if err != nil {
		return Reservation{}, err
	}
	byID := lotsByID(lots)
	who := actorOf(ctx)
	out := Reservation{ID: r.ID, CustomerID: customerID, Amount: amount, Reference: ref, Status: r.Status}
	for _, t := range takes {
		l := byID[t.LotID]
		l.Remaining -= t.Amount
		l.Reserved += t.Amount
		if err := setLot(ctx, q, l, false); err != nil {
			return Reservation{}, err
		}
		if _, err := entry(ctx, q, who, l, &r.ID, KindReserve, t.Amount, "", ref); err != nil {
			return Reservation{}, err
		}
		out.Lots = append(out.Lots, ReservedLot(t))
	}
	return out, s.balanceChanged(ctx, tx, q, customerID)
}

// Consume charges a reservation (the send went out), in tx.
func (s *Service) Consume(ctx context.Context, tx pgx.Tx, reservationID uuid.UUID) error {
	return s.settle(ctx, tx, reservationID, ReservationConsumed)
}

// Release gives a reservation's credits back (the send failed), in tx.
// Credits of a lot that expired meanwhile return to it and expire at once.
func (s *Service) Release(ctx context.Context, tx pgx.Tx, reservationID uuid.UUID) error {
	return s.settle(ctx, tx, reservationID, ReservationReleased)
}

func (s *Service) settle(ctx context.Context, tx pgx.Tx, reservationID uuid.UUID, status string) error {
	q := s.q.WithTx(tx)
	r, err := q.GetPartnerCreditReservation(ctx, reservationID)
	if noRows(err) {
		return apperr.NotFound("Reservation not found")
	}
	if err != nil {
		return err
	}
	// The customer first, like every other ledger operation.
	if _, err := q.LockPartnerCustomer(ctx, r.CustomerID); err != nil {
		return err
	}
	r, err = q.SettlePartnerCreditReservation(ctx, db.SettlePartnerCreditReservationParams{ID: reservationID, Status: status})
	if noRows(err) {
		return apperr.Conflict(CodeSettled, "The reservation was already consumed or released")
	}
	if err != nil {
		return err
	}
	held, err := q.ListPartnerReservationEntries(ctx, &reservationID)
	if err != nil {
		return err
	}
	lots, err := q.LockPartnerCreditLots(ctx, r.CustomerID)
	if err != nil {
		return err
	}
	byID := lotsByID(lots)
	now := s.now()
	who := actorOf(ctx)
	for _, h := range held {
		l, ok := byID[h.LotID]
		if !ok || l.Reserved < h.Amount {
			// The lot no longer holds what the reservation took: the
			// ledger is inconsistent, and nothing is written.
			return apperr.Conflict(CodeSettled, "The reservation's credits are no longer held")
		}
		l.Reserved -= h.Amount
		kind := KindConsume
		if status == ReservationReleased {
			kind = KindRelease
			l.Remaining += h.Amount
		}
		lapsed := status == ReservationReleased && !now.Before(l.ExpiresAt)
		if lapsed {
			l.Remaining -= h.Amount
		}
		if err := setLot(ctx, q, l, lapsed); err != nil {
			return err
		}
		if _, err := entry(ctx, q, who, l, &reservationID, kind, h.Amount, "", r.Reference); err != nil {
			return err
		}
		if lapsed {
			if _, err := entry(ctx, q, systemActor, l, nil, KindExpire, h.Amount, "Released after the lot expired", r.Reference); err != nil {
				return err
			}
		}
		byID[h.LotID] = l
	}
	return s.balanceChanged(ctx, tx, q, r.CustomerID)
}

// ── Grants and adjustments (the API) ───────────────────────────────────────

func validReason(reason string) (string, error) {
	reason = strings.TrimSpace(reason)
	if reason == "" || utf8.RuneCountInString(reason) > 500 {
		return "", apperr.Validation("reason", "Give a reason (at most 500 characters)")
	}
	return reason, nil
}

func (s *Service) validExpiry(at *time.Time) (time.Time, error) {
	if at == nil {
		return time.Time{}, errExpiry("Credits need an expiry date (expires_at)")
	}
	now := s.now()
	if !at.After(now) {
		return time.Time{}, errExpiry("The expiry must be in the future")
	}
	if at.After(now.Add(MaxExpiry)) {
		return time.Time{}, errExpiry("The expiry may be at most 10 years ahead")
	}
	return at.UTC(), nil
}

// Grant adds a lot of credits to a customer. A grant with an idempotency
// key the customer already used returns that lot (created false) when it
// asked for the same, and IDEMPOTENCY_KEY_REUSED otherwise.
func (s *Service) Grant(ctx context.Context, customerID uuid.UUID, in api.PartnerCreditGrant, key string) (api.PartnerCreditGrantResult, bool, error) {
	var out api.PartnerCreditGrantResult
	if in.Amount < 1 || in.Amount > MaxAmount {
		return out, false, apperr.Validation("amount", "Grant between 1 and 1,000,000,000 credits")
	}
	reason, err := validReason(in.Reason)
	if err != nil {
		return out, false, err
	}
	key = strings.TrimSpace(key)
	if len(key) < 8 || len(key) > 200 {
		return out, false, apperr.Validation("Idempotency-Key", "Send an Idempotency-Key header of 8–200 characters")
	}
	expires, err := s.validExpiry(in.ExpiresAt)
	if err != nil {
		return out, false, err
	}
	created := false
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if _, err := q.LockPartnerCustomer(ctx, customerID); noRows(err) {
			return errCustomerNotFound
		} else if err != nil {
			return err
		}
		prev, err := q.GetPartnerCreditLotByKey(ctx, db.GetPartnerCreditLotByKeyParams{CustomerID: customerID, IdempotencyKey: &key})
		switch {
		case err == nil:
			if prev.Amount != in.Amount || !prev.ExpiresAt.Equal(expires) || prev.Reason != reason || prev.Source != KindGrant {
				return apperr.Conflict("IDEMPOTENCY_KEY_REUSED", "This Idempotency-Key was used for a different grant")
			}
			out.Lot = lotToAPI(prev)
		case noRows(err):
			who := actorOf(ctx)
			l, err := q.InsertPartnerCreditLot(ctx, db.InsertPartnerCreditLotParams{CustomerID: customerID, Source: KindGrant, Amount: in.Amount,
				ExpiresAt: expires, Reason: reason, IdempotencyKey: &key, ActorType: who.kind, ActorID: who.id})
			if err != nil {
				return err
			}
			if _, err := entry(ctx, q, who, l, nil, KindGrant, in.Amount, reason, ""); err != nil {
				return err
			}
			out.Lot, created = lotToAPI(l), true
			if err := s.balanceChanged(ctx, tx, q, customerID); err != nil {
				return err
			}
		default:
			return err
		}
		out.Balance, err = s.balanceTx(ctx, q, customerID)
		return err
	})
	return out, created, err
}

// Adjust corrects a customer's credits: a positive amount adds a lot (with
// an expiry), a negative one takes available credits away, soonest expiry
// first, never below zero.
func (s *Service) Adjust(ctx context.Context, customerID uuid.UUID, in api.PartnerCreditAdjustment) (api.PartnerCreditAdjustmentResult, error) {
	out := api.PartnerCreditAdjustmentResult{Entries: []api.PartnerCreditEntry{}}
	if in.Amount == 0 || in.Amount > MaxAmount || in.Amount < -MaxAmount {
		return out, apperr.Validation("amount", "Adjust by a whole number of credits other than 0")
	}
	reason, err := validReason(in.Reason)
	if err != nil {
		return out, err
	}
	var expires time.Time
	if in.Amount > 0 {
		if expires, err = s.validExpiry(in.ExpiresAt); err != nil {
			return out, err
		}
	}
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if _, err := q.LockPartnerCustomer(ctx, customerID); noRows(err) {
			return errCustomerNotFound
		} else if err != nil {
			return err
		}
		who := actorOf(ctx)
		if in.Amount > 0 {
			l, err := q.InsertPartnerCreditLot(ctx, db.InsertPartnerCreditLotParams{CustomerID: customerID, Source: KindAdjust, Amount: in.Amount,
				ExpiresAt: expires, Reason: reason, ActorType: who.kind, ActorID: who.id})
			if err != nil {
				return err
			}
			e, err := entry(ctx, q, who, l, nil, KindAdjust, in.Amount, reason, "")
			if err != nil {
				return err
			}
			lot := lotToAPI(l)
			out.Lot, out.Entries = &lot, append(out.Entries, entryToAPI(e))
		} else {
			lots, err := q.LockPartnerCreditLots(ctx, customerID)
			if err != nil {
				return err
			}
			takes, available, ok := allocate(states(lots), -in.Amount, s.now())
			if !ok {
				return ErrInsufficient(available)
			}
			byID := lotsByID(lots)
			for _, t := range takes {
				l := byID[t.LotID]
				l.Remaining -= t.Amount
				if err := setLot(ctx, q, l, false); err != nil {
					return err
				}
				e, err := entry(ctx, q, who, l, nil, KindAdjust, -t.Amount, reason, "")
				if err != nil {
					return err
				}
				out.Entries = append(out.Entries, entryToAPI(e))
			}
		}
		if err := s.balanceChanged(ctx, tx, q, customerID); err != nil {
			return err
		}
		out.Balance, err = s.balanceTx(ctx, q, customerID)
		return err
	})
	return out, err
}

// ── Expiry ─────────────────────────────────────────────────────────────────

// Expire writes off the remainders of customer's lots whose expiry has
// passed (ctx: the provider's tenant) and returns how many credits expired.
// Credits held by an open reservation stay held: they are consumed, or
// expire when they are released.
func (s *Service) Expire(ctx context.Context, customerID uuid.UUID) (int64, error) {
	var total int64
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if _, err := q.LockPartnerCustomer(ctx, customerID); err != nil {
			return err
		}
		lots, err := q.LockPartnerCreditLots(ctx, customerID)
		if err != nil {
			return err
		}
		byID := lotsByID(lots)
		for _, t := range expired(states(lots), s.now()) {
			l := byID[t.LotID]
			l.Remaining -= t.Amount
			if err := setLot(ctx, q, l, true); err != nil {
				return err
			}
			if _, err := entry(ctx, q, systemActor, l, nil, KindExpire, t.Amount, "Expired", ""); err != nil {
				return err
			}
			total += t.Amount
		}
		if total == 0 {
			return nil
		}
		if err := s.emitExpired(ctx, tx, q, customerID, total); err != nil {
			return err
		}
		return s.balanceChanged(ctx, tx, q, customerID)
	})
	return total, err
}

// ── Reads ──────────────────────────────────────────────────────────────────

// Balance returns a customer's balance (ctx: the provider's tenant).
func (s *Service) Balance(ctx context.Context, customerID uuid.UUID) (Balance, error) {
	lots, err := s.q.ListOpenPartnerCreditLots(ctx, customerID)
	if err != nil {
		return Balance{}, err
	}
	return balanceOf(states(lots), s.now()), nil
}

func (s *Service) balanceTx(ctx context.Context, q *db.Queries, customerID uuid.UUID) (api.PartnerCreditBalance, error) {
	lots, err := q.ListOpenPartnerCreditLots(ctx, customerID)
	if err != nil {
		return api.PartnerCreditBalance{}, err
	}
	return balanceToAPI(balanceOf(states(lots), s.now())), nil
}

// Statement is the customer's balance, its open lots and a page of its
// entries (newest first).
func (s *Service) Statement(ctx context.Context, customerID uuid.UUID, cursor *string, limit *int) (api.PartnerCreditStatement, string, error) {
	out := api.PartnerCreditStatement{CustomerId: customerID, Lots: []api.PartnerCreditLot{}, Entries: []api.PartnerCreditEntry{}}
	after, lim, err := paging(cursor, limit)
	if err != nil {
		return out, "", err
	}
	if _, err := s.q.GetPartnerCustomer(ctx, customerID); noRows(err) {
		return out, "", errCustomerNotFound
	} else if err != nil {
		return out, "", err
	}
	lots, err := s.q.ListOpenPartnerCreditLots(ctx, customerID)
	if err != nil {
		return out, "", err
	}
	out.Balance = balanceToAPI(balanceOf(states(lots), s.now()))
	for _, l := range lots {
		out.Lots = append(out.Lots, lotToAPI(l))
	}
	entries, err := s.q.ListPartnerCreditEntries(ctx, db.ListPartnerCreditEntriesParams{CustomerID: customerID, After: after, Lim: lim + 1})
	if err != nil {
		return out, "", err
	}
	next := ""
	if len(entries) > int(lim) {
		entries = entries[:lim]
		next = entries[len(entries)-1].ID.String()
	}
	for _, e := range entries {
		out.Entries = append(out.Entries, entryToAPI(e))
	}
	return out, next, nil
}

// ── Helpers ────────────────────────────────────────────────────────────────

func states(lots []db.PartnerCreditLot) []lotState {
	out := make([]lotState, len(lots))
	for i, l := range lots {
		out[i] = lotState{ID: l.ID, ExpiresAt: l.ExpiresAt, Remaining: l.Remaining, Reserved: l.Reserved}
	}
	return out
}

func lotsByID(lots []db.PartnerCreditLot) map[uuid.UUID]db.PartnerCreditLot {
	m := make(map[uuid.UUID]db.PartnerCreditLot, len(lots))
	for _, l := range lots {
		m[l.ID] = l
	}
	return m
}

func setLot(ctx context.Context, q *db.Queries, l db.PartnerCreditLot, expired bool) error {
	return q.SetPartnerCreditLot(ctx, db.SetPartnerCreditLotParams{ID: l.ID, Remaining: l.Remaining, Reserved: l.Reserved, Expired: expired})
}

func entry(ctx context.Context, q *db.Queries, who actor, l db.PartnerCreditLot, reservation *uuid.UUID, kind string, amount int64,
	reason, ref string) (db.PartnerCreditEntry, error) {
	return q.InsertPartnerCreditEntry(ctx, db.InsertPartnerCreditEntryParams{CustomerID: l.CustomerID, LotID: l.ID, ReservationID: reservation,
		Kind: kind, Amount: amount, Reason: reason, Reference: ref, ActorType: who.kind, ActorID: who.id})
}

func balanceToAPI(b Balance) api.PartnerCreditBalance {
	return api.PartnerCreditBalance{Available: b.Available, Reserved: b.Reserved, NextExpiry: b.NextExpiry, NextExpiryAmount: b.NextExpiryAmount}
}

func lotToAPI(l db.PartnerCreditLot) api.PartnerCreditLot {
	return api.PartnerCreditLot{Id: l.ID, Source: api.PartnerCreditLotSource(l.Source), Amount: l.Amount, Remaining: l.Remaining,
		Reserved: l.Reserved, ExpiresAt: l.ExpiresAt, ExpiredAt: l.ExpiredAt, Reason: l.Reason, IdempotencyKey: l.IdempotencyKey,
		CreatedAt: l.CreatedAt}
}

func entryToAPI(e db.PartnerCreditEntry) api.PartnerCreditEntry {
	return api.PartnerCreditEntry{Id: e.ID, Kind: api.PartnerCreditEntryKind(e.Kind), Amount: e.Amount, LotId: e.LotID,
		ReservationId: e.ReservationID, Reason: e.Reason, Reference: e.Reference, ActorType: api.PartnerCreditEntryActorType(e.ActorType),
		CreatedAt: e.CreatedAt}
}
