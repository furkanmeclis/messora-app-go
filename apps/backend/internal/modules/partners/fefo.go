package partners

import (
	"sort"
	"time"

	"github.com/google/uuid"
)

// The ledger's arithmetic, free of the database (unit tested).
//
// A lot holds amount credits: remaining are available, reserved are held
// by open reservations, the rest was consumed, expired or taken away. A
// lot is spendable while now is before its expiry; credits are spent from
// the lot that expires first (FEFO), ties broken by the lot's id (the
// older lot first: ids are time ordered).

// lotState is what the arithmetic needs of a lot.
type lotState struct {
	ID        uuid.UUID
	ExpiresAt time.Time
	Remaining int64
	Reserved  int64
}

// take is the part of one lot a reservation or an adjustment uses.
type take struct {
	LotID  uuid.UUID
	Amount int64
}

// Balance is a customer's credits at a moment.
type Balance struct {
	// Available can be spent now (remaining credits of unexpired lots).
	Available int64
	// Reserved is held by sends in flight.
	Reserved int64
	// NextExpiry is when the soonest available credits expire, and
	// NextExpiryAmount how many expire then (nil and 0 without any).
	NextExpiry       *time.Time
	NextExpiryAmount int64
}

func spendable(l lotState, now time.Time) bool { return l.Remaining > 0 && now.Before(l.ExpiresAt) }

// fefo returns lots in spending order: soonest expiry first, then by id.
func fefo(lots []lotState) []lotState {
	out := append([]lotState(nil), lots...)
	sort.SliceStable(out, func(i, j int) bool {
		if !out[i].ExpiresAt.Equal(out[j].ExpiresAt) {
			return out[i].ExpiresAt.Before(out[j].ExpiresAt)
		}
		return out[i].ID.String() < out[j].ID.String()
	})
	return out
}

// balanceOf computes the balance of lots at now.
func balanceOf(lots []lotState, now time.Time) Balance {
	var b Balance
	for _, l := range lots {
		b.Reserved += l.Reserved
		if !spendable(l, now) {
			continue
		}
		b.Available += l.Remaining
		switch {
		case b.NextExpiry == nil || l.ExpiresAt.Before(*b.NextExpiry):
			t := l.ExpiresAt
			b.NextExpiry, b.NextExpiryAmount = &t, l.Remaining
		case l.ExpiresAt.Equal(*b.NextExpiry):
			b.NextExpiryAmount += l.Remaining
		}
	}
	return b
}

// allocate takes amount credits from the spendable lots, soonest expiry
// first. Without enough credits it takes nothing and reports false with
// the available total.
func allocate(lots []lotState, amount int64, now time.Time) (takes []take, available int64, ok bool) {
	for _, l := range lots {
		if spendable(l, now) {
			available += l.Remaining
		}
	}
	if amount <= 0 || available < amount {
		return nil, available, false
	}
	left := amount
	for _, l := range fefo(lots) {
		if left == 0 {
			break
		}
		if !spendable(l, now) {
			continue
		}
		n := min(l.Remaining, left)
		takes = append(takes, take{LotID: l.ID, Amount: n})
		left -= n
	}
	return takes, available, true
}

// expired returns the lots whose expiry has passed with credits still
// available, and how many they hold (the expiry job writes them off).
func expired(lots []lotState, now time.Time) []take {
	var out []take
	for _, l := range fefo(lots) {
		if l.Remaining > 0 && !now.Before(l.ExpiresAt) {
			out = append(out, take{LotID: l.ID, Amount: l.Remaining})
		}
	}
	return out
}
