// Package direct is İYS's own API for brands with their own İYS API
// contract (docs/IYS.md §3.3; the status query is unverified).
package direct

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider"
)

// Base URLs of İYS.
const (
	ProductionURL = "https://api.iys.org.tr"
	SandboxURL    = "https://api.sandbox.iys.org.tr"
)

// Provider is direct İYS access; it caches access tokens until they
// expire.
type Provider struct {
	mu     sync.Mutex
	tokens map[string]token
	now    func() time.Time
}

type token struct {
	value   string
	expires time.Time
}

// New returns the provider.
func New() *Provider { return &Provider{tokens: map[string]token{}, now: time.Now} }

func init() { provider.Register(New()) }

// Key implements provider.Provider.
func (*Provider) Key() string { return "direct" }

// Name implements provider.Provider.
func (*Provider) Name() string { return "İYS" }

// Fields implements provider.Provider: the İYS API user and password, and
// "sandbox" ("true" for İYS's test environment).
func (*Provider) Fields() []provider.Field {
	return []provider.Field{{Key: "username", Hint: true}, {Key: "password", Secret: true}, {Key: "sandbox", Optional: true}}
}

// MaxBatch implements provider.Provider: one consent per request.
func (*Provider) MaxBatch() int { return 1 }

func base(c provider.Config) string {
	switch {
	case c.BaseURL != "":
		return strings.TrimRight(c.BaseURL, "/")
	case c.Creds["sandbox"] == "true":
		return SandboxURL
	}
	return ProductionURL
}

func (p *Provider) token(ctx context.Context, c provider.Config) (string, error) {
	key := base(c) + "\x00" + c.Creds["username"] + "\x00" + c.Creds["password"]
	p.mu.Lock()
	if t, ok := p.tokens[key]; ok && p.now().Before(t.expires) {
		p.mu.Unlock()
		return t.value, nil
	}
	p.mu.Unlock()
	code, raw, err := provider.PostJSON(ctx, c.HTTP, base(c)+"/oauth2/token",
		map[string]any{"username": c.Creds["username"], "password": c.Creds["password"], "grant_type": "password"}, nil)
	if err != nil {
		return "", err
	}
	if code == http.StatusUnauthorized || code == http.StatusForbidden || code == http.StatusBadRequest {
		return "", fmt.Errorf("%w: token HTTP %d", provider.ErrAuth, code)
	}
	var t struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
	}
	if err := json.Unmarshal(raw, &t); err != nil || t.AccessToken == "" {
		return "", fmt.Errorf("%w: token HTTP %d", provider.ErrUnavailable, code)
	}
	exp := time.Duration(max(t.ExpiresIn, 60)) * time.Second
	p.mu.Lock()
	p.tokens[key] = token{value: t.AccessToken, expires: p.now().Add(exp - 30*time.Second)}
	p.mu.Unlock()
	return t.AccessToken, nil
}

func (p *Provider) post(ctx context.Context, c provider.Config, path string, body any) (int, []byte, error) {
	tok, err := p.token(ctx, c)
	if err != nil {
		return 0, nil, err
	}
	url := fmt.Sprintf("%s/sps/%s/brands/%s%s", base(c), c.ID.IYSCode, c.ID.BrandCode, path)
	code, raw, err := provider.PostJSON(ctx, c.HTTP, url, body, map[string]string{"Authorization": "Bearer " + tok})
	if err != nil {
		return code, raw, err
	}
	if code == http.StatusUnauthorized || code == http.StatusForbidden {
		p.mu.Lock()
		p.tokens = map[string]token{}
		p.mu.Unlock()
		return code, raw, fmt.Errorf("%w: HTTP %d", provider.ErrAuth, code)
	}
	return code, raw, nil
}

func (p *Provider) status(ctx context.Context, c provider.Config, r provider.Recipient) (string, error) {
	typ := r.Type
	if typ == "" {
		typ = "BIREYSEL"
	}
	code, raw, err := p.post(ctx, c, "/consents/status", map[string]any{"recipient": r.Phone, "recipientType": typ, "type": "MESAJ"})
	if err != nil {
		return "", err
	}
	if code == http.StatusNotFound {
		return provider.None, nil
	}
	if code >= 400 {
		return "", fmt.Errorf("%w: HTTP %d", provider.ErrInvalid, code)
	}
	var out struct {
		Status string `json:"status"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", fmt.Errorf("%w: unreadable answer", provider.ErrUnavailable)
	}
	switch out.Status {
	case provider.Onay, provider.Ret:
		return out.Status, nil
	}
	return provider.None, nil
}

// Test implements provider.Provider: a token and a status query.
func (p *Provider) Test(ctx context.Context, c provider.Config) error {
	_, err := p.status(ctx, c, provider.Recipient{Phone: "+905000000000", Type: "BIREYSEL"})
	return err
}

// Check implements provider.Provider.
func (p *Provider) Check(ctx context.Context, c provider.Config, rs []provider.Recipient) ([]provider.Status, error) {
	out := make([]provider.Status, 0, len(rs))
	for _, r := range rs {
		st, err := p.status(ctx, c, r)
		if err != nil {
			return out, err
		}
		out = append(out, provider.Status{Phone: r.Phone, Message: st})
	}
	return out, nil
}

// Report implements provider.Provider: one consent add per change.
func (p *Provider) Report(ctx context.Context, c provider.Config, cs []provider.Change) ([]provider.Result, error) {
	out := make([]provider.Result, 0, len(cs))
	for _, x := range cs {
		code, raw, err := p.post(ctx, c, "/consents", map[string]any{"recipient": x.Phone, "recipientType": x.Type, "type": "MESAJ",
			"source": x.Source, "status": x.Status, "consentDate": provider.ConsentDate(x.At)})
		if err != nil {
			return out, err
		}
		if code >= 400 {
			out = append(out, provider.Result{Phone: x.Phone, Error: fmt.Sprintf("HTTP %d", code)})
			continue
		}
		var res struct {
			TransactionID string `json:"transactionId"`
		}
		_ = json.Unmarshal(raw, &res)
		out = append(out, provider.Result{Phone: x.Phone, Ref: res.TransactionID})
	}
	return out, nil
}
