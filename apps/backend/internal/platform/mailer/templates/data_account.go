package templates

import "time"

// Self-service account deletion (internal/modules/privacy, account*.go):
// what happened to the person's deletion, e-mailed to the account's
// address. The completed notice is the last e-mail the address gets.

// Stages of AccountDeletionUpdateData.
const (
	AccountDeletionScheduled = "scheduled" // runs at ScheduledFor; signing in cancels it
	AccountDeletionCancelled = "cancelled" // the person signed in again
	AccountDeletionCompleted = "completed" // the account was erased
)

// AccountDeletionUpdateData is the payload of an account deletion update.
type AccountDeletionUpdateData struct {
	Common
	// Stage is one of the AccountDeletion* stages.
	Stage       string
	RequestedAt time.Time
	// ScheduledFor is the end of the grace period (scheduled).
	ScheduledFor time.Time
	// DeletedWorkspaces names the workspaces deleted with the account
	// (optional, comma separated).
	DeletedWorkspaces string
	// SignInURL is where signing in cancels the deletion (scheduled) or
	// the profile page (cancelled); empty once the account is gone.
	SignInURL string
}

func (AccountDeletionUpdateData) kind() Kind { return AccountDeletionUpdate }

func (d AccountDeletionUpdateData) validate(v *validator) {
	v.time("RequestedAt", d.RequestedAt)
	switch d.Stage {
	case AccountDeletionScheduled:
		v.time("ScheduledFor", d.ScheduledFor)
		v.url("SignInURL", d.SignInURL, true)
	case AccountDeletionCancelled:
		v.url("SignInURL", d.SignInURL, false)
	case AccountDeletionCompleted:
		if d.SignInURL != "" {
			v.fail("SignInURL must be empty once the account is erased")
		}
	default:
		v.fail("Stage is unknown")
	}
}
