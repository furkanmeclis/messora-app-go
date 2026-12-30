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
	// Workspace is the workspace the connection belongs to.
	Workspace Workspace
	// Settings are the installation's settings with the manifest's
	// defaults.
	Settings Settings
}

// Workspace is what a runtime may tell the third party of the workspace.
type Workspace struct {
	Name string
	// URL is the address the connection was made for; APIBase the public
	// API on it.
	URL, APIBase string
	// Location is the workspace's time zone (UTC when unknown).
	Location *time.Location
}

// Settings are an installation's settings by key.
type Settings map[string]any

// Bool is a toggle's value.
func (s Settings) Bool(key string) bool { b, _ := s[key].(bool); return b }

// Mapping is a field_mapping's value: the third party's field → the
// contact's field (var1…var5, attr:<name>).
func (s Settings) Mapping(key string) map[string]string {
	out := map[string]string{}
	m, _ := s[key].(map[string]any)
	for k, v := range m {
		if to, ok := v.(string); ok && to != "" {
			out[k] = to
		}
	}
	return out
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

// Action is an automation step, or a member's action on the contact card,
// for the runtime.
type Action struct {
	ID string
	// Key identifies this piece of work: a retry has the same key, so the
	// third party can answer it once (Idempotency-Key).
	Key       uuid.UUID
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
	Connect(ctx context.Context, c *Conn, h Host) (Setup, error)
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

// Exchanger is a Runtime whose authorization is authorization_code: it
// exchanges the code for the credentials to store. It runs outside any
// transaction; an error ends the authorization (CodeInvalid and CodeAuth: the
// code is used, expired or does not belong to the verifier).
type Exchanger interface {
	Exchange(ctx context.Context, c *Conn, code, verifier, redirectURI string) (map[string]string, error)
}

// Refresher is a Runtime that keeps copies: RefreshContact reads a
// contact's record (Host.Link stores it), RefreshLists the choices and the
// people (Host.SetOptions, Host.SetPeople).
type Refresher interface {
	RefreshContact(ctx context.Context, c *Conn, h Host, contact uuid.UUID) error
	RefreshLists(ctx context.Context, c *Conn, h Host) error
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
	CodeRevoked     = "revoked" // the third party's side ended the connection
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

	// FindContact finds the contact of a phone number (contacts.write);
	// uuid.Nil when there is none.
	FindContact(ctx context.Context, in ContactInput) (uuid.UUID, error)
	// ReadContact reads a contact (contacts.read).
	ReadContact(ctx context.Context, id uuid.UUID) (Contact, error)
	// UpdateContact copies fields to a contact (contacts.write); a name or
	// an e-mail address only fills an empty one.
	UpdateContact(ctx context.Context, id uuid.UUID, up ContactUpdate) error
	// OptOut records that the person wants no marketing messages
	// (contacts.consent.write). There is no way to opt a person in.
	OptOut(ctx context.Context, id uuid.UUID, reason string) error

	// Link stores the copy of a contact's record: the contact card, the AI
	// and the assignment to the person who looks after the contact read it.
	Link(ctx context.Context, contact uuid.UUID, rec ContactRecord) error
	// Linked is the stored copy of a contact (false when none was read).
	Linked(ctx context.Context, contact uuid.UUID) (ContactRecord, bool, error)
	// LinkedTo is the contact linked to a record; uuid.Nil when none is.
	LinkedTo(ctx context.Context, externalID string) (uuid.UUID, error)
	// SetOptions stores an option source's choices, SetPeople the people.
	SetOptions(ctx context.Context, source string, options []Option) error
	SetPeople(ctx context.Context, people []Person) error

	// APIKey is the connection's own key of the public API, made at the
	// first call with the manifest's scopes (api_keys.issue). A key revoked
	// in Messora is not replaced: the account is connected again.
	APIKey(ctx context.Context) (string, error)
	// Secret is a random secret of the connection, made and stored at the
	// first call.
	Secret(ctx context.Context, field string) (string, error)
	// Revoked ends the connection from the third party's side: its key is
	// revoked, the credentials are deleted and it is shown as disconnected.
	Revoked(ctx context.Context) error
}

// Contact is a contact as a runtime reads it.
type Contact struct {
	ID                 uuid.UUID
	Phone, Name, Email string
	// OptedOut: the person wants no marketing messages.
	OptedOut bool
}

// ContactUpdate are fields to copy: Fields by the contact's field (var1…var5,
// attr:<name>).
type ContactUpdate struct {
	Name, Email string
	Fields      map[string]string
}

// ContactRecord is the copy of a contact's record at the third party;
// ID is "" when it has none.
type ContactRecord struct {
	ID, URL string
	// PersonID is who looks after the contact (SetPeople's ids).
	PersonID string
	// Ambiguous: several records have the contact's phone number.
	Ambiguous bool
	// Card are the values of the manifest's card fields.
	Card map[string]CardValue
	// Reassign gives the contact's open conversations to PersonID's member
	// even when somebody has them (the person changed there). Without it
	// only unassigned ones are given. Both need conversations.assign and
	// the setting assign_representative.
	Reassign bool
}

// CardValue is one value of the contact card.
type CardValue struct {
	// Value is the raw value, or the text; Label what is shown instead.
	Value    string     `json:"value"`
	Label    string     `json:"label,omitempty"`
	At       *time.Time `json:"at,omitempty"`
	Currency string     `json:"currency,omitempty"`
}

// Text is what is shown of the value.
func (v CardValue) Text() string {
	if v.Label != "" {
		return v.Label
	}
	return v.Value
}

// Option is a choice of an option source.
type Option struct {
	Value string `json:"value"`
	Label string `json:"label"`
}

// Person is somebody of the third party who may be a member.
type Person struct{ ID, Name, Email string }

// SettingAssign is the setting that gives a contact's conversations to the
// member who looks after them at the third party (contributes.people).
const SettingAssign = "assign_representative"

// ErrNotPermitted is a Host call the manifest does not declare.
var ErrNotPermitted = errors.New("sdk: the extension's manifest does not declare this permission")
