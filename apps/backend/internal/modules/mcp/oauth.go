package mcp

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// oauthError is an RFC 6749 §5.2 error response.
type oauthError struct {
	status      int
	Code        string `json:"error"`
	Description string `json:"error_description,omitempty"`
}

func (e *oauthError) Error() string { return e.Code + ": " + e.Description }

func oerr(status int, code, desc string) *oauthError {
	return &oauthError{status: status, Code: code, Description: desc}
}

var (
	errInvalidClient = oerr(http.StatusUnauthorized, "invalid_client", "Unknown client or wrong client credentials")
	errInvalidGrant  = oerr(http.StatusBadRequest, "invalid_grant", "The code or refresh token is invalid, expired, used or revoked")
)

// writeJSON writes an OAuth/metadata response (not the API envelope).
func writeJSON(w http.ResponseWriter, status int, v any) {
	h := w.Header()
	h.Set("Content-Type", "application/json")
	h.Set("Cache-Control", "no-store")
	h.Set("Pragma", "no-cache")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func (s *Service) writeOAuthError(w http.ResponseWriter, r *http.Request, err error) {
	var oe *oauthError
	if !errors.As(err, &oe) {
		s.o.Logger.ErrorContext(r.Context(), "oauth", "err", err)
		oe = oerr(http.StatusInternalServerError, "server_error", "Something went wrong")
	}
	if oe.status == http.StatusUnauthorized {
		w.Header().Set("WWW-Authenticate", `Basic realm="messora"`)
	}
	writeJSON(w, oe.status, oe)
}

// CORS lets browser-based MCP clients discover and use the server: every
// response here is either public metadata or protected by a bearer token
// or client credentials, never by cookies.
func CORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Access-Control-Allow-Origin", "*")
		h.Set("Access-Control-Allow-Headers", "Authorization, Content-Type, Mcp-Session-Id, MCP-Protocol-Version, Last-Event-ID")
		h.Set("Access-Control-Expose-Headers", "WWW-Authenticate, Mcp-Session-Id, MCP-Protocol-Version")
		h.Set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
		if r.Method == http.MethodOptions {
			h.Set("Access-Control-Max-Age", "600")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// ResourceMetadata serves the protected resource metadata (RFC 9728) of
// the MCP endpoint at /.well-known/oauth-protected-resource[/mcp].
func (s *Service) ResourceMetadata(w http.ResponseWriter, r *http.Request) {
	if !s.serves(r.Context()) {
		http.NotFound(w, r)
		return
	}
	origin := s.origin(r.Context())
	name := "Messora"
	if s.adminHost(r.Context()) {
		name = "Messora Admin"
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"resource":                 origin + EndpointPath,
		"authorization_servers":    []string{origin},
		"scopes_supported":         s.scopes(r.Context()),
		"bearer_methods_supported": []string{"header"},
		"resource_name":            name,
	})
}

// AuthorizationServerMetadata serves RFC 8414 metadata at
// /.well-known/oauth-authorization-server.
func (s *Service) AuthorizationServerMetadata(w http.ResponseWriter, r *http.Request) {
	if !s.serves(r.Context()) {
		http.NotFound(w, r)
		return
	}
	origin := s.origin(r.Context())
	methods := []string{"none", "client_secret_post", "client_secret_basic"}
	writeJSON(w, http.StatusOK, map[string]any{
		"issuer":                                         origin,
		"authorization_endpoint":                         origin + AuthorizePath,
		"token_endpoint":                                 origin + TokenPath,
		"registration_endpoint":                          origin + RegisterPath,
		"revocation_endpoint":                            origin + RevokePath,
		"scopes_supported":                               s.scopes(r.Context()),
		"response_types_supported":                       []string{"code"},
		"response_modes_supported":                       []string{"query"},
		"grant_types_supported":                          []string{"authorization_code", "refresh_token"},
		"code_challenge_methods_supported":               []string{"S256"},
		"token_endpoint_auth_methods_supported":          methods,
		"revocation_endpoint_auth_methods_supported":     methods,
		"authorization_response_iss_parameter_supported": true,
		"client_id_metadata_document_supported":          true,
	})
}

// perAddress limits one client address (registration, tokens).
func (s *Service) perAddress(r *http.Request, name string, lim ratelimit.Limit) error {
	ip := principal.Meta(r.Context()).IP
	if s.o.Limiter == nil || !ip.IsValid() {
		return nil
	}
	res, err := s.o.Limiter.AllowRaw(r.Context(), tenant.GlobalRedisKey("rl:oauth:"+name+":"+ip.String()), lim)
	if err != nil || res.Allowed {
		return nil
	}
	return oerr(http.StatusTooManyRequests, "slow_down", "Too many requests from this address")
}

// registration is the client metadata of RFC 7591 §2 that Messora keeps.
type registration struct {
	RedirectURIs            []string `json:"redirect_uris"`
	TokenEndpointAuthMethod string   `json:"token_endpoint_auth_method"`
	GrantTypes              []string `json:"grant_types"`
	ResponseTypes           []string `json:"response_types"`
	ClientName              string   `json:"client_name"`
	ClientURI               string   `json:"client_uri"`
	LogoURI                 string   `json:"logo_uri"`
	Scope                   string   `json:"scope"`
	SoftwareID              string   `json:"software_id"`
	SoftwareVersion         string   `json:"software_version"`
}

func regErr(code, desc string) *oauthError { return oerr(http.StatusBadRequest, code, desc) }

// Register is dynamic client registration (RFC 7591): open, as MCP
// clients register themselves; what a client may do is decided by a
// member on the consent screen.
func (s *Service) Register(w http.ResponseWriter, r *http.Request) {
	if !s.serves(r.Context()) {
		http.NotFound(w, r)
		return
	}
	if err := s.perAddress(r, "register", ratelimit.Limit{Rate: registrationsPerHour, Burst: registrationsPerHour, Period: 3600e9}); err != nil {
		s.writeOAuthError(w, r, err)
		return
	}
	var m registration
	if err := json.NewDecoder(io.LimitReader(r.Body, maxRegistrationBody)).Decode(&m); err != nil {
		s.writeOAuthError(w, r, regErr("invalid_client_metadata", "The body must be a JSON object of client metadata"))
		return
	}
	c, secret, err := s.register(r.Context(), m)
	if err != nil {
		s.writeOAuthError(w, r, err)
		return
	}
	out := map[string]any{
		"client_id":                  c.ClientID,
		"client_id_issued_at":        c.CreatedAt.Unix(),
		"client_name":                c.Name,
		"redirect_uris":              c.RedirectUris,
		"token_endpoint_auth_method": c.AuthMethod,
		"grant_types":                []string{"authorization_code", "refresh_token"},
		"response_types":             []string{"code"},
		"scope":                      strings.Join(s.scopes(r.Context()), " "),
	}
	if secret != "" {
		out["client_secret"] = secret
		out["client_secret_expires_at"] = 0
	}
	for k, v := range map[string]*string{"client_uri": c.ClientUri, "logo_uri": c.LogoUri, "software_id": c.SoftwareID, "software_version": c.SoftwareVersion} {
		if v != nil {
			out[k] = *v
		}
	}
	writeJSON(w, http.StatusCreated, out)
}

func (s *Service) register(ctx context.Context, m registration) (db.OauthClient, string, error) {
	if len(m.RedirectURIs) == 0 || len(m.RedirectURIs) > 10 {
		return db.OauthClient{}, "", regErr("invalid_redirect_uri", "Give one to ten redirect_uris")
	}
	for _, u := range m.RedirectURIs {
		if !validRedirectURI(u) {
			return db.OauthClient{}, "", regErr("invalid_redirect_uri", "Redirect addresses must be https, http to localhost or an app scheme, without a fragment: "+u)
		}
	}
	method := m.TokenEndpointAuthMethod
	if method == "" {
		method = "client_secret_basic" // RFC 7591 §2
	}
	if method != "none" && method != "client_secret_post" && method != "client_secret_basic" {
		return db.OauthClient{}, "", regErr("invalid_client_metadata", "token_endpoint_auth_method must be none, client_secret_post or client_secret_basic")
	}
	if msg := m.unsupportedGrant(); msg != "" {
		return db.OauthClient{}, "", regErr("invalid_client_metadata", msg)
	}
	name, opt := m.clientName(), m.optionalFields()
	clientID, err := crypto.NewToken(clientIDPrefix)
	if err != nil {
		return db.OauthClient{}, "", err
	}
	var secret string
	var secretHash []byte
	if method != "none" {
		if secret, err = crypto.NewToken(clientSecretPrefix); err != nil {
			return db.OauthClient{}, "", err
		}
		secretHash = crypto.HashToken(secret)
	}
	brand := strPtr(RecogniseClient(name, m.RedirectURIs).Brand)
	var ip = principal.Meta(ctx).IP
	ipp := &ip
	if !ip.IsValid() {
		ipp = nil
	}
	c, err := s.q.InsertOAuthClient(ctx, db.InsertOAuthClientParams{ClientID: clientID, SecretHash: secretHash, AuthMethod: method, Name: name,
		ClientUri: opt.clientURI, LogoUri: opt.logoURI, RedirectUris: m.RedirectURIs,
		SoftwareID: opt.softwareID, SoftwareVersion: opt.softwareVersion, Brand: brand, RegisteredIp: ipp})
	return c, secret, err
}

// unsupportedGrant says why the listed grant or response types leave
// nothing Messora serves, or "" (none listed means the defaults, which it
// serves). Extra types the client also lists are ignored rather than
// refused (RFC 7591 §2 lets the server serve a subset): claude.ai's
// metadata document, for one, adds the jwt-bearer grant. The token
// endpoint still answers only authorization_code and refresh_token.
func (m registration) unsupportedGrant() string {
	if len(m.GrantTypes) > 0 && !slices.Contains(m.GrantTypes, "authorization_code") {
		return "The authorization_code grant must be listed: Messora serves only authorization_code and refresh_token"
	}
	if len(m.ResponseTypes) > 0 && !slices.Contains(m.ResponseTypes, "code") {
		return "The code response type must be listed: Messora serves only code"
	}
	return ""
}

// clientName is the name shown for the client.
func (m registration) clientName() string {
	name := strings.TrimSpace(m.ClientName)
	if name == "" {
		name = "MCP client"
	}
	if len([]rune(name)) > 200 {
		name = string([]rune(name)[:200])
	}
	return name
}

// clientFields are the optional metadata kept: too long or (for
// addresses) non-https values are dropped rather than refused.
type clientFields struct {
	clientURI, logoURI, softwareID, softwareVersion *string
}

func (m registration) optionalFields() clientFields {
	optional := func(v string, max int, isURL bool) *string {
		v = strings.TrimSpace(v)
		if v == "" || len(v) > max {
			return nil
		}
		if isURL {
			u, err := url.Parse(v)
			if err != nil || u.Scheme != "https" || u.Host == "" {
				return nil
			}
		}
		return &v
	}
	return clientFields{clientURI: optional(m.ClientURI, 500, true), logoURI: optional(m.LogoURI, 500, true),
		softwareID: optional(m.SoftwareID, 200, false), softwareVersion: optional(m.SoftwareVersion, 100, false)}
}

// authenticateClient finds the calling client of the token and revocation
// endpoints by its registered method.
func (s *Service) authenticateClient(ctx context.Context, r *http.Request) (db.OauthClient, error) {
	id, secret, basic := r.BasicAuth()
	if basic {
		var err1, err2 error
		id, err1 = url.QueryUnescape(id)
		secret, err2 = url.QueryUnescape(secret)
		if err1 != nil || err2 != nil {
			return db.OauthClient{}, errInvalidClient
		}
	} else {
		id, secret = r.PostForm.Get("client_id"), r.PostForm.Get("client_secret")
	}
	if id == "" || len(id) > maxClientIDLength {
		return db.OauthClient{}, errInvalidClient
	}
	// A metadata document client is the row its last fetch stored: the
	// token and revocation endpoints never fetch (they are unauthenticated
	// for public clients, and nothing in the document matters here; the
	// code is bound to the redirect address checked at consent).
	c, err := s.q.GetOAuthClient(ctx, id)
	if isNoRows(err) {
		return db.OauthClient{}, errInvalidClient
	}
	if err != nil {
		return db.OauthClient{}, err
	}
	switch c.AuthMethod {
	case "none":
		if secret != "" && !basic {
			return db.OauthClient{}, errInvalidClient
		}
	default:
		if secret == "" || c.SecretHash == nil || subtle.ConstantTimeCompare(crypto.HashToken(secret), c.SecretHash) != 1 {
			return db.OauthClient{}, errInvalidClient
		}
	}
	_ = s.q.TouchOAuthClient(ctx, c.ID)
	return c, nil
}

// tokenResponse is RFC 6749 §5.1.
type tokenResponse struct {
	AccessToken  string `json:"access_token"`
	TokenType    string `json:"token_type"`
	ExpiresIn    int    `json:"expires_in"`
	RefreshToken string `json:"refresh_token"`
	Scope        string `json:"scope"`
}

// Token is the token endpoint: the authorization_code (PKCE S256) and
// refresh_token grants.
func (s *Service) Token(w http.ResponseWriter, r *http.Request) {
	if !s.serves(r.Context()) {
		http.NotFound(w, r)
		return
	}
	if err := s.perAddress(r, "token", ratelimit.PerMinute(tokenRequestsPerMin)); err != nil {
		s.writeOAuthError(w, r, err)
		return
	}
	if r.Method != http.MethodPost {
		s.writeOAuthError(w, r, oerr(http.StatusMethodNotAllowed, "invalid_request", "Use POST"))
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxTokenRequestBody)
	if err := r.ParseForm(); err != nil {
		s.writeOAuthError(w, r, oerr(http.StatusBadRequest, "invalid_request", "The body must be application/x-www-form-urlencoded"))
		return
	}
	ctx := r.Context()
	client, err := s.authenticateClient(ctx, r)
	if err != nil {
		s.writeOAuthError(w, r, err)
		return
	}
	var out tokenResponse
	admin := s.adminHost(ctx)
	switch r.PostForm.Get("grant_type") {
	case "authorization_code":
		if admin {
			out, err = s.adminExchangeCode(ctx, client, r.PostForm)
		} else {
			out, err = s.exchangeCode(ctx, client, r.PostForm)
		}
	case "refresh_token":
		if admin {
			out, err = s.adminRefresh(ctx, client, r.PostForm)
		} else {
			out, err = s.refresh(ctx, client, r.PostForm)
		}
	case "":
		err = oerr(http.StatusBadRequest, "invalid_request", "grant_type is required")
	default:
		err = oerr(http.StatusBadRequest, "unsupported_grant_type", "Use authorization_code or refresh_token")
	}
	if err != nil {
		s.writeOAuthError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

// pkceMatches checks an S256 code verifier (RFC 7636 §4.6).
func pkceMatches(verifier, challenge string) bool {
	if len(verifier) < 43 || len(verifier) > 128 {
		return false
	}
	for _, c := range verifier {
		if (c < 'A' || c > 'Z') && (c < 'a' || c > 'z') && (c < '0' || c > '9') && c != '-' && c != '.' && c != '_' && c != '~' {
			return false
		}
	}
	sum := sha256.Sum256([]byte(verifier))
	return subtle.ConstantTimeCompare([]byte(base64.RawURLEncoding.EncodeToString(sum[:])), []byte(challenge)) == 1
}

func (s *Service) exchangeCode(ctx context.Context, client db.OauthClient, f url.Values) (tokenResponse, error) {
	code := f.Get("code")
	tid, ok := tokenTenant(code, codePrefix)
	if !ok {
		return tokenResponse{}, errInvalidGrant
	}
	ctx, ok, err := s.enterTokenTenant(ctx, tid)
	if err != nil {
		return tokenResponse{}, err
	}
	if !ok {
		return tokenResponse{}, errInvalidGrant
	}
	var out tokenResponse
	replayed := uuid.Nil
	err = s.tx(ctx, func(q *db.Queries) error {
		c, err := q.GetOAuthCodeForUpdate(ctx, crypto.HashToken(code))
		if isNoRows(err) {
			return errInvalidGrant
		}
		if err != nil {
			return err
		}
		if c.UsedAt != nil {
			// A code used twice: the tokens it gave are revoked
			// (RFC 6749 §4.1.2), after this transaction.
			replayed = c.GrantID
			return errInvalidGrant
		}
		if !s.now().Before(c.ExpiresAt) {
			return errInvalidGrant
		}
		g, err := q.GetOAuthGrant(ctx, c.GrantID)
		if err != nil {
			return err
		}
		if g.ClientID != client.ID || g.RevokedAt != nil {
			return errInvalidGrant
		}
		if f.Get("redirect_uri") != c.RedirectUri {
			return oerr(http.StatusBadRequest, "invalid_grant", "redirect_uri does not match the authorization request")
		}
		if !pkceMatches(f.Get("code_verifier"), c.CodeChallenge) {
			return oerr(http.StatusBadRequest, "invalid_grant", "The PKCE code_verifier does not match")
		}
		if res := f.Get("resource"); res != "" && strings.TrimSuffix(res, "/") != c.Resource {
			return oerr(http.StatusBadRequest, "invalid_target", "The resource does not match the authorization request")
		}
		if err := q.UseOAuthCode(ctx, c.CodeHash); err != nil {
			return err
		}
		if _, err := s.o.Members.MemberPrincipal(ctx, g.UserID); err != nil {
			return errInvalidGrant
		}
		// The app may have been approved again, with fewer packs, since
		// this code was given.
		scopes := stillGranted(c.Scopes, g.Scopes)
		if len(scopes) == 0 {
			return errInvalidGrant
		}
		out, err = s.issue(ctx, q, tid, g.ID, scopes)
		return err
	})
	if replayed != uuid.Nil {
		_, _ = s.q.RevokeOAuthGrantTokens(ctx, replayed)
	}
	return out, err
}

func (s *Service) refresh(ctx context.Context, client db.OauthClient, f url.Values) (tokenResponse, error) {
	token := f.Get("refresh_token")
	tid, ok := tokenTenant(token, refreshTokenPrefix)
	if !ok {
		return tokenResponse{}, errInvalidGrant
	}
	ctx, ok, err := s.enterTokenTenant(ctx, tid)
	if err != nil {
		return tokenResponse{}, err
	}
	if !ok {
		return tokenResponse{}, errInvalidGrant
	}
	var out tokenResponse
	reused := uuid.Nil
	err = s.tx(ctx, func(q *db.Queries) error {
		t, err := q.GetOAuthTokenForUpdate(ctx, crypto.HashToken(token))
		if isNoRows(err) {
			return errInvalidGrant
		}
		if err != nil {
			return err
		}
		if t.Kind != "refresh" || t.ClientUuid != client.ID || t.GrantRevokedAt != nil || t.RevokedAt != nil {
			return errInvalidGrant
		}
		if t.UsedAt != nil {
			// A rotated refresh token came back: someone else may hold the
			// chain. Every token of the connection ends (OAuth 2.1 §4.3.1).
			reused = t.GrantID
			return errInvalidGrant
		}
		if !s.now().Before(t.ExpiresAt) {
			return errInvalidGrant
		}
		if res := f.Get("resource"); res != "" && strings.TrimSuffix(res, "/") != t.Resource {
			return oerr(http.StatusBadRequest, "invalid_target", "The resource does not match the connection")
		}
		scopes := t.Scopes
		if sc := strings.Fields(f.Get("scope")); len(sc) > 0 {
			for _, x := range sc {
				if !slices.Contains(t.Scopes, x) {
					return oerr(http.StatusBadRequest, "invalid_scope", "A refresh cannot widen the granted scopes")
				}
			}
			scopes = sc
		}
		// A client may repeat the scopes it was first given: it gets those
		// the connection still has, and the answer's scope says which.
		if scopes = stillGranted(scopes, t.GrantScopes); len(scopes) == 0 {
			return errInvalidGrant
		}
		if err := q.UseOAuthRefreshToken(ctx, t.ID); err != nil {
			return err
		}
		if _, err := s.o.Members.MemberPrincipal(ctx, t.UserID); err != nil {
			return errInvalidGrant
		}
		out, err = s.issue(ctx, q, tid, t.GrantID, scopes)
		return err
	})
	if reused != uuid.Nil {
		if err := s.tx(ctx, func(q *db.Queries) error {
			if _, err := q.RevokeOAuthGrantTokens(ctx, reused); err != nil {
				return err
			}
			return audit.Record(ctx, q, audit.Entry{Action: refreshReuseAction, EntityType: connectionEntity, EntityID: &reused,
				Changes: map[string]any{"client": client.Name}})
		}); err != nil {
			s.o.Logger.ErrorContext(ctx, "revoke reused refresh token", "err", err)
		}
	}
	return out, err
}

// stillGranted are the packs of scopes (a code's or a token's) that the
// connection has now. Approving an app again replaces the connection's
// packs: fewer apply at once to everything the app already holds, more
// reach it only through the tokens of its new authorization.
func stillGranted(scopes, grant []string) []string {
	out := make([]string, 0, len(scopes))
	for _, sc := range scopes {
		if slices.Contains(grant, sc) {
			out = append(out, sc)
		}
	}
	return out
}

// issue creates an access and a refresh token of grant within q's
// transaction.
func (s *Service) issue(ctx context.Context, q *db.Queries, tid, grantID uuid.UUID, scopes []string) (tokenResponse, error) {
	access, err := crypto.NewToken(tokenPrefix(accessTokenPrefix, tid))
	if err != nil {
		return tokenResponse{}, err
	}
	refresh, err := crypto.NewToken(tokenPrefix(refreshTokenPrefix, tid))
	if err != nil {
		return tokenResponse{}, err
	}
	now := s.now()
	if _, err := q.InsertOAuthToken(ctx, db.InsertOAuthTokenParams{GrantID: grantID, Kind: "access", TokenHash: crypto.HashToken(access),
		Scopes: scopes, ExpiresAt: now.Add(accessTokenTTL)}); err != nil {
		return tokenResponse{}, err
	}
	if _, err := q.InsertOAuthToken(ctx, db.InsertOAuthTokenParams{GrantID: grantID, Kind: "refresh", TokenHash: crypto.HashToken(refresh),
		Scopes: scopes, ExpiresAt: now.Add(refreshTokenTTL)}); err != nil {
		return tokenResponse{}, err
	}
	if err := q.DeleteExpiredOAuthTokens(ctx, grantID); err != nil {
		return tokenResponse{}, err
	}
	if err := q.DeleteExpiredOAuthCodes(ctx, grantID); err != nil {
		return tokenResponse{}, err
	}
	return tokenResponse{AccessToken: access, TokenType: "Bearer", ExpiresIn: int(accessTokenTTL.Seconds()), RefreshToken: refresh,
		Scope: strings.Join(scopes, " ")}, nil
}

// Revoke is token revocation (RFC 7009): an access token ends alone, a
// refresh token ends every token of its connection. Unknown tokens answer
// 200 as well.
func (s *Service) Revoke(w http.ResponseWriter, r *http.Request) {
	if !s.serves(r.Context()) {
		http.NotFound(w, r)
		return
	}
	if err := s.perAddress(r, "token", ratelimit.PerMinute(tokenRequestsPerMin)); err != nil {
		s.writeOAuthError(w, r, err)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxTokenRequestBody)
	if r.Method != http.MethodPost || r.ParseForm() != nil {
		s.writeOAuthError(w, r, oerr(http.StatusBadRequest, "invalid_request", "POST the token as application/x-www-form-urlencoded"))
		return
	}
	ctx := r.Context()
	client, err := s.authenticateClient(ctx, r)
	if err != nil {
		s.writeOAuthError(w, r, err)
		return
	}
	token := r.PostForm.Get("token")
	revoke := s.revokeToken
	if s.adminHost(ctx) {
		revoke = s.adminRevokeToken
	}
	if err := revoke(ctx, client, token); err != nil {
		s.writeOAuthError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusOK)
}

func (s *Service) revokeToken(ctx context.Context, client db.OauthClient, token string) error {
	prefix := accessTokenPrefix
	if strings.HasPrefix(token, refreshTokenPrefix) {
		prefix = refreshTokenPrefix
	}
	tid, ok := tokenTenant(token, prefix)
	if !ok {
		return nil
	}
	ctx, ok, err := s.enterTokenTenant(ctx, tid)
	if err != nil || !ok {
		return err
	}
	return s.tx(ctx, func(q *db.Queries) error {
		t, err := q.GetOAuthTokenForUpdate(ctx, crypto.HashToken(token))
		if isNoRows(err) {
			return nil
		}
		if err != nil {
			return err
		}
		if t.ClientUuid != client.ID {
			return nil // another client's token: nothing happens (RFC 7009 §2.1)
		}
		if t.Kind == "refresh" {
			_, err = q.RevokeOAuthGrantTokens(ctx, t.GrantID)
			return err
		}
		return q.RevokeOAuthToken(ctx, t.ID)
	})
}

// GateHosts serves the MCP and OAuth paths at workspace addresses (a
// company's own address and the shared app host) and at the admin host
// (the admin gate); the marketing domain and other hosts answer 404.
func GateHosts(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch tenant.HostKindOf(r.Context()) {
		case tenant.HostTenant, tenant.HostShared, tenant.HostAdmin:
			next.ServeHTTP(w, r)
		default:
			http.NotFound(w, r)
		}
	})
}

// adminHost reports a request at the admin host (the admin gate).
func (s *Service) adminHost(ctx context.Context) bool {
	return tenant.HostKindOf(ctx) == tenant.HostAdmin
}

// serves reports whether ctx's host has a gate: the admin host only with
// the admin gate configured.
func (s *Service) serves(ctx context.Context) bool {
	return !s.adminHost(ctx) || s.o.AdminCatalogue != nil && s.o.Admins != nil
}

// scopes are the OAuth scopes offered at ctx's host.
func (s *Service) scopes(ctx context.Context) []string {
	if s.adminHost(ctx) {
		return []string{AdminScope}
	}
	return CategoryKeys()
}
