package clickfix

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"unicode"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// codePrefix starts a connect code; the workspace's id follows, so that the
// exchange, which names no workspace, finds it.
const codePrefix = "mcc_"

// request is a checked connect request.
type request struct {
	client       Client
	state        string
	challenge    string
	organization uuid.UUID
	name         string
}

func deref(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

// refused is an error the approval page shows; the browser is not sent back.
func refused(code, message string) error {
	return &apperr.Error{Status: http.StatusUnprocessableEntity, Code: code, Message: message}
}

// client finds a registered client that is switched on.
func (s *Service) client(id string) (Client, bool) {
	i := slices.IndexFunc(s.o.Clients, func(c Client) bool { return c.ID == id && c.Secret != "" })
	if i < 0 {
		return Client{}, false
	}
	return s.o.Clients[i], true
}

// allowed reports whether the client may be used in the workspace.
func (c Client) allowed(workspace uuid.UUID) bool {
	return c.Workspaces == nil || slices.Contains(c.Workspaces, workspace)
}

// displayName cleans the name ClickFix gave: no control or invisible
// characters, at most 120.
func displayName(v string) string {
	v = strings.Join(strings.Fields(strings.Map(func(r rune) rune {
		if unicode.IsSpace(r) {
			return ' '
		}
		if !unicode.IsPrint(r) {
			return -1
		}
		return r
	}, v)), " ")
	if r := []rune(v); len(r) > 120 {
		v = strings.TrimSpace(string(r[:120]))
	}
	return v
}

func base64URL(v string) bool {
	return v != "" && strings.IndexFunc(v, func(r rune) bool {
		return (r < 'A' || r > 'Z') && (r < 'a' || r > 'z') && (r < '0' || r > '9') && r != '-' && r != '_'
	}) < 0
}

// check validates a connect request, given in full or by the id of the one
// kept for the member.
func (s *Service) check(ctx context.Context, p *principal.Principal, in api.ClickfixConnectRequest) (request, error) {
	if in.RequestId != nil {
		row, err := s.q.LatestClickfixRequest(ctx, p.ID)
		if isNoRows(err) || err == nil && row.ID != *in.RequestId {
			return request{}, refused("CONNECT_REQUEST_EXPIRED", "This connect request has expired. Start again in ClickFix.")
		}
		if err != nil {
			return request{}, err
		}
		c, ok := s.client(row.ClientID)
		if !ok || row.RedirectUri != c.RedirectURI {
			return request{}, refused("CONNECT_INVALID_CLIENT", "This app is not registered with Messora.")
		}
		return s.inWorkspace(ctx, request{client: c, state: row.State, challenge: row.CodeChallenge, organization: row.OrganizationID, name: row.OrganizationName})
	}
	c, ok := s.client(deref(in.ClientId))
	if !ok {
		return request{}, refused("CONNECT_INVALID_CLIENT", "This app is not registered with Messora.")
	}
	if deref(in.RedirectUri) != c.RedirectURI {
		return request{}, refused("CONNECT_INVALID_REDIRECT_URI", "The return address is not the registered one.")
	}
	r := request{client: c, state: deref(in.State), challenge: deref(in.CodeChallenge), name: displayName(deref(in.OrganizationName))}
	org, err := uuid.Parse(deref(in.OrganizationId))
	r.organization = org
	if deref(in.ResponseType) != "code" || deref(in.CodeChallengeMethod) != "S256" || len(r.challenge) != 43 || !base64URL(r.challenge) ||
		r.state == "" || strings.ContainsRune(r.state, 0) || err != nil || org == uuid.Nil || r.name == "" {
		return request{}, refused("CONNECT_INVALID_REQUEST", "The connect request is incomplete. Start again in ClickFix.")
	}
	return s.inWorkspace(ctx, r)
}

func (s *Service) inWorkspace(ctx context.Context, r request) (request, error) {
	if !r.client.allowed(tenant.ID(ctx)) {
		return request{}, refused("CONNECT_CLIENT_NOT_ALLOWED", "This test client works in Messora's test workspaces only.")
	}
	return r, nil
}

// back is ClickFix's return address with params, the state and the issuer.
func (s *Service) back(r request, params url.Values) string {
	params.Set("state", r.state)
	params.Set("iss", s.o.Origin)
	return r.client.RedirectURI + "?" + params.Encode()
}

func (s *Service) installed(ctx context.Context, q *db.Queries) (bool, error) {
	_, err := q.GetExtensionInstallation(ctx, Key)
	if isNoRows(err) {
		return false, nil
	}
	return err == nil, err
}

// Preview describes the approval page of a connect request. While the
// extension is not installed the request is kept.
func (s *Service) Preview(ctx context.Context, in api.ClickfixConnectRequest) (api.ClickfixConsent, error) {
	p := principal.From(ctx)
	if p.Support != nil {
		return api.ClickfixConsent{}, errSupport
	}
	r, err := s.check(ctx, p, in)
	if err != nil {
		return api.ClickfixConsent{}, err
	}
	out := api.ClickfixConsent{OrganizationId: r.organization, OrganizationName: r.name, Test: r.client.ID == clientDev}
	out.Workspace.Id = tenant.ID(ctx)
	if out.Workspace.Name, err = s.q.TenantName(ctx); err != nil {
		return out, err
	}
	if out.InPlan, err = s.inPlan(ctx); err != nil {
		return out, err
	}
	if out.Numbers, err = numbers(ctx, s.q); err != nil {
		return out, err
	}
	old, err := s.q.ActiveClickfixConnectionOf(ctx, db.ActiveClickfixConnectionOfParams{OrganizationID: r.organization})
	switch {
	case err == nil:
		out.Replaces = true
		cur, err := s.q.ListClickfixNumbers(ctx, old.ConnectionID)
		if err != nil {
			return out, err
		}
		n := numbersToAPI(cur)
		out.Current = &n
		for i := range out.Numbers {
			if id := out.Numbers[i].ConnectionId; id != nil && *id == old.ConnectionID {
				out.Numbers[i].InUse = false
			}
		}
	case !isNoRows(err):
		return out, err
	}
	if out.Installed, err = s.installed(ctx, s.q); err != nil || out.Installed {
		return out, err
	}
	if in.RequestId != nil {
		out.RequestId = in.RequestId
		return out, nil
	}
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if err := q.DeleteOpenClickfixRequests(ctx, p.ID); err != nil {
			return err
		}
		row, err := q.InsertClickfixRequest(ctx, db.InsertClickfixRequestParams{UserID: p.ID, ClientID: r.client.ID, RedirectUri: r.client.RedirectURI,
			State: r.state, CodeChallenge: r.challenge, OrganizationID: r.organization, OrganizationName: r.name, ExpiresAt: s.o.Now().Add(requestTTL)})
		out.RequestId = &row.ID
		return err
	})
	return out, err
}

var errSupport = apperr.Forbidden("SUPPORT_SESSION_NOT_ALLOWED", "Support sessions cannot connect apps")

// Decide approves or refuses a connect request and answers where the
// browser goes.
func (s *Service) Decide(ctx context.Context, in api.ClickfixConnectDecision) (string, error) {
	p := principal.From(ctx)
	if p.Support != nil {
		return "", errSupport
	}
	r, err := s.check(ctx, p, in.Request)
	if err != nil {
		return "", err
	}
	if !in.Approve {
		return s.back(r, url.Values{"error": {"access_denied"}}), s.q.DeleteOpenClickfixRequests(ctx, p.ID)
	}
	if ok, err := s.inPlan(ctx); err != nil {
		return "", err
	} else if !ok {
		return "", apperr.Forbidden("FEATURE_NOT_IN_PLAN", "Your plan does not include the Public API and webhooks.")
	}
	var given []api.ClickfixNumberChoice
	if in.Numbers != nil {
		given = *in.Numbers
	}
	code, err := crypto.NewToken(codePrefix + strings.ReplaceAll(tenant.ID(ctx).String(), "-", "") + "_")
	if err != nil {
		return "", err
	}
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if ok, err := s.installed(ctx, q); err != nil {
			return err
		} else if !ok {
			return apperr.Conflict("NOT_INSTALLED", "Install the extension first.")
		}
		// The connection it replaces gives its numbers over.
		replaced := uuid.Nil
		if old, err := q.ActiveClickfixConnectionOf(ctx, db.ActiveClickfixConnectionOfParams{OrganizationID: r.organization}); err == nil {
			replaced = old.ConnectionID
		} else if !isNoRows(err) {
			return err
		}
		list, err := choices(ctx, q, given, replaced)
		if err != nil {
			return err
		}
		b, err := json.Marshal(list)
		if err != nil {
			return err
		}
		if err := q.DeleteOpenClickfixRequests(ctx, p.ID); err != nil {
			return err
		}
		if err := q.InsertClickfixCode(ctx, db.InsertClickfixCodeParams{UserID: p.ID, ClientID: r.client.ID, RedirectUri: r.client.RedirectURI,
			State: r.state, CodeChallenge: r.challenge, OrganizationID: r.organization, OrganizationName: r.name, Choice: b,
			CodeHash: crypto.HashToken(code), ExpiresAt: s.o.Now().Add(codeTTL)}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "clickfix.approve", EntityType: "clickfix_connection",
			Changes: map[string]any{"organization": r.name, "organization_id": r.organization, "numbers": list}})
	})
	if err != nil {
		return "", err
	}
	return s.back(r, url.Values{"code": {code}}), nil
}

var (
	errInvalidClient = &apperr.Error{Status: http.StatusUnauthorized, Code: "invalid_client", Message: "Unknown client or wrong client secret"}
	errInvalidGrant  = &apperr.Error{Status: http.StatusBadRequest, Code: "invalid_grant", Message: "The code is invalid, expired or already used"}
)

func pkceMatches(verifier, challenge string) bool {
	sum := sha256.Sum256([]byte(verifier))
	return subtle.ConstantTimeCompare([]byte(base64.RawURLEncoding.EncodeToString(sum[:])), []byte(challenge)) == 1
}

func codeWorkspace(code string) (uuid.UUID, bool) {
	rest, ok := strings.CutPrefix(code, codePrefix)
	if !ok || len(rest) < 34 || rest[32] != '_' {
		return uuid.Nil, false
	}
	id, err := uuid.Parse(rest[:32])
	return id, err == nil && id != uuid.Nil
}

// Exchange turns a code into the connection and its API key. The
// connection waits for its activation.
func (s *Service) Exchange(ctx context.Context, in api.ConnectTokenRequest) (api.ConnectToken, error) {
	var out api.ConnectToken
	c, ok := s.client(in.ClientId)
	want, got := sha256.Sum256([]byte(c.Secret)), sha256.Sum256([]byte(in.ClientSecret))
	if match := subtle.ConstantTimeCompare(want[:], got[:]) == 1; !ok || !match {
		return out, errInvalidClient
	}
	ws, ok := codeWorkspace(in.Code)
	if !ok || !c.allowed(ws) {
		return out, errInvalidGrant
	}
	info, err := s.o.Tenants.ByID(ctx, ws)
	if errors.Is(err, tenant.ErrSuspended) || errors.Is(err, tenant.ErrUnknownHost) {
		return out, errInvalidGrant
	}
	if err != nil {
		return out, err
	}
	ctx = tenant.Enter(ctx, info.ID)
	var replayed *uuid.UUID
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		r, err := q.LockClickfixCode(ctx, crypto.HashToken(in.Code))
		if isNoRows(err) {
			return errInvalidGrant
		}
		if err != nil {
			return err
		}
		if r.ClientID != c.ID || r.RedirectUri != in.RedirectUri || !pkceMatches(in.CodeVerifier, r.CodeChallenge) {
			return errInvalidGrant
		}
		if r.UsedAt != nil {
			replayed = r.ConnectionID
			return errInvalidGrant
		}
		if !s.o.Now().Before(r.ExpiresAt) {
			return errInvalidGrant
		}
		if ok, err := s.installed(ctx, q); err != nil {
			return err
		} else if !ok {
			return errInvalidGrant // removed since the approval
		}
		var list []choice
		if err := json.Unmarshal(r.Choice, &list); err != nil {
			return err
		}
		row, err := q.InsertClickfixConnectionRow(ctx, db.InsertClickfixConnectionRowParams{Name: r.OrganizationName, CreatedBy: &r.UserID})
		if err != nil {
			return err
		}
		conn, err := q.InsertClickfixConnection(ctx, db.InsertClickfixConnectionParams{ConnectionID: row.ID, ClientID: c.ID, OrganizationID: r.OrganizationID,
			OrganizationName: r.OrganizationName, ActivateBefore: s.o.Now().Add(activateTTL)})
		if err != nil {
			return err
		}
		have, err := q.ListClickfixPhoneNumbers(ctx)
		if err != nil {
			return err
		}
		opened := 0
		for _, n := range list {
			if !slices.ContainsFunc(have, func(h db.ListClickfixPhoneNumbersRow) bool { return h.ID == n.ID }) {
				continue // deleted since the approval
			}
			opened++
			if err := q.InsertClickfixNumber(ctx, db.InsertClickfixNumberParams{ConnectionID: row.ID, PhoneNumberID: n.ID, AiReplies: n.AIReplies,
				Automations: n.Automations}); err != nil {
				return err
			}
		}
		if opened == 0 {
			return errInvalidGrant
		}
		secret, err := crypto.NewToken(identity.LiveKeyPrefix)
		if err != nil {
			return err
		}
		name := []rune("ClickFix · " + r.OrganizationName)
		k, err := q.InsertConnectionApiKey(ctx, db.InsertConnectionApiKeyParams{Name: string(name[:min(len(name), 100)]),
			Prefix: secret[:len(identity.LiveKeyPrefix)+6], KeyHash: crypto.HashToken(secret), Scopes: scopes, CreatedBy: &r.UserID, ConnectionID: row.ID})
		if err != nil {
			return err
		}
		if err := q.UseClickfixCode(ctx, db.UseClickfixCodeParams{ID: r.ID, ConnectionID: &row.ID}); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "api_key.create", EntityType: "api_key", EntityID: &k.ID,
			Changes: map[string]any{"name": k.Name, "scopes": scopes, "connection": row.ID}}); err != nil {
			return err
		}
		out = api.ConnectToken{ConnectionId: row.ID, ApiKey: secret, ApiBase: s.o.Origin + "/api/v1", OrganizationId: r.OrganizationID, Scopes: scopes,
			SettingsVersion: conn.SettingsVersion}
		out.Workspace.Id = info.ID
		out.Workspace.Name, err = q.TenantName(ctx)
		return err
	})
	if replayed != nil {
		// A code used twice may have been stolen: what the first use gave
		// ends (RFC 6749 §4.1.2).
		if rerr := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
			if err := lock(ctx, tx); err != nil {
				return err
			}
			c, err := q.LockClickfixConnection(ctx, *replayed)
			if isNoRows(err) {
				return nil
			}
			if err != nil {
				return err
			}
			return s.end(ctx, tx, q, c, reasonDisconnected)
		}); rerr != nil {
			return api.ConnectToken{}, rerr
		}
	}
	if err != nil {
		return api.ConnectToken{}, err
	}
	return out, nil
}
