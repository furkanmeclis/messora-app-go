package mcp

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"mime"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
)

// Client ID Metadata Documents (draft-ietf-oauth-client-id-metadata-
// document, the MCP authorization spec): a client whose client_id is an
// https URL needs no registration; the URL serves its metadata, fetched
// when a member opens the consent screen.
const (
	// maxClientIDLength bounds any client_id (a URL is longer than a
	// generated mcp_ ID; the column allows 500).
	maxClientIDLength = 500
	// maxMetadataBytes caps a document: ten 500-character redirect
	// addresses and the rest of the metadata fit with room to spare.
	maxMetadataBytes = 16 << 10
	metadataTimeout  = 5 * time.Second
	// A document is cached as its Cache-Control or Expires says, within
	// these bounds; without either header for metadataDefaultTTL.
	metadataMinTTL     = 30 * time.Second
	metadataMaxTTL     = 24 * time.Hour
	metadataDefaultTTL = 5 * time.Minute
	maxCachedDocuments = 1000
)

// isMetadataClientID reports a client_id that names a metadata document.
// Registered clients get generated mcp_ IDs, so they never look like one.
func isMetadataClientID(id string) bool { return strings.HasPrefix(id, "https://") }

// metadataError is why a metadata document cannot be used; the consent
// page shows it.
type metadataError struct{ reason string }

func (e *metadataError) Error() string { return "client metadata document: " + e.reason }

func metaErr(format string, a ...any) *metadataError {
	return &metadataError{reason: fmt.Sprintf(format, a...)}
}

// checkMetadataURL applies the URL rules of a client_id that names a
// document: https, a host and a path, no user info, fragment, query or
// dot segments. Whether the host may be reached is the fetching client's
// decision (safehttp, again when the socket is dialled).
func checkMetadataURL(raw string) error {
	if len(raw) > maxClientIDLength {
		return metaErr("the client_id URL is longer than %d characters", maxClientIDLength)
	}
	u, err := url.Parse(raw)
	switch {
	case err != nil:
		return metaErr("the client_id is not a valid URL")
	case u.Scheme != "https" || u.Opaque != "" || u.Host == "" || u.Hostname() == "":
		return metaErr("the client_id must be an https URL with a host")
	case u.User != nil || strings.Contains(u.Host, "@"):
		return metaErr("the client_id URL must not contain a user name or password")
	case u.Fragment != "" || strings.Contains(raw, "#"):
		return metaErr("the client_id URL must not contain a fragment")
	case u.RawQuery != "" || strings.Contains(raw, "?"):
		return metaErr("the client_id URL must not contain a query")
	case u.Path == "" || u.Path == "/":
		return metaErr("the client_id URL must contain a path")
	}
	for _, seg := range strings.Split(u.EscapedPath(), "/") {
		if s, err := url.PathUnescape(seg); err != nil || s == "." || s == ".." {
			return metaErr("the client_id URL must not contain dot segments")
		}
	}
	return nil
}

// clientDocument is a Client ID Metadata Document: client metadata as in
// dynamic registration, plus the client_id itself. A secret has no place
// in a public document; its presence means a misconfigured client.
type clientDocument struct {
	registration
	ClientID              string          `json:"client_id"`
	ClientSecret          json.RawMessage `json:"client_secret"`
	ClientSecretExpiresAt json.RawMessage `json:"client_secret_expires_at"`
}

// validate checks a document fetched from clientID.
func (d clientDocument) validate(clientID string) error {
	if d.ClientID != clientID {
		return metaErr("its client_id %q is not the URL it was fetched from", truncate(d.ClientID, 100))
	}
	if d.ClientSecret != nil || d.ClientSecretExpiresAt != nil {
		return metaErr("it must not contain a client_secret")
	}
	// Only public clients: private_key_jwt is not supported.
	if m := d.TokenEndpointAuthMethod; m != "" && m != "none" {
		return metaErr("token_endpoint_auth_method must be none")
	}
	if len(d.RedirectURIs) == 0 || len(d.RedirectURIs) > 10 {
		return metaErr("it must list one to ten redirect_uris")
	}
	for _, u := range d.RedirectURIs {
		if !validRedirectURI(u) {
			return metaErr("redirect addresses must be https, http to localhost or an app scheme, without a fragment: %s", truncate(u, 100))
		}
	}
	if msg := d.unsupportedGrant(); msg != "" {
		return metaErr("%s", strings.ToLower(msg[:1])+msg[1:])
	}
	return nil
}

func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "…"
}

// fetchClientDocument fetches and validates the document of clientID and
// says how long it may be cached. Redirects are refused (the client does
// not follow them, and any answer but 200 fails), as are non-public
// addresses, bodies over maxMetadataBytes and anything but JSON.
func fetchClientDocument(ctx context.Context, c *safehttp.Client, clientID string, now time.Time) (clientDocument, time.Duration, error) {
	if err := checkMetadataURL(clientID); err != nil {
		return clientDocument{}, 0, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, clientID, nil)
	if err != nil {
		return clientDocument{}, 0, metaErr("the client_id is not a valid URL")
	}
	req.Header.Set("Accept", "application/json")
	res, err := c.Do(req)
	switch {
	case safehttp.IsBlocked(err):
		return clientDocument{}, 0, metaErr("its address is not a public https address")
	case err != nil:
		return clientDocument{}, 0, metaErr("it could not be fetched")
	case res.StatusCode >= 300 && res.StatusCode < 400:
		return clientDocument{}, 0, metaErr("its address redirects (redirects are not followed)")
	case res.StatusCode != http.StatusOK:
		return clientDocument{}, 0, metaErr("its address answered HTTP %d", res.StatusCode)
	case res.Truncated:
		return clientDocument{}, 0, metaErr("it is larger than %d KiB", maxMetadataBytes>>10)
	}
	if mt, _, err := mime.ParseMediaType(res.Header.Get("Content-Type")); err != nil || mt != "application/json" && !strings.HasSuffix(mt, "+json") {
		return clientDocument{}, 0, metaErr("it is not served as application/json")
	}
	var d clientDocument
	if body := bytes.TrimSpace(res.Body); len(body) == 0 || body[0] != '{' || json.Unmarshal(body, &d) != nil {
		return clientDocument{}, 0, metaErr("it is not a JSON object of client metadata")
	}
	if err := d.validate(clientID); err != nil {
		return clientDocument{}, 0, err
	}
	return d, metadataTTL(res.Header, now), nil
}

// metadataTTL is how long a document may be cached (RFC 9111): 0 for
// no-store, no-cache or an expired max-age/Expires; else the lifetime,
// within metadataMinTTL and metadataMaxTTL.
func metadataTTL(h http.Header, now time.Time) time.Duration {
	ttl, explicit := time.Duration(0), false
	for _, d := range strings.Split(strings.ToLower(strings.Join(h.Values("Cache-Control"), ",")), ",") {
		name, value, _ := strings.Cut(strings.TrimSpace(d), "=")
		switch name {
		case "no-store", "no-cache":
			return 0
		case "max-age":
			n, err := strconv.ParseInt(strings.Trim(value, `"`), 10, 64)
			if err != nil || n <= 0 {
				return 0
			}
			ttl, explicit = time.Duration(min(n, int64(metadataMaxTTL/time.Second)))*time.Second, true
		}
	}
	if explicit {
		if age, err := strconv.ParseInt(h.Get("Age"), 10, 64); err == nil && age > 0 {
			ttl -= time.Duration(min(age, int64(metadataMaxTTL/time.Second))) * time.Second
		}
	} else if e := h.Get("Expires"); e != "" {
		exp, err := http.ParseTime(e)
		if err != nil {
			return 0 // an invalid Expires means already expired (RFC 9111 §5.3)
		}
		base := now
		if d, err := http.ParseTime(h.Get("Date")); err == nil {
			base = d
		}
		ttl, explicit = exp.Sub(base), true
	}
	switch {
	case !explicit:
		return metadataDefaultTTL
	case ttl <= 0:
		return 0
	}
	return min(max(ttl, metadataMinTTL), metadataMaxTTL)
}

// cachedClient is a metadata document client as last fetched.
type cachedClient struct {
	client  db.OauthClient
	expires time.Time
}

// metadataClient returns the client of a metadata document URL: from
// this replica's cache while the document's cache lifetime lasts, else
// fetched again, validated and stored (the row grants point to).
func (s *Service) metadataClient(ctx context.Context, clientID string) (db.OauthClient, error) {
	now := s.now()
	s.docMu.Lock()
	if c, ok := s.docs[clientID]; ok && now.Before(c.expires) {
		s.docMu.Unlock()
		return c.client, nil
	}
	s.docMu.Unlock()
	d, ttl, err := fetchClientDocument(ctx, s.metadataHTTP(), clientID, now)
	if err != nil {
		return db.OauthClient{}, err
	}
	name, opt := d.clientName(), d.optionalFields()
	rec := recognise(clientID, name, d.RedirectURIs)
	c, err := s.q.UpsertOAuthMetadataClient(ctx, db.UpsertOAuthMetadataClientParams{ClientID: clientID, Name: name, ClientUri: opt.clientURI,
		LogoUri: opt.logoURI, RedirectUris: d.RedirectURIs, SoftwareID: opt.softwareID, SoftwareVersion: opt.softwareVersion, Brand: strPtr(rec.Brand)})
	if isNoRows(err) {
		return db.OauthClient{}, metaErr("the client_id is taken")
	}
	if err != nil {
		return db.OauthClient{}, err
	}
	s.docMu.Lock()
	defer s.docMu.Unlock()
	if ttl <= 0 {
		delete(s.docs, clientID)
		return c, nil
	}
	if len(s.docs) >= maxCachedDocuments {
		for k, v := range s.docs {
			if !now.Before(v.expires) || len(s.docs) >= maxCachedDocuments {
				delete(s.docs, k)
			}
		}
	}
	s.docs[clientID] = cachedClient{client: c, expires: now.Add(ttl)}
	return c, nil
}

// metadataHTTP is the client documents are fetched with.
func (s *Service) metadataHTTP() *safehttp.Client {
	s.docMu.Lock()
	defer s.docMu.Unlock()
	return s.docHTTP
}

// SetMetadataClient replaces the client metadata documents are fetched
// with (tests: a local TLS server). The cache is emptied.
func (s *Service) SetMetadataClient(c *safehttp.Client) {
	s.docMu.Lock()
	defer s.docMu.Unlock()
	s.docHTTP, s.docs = c, map[string]cachedClient{}
}

// lookupClient finds the client of an authorization request: a
// registered one by its ID, a metadata document client by its document.
func (s *Service) lookupClient(ctx context.Context, clientID string) (db.OauthClient, error) {
	if !isMetadataClientID(clientID) {
		return s.q.GetOAuthClient(ctx, clientID)
	}
	c, err := s.metadataClient(ctx, clientID)
	var me *metadataError
	if errors.As(err, &me) {
		return db.OauthClient{}, errNoReturn("OAUTH_INVALID_CLIENT", "The app's client metadata document cannot be used: "+me.reason+".")
	}
	return c, err
}
