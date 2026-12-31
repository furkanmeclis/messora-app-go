// Package principal describes who is making a request — a signed-in panel
// user or an API key — and carries it through context.
package principal

import (
	"context"
	"net/netip"
	"slices"
	"time"

	"github.com/google/uuid"
)

// Kind of principal.
type Kind string

// Principal kinds.
const (
	KindUser   Kind = "user"
	KindAPIKey Kind = "api_key"
)

// Principal is an authenticated caller.
type Principal struct {
	Kind Kind
	// TenantID is the tenant the session or key belongs to; the API guard
	// refuses it at any other tenant's address.
	TenantID    uuid.UUID
	ID          uuid.UUID // user ID or API key ID
	Name        string
	SessionID   uuid.UUID // users only
	RoleKey     string    // users only
	RoleRank    int       // users only; lower is more privileged
	Permissions []string  // role permissions, or API key scopes (sorted)
	ReauthAt    *time.Time
	ExpiresAt   time.Time
	// MFAPending is true when the user's role requires two-factor
	// authentication that is not enabled yet; the session is then limited
	// to enrolment.
	MFAPending bool
	// Email of a user (audit entries of platform actions).
	Email string
	// Platform is true for a platform admin's session of the admin panel
	// (admin host, msp_ token); TenantID is then uuid.Nil.
	Platform bool
	// Support is set for a platform admin who opened this tenant's panel
	// through support access.
	Support *Support
	// MCP is set when a member acts through an AI client connected to the
	// MCP endpoint (OAuth); the member's role still decides every call.
	MCP *MCP
	// PlatformMCP is set for a platform admin acting through the admin MCP
	// gate (docs/MCP.md "Admin gate"): the platform audit log names the
	// client; the copies in companies' own audit logs do not.
	PlatformMCP *MCP
	// DeviceID is set for a session of the mobile app (msa_ access token):
	// the device record the session is bound to. Such a session may call
	// the operations of the mobile subset only (x-mobile).
	DeviceID uuid.UUID
	// Assistant is set while the in-panel AI assistant runs a tool for the
	// member (docs/ASSISTANT.md); the member's role still decides.
	Assistant *Assistant
	// Connection is set for the API key of a ClickFix connection
	// (docs/CLICKFIX.md): it sees the connection's open numbers only.
	Connection *Connection
}

// Connection describes the ClickFix connection an API key belongs to.
type Connection struct {
	ID uuid.UUID
	// Active is false until ClickFix has activated the connection: no
	// number is open to it before.
	Active bool
	// Numbers are the open phone numbers.
	Numbers []uuid.UUID
}

// Sees reports whether p may see what belongs to the phone number: always,
// unless p is a connection's key and the number is not open to it.
func (p *Principal) Sees(phoneNumber uuid.UUID) bool {
	return p == nil || p.Connection == nil || slices.Contains(p.Connection.Numbers, phoneNumber)
}

// OpenNumbers are the only numbers p may see: nil without a restriction,
// never nil with one.
func (p *Principal) OpenNumbers() []uuid.UUID {
	if p == nil || p.Connection == nil {
		return nil
	}
	return append([]uuid.UUID{}, p.Connection.Numbers...)
}

// Assistant describes the assistant thread a member's tool call came from.
type Assistant struct {
	ThreadID uuid.UUID
}

// Mobile reports whether the principal is a session of the mobile app.
func (p *Principal) Mobile() bool { return p.DeviceID != uuid.Nil }

// MCP describes the connected app a member acts through.
type MCP struct {
	GrantID    uuid.UUID // the connection (oauth_grants)
	ClientID   string    // the OAuth client_id
	ClientName string
	// Scopes are the tool packs (docs/MCP.md) the connection was granted
	// and the company's plan includes. Not set for PlatformMCP.
	Scopes []string
}

// Support describes a support-access session.
type Support struct {
	GrantID   uuid.UUID
	ReadOnly  bool
	Reason    string
	AdminName string
	ExpiresAt time.Time
}

// ReadOnly reports whether the principal may only read (a read-only
// support session).
func (p *Principal) ReadOnly() bool { return p.Support != nil && p.Support.ReadOnly }

// Has reports whether the principal holds every permission.
func (p *Principal) Has(perms ...string) bool {
	for _, perm := range perms {
		if _, ok := slices.BinarySearch(p.Permissions, perm); !ok {
			return false
		}
	}
	return true
}

// ReauthValid reports whether the user re-authenticated within window.
func (p *Principal) ReauthValid(window time.Duration, now time.Time) bool {
	return p.ReauthAt != nil && now.Sub(*p.ReauthAt) < window
}

// InPerson reports whether a member acts themselves in the panel or the
// app: not an API key, a connected AI client or the panel's assistant.
func (p *Principal) InPerson() bool {
	return p != nil && p.Kind == KindUser && p.MCP == nil && p.PlatformMCP == nil && p.Assistant == nil
}

// Key is a stable identifier for rate limits and idempotency. A member
// acting through an MCP client has a key of that connection's own.
func (p *Principal) Key() string {
	if p.MCP != nil {
		return "mcp:" + p.MCP.GrantID.String()
	}
	if p.PlatformMCP != nil {
		return "pmcp:" + p.PlatformMCP.GrantID.String()
	}
	return string(p.Kind) + ":" + p.ID.String()
}

type ctxKey int

const (
	principalKey ctxKey = iota
	metaKey
)

// With stores p in ctx.
func With(ctx context.Context, p *Principal) context.Context {
	return context.WithValue(ctx, principalKey, p)
}

// From returns the principal, or nil for anonymous requests.
func From(ctx context.Context) *Principal {
	p, _ := ctx.Value(principalKey).(*Principal)
	return p
}

// RequestMeta describes the origin of a request for audit and rate limits.
type RequestMeta struct {
	RequestID string
	IP        netip.Addr // invalid when unknown
	UserAgent string
	// AppVersion is the mobile app's version from its X-App-Version header
	// ("" when absent or malformed; docs/MOBILE-101.md).
	AppVersion string
}

// WithMeta stores request metadata in ctx.
func WithMeta(ctx context.Context, m RequestMeta) context.Context {
	return context.WithValue(ctx, metaKey, m)
}

// Meta returns request metadata (zero value outside HTTP requests).
func Meta(ctx context.Context) RequestMeta {
	m, _ := ctx.Value(metaKey).(RequestMeta)
	return m
}
