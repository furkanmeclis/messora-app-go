// Package googleapi is a small typed client for the Google APIs the platform
// admin panel reads (docs/GOOGLE.md): Google Analytics 4, Search Console and
// Tag Manager, as one service account. It knows nothing about Messora's
// settings or screens (internal/modules/google).
package googleapi

import (
	"bytes"
	"context"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"golang.org/x/oauth2"
	"golang.org/x/oauth2/jwt"
)

// Scopes, one set per service (a token is only good for its service).
var (
	scopesAnalytics = []string{"https://www.googleapis.com/auth/analytics.readonly"}
	scopesSearch    = []string{"https://www.googleapis.com/auth/webmasters"}
	scopesTags      = []string{
		"https://www.googleapis.com/auth/tagmanager.readonly",
		"https://www.googleapis.com/auth/tagmanager.edit.containers",
		"https://www.googleapis.com/auth/tagmanager.edit.containerversions",
		"https://www.googleapis.com/auth/tagmanager.publish",
	}
)

// Endpoints are the services' addresses; tests point them at a fake.
type Endpoints struct {
	Token, AnalyticsData, AnalyticsAdmin, Webmasters, SearchConsole, TagManager, Measurement string
}

// DefaultEndpoints are Google's. The token address is fixed too: the one in
// a key file is not followed.
func DefaultEndpoints() Endpoints {
	return Endpoints{ //nolint:gosec // public addresses, no credentials
		Token:          "https://oauth2.googleapis.com/token",
		AnalyticsData:  "https://analyticsdata.googleapis.com",
		AnalyticsAdmin: "https://analyticsadmin.googleapis.com",
		Webmasters:     "https://www.googleapis.com/webmasters/v3",
		SearchConsole:  "https://searchconsole.googleapis.com",
		TagManager:     "https://tagmanager.googleapis.com/tagmanager/v2",
		Measurement:    "https://www.google-analytics.com",
	}
}

// At returns every endpoint below one base address (the fake server).
func At(base string) Endpoints {
	base = strings.TrimRight(base, "/")
	return Endpoints{Token: base + "/token", AnalyticsData: base + "/analyticsdata", AnalyticsAdmin: base + "/analyticsadmin",
		Webmasters: base + "/webmasters", SearchConsole: base + "/searchconsole", TagManager: base + "/tagmanager", Measurement: base + "/measurement"}
}

// ServiceAccount is the part of a service account's JSON key the client
// needs. It never prints its key.
type ServiceAccount struct {
	ClientEmail string
	ProjectID   string
	KeyID       string
	privateKey  []byte
}

// String implements fmt.Stringer without the key.
func (a ServiceAccount) String() string { return "service account " + a.ClientEmail }

// GoString implements fmt.GoStringer without the key.
func (a ServiceAccount) GoString() string { return a.String() }

// ErrBadKey is a service account key that cannot be used. Its text is fit
// for people and never holds a part of the key.
type ErrBadKey struct{ Reason string }

func (e *ErrBadKey) Error() string { return e.Reason }

// ParseServiceAccount reads a JSON key file, as it is or base64-encoded (one
// line, for environment variables).
func ParseServiceAccount(raw string) (ServiceAccount, error) {
	b := []byte(strings.TrimSpace(raw))
	if len(b) > 0 && b[0] != '{' {
		clean := strings.Map(func(r rune) rune {
			if r == '\n' || r == '\r' || r == ' ' || r == '\t' {
				return -1
			}
			return r
		}, string(b))
		dec, err := base64.StdEncoding.DecodeString(clean)
		if err != nil {
			return ServiceAccount{}, &ErrBadKey{"This is neither a JSON key file nor its base64 form."}
		}
		b = bytes.TrimSpace(dec)
	}
	var k struct {
		Type        string `json:"type"`
		ProjectID   string `json:"project_id"`
		KeyID       string `json:"private_key_id"`
		PrivateKey  string `json:"private_key"`
		ClientEmail string `json:"client_email"`
	}
	if json.Unmarshal(b, &k) != nil {
		return ServiceAccount{}, &ErrBadKey{"This is not a valid JSON key file."}
	}
	if k.Type != "service_account" {
		return ServiceAccount{}, &ErrBadKey{`This is not a service account key (its "type" must be "service_account").`}
	}
	if !strings.Contains(k.ClientEmail, "@") || len(k.ClientEmail) > 254 {
		return ServiceAccount{}, &ErrBadKey{"The key file has no client_email."}
	}
	block, _ := pem.Decode([]byte(k.PrivateKey))
	if block == nil {
		return ServiceAccount{}, &ErrBadKey{"The key file has no readable private_key."}
	}
	if _, err := x509.ParsePKCS8PrivateKey(block.Bytes); err != nil {
		if _, err := x509.ParsePKCS1PrivateKey(block.Bytes); err != nil {
			return ServiceAccount{}, &ErrBadKey{"The key file has no readable private_key."}
		}
	}
	return ServiceAccount{ClientEmail: k.ClientEmail, ProjectID: k.ProjectID, KeyID: k.KeyID, privateKey: []byte(k.PrivateKey)}, nil
}

// Kind classifies a failed call.
type Kind string

// Kinds of failures.
const (
	KindAuth        Kind = "auth"         // the key is refused (deleted, disabled, wrong clock)
	KindForbidden   Kind = "forbidden"    // the service account has no access to the resource
	KindDisabled    Kind = "api_disabled" // the API is off in the key's Google Cloud project
	KindQuota       Kind = "quota"        // rate limit or daily quota
	KindNotFound    Kind = "not_found"
	KindInvalid     Kind = "invalid"     // Google refused the request's content
	KindUnavailable Kind = "unavailable" // Google or the network failed
)

// Error is a failed call to Google.
type Error struct {
	Kind    Kind
	Status  int
	Message string // Google's own words
	err     error
}

func (e *Error) Error() string {
	return fmt.Sprintf("google: %s (%d): %s", e.Kind, e.Status, e.Message)
}

func (e *Error) Unwrap() error { return e.err }

// IsKind reports whether err is a failure of kind k.
func IsKind(err error, k Kind) bool {
	var e *Error
	return errors.As(err, &e) && e.Kind == k
}

// callTimeout bounds one request; maxBody what is read of an answer.
const (
	callTimeout = 20 * time.Second
	maxBody     = 16 << 20
)

// Client calls the APIs as one service account. It is safe for concurrent
// use and keeps the access tokens until they expire.
type Client struct {
	acc  ServiceAccount
	ep   Endpoints
	http *http.Client

	mu     sync.Mutex
	tokens map[string]oauth2.TokenSource
}

// New returns a client. A nil hc uses a client with sane timeouts.
func New(acc ServiceAccount, ep Endpoints, hc *http.Client) *Client {
	if hc == nil {
		hc = &http.Client{Timeout: callTimeout}
	}
	return &Client{acc: acc, ep: ep, http: hc, tokens: map[string]oauth2.TokenSource{}}
}

// token returns an access token with the scopes.
func (c *Client) token(scopes []string) (string, error) {
	key := strings.Join(scopes, " ")
	c.mu.Lock()
	src := c.tokens[key]
	if src == nil {
		cfg := &jwt.Config{Email: c.acc.ClientEmail, PrivateKey: c.acc.privateKey, PrivateKeyID: c.acc.KeyID, Scopes: scopes, TokenURL: c.ep.Token}
		// The source outlives the request that created it.
		src = cfg.TokenSource(context.WithValue(context.Background(), oauth2.HTTPClient, c.http))
		c.tokens[key] = src
	}
	c.mu.Unlock()
	t, err := src.Token()
	if err != nil {
		var re *oauth2.RetrieveError
		if errors.As(err, &re) && re.Response != nil {
			if re.Response.StatusCode >= 500 || re.Response.StatusCode == http.StatusTooManyRequests {
				return "", &Error{Kind: KindUnavailable, Status: re.Response.StatusCode, Message: "The sign-in at Google failed.", err: err}
			}
			var b struct {
				Error       string `json:"error"`
				Description string `json:"error_description"`
			}
			_ = json.Unmarshal(re.Body, &b)
			msg := strings.TrimSpace(b.Error + ": " + b.Description)
			return "", &Error{Kind: KindAuth, Status: re.Response.StatusCode, Message: clip(strings.Trim(msg, ": "))}
		}
		return "", &Error{Kind: KindUnavailable, Message: "Google could not be reached.", err: err}
	}
	return t.AccessToken, nil
}

// call sends one request and decodes the JSON answer into out (nil: ignored).
func (c *Client) call(ctx context.Context, scopes []string, method, address string, in, out any) error {
	tok, err := c.token(scopes)
	if err != nil {
		return err
	}
	var body io.Reader
	if in != nil {
		b, err := json.Marshal(in)
		if err != nil {
			return err
		}
		body = bytes.NewReader(b)
	}
	ctx, cancel := context.WithTimeout(ctx, callTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, method, address, body)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+tok)
	req.Header.Set("Accept", "application/json")
	if in != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := c.http.Do(req)
	if err != nil {
		msg := "Google could not be reached."
		var ne net.Error
		if errors.Is(err, context.DeadlineExceeded) || (errors.As(err, &ne) && ne.Timeout()) {
			msg = "Google did not answer in time."
		}
		return &Error{Kind: KindUnavailable, Message: msg, err: err}
	}
	defer func() { _ = res.Body.Close() }()
	raw, err := io.ReadAll(io.LimitReader(res.Body, maxBody))
	if err != nil {
		return &Error{Kind: KindUnavailable, Status: res.StatusCode, Message: "Google's answer broke off.", err: err}
	}
	if res.StatusCode < 200 || res.StatusCode > 299 {
		return apiError(res.StatusCode, raw)
	}
	if out == nil || len(bytes.TrimSpace(raw)) == 0 {
		return nil
	}
	if err := json.Unmarshal(raw, out); err != nil {
		return &Error{Kind: KindUnavailable, Status: res.StatusCode, Message: "Google's answer could not be read.", err: err}
	}
	return nil
}

// apiError reads Google's two error shapes (errors[].reason of the older
// APIs, status and details[].reason of the newer ones).
func apiError(status int, raw []byte) *Error {
	var b struct {
		Error struct {
			Message string `json:"message"`
			Status  string `json:"status"`
			Errors  []struct {
				Reason string `json:"reason"`
			} `json:"errors"`
			Details []struct {
				Reason string `json:"reason"`
			} `json:"details"`
		} `json:"error"`
	}
	_ = json.Unmarshal(raw, &b)
	reasons := b.Error.Status
	for _, e := range b.Error.Errors {
		reasons += " " + e.Reason
	}
	for _, d := range b.Error.Details {
		reasons += " " + d.Reason
	}
	has := func(words ...string) bool {
		for _, w := range words {
			if strings.Contains(strings.ToLower(reasons), w) {
				return true
			}
		}
		return false
	}
	e := &Error{Status: status, Message: clip(b.Error.Message), Kind: KindInvalid}
	if e.Message == "" {
		e.Message = http.StatusText(status)
	}
	switch {
	case status == http.StatusUnauthorized:
		e.Kind = KindAuth
	case status == http.StatusTooManyRequests, status == http.StatusForbidden && has("ratelimit", "quota", "resource_exhausted"):
		e.Kind = KindQuota
	case status == http.StatusForbidden && has("service_disabled", "accessnotconfigured"):
		e.Kind = KindDisabled
	case status == http.StatusForbidden:
		e.Kind = KindForbidden
	case status == http.StatusNotFound:
		e.Kind = KindNotFound
	case status >= 500:
		e.Kind = KindUnavailable
	}
	return e
}

// clip bounds a message of Google's.
func clip(s string) string {
	if r := []rune(s); len(r) > 500 {
		return string(r[:500]) + "…"
	}
	return s
}

func esc(s string) string { return url.PathEscape(s) }
