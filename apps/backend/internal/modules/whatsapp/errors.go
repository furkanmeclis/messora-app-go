package whatsapp

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"time"
)

// APIError is an error response from the Graph API.
type APIError struct {
	HTTPStatus int
	// NoCode: Meta's error named no code, so Code 0 is not its code 0.
	NoCode    bool   `json:"-"`
	Code      int    `json:"code"`
	Subcode   int    `json:"error_subcode"`
	Type      string `json:"type"`
	Message   string `json:"message"`
	FBTraceID string `json:"fbtrace_id"`
	// UserTitle and UserMsg are Meta's words for people (template
	// requests have them).
	UserTitle string `json:"error_user_title"`
	UserMsg   string `json:"error_user_msg"`
	Data      struct {
		Details string `json:"details"`
	} `json:"error_data"`
}

// UnmarshalJSON tells a missing code from code 0 (authentication).
func (e *APIError) UnmarshalJSON(b []byte) error {
	type plain APIError
	v := struct {
		*plain
		Code *int `json:"code"`
	}{plain: (*plain)(e)}
	if err := json.Unmarshal(b, &v); err != nil {
		return err
	}
	e.Code, e.NoCode = 0, v.Code == nil
	if v.Code != nil {
		e.Code = *v.Code
	}
	return nil
}

// TokenGone reports whether Meta refused the token or its permissions.
func (e *APIError) TokenGone() bool { return !e.NoCode && TokenGone(e.Code) }

// NoAccess reports Meta's answer about an object the token cannot see
// (100 with subcode 33): it does not exist for it, or access was removed.
func (e *APIError) NoAccess() bool { return e.Code == 100 && e.Subcode == 33 }

func (e *APIError) Error() string {
	d := e.Data.Details
	if d == "" {
		d = e.Message
	}
	if e.NoCode {
		return fmt.Sprintf("meta api error without a code (http %d): %s", e.HTTPStatus, d)
	}
	return fmt.Sprintf("meta api error %d (http %d): %s", e.Code, e.HTTPStatus, d)
}

// Outcome classifies the result of a send attempt. It decides whether a
// message may be retried without risking a duplicate.
type Outcome int

// Outcomes.
const (
	// Accepted: Meta returned a message ID.
	Accepted Outcome = iota
	// Retryable: the message was certainly not sent (the request never
	// reached Meta, or Meta rejected it for rate limiting / a transient
	// condition). Safe to retry after RetryAfter.
	Retryable
	// Permanent: Meta rejected the message; retrying will not help.
	Permanent
	// Ambiguous: the request was sent but no definite answer arrived
	// (timeout, connection reset, unparseable 5xx). The message MAY have
	// been delivered; it must not be retried automatically.
	Ambiguous
)

func (o Outcome) String() string {
	return [...]string{"accepted", "retryable", "permanent", "ambiguous"}[o]
}

// SendError wraps a failed send with its classification.
type SendError struct {
	Outcome    Outcome
	RetryAfter time.Duration
	// AccountProblem means the credentials or account are unusable (token
	// expired, permission removed, account restricted); the channel should
	// be flagged and sending paused.
	AccountProblem bool
	// Deferred: Meta withheld the message (131049); it may only be retried
	// after RetryAfter (at least a day), and must not hold a campaign's
	// in-flight slot meanwhile.
	Deferred bool
	API      *APIError // nil for transport errors
	Err      error
}

func (e *SendError) Error() string {
	if e.API != nil {
		return fmt.Sprintf("%s: %s", e.Outcome, e.API.Error())
	}
	return fmt.Sprintf("%s: %v", e.Outcome, e.Err)
}

func (e *SendError) Unwrap() error { return e.Err }

// Code returns the Meta error code ("" for transport errors and for an
// error without a code).
func (e *SendError) Code() string {
	if e.API == nil || e.API.NoCode {
		return ""
	}
	return fmt.Sprint(e.API.Code)
}

// AsSendError extracts a *SendError.
func AsSendError(err error) (*SendError, bool) {
	var se *SendError
	ok := errors.As(err, &se)
	return se, ok
}

// Error codes with special handling (Meta error code reference).
const (
	codeAuth            = 0
	codeTemporary       = 2
	codeAppRateLimit    = 4
	codePermission      = 10
	codeTokenExpired    = 190
	codeAccountRestrict = 368
	codeThroughput      = 130429
	codeUnknown         = 131000
	codeServiceUnavail  = 131016
	codeRegistration    = 131045
	codeOutsideWindow   = 131047
	codeMarketingHeld   = 131049
	// CodeMarketingStopped: the customer stopped marketing from this
	// business in WhatsApp.
	CodeMarketingStopped = 131050
	// CodeUndeliverable: the message could not be delivered to the number.
	CodeUndeliverable = 131026
	// codeUserIDNotAllowed: Meta does not take this message for a business-
	// scoped user id (authentication templates). Final, and nothing is wrong
	// with the account.
	codeUserIDNotAllowed = 131062
	codePairRate         = 131056
	codeServerUnavail    = 133004
	codeWABARateLimit    = 80007
	codeRestrictedNumber = 131031
)

// TokenGone reports whether code means Meta no longer takes the account's
// token or the permissions it needs: 190, 0, 10 and 200–299.
func TokenGone(code int) bool {
	return code == codeTokenExpired || code == codeAuth || code == codePermission || code >= 200 && code <= 299
}

// TokenExpired reports whether code means the token itself is dead (190).
func TokenExpired(code int) bool { return code == codeTokenExpired }

// TokenGone reports whether the send was refused because of the token.
func (e *SendError) TokenGone() bool {
	return e.API != nil && e.AccountProblem && e.API.TokenGone()
}

// Classify maps a Graph API error to an outcome. Meta returned a
// definite error, so the message was not sent: nothing here is ambiguous.
func Classify(e *APIError, attempt int) *SendError {
	se := &SendError{Outcome: Permanent, API: e, Err: e}
	switch {
	case e.Code == codeThroughput, e.Code == codeAppRateLimit, e.Code == codeWABARateLimit:
		se.Outcome, se.RetryAfter = Retryable, backoff(attempt, 2*time.Second, 2*time.Minute)
	case e.Code == codePairRate:
		// Meta: "retry after 4^X seconds".
		se.Outcome, se.RetryAfter = Retryable, time.Duration(math.Pow(4, float64(min(attempt, 5))))*time.Second
	case e.Code == codeTemporary, e.Code == codeUnknown, e.Code == codeServiceUnavail, e.Code == codeServerUnavail:
		se.Outcome, se.RetryAfter = Retryable, backoff(attempt, 5*time.Second, 10*time.Minute)
	case e.Code == codeMarketingHeld:
		// Withheld for ecosystem health (per-user marketing limit). Meta:
		// retry no earlier than 24 hours; an early retry makes it worse.
		se.Outcome, se.RetryAfter, se.Deferred = Retryable, EcosystemRetryAfter, true
	case e.Code == codeUserIDNotAllowed:
		// Permanent: only a phone number would help.
	case e.Code == codeAuth && !e.NoCode, e.Code == codeTokenExpired, e.Code == codePermission,
		e.Code >= 200 && e.Code <= 299, e.Code == codeAccountRestrict, e.Code == codeRestrictedNumber,
		e.Code == codeRegistration:
		se.AccountProblem = true
	case e.HTTPStatus == 429:
		se.Outcome, se.RetryAfter = Retryable, backoff(attempt, 2*time.Second, 2*time.Minute)
	}
	return se
}

// EcosystemRetryAfter is the earliest retry after 131049.
const EcosystemRetryAfter = 24 * time.Hour

// Failure classes of a message that ended failed, skipped or cancelled
// (messages.failure_class).
const (
	FailureRejectedByMeta       = "rejected_by_meta"
	FailureTemporary            = "temporary"
	FailurePermanent            = "permanent"
	FailureUserStoppedMarketing = "user_stopped_marketing"
	FailureUndeliverable        = "undeliverable"
	FailureEcosystemLimit       = "ecosystem_limit"
	FailureBlockedByConsent     = "blocked_by_consent"
	FailureCancelled            = "cancelled"
)

// FailureClassOf classifies a Meta error code (synchronous or from a
// failed status webhook).
func FailureClassOf(code int) string {
	switch code {
	case CodeMarketingStopped:
		return FailureUserStoppedMarketing
	case CodeUndeliverable:
		return FailureUndeliverable
	case codeMarketingHeld:
		return FailureEcosystemLimit
	case codeThroughput, codeAppRateLimit, codeWABARateLimit, codePairRate, codeTemporary, codeUnknown,
		codeServiceUnavail, codeServerUnavail:
		return FailureTemporary
	}
	return FailureRejectedByMeta
}

// FailureClass classifies a failed send: Meta's refusal by its code,
// anything else (transport) as permanent.
func (e *SendError) FailureClass() string {
	if e.API == nil {
		return FailurePermanent
	}
	if e.Outcome == Retryable && !e.Deferred {
		return FailureTemporary // gave up after repeated temporary errors
	}
	return FailureClassOf(e.API.Code)
}

// IsOutsideWindow reports whether err is Meta's "24-hour window closed".
func IsOutsideWindow(err error) bool {
	se, ok := AsSendError(err)
	return ok && se.API != nil && se.API.Code == codeOutsideWindow
}

func backoff(attempt int, base, limit time.Duration) time.Duration {
	d := base
	for i := 0; i < attempt && d < limit; i++ {
		d *= 2
	}
	return min(d, limit)
}

// AccountProblemReason explains, for the panel, why Meta refused an
// account's credentials and what fixes it.
func AccountProblemReason(e *APIError) string {
	const fix = " Replace the access token under Channels (a System User token never expires)."
	switch {
	case e.Code == codeTokenExpired && e.Subcode == 463:
		return "The access token has expired." + fix
	case e.Code == codeTokenExpired && (e.Subcode == 460 || e.Subcode == 467 || e.Subcode == 458):
		return "The access token was invalidated (password change, logout, or the app's access was removed)." + fix
	case e.Code == codeTokenExpired:
		return "Meta rejected the access token." + fix
	case e.Code == codePermission || (e.Code >= 200 && e.Code <= 299):
		return "The access token lacks a permission (whatsapp_business_messaging and whatsapp_business_management are required, with access to this WhatsApp Business Account)."
	case e.Code == codeAccountRestrict, e.Code == codeRestrictedNumber:
		return "Meta has restricted this WhatsApp Business Account; check Business Manager."
	case e.Code == codeRegistration:
		return "The phone number is not registered for the Cloud API; register it under Channels."
	}
	return e.Error()
}
