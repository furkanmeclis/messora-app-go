package privacy

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The erasure of an account whose grace period ended, on the system pool.
//
// The users row is deleted: every table that references it either deletes
// its rows (memberships and with them the person's notifications, devices,
// push subscriptions and preferences; sessions, mobile refresh tokens,
// passkeys, linked sign-in accounts, recovery codes, connected-app grants
// and tokens, assistant threads) or sets the reference to NULL (what the
// person created in a workspace stays the workspace's, without its author).
// Before that the statements below clear what names the person outside a
// foreign key, and the person's sign-in authorizations at Apple are revoked
// after it. Workspaces deleted with the account are erased by their own
// company deletion requests (the privacy job), at the same time.
//
// The person has no stored files of their own: what they uploaded belongs
// to a workspace (its files go with the workspace's deletion). Security
// audit entries keep the former account ID only (a pseudonym once the
// account is gone; the log cannot be changed). There is no e-mail
// suppression list to clear: Messora sends no mail to an erased address.

// AccountStaleAfter is how long an erasure may run before it counts as
// lost.
const AccountStaleAfter = 30 * time.Minute

// accountStatements clear what names the person outside a foreign key: $1
// is the account, or its e-mail address where byEmail.
var accountStatements = []struct {
	q       string
	byEmail bool
}{
	// The workspace API keys the person created stop working: an erased
	// member's keys must not outlive them.
	{q: `UPDATE api_keys SET revoked_at = now() WHERE created_by = $1 AND revoked_at IS NULL`},
	// Invitations still open for the address.
	{q: `DELETE FROM user_invitations WHERE email = $1 AND accepted_at IS NULL`, byEmail: true},
	// The notification delivery receipts (kept 7 days, no foreign key).
	{q: `DELETE FROM notification_receipts WHERE user_id = $1`},
	// The tickets the person opened keep their text; the copy of the
	// requester's address and name goes.
	{q: `UPDATE support_tickets SET requester_email = NULL, requester_name = NULL WHERE created_by = $1`},
	// The platform's audit log keeps the actor's ID only.
	{q: `UPDATE platform_audit_logs SET actor_email = NULL WHERE actor_id = $1`},
	{q: `DELETE FROM users WHERE id = $1`},
}

// AccountTickResult is what one run of the account erasures did.
type AccountTickResult struct {
	Erased, Retried, Failed int
}

// AccountTick erases the accounts whose grace period ended (the platform
// tick, in the worker); lost erasures are started again or fail.
func (s *Service) AccountTick(ctx context.Context) (AccountTickResult, error) {
	var res AccountTickResult
	if s.sys == nil {
		return res, nil
	}
	c := pctx(ctx)
	now := s.now()
	stale, err := s.q.StaleAccountDeletions(c, ptr(now.Add(-AccountStaleAfter)))
	if err != nil {
		return res, err
	}
	due, err := s.q.DueAccountDeletions(c, now)
	if err != nil {
		return res, err
	}
	for _, d := range append(stale, due...) {
		err := s.RunAccountDeletion(ctx, d.ID)
		switch {
		case err == nil:
			res.Erased++
		case errors.Is(err, errAccountRetry):
			res.Retried++
		case errors.Is(err, errAccountFailed):
			res.Failed++
		case errors.Is(err, errNotDue):
		default:
			return res, err
		}
	}
	return res, nil
}

var (
	errAccountRetry  = errors.New("account erasure failed; it is tried again")
	errAccountFailed = errors.New("account erasure failed for good")
	errNotDue        = errors.New("account deletion is not due")
)

// RunAccountDeletion erases one due (or lost) account deletion.
func (s *Service) RunAccountDeletion(ctx context.Context, id uuid.UUID) error {
	c := pctx(ctx)
	d, err := s.q.ClaimAccountDeletion(c, db.ClaimAccountDeletionParams{ID: id, StaleBefore: ptr(s.now().Add(-AccountStaleAfter))})
	if noRows(err) {
		return errNotDue
	}
	if err != nil {
		return err
	}
	if d.ScheduledFor.After(s.now()) {
		// Claimed early (cannot happen through the tick): put it back.
		_, _ = s.q.FailAccountDeletion(c, db.FailAccountDeletionParams{ID: d.ID, Status: AccountScheduled, Error: ""})
		return errNotDue
	}
	if err := s.eraseAccount(ctx, d); err != nil {
		if ctx.Err() != nil {
			return err
		}
		status, out := AccountScheduled, errAccountRetry
		if d.Attempts >= MaxAttempts {
			status, out = AccountFailed, errAccountFailed
		}
		s.o.Logger.ErrorContext(ctx, "account erasure", "deletion_id", d.ID, "attempt", d.Attempts, "err", err)
		if _, ferr := s.q.FailAccountDeletion(context.WithoutCancel(c), db.FailAccountDeletionParams{ID: d.ID, Status: status,
			Error: clip(err.Error(), 1000)}); ferr != nil {
			return ferr
		}
		return out
	}
	return nil
}

// eraseAccount deletes d's account and completes d.
func (s *Service) eraseAccount(ctx context.Context, d db.AccountDeletion) error {
	sctx := tenant.System(ctx)
	email := ""
	if d.Email != nil {
		email = *d.Email
	}
	var revoke func(ctx context.Context)
	if s.o.Revocations != nil {
		var err error
		if revoke, err = s.o.Revocations(ctx, []uuid.UUID{d.UserID}); err != nil {
			return fmt.Errorf("sign-in authorizations: %w", err)
		}
	}
	tx, err := s.sys.Begin(sctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(sctx) }()
	var admin bool
	err = tx.QueryRow(sctx, `SELECT is_platform_admin FROM users WHERE id = $1 FOR UPDATE`, d.UserID).Scan(&admin)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		// Already gone (an earlier attempt committed): only the record is
		// left to complete.
	case err != nil:
		return err
	case admin:
		return errors.New("the account became a platform admin; remove the admin access first")
	default:
		for _, st := range accountStatements {
			var arg any = d.UserID
			if st.byEmail {
				arg = email
			}
			if _, err := tx.Exec(sctx, st.q, arg); err != nil {
				return fmt.Errorf("erase account: %w", err)
			}
		}
	}
	changes, _ := json.Marshal(map[string]any{"deletion_id": d.ID, "requested_at": d.RequestedAt, "attempt": d.Attempts})
	if _, err := tx.Exec(sctx, `INSERT INTO platform_audit_logs (action, entity_type, entity_id, changes)
		VALUES ('account_deletion.completed', 'user', $1, $2)`, d.UserID, changes); err != nil {
		return err
	}
	q := db.New(tx)
	if _, err := q.CompleteAccountDeletion(sctx, d.ID); err != nil {
		return err
	}
	if err := tx.Commit(sctx); err != nil {
		return err
	}
	if revoke != nil {
		revoke(ctx)
	}
	// The last e-mail to the address (captured before the record forgot it).
	s.mailAccount(ctx, d, templates.AccountDeletionCompleted, "")
	return nil
}
