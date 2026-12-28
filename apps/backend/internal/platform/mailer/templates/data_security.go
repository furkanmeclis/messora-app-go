package templates

import "time"

// AccountSecurity tells a person that how they sign in changed: two-factor
// sign-in, recovery codes, passkeys. It names when, from where and roughly
// which device; never a code, a key or another secret.
const AccountSecurity Kind = "account_security"

// Events of AccountSecurityData.
const (
	SecurityMFAEnabled        = "mfa_enabled"
	SecurityMFADisabled       = "mfa_disabled"
	SecurityRecoveryUsed      = "recovery_code_used"
	SecurityRecoveryRenewed   = "recovery_codes_renewed"
	SecurityPasskeyAdded      = "passkey_added"
	SecurityPasskeyRemoved    = "passkey_removed"
	SecurityMFAResetBySupport = "mfa_reset"     // Messora support reset it
	SecurityEmailChanged      = "email_changed" // sent to the former address
)

// SecurityEvents are the events of AccountSecurityData.
var SecurityEvents = []string{SecurityMFAEnabled, SecurityMFADisabled, SecurityRecoveryUsed, SecurityRecoveryRenewed,
	SecurityPasskeyAdded, SecurityPasskeyRemoved, SecurityMFAResetBySupport, SecurityEmailChanged}

// AccountSecurityData is the payload of AccountSecurity.
type AccountSecurityData struct {
	Common
	// Event is one of SecurityEvents.
	Event string
	At    time.Time
	// IP and Device (e.g. "Chrome, macOS") say where it was done; empty for
	// a reset by support, which the person did not do themselves.
	IP, Device string
	// Passkey is the passkey's name (added, removed).
	Passkey string
	// CodesLeft is how many recovery codes remain (recovery_code_used).
	CodesLeft int
	// SecureURL is where the person secures the account: the password reset
	// page, or Messora's support (mfa_reset, email_changed).
	SecureURL string
}

func (AccountSecurityData) kind() Kind { return AccountSecurity }

func (d AccountSecurityData) validate(v *validator) {
	known := false
	for _, e := range SecurityEvents {
		known = known || e == d.Event
	}
	if !known {
		v.fail("Event is not a security event")
	}
	v.time("At", d.At)
	v.url("SecureURL", d.SecureURL, true)
	if d.Event == SecurityPasskeyAdded || d.Event == SecurityPasskeyRemoved {
		v.str("Passkey", d.Passkey)
	}
}

// SubscriptionCancelled tells the owners and the billing contact what
// happens to a subscription an owner ended.
const SubscriptionCancelled Kind = "subscription_cancelled"

// Stages of SubscriptionCancelledData.
const (
	SubscriptionCancelScheduled = "scheduled" // it ends at EndsAt
	SubscriptionCancelUndone    = "undone"    // taken back: it goes on
	SubscriptionCancelEnded     = "ended"     // the workspace is read-only now
)

// SubscriptionCancelledData is the payload of SubscriptionCancelled.
type SubscriptionCancelledData struct {
	Common
	Stage string
	At    time.Time
	// EndsAt is the end of the paid period (or the trial), ReadOnlyAt when
	// the workspace turns (turned) read-only.
	EndsAt, ReadOnlyAt time.Time
	BillingURL         string
}

func (SubscriptionCancelledData) kind() Kind { return SubscriptionCancelled }

func (d SubscriptionCancelledData) validate(v *validator) {
	switch d.Stage {
	case SubscriptionCancelScheduled, SubscriptionCancelUndone, SubscriptionCancelEnded:
	default:
		v.fail("Stage must be scheduled, undone or ended")
	}
	v.time("At", d.At)
	v.time("EndsAt", d.EndsAt)
	v.time("ReadOnlyAt", d.ReadOnlyAt)
	v.url("BillingURL", d.BillingURL, true)
}

// WorkspaceDeletion warns the owners and the billing contact that the data
// of an ended workspace will be deleted.
const WorkspaceDeletion Kind = "workspace_deletion"

// WorkspaceDeletionData is the payload of WorkspaceDeletion.
type WorkspaceDeletionData struct {
	Common
	// EndedAt is the end of the trial or the subscription.
	EndedAt, DeleteAfter time.Time
	BillingURL           string
}

func (WorkspaceDeletionData) kind() Kind { return WorkspaceDeletion }

func (d WorkspaceDeletionData) validate(v *validator) {
	v.time("EndedAt", d.EndedAt)
	v.time("DeleteAfter", d.DeleteAfter)
	v.url("BillingURL", d.BillingURL, true)
}

// ContractAccepted sends a buyer the contract texts accepted with an order
// (attached as PDFs).
const ContractAccepted Kind = "contract_accepted"

// ContractAcceptedData is the payload of ContractAccepted.
type ContractAcceptedData struct {
	Common
	AcceptedAt time.Time
	OrderNo    string // optional: the proforma's number
	Order      string // what was ordered
	Amount     Money  // tax included
	BillingURL string
}

func (ContractAcceptedData) kind() Kind { return ContractAccepted }

func (d ContractAcceptedData) validate(v *validator) {
	v.time("AcceptedAt", d.AcceptedAt)
	if d.Order == "" {
		v.missing("Order")
	}
	v.url("BillingURL", d.BillingURL, true)
}
