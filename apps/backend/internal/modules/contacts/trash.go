package contacts

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The trash (docs/INBOX.md "Contacts in the trash"). Deleting a contact puts
// it, its conversations and its tickets into the trash for TrashRetention,
// from where it can be restored as it was; then PurgeTrash deletes it for
// good. A person who asks for their data to be erased never passes through
// it (Erase).
//
// The database hides what is in the trash from every query (the policy
// "trash" of migration 00265), so no module has to think of it. Only a
// transaction that called ShowTrash sees it: the functions here, and the
// webhooks, which must recognise somebody who writes again.

// TypeTrashPurge is the periodic task that empties the trash (PurgeTrash),
// once per tenant.
const TypeTrashPurge = "contacts:trash_purge"

// TrashRetention is how long a deleted contact can be restored.
const TrashRetention = 30 * 24 * time.Hour

const (
	// trashBatch bounds one transaction of PurgeTrash, trashRun one run; the
	// next run continues.
	trashBatch = 500
	trashRun   = 20_000
	// maxTrashSelection bounds a restore or an erasure by ids.
	maxTrashSelection = 1000
)

var errInTrash = apperr.Conflict("CONTACT_IN_TRASH",
	"This phone number belongs to a deleted contact. Restore that contact from the trash or erase it for good first.")

var errNotInTrash = apperr.NotFound("The contact is no longer in the trash.")

// ShowTrash runs fn in q's transaction with the trash visible.
func ShowTrash(ctx context.Context, q *db.Queries, fn func() error) error {
	if err := q.ShowTrash(ctx, true); err != nil {
		return err
	}
	if err := fn(); err != nil {
		return err
	}
	return q.ShowTrash(ctx, false)
}

// trash moves contacts into the trash and stops what was still to happen to
// them: automation runs, and the clocks of their conversations and tickets.
// Messages that wait are not sent (messaging.Send), campaigns pass them over.
func trash(ctx context.Context, q *db.Queries, ids []uuid.UUID, by *uuid.UUID) (int64, error) {
	var n int64
	return n, ShowTrash(ctx, q, func() error {
		gone, err := q.TrashContacts(ctx, db.TrashContactsParams{Ids: ids, DeletedBy: by})
		if err != nil || len(gone) == 0 {
			return err
		}
		n = int64(len(gone))
		conversations, err := q.TrashConversationsOf(ctx, gone)
		if err != nil {
			return err
		}
		tickets, err := q.TrashTicketsOf(ctx, gone)
		if err != nil {
			return err
		}
		if err := q.StopSLAClocksOf(ctx, append(conversations, tickets...)); err != nil {
			return err
		}
		_, err = q.CancelRunsOfContacts(ctx, gone)
		return err
	})
}

// Restore takes contacts out of the trash with their conversations and
// tickets, in q's transaction with the trash visible, and returns those that
// were in it. Their consent is what it was.
func Restore(ctx context.Context, q *db.Queries, ids []uuid.UUID) ([]uuid.UUID, error) {
	back, err := q.RestoreContacts(ctx, ids)
	if err != nil || len(back) == 0 {
		return nil, err
	}
	return back, untrash(ctx, q, back)
}

// untrash brings back the conversations and tickets of contacts.
func untrash(ctx context.Context, q *db.Queries, ids []uuid.UUID) error {
	if err := q.RestoreConversationsOf(ctx, ids); err != nil {
		return err
	}
	return q.RestoreTicketsOf(ctx, ids)
}

// RestoreByPhone takes the contacts with the phones out of the trash: a
// number that is added, imported or written to again is the same person. The
// caller has asked the plan's quota.
func RestoreByPhone(ctx context.Context, q *db.Queries, phones ...string) (back []uuid.UUID, err error) {
	return back, ShowTrash(ctx, q, func() error {
		ids, err := q.TrashedContactIDsByPhone(ctx, phones)
		if err != nil || len(ids) == 0 {
			return err
		}
		if back, err = Restore(ctx, q, ids); err != nil {
			return err
		}
		return auditRestore(ctx, q, back, "added_again")
	})
}

// auditRestore records who came back and why, one entry per contact.
func auditRestore(ctx context.Context, q *db.Queries, ids []uuid.UUID, reason string) error {
	for _, id := range ids {
		if err := audit.Record(ctx, q, audit.Entry{Action: "contact.restore", EntityType: "contact", EntityID: &id,
			Changes: map[string]any{"reason": reason}}); err != nil {
			return err
		}
	}
	return nil
}

// RestoreWriter takes a contact out of the trash because they wrote (or were
// written to on the phone), in a transaction that shows the trash.
func RestoreWriter(ctx context.Context, q *db.Queries, id uuid.UUID) error {
	back, err := Restore(ctx, q, []uuid.UUID{id})
	if err != nil {
		return err
	}
	return auditRestore(ctx, q, back, "wrote_again")
}

// CheckTrash refuses a phone that a contact in the trash has.
func CheckTrash(ctx context.Context, q *db.Queries, phone string) error {
	hidden, err := phoneInTrash(ctx, q, phone)
	if err == nil && hidden {
		return errInTrash
	}
	return err
}

// phoneInTrash reports whether a contact in the trash has the phone.
func phoneInTrash(ctx context.Context, q *db.Queries, phone string) (found bool, err error) {
	return found, ShowTrash(ctx, q, func() error {
		ids, err := q.TrashedContactIDsByPhone(ctx, []string{phone})
		found = len(ids) > 0
		return err
	})
}

// Trash is a page of the trash, last deleted first, and how many are in it.
func (s *Service) Trash(ctx context.Context, search string, offset, limit int) (rows []db.ListTrashedContactsRow, total int64, err error) {
	p := db.ListTrashedContactsParams{Lim: int32(limit), Off: int32(offset)} //nolint:gosec // bounded by the handler
	if v := strings.TrimSpace(search); v != "" {
		if len([]rune(v)) > 100 {
			return nil, 0, apperr.Validation("q", "Search is limited to 100 characters.")
		}
		like := contains(v)
		p.Q = &like
		if phoneLike(v) {
			number := contains(strings.TrimLeft(digits(v), "0"))
			p.PhoneQ = &number
		}
	}
	err = s.tx(ctx, func(q *db.Queries) error {
		return ShowTrash(ctx, q, func() error {
			if total, err = q.CountTrashedContacts(ctx, db.CountTrashedContactsParams{Q: p.Q, PhoneQ: p.PhoneQ}); err != nil {
				return err
			}
			rows, err = q.ListTrashedContacts(ctx, p)
			return err
		})
	})
	return rows, total, err
}

func checkSelection(ids []uuid.UUID) error {
	if len(ids) == 0 || len(ids) > maxTrashSelection {
		return apperr.Validation("ids", "Choose 1 to 1000 contacts.")
	}
	return nil
}

// RestoreFromTrash restores the chosen contacts, all or none: they need room
// in the plan's contacts like new ones (one deleted in this period still
// counts, so it is free).
func (s *Service) RestoreFromTrash(ctx context.Context, ids []uuid.UUID) (int64, error) {
	if err := checkSelection(ids); err != nil {
		return 0, err
	}
	var n int64
	err := s.txx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		var rows []db.Contact
		if err := ShowTrash(ctx, q, func() (err error) {
			rows, err = q.LockTrashedContacts(ctx, ids)
			return err
		}); err != nil {
			return err
		}
		if len(rows) == 0 {
			return errNotInTrash
		}
		var keys []string
		for _, c := range rows {
			if c.Counted {
				keys = append(keys, entitlements.QuotaKey(c.PhoneE164, c.ID))
			}
		}
		if len(keys) > 0 {
			res, err := entitlements.ReserveContacts(ctx, q, s.plans, keys, time.Now())
			if err != nil {
				return err
			}
			for _, k := range keys {
				if !res.Take(k) {
					return res.Err()
				}
			}
			if err := approaching(ctx, tx, res); err != nil {
				return err
			}
		}
		return ShowTrash(ctx, q, func() error {
			back, err := Restore(ctx, q, ids)
			if err != nil {
				return err
			}
			n = int64(len(back))
			for _, id := range back {
				if err := webhooks.ContactChanged(ctx, tx, webhooks.TypeContactUpdated, id); err != nil {
					return err
				}
			}
			return auditRestore(ctx, q, back, "restored")
		})
	})
	s.limits.ReportRefusal(ctx, err)
	return n, err
}

// Erase deletes contacts for good and at once, wherever they are: a person
// who asks for their data to be erased, or the trash. What is still to be
// imported from a phone goes with them.
func (s *Service) Erase(ctx context.Context, ids []uuid.UUID) (int64, error) {
	if err := checkSelection(ids); err != nil {
		return 0, err
	}
	var n int64
	err := s.txx(ctx, func(tx pgx.Tx, q *db.Queries) (err error) {
		if n, err = s.eraseIn(ctx, tx, q, ids); err != nil {
			return err
		}
		if n == 0 {
			return apperr.NotFound("Contact not found.")
		}
		if len(ids) == 1 {
			return audit.Record(ctx, q, audit.Entry{Action: "contact.erase", EntityType: "contact", EntityID: &ids[0]})
		}
		return audit.Record(ctx, q, audit.Entry{Action: "contact.erase", EntityType: "contact", Changes: map[string]any{"affected": n}})
	})
	return n, err
}

// EraseTrashed is Erase for the trash list: contacts that are not in the
// trash (somebody just restored them) stay.
func (s *Service) EraseTrashed(ctx context.Context, ids []uuid.UUID) (int64, error) {
	if err := checkSelection(ids); err != nil {
		return 0, err
	}
	var n int64
	err := s.txx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		var gone []uuid.UUID
		if err := ShowTrash(ctx, q, func() error {
			rows, err := q.LockTrashedContacts(ctx, ids)
			for _, c := range rows {
				gone = append(gone, c.ID)
			}
			return err
		}); err != nil {
			return err
		}
		if len(gone) == 0 {
			return errNotInTrash
		}
		var err error
		if n, err = s.eraseIn(ctx, tx, q, gone); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "contact.erase", EntityType: "contact", Changes: map[string]any{"affected": n}})
	})
	return n, err
}

// eraseIn deletes contacts, in the trash or not, with their history.
func (s *Service) eraseIn(ctx context.Context, tx pgx.Tx, q *db.Queries, ids []uuid.UUID) (n int64, err error) {
	return n, ShowTrash(ctx, q, func() error {
		if err := webhooks.ContactsDeleted(ctx, tx, ids); err != nil {
			return err
		}
		if err := s.erasePeople(ctx, q, ids); err != nil {
			return err
		}
		n, err = q.DeleteContacts(ctx, ids)
		return err
	})
}

// PurgeTrash deletes the context tenant's contacts for good that went to the
// trash more than retention ago.
func (s *Service) PurgeTrash(ctx context.Context, retention time.Duration) (int64, error) {
	var total int64
	for total < trashRun {
		var n int64
		err := s.txx(ctx, func(tx pgx.Tx, q *db.Queries) error {
			var ids []uuid.UUID
			if err := ShowTrash(ctx, q, func() (err error) {
				ids, err = q.ExpiredTrash(ctx, db.ExpiredTrashParams{Before: time.Now().Add(-retention), Lim: trashBatch})
				return err
			}); err != nil || len(ids) == 0 {
				return err
			}
			var err error
			if n, err = s.eraseIn(ctx, tx, q, ids); err != nil {
				return err
			}
			return audit.Record(ctx, q, audit.Entry{Action: "contact.trash_purge", EntityType: "contact", Changes: map[string]any{"affected": n}})
		})
		if err != nil {
			return total, err
		}
		total += n
		if n < trashBatch {
			break
		}
	}
	return total, nil
}
