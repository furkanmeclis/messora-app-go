// Package sdk is what an extension's Go code (runtime: service,
// docs/EXTENSIONS.md §2) implements and what it may use. The
// messora-extensions service calls a Runtime for every connection of its
// extension: to connect and check it, to verify and process the third
// party's webhooks, to run automation actions and its own scheduled jobs.
// A runtime acts in Messora only through Host, which allows exactly what
// the extension's manifest declares (its permissions), so the privacy
// declaration and the enforced access are the same list.
package sdk

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/google/uuid"
)

// Conn is a connection as a runtime sees it.
type Conn struct {
	ID        uuid.UUID
	TenantID  uuid.UUID
	Extension string
	Name      string
	// ExternalURL is the account's address (a store's URL).
	ExternalURL string
	// Creds are the opened credentials by field.
	Creds map[string]string
	// Remote is what the runtime set up at the third party (Connect's
	// result), "{}" when nothing.
	Remote json.RawMessage
	// HookURL is the public address of one of the connection's webhooks
	// (a path of the manifest's webhooks_in).
	HookURL func(path string) string
	// HTTP reaches the third party: the safe client for customer-provided
	// addresses (no private networks), with timeouts.
	HTTP *http.Client
}

// Setup is what Connect set up: Remote is stored with the connection (no
// secrets), Credentials are sealed with its credentials (e.g. the webhooks'
// signing secret).
type Setup struct {
	Remote      json.RawMessage
	Credentials map[string]string
}

// Delivery is an inbound webhook as recorded.
type Delivery struct {
	ID uuid.UUID
	// Topic is the third party's event name (order.updated).
	Topic string
	// DedupKey identifies the real-world change: a redelivery has the same
	// key and is not processed again.
	DedupKey string
	Payload  json.RawMessage
}

// Action is an automation step for the runtime.
type Action struct {
	ID        string
	Params    map[string]string
	RunID     uuid.UUID
	ContactID uuid.UUID
	// Event is the data of the extension event that started the run when
	// it came from the same connection (the order the action is about).
	Event map[string]string
}

// Runtime is an extension's code.
type Runtime interface {
	// Key is the extension's key (its registry folder).
	Key() string
	// Connect proves the credentials and sets the connection up at the
	// third party (registers webhooks). It is also the repair of a check:
	// what is missing is set up again.
	Connect(ctx context.Context, c *Conn) (Setup, error)
	// Probe is the health check, every five minutes per connection.
	Probe(ctx context.Context, c *Conn) error
	// Disconnect removes what Connect set up. The connection and its
	// credentials are deleted afterwards whatever it answers.
	Disconnect(ctx context.Context, c *Conn) error
	// Callback reads the third party's answer to an authorization (the
	// single callback, after the state matched the connection) and
	// returns the credentials to store.
	Callback(ctx context.Context, c *Conn, r *http.Request, body []byte) (map[string]string, error)
	// Webhook verifies an inbound webhook of path and returns what to
	// record. ErrIgnore answers 200 and records nothing (a ping);
	// ErrUnauthorized answers 401.
	Webhook(ctx context.Context, c *Conn, path string, h http.Header, body []byte) (Delivery, error)
	// Process handles a recorded webhook.
	Process(ctx context.Context, c *Conn, h Host, d Delivery) error
	// Action runs an automation action; the result is logged.
	Action(ctx context.Context, c *Conn, h Host, a Action) (map[string]any, error)
	// Task runs a job the runtime scheduled with Host.Schedule.
	Task(ctx context.Context, c *Conn, h Host, name string, data map[string]string) error
}

// Webhook answers.
var (
	ErrIgnore       = errors.New("sdk: nothing to record")
	ErrUnauthorized = errors.New("sdk: the webhook's signature does not match")
)

// Error classes (extension_connections.error_code), docs/EXTENSIONS.md §7.
const (
	CodeAuth        = "auth"         // credentials refused or revoked
	CodeForbidden   = "forbidden"    // credentials without the needed permissions
	CodeUnreachable = "unreachable"  // network, DNS, TLS, timeouts
	CodeRemote      = "remote_error" // the third party answered with an error
	CodeInvalid     = "invalid"      // data the runtime cannot use
	CodeRateLimited = "rate_limited"
)

// Error is a failure with a class. Permanent errors are not retried.
type Error struct {
	Code      string
	Message   string
	Permanent bool
	// RetryAfter is the third party's requested wait (rate limits).
	RetryAfter time.Duration
}

func (e *Error) Error() string { return e.Code + ": " + e.Message }

// Errorf returns an Error of code.
func Errorf(code string, permanent bool, format string, a ...any) *Error {
	return &Error{Code: code, Message: fmt.Sprintf(format, a...), Permanent: permanent}
}

// CodeOf is err's class (remote_error for an unclassified error).
func CodeOf(err error) string {
	var e *Error
	if errors.As(err, &e) {
		return e.Code
	}
	return CodeRemote
}

// IsPermanent reports whether retrying cannot help.
func IsPermanent(err error) bool {
	var e *Error
	return errors.As(err, &e) && e.Permanent
}

// ContactInput names a person of the third party.
type ContactInput struct {
	// Phone as the third party has it; Country is its ISO 3166 code (to
	// read a national number).
	Phone, Country string
	Name, Email    string
}

// Event is an extension_event for a contact.
type Event struct {
	// Event is the manifest's trigger id.
	Event string
	// Key identifies the real-world event: the same key never starts a
	// second run.
	Key       string
	ContactID uuid.UUID
	Data      map[string]string
}

// Host is what a runtime may do in Messora. Every method checks the
// manifest's permissions and fails with ErrNotPermitted otherwise.
type Host interface {
	// Contact finds the contact of a phone number or creates it
	// (contacts.write; consent is left as it is).
	Contact(ctx context.Context, in ContactInput) (id uuid.UUID, created bool, err error)
	// Emit raises an automation event (automations.extend).
	Emit(ctx context.Context, e Event) error
	// Record reads what the runtime remembers of a third-party object
	// (false when nothing).
	Record(ctx context.Context, kind, id string, into any) (bool, error)
	// SetRecord remembers a little of a third-party object.
	SetRecord(ctx context.Context, kind, id string, data any) error
	// Schedule runs Runtime.Task later.
	Schedule(ctx context.Context, name string, data map[string]string, delay time.Duration) error
}

// ErrNotPermitted is a Host call the manifest does not declare.
var ErrNotPermitted = errors.New("sdk: the extension's manifest does not declare this permission")
