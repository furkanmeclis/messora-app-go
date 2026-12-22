package consent

import (
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// The Turkish rule (docs/IYS.md): marketing messages to Turkish (+90)
// numbers go through the İYS extension when the platform requires it.

// IYSStatus is what the company's İYS integrator says for a number.
type IYSStatus string

// İYS statuses. The empty status means the number could not be looked up
// (and nothing fresh was cached): never treated as consent.
const (
	IYSOnay IYSStatus = "ONAY"
	IYSRet  IYSStatus = "RET"
	IYSNone IYSStatus = "NONE"
)

// Reasons of the Turkish rule.
const (
	// ReasonIYSRequired: the platform requires the İYS extension and the
	// contact has no recorded marketing consent.
	ReasonIYSRequired = "iys_required"
	// ReasonIYSRet: the number refused messages in İYS.
	ReasonIYSRet = "iys_ret"
	// ReasonIYSUnknown: İYS has no record for the number (a warning).
	ReasonIYSUnknown = "iys_unknown"
	// ReasonIYSUnavailable: the İYS status could not be looked up.
	ReasonIYSUnavailable = "iys_unavailable"
	// ReasonIYSNoConsent: skipped by a consented-only campaign audience.
	ReasonIYSNoConsent = "iys_no_consent"
)

// TurkeyPrefix is the country code that puts a phone number in scope.
const TurkeyPrefix = "+90"

// IsTurkishPhone reports whether an E.164 number is Turkish.
func IsTurkishPhone(phone string) bool { return strings.HasPrefix(phone, TurkeyPrefix) }

// InTurkeyScope reports whether the rule applies: a +90 phone number and a
// marketing message. Contacts without a phone (username/BSUID only) are out
// of scope.
func InTurkeyScope(c db.Contact, category string) bool {
	return category == Marketing && c.PhoneE164 != nil && IsTurkishPhone(*c.PhoneE164)
}

// HasRecordedMarketingConsent reports whether the contact's own marketing consent is
// opted in or resubscribed. An İYS ONAY does not count.
func HasRecordedMarketingConsent(s State) bool {
	return s.Marketing.Status == OptedIn || s.Marketing.Status == Resubscribed
}

// TurkeyRule is what applies to the company.
type TurkeyRule struct {
	// Required: the platform requirement applies to this company (the
	// global switch is on and the company is not exempt).
	Required bool
	// ExtensionActive: İYS is installed, entitled, active and configured
	// (verified credentials).
	ExtensionActive bool
}

// DecideTurkey runs after Decide allowed a message, only for in-scope
// recipients:
//
//   - extension active: RET → hard block; no record → warn (allowed);
//     ONAY → allow; not looked up → block (an outage is never consent).
//   - extension not active and required: recorded consent → allow, else
//     block.
//   - extension not active, not required: allow.
func DecideTurkey(s State, st IYSStatus, r TurkeyRule) Decision {
	if r.ExtensionActive {
		switch st {
		case IYSRet:
			return hardBlock(ReasonIYSRet)
		case IYSNone:
			return warn(ReasonIYSUnknown)
		case IYSOnay:
			return allow()
		}
		return softBlock(ReasonIYSUnavailable)
	}
	if r.Required && !HasRecordedMarketingConsent(s) {
		return softBlock(ReasonIYSRequired)
	}
	return allow()
}

// Combine keeps the stricter of two decisions: a block over a warning over
// an allow; the first decision's warning wins over the second's.
func Combine(a, b Decision) Decision {
	rank := map[Verdict]int{Allow: 0, Warn: 1, Block: 2}
	if rank[b.Verdict] > rank[a.Verdict] {
		return b
	}
	return a
}
