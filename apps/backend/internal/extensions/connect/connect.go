// Package connect is what the API and the messora-extensions service share
// about connections of installed integrations (docs/EXTENSIONS.md §13):
// sealing and opening credentials, the state of an authorization in
// progress, the authorization URL of the generic connect flow, the public
// addresses on extensions.messora.tech and the extensions queue's tasks.
// It holds no third-party code.
package connect

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"net"
	"net/url"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
)

// Tasks of the extensions queue (queue.Extensions). The API and the
// automation engine write them through the outbox; only messora-extensions
// processes them.
const (
	// TypeConnect tests a connection's credentials and sets it up at the
	// third party (webhooks); payload ConnectionTask.
	TypeConnect = "extensions:connect"
	// TypeCheck checks a connection now (the panel's "check" button).
	TypeCheck = "extensions:check"
	// TypeDisconnect removes what a connection set up at the third party,
	// then the connection and its credentials.
	TypeDisconnect = "extensions:disconnect"
	// TypeDelivery processes an inbound webhook; payload DeliveryTask.
	TypeDelivery = "extensions:delivery"
	// TypeAction runs an automation's extension_action; payload ActionTask.
	TypeAction = "extensions:action"
	// TypeRuntime is work a runtime scheduled for later; payload RuntimeTask.
	TypeRuntime = "extensions:runtime"
	// TypeStoreSync reads the next page of a store (docs/COMMERCE.md);
	// payload ConnectionTask.
	TypeStoreSync = "extensions:store_sync"
	// TypeStoreLookup reads one order from its store now; payload
	// LookupTask.
	TypeStoreLookup = "extensions:store_lookup"
	// TypeOperation does a recorded piece of work (extension_operations):
	// an automation's step, a member's action, a refresh of a contact's
	// record; payload OperationTask.
	TypeOperation = "extensions:operation"
)

// OperationTask names a recorded piece of work.
type OperationTask struct {
	ConnectionID uuid.UUID `json:"connection_id"`
	OperationID  uuid.UUID `json:"operation_id"`
}

// Kinds, sources and statuses of extension_operations.
const (
	OperationAction  = "action"
	OperationRefresh = "refresh"

	SourceAutomation = "automation"
	SourceMember     = "member"
	SourceSystem     = "system"

	OperationPending = "pending"
	OperationDone    = "done"
	OperationFailed  = "failed"
)

// FieldVerifier is the credential holding a PKCE code verifier while an
// authorization is in progress; it is deleted when the code is exchanged.
const FieldVerifier = "oauth_verifier"

// Answers of an authorization, in the query of the panel's page the
// member returns to (connect_error).
const (
	ParamConnectError = "connect_error"

	ConnectDenied      = "denied"      // the third party's user declined
	ConnectExpired     = "expired"     // the code or the authorization is too old
	ConnectUnreachable = "unreachable" // the third party did not answer
	ConnectFailed      = "failed"
)

// ConnectionTask names a connection.
type ConnectionTask struct {
	ConnectionID uuid.UUID `json:"connection_id"`
}

// DeliveryTask names a recorded inbound webhook.
type DeliveryTask struct {
	ConnectionID uuid.UUID `json:"connection_id"`
	DeliveryID   uuid.UUID `json:"delivery_id"`
}

// ActionTask is an automation step that acts in the third party. Params
// are filled (placeholders replaced) by the engine.
type ActionTask struct {
	ConnectionID uuid.UUID         `json:"connection_id"`
	Extension    string            `json:"extension"`
	Action       string            `json:"action"`
	Params       map[string]string `json:"params"`
	RunID        uuid.UUID         `json:"run_id"`
	StepID       string            `json:"step_id,omitempty"`
	ContactID    uuid.UUID         `json:"contact_id"`
	// Event is the data of the extension event that started the run, if
	// any (the order the action is about).
	Event map[string]string `json:"event,omitempty"`
}

// RuntimeTask is a runtime's own job for a connection.
type RuntimeTask struct {
	ConnectionID uuid.UUID         `json:"connection_id"`
	Name         string            `json:"name"`
	Data         map[string]string `json:"data,omitempty"`
}

// LookupTask names a requested live lookup (store_lookups).
type LookupTask struct {
	LookupID uuid.UUID `json:"lookup_id"`
}

// Connection statuses (extension_connections.status).
const (
	StatusPending    = "pending"
	StatusConnecting = "connecting"
	StatusActive     = "active"
	StatusFailing    = "failing"
	StatusRemoving   = "removing"
)

// Paths of the extensions service's public endpoints.
const (
	CallbackPath = "/oauth/callback"
	HooksPath    = "/hooks/"
)

// DefaultPublicURL is the public address of messora-extensions.
const DefaultPublicURL = "https://extensions.messora.tech"

// CallbackURL is the single authorization callback of every extension.
func CallbackURL(publicURL string) string { return strings.TrimRight(publicURL, "/") + CallbackPath }

// HookURL is where the third party posts a connection's webhooks.
func HookURL(publicURL string, connection uuid.UUID, path string) string {
	return strings.TrimRight(publicURL, "/") + HooksPath + connection.String() + "/" + path
}

// NewState returns a random authorization state and its hash (stored; the
// state itself goes only to the third party).
func NewState() (state string, hash []byte, err error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", nil, err
	}
	state = base64.RawURLEncoding.EncodeToString(b)
	return state, HashState(state), nil
}

// NewVerifier returns a PKCE code verifier (RFC 7636) and its S256
// challenge.
func NewVerifier() (verifier, challenge string, err error) {
	b := make([]byte, 48)
	if _, err := rand.Read(b); err != nil {
		return "", "", err
	}
	verifier = base64.RawURLEncoding.EncodeToString(b)
	return verifier, Challenge(verifier), nil
}

// Challenge is the S256 challenge of a verifier.
func Challenge(verifier string) string {
	h := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(h[:])
}

// HashState is the stored form of a state.
func HashState(state string) []byte {
	h := sha256.Sum256([]byte(state))
	return h[:]
}

// ErrAddress is a store address that is not a public https URL.
var ErrAddress = errors.New("connect: the address must be an https:// URL of a public host")

// NormalizeAddress returns an account's address in one form: https, a
// lower-case host, no user, query or fragment, no trailing slash.
// Self-hosted addresses are checked again (DNS, private ranges) by the
// extensions service's safe HTTP client.
func NormalizeAddress(raw string) (string, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Scheme != "https" || u.Host == "" || u.User != nil || u.Opaque != "" {
		return "", ErrAddress
	}
	host := strings.ToLower(u.Hostname())
	if host == "localhost" || strings.HasSuffix(host, ".localhost") || strings.HasSuffix(host, ".internal") || !strings.Contains(host, ".") {
		return "", ErrAddress
	}
	if ip := net.ParseIP(host); ip != nil {
		return "", ErrAddress
	}
	if p := u.Port(); p != "" && p != "443" {
		host = net.JoinHostPort(host, p)
	}
	path := strings.TrimRight(u.EscapedPath(), "/")
	if len(host)+len(path) > 2000 {
		return "", ErrAddress
	}
	return "https://" + host + path, nil
}

// Authorization is one member's way to the third party and back.
type Authorization struct {
	State       string
	CallbackURL string
	// ReturnURL is the panel's page the member comes back to.
	ReturnURL string
	ClientID  string
	// Challenge is the S256 code challenge ("" without PKCE).
	Challenge string
	// Workspace is the workspace's own address (workspace_param).
	Workspace string
}

// AuthorizeURL is where the member approves the connection at the third
// party: the manifest's authorize_url with {field} replaced by the values,
// its params, and the flow's own parameters (wc_auth: app_name, scope,
// user_id = state, return_url, callback_url; authorization_code:
// response_type, client_id, redirect_uri, scope, state, with PKCE
// code_challenge and code_challenge_method, and the workspace's address in
// the manifest's workspace_param).
func AuthorizeURL(c registry.Connection, values map[string]string, a Authorization) (string, error) {
	if c.OAuth == nil {
		return "", errors.New("connect: the extension has no authorization flow")
	}
	raw := c.OAuth.AuthorizeURL
	for k, v := range values {
		raw = strings.ReplaceAll(raw, "{"+k+"}", v)
	}
	if strings.ContainsAny(raw, "{}") {
		return "", fmt.Errorf("connect: authorize_url names a field that was not given")
	}
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.Host == "" {
		return "", fmt.Errorf("connect: the authorization address is not https")
	}
	q := u.Query()
	for k, v := range c.OAuth.Params {
		q.Set(k, v)
	}
	switch c.OAuth.Flow {
	case registry.FlowWCAuth:
		if q.Get("app_name") == "" {
			q.Set("app_name", "Messora")
		}
		if q.Get("scope") == "" {
			q.Set("scope", "read_write")
		}
		q.Set("user_id", a.State)
		q.Set("return_url", a.ReturnURL)
		q.Set("callback_url", a.CallbackURL)
	case registry.FlowAuthorizationCode:
		if a.ClientID == "" {
			return "", errors.New("connect: no client id is configured for this extension")
		}
		if c.OAuth.PKCE {
			if a.Challenge == "" {
				return "", errors.New("connect: the authorization needs a code challenge")
			}
			q.Set("code_challenge", a.Challenge)
			q.Set("code_challenge_method", "S256")
		}
		if p := c.OAuth.WorkspaceParam; p != "" {
			if a.Workspace == "" {
				return "", errors.New("connect: the workspace has no address")
			}
			q.Set(p, a.Workspace)
		}
		q.Set("response_type", "code")
		q.Set("client_id", a.ClientID)
		q.Set("redirect_uri", a.CallbackURL)
		q.Set("state", a.State)
		if len(c.OAuth.Scopes) > 0 {
			q.Set("scope", strings.Join(c.OAuth.Scopes, " "))
		}
	default:
		return "", fmt.Errorf("connect: unknown flow %q", c.OAuth.Flow)
	}
	u.RawQuery = q.Encode()
	return u.String(), nil
}

// ad is the associated data binding a sealed value to its connection and
// field.
func ad(key string, connection uuid.UUID, field string) string {
	return "extension." + key + "." + connection.String() + "." + field
}

// Hint is what the panel may show of a secret: its last four characters
// (nothing for a short one).
func Hint(v string) string {
	r := []rune(v)
	if len(r) < 12 {
		return ""
	}
	return string(r[len(r)-4:])
}

// Querier is the part of db.Queries credentials need.
type Querier interface {
	UpsertExtensionCredential(ctx context.Context, arg db.UpsertExtensionCredentialParams) error
	ListExtensionCredentials(ctx context.Context, connectionID uuid.UUID) ([]db.ExtensionCredential, error)
}

// StoreCredentials seals every value of a connection. secret reports the
// fields whose last characters may be shown (hint).
func StoreCredentials(ctx context.Context, q Querier, s *crypto.Sealer, c db.ExtensionConnection, values map[string]string, secret func(string) bool) error {
	for field, v := range values {
		if len(v) > 4096 {
			return fmt.Errorf("connect: %s is too long", field)
		}
		sealed, err := s.Seal([]byte(v), ad(c.ExtensionKey, c.ID, field))
		if err != nil {
			return err
		}
		hint := ""
		if secret != nil && secret(field) {
			hint = Hint(v)
		}
		if err := q.UpsertExtensionCredential(ctx, db.UpsertExtensionCredentialParams{ConnectionID: c.ID, Field: field, Sealed: sealed, Hint: hint}); err != nil {
			return err
		}
	}
	return nil
}

// LoadCredentials opens every value of a connection.
func LoadCredentials(ctx context.Context, q Querier, s *crypto.Sealer, c db.ExtensionConnection) (map[string]string, error) {
	rows, err := q.ListExtensionCredentials(ctx, c.ID)
	if err != nil {
		return nil, err
	}
	out := make(map[string]string, len(rows))
	for _, r := range rows {
		v, err := s.Open(r.Sealed, ad(c.ExtensionKey, c.ID, r.Field))
		if err != nil {
			return nil, fmt.Errorf("connect: credential %s: %w", r.Field, err)
		}
		out[r.Field] = string(v)
	}
	return out, nil
}
