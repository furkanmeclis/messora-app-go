// Package provider is how Messora talks to a company's İYS integrator
// (docs/IYS.md §3). Every integrator is one package implementing Provider
// and one line in the registry below.
package provider

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strconv"
	"sync"
	"time"
)

// Credentials are the company's integrator credentials, field → value.
type Credentials map[string]string

// Identity is the company's İYS identity.
type Identity struct {
	IYSCode, BrandCode string
}

// Field is one input of the settings form. The label is the panel's
// locale key iys.field.<key>.
type Field struct {
	Key string
	// Secret: write-only, never returned.
	Secret bool
	// Hint: the last four characters may be shown to recognise it.
	Hint bool
	// Optional fields may be left empty.
	Optional bool
}

// Recipient is a number to check. Type is BIREYSEL or TACIR.
type Recipient struct {
	Phone, Type string
}

// Statuses of İYS.
const (
	Onay = "ONAY"
	Ret  = "RET"
	None = "NONE"
)

// Status is İYS's answer for a number: Message (MESAJ) and Call (ARAMA,
// "" when not asked), each ONAY, RET or NONE.
type Status struct {
	Phone, Message, Call string
}

// Change is a consent change to record in İYS (channel MESAJ).
type Change struct {
	Phone, Status, Type string
	At                  time.Time
	// Source is the İYS consent source (HS_*).
	Source string
}

// Result is the outcome of one change: Ref the integrator's reference,
// Error what it refused.
type Result struct {
	Phone, Ref, Error string
}

// Config is one call's context: the HTTP client (safehttp in
// production), the API's base URL ("" = the provider's default) and the
// company's credentials and identity.
type Config struct {
	HTTP    *http.Client
	BaseURL string
	Creds   Credentials
	ID      Identity
}

// Provider is an İYS integrator.
type Provider interface {
	Key() string
	Name() string
	Fields() []Field
	// MaxBatch is the most changes one Report request carries.
	MaxBatch() int
	// Test checks the credentials with a call that changes nothing.
	Test(ctx context.Context, c Config) error
	// Check asks the status of each recipient. On an error it returns
	// the statuses answered so far with the error.
	Check(ctx context.Context, c Config, rs []Recipient) ([]Status, error)
	// Report records changes, in MaxBatch chunks.
	Report(ctx context.Context, c Config, cs []Change) ([]Result, error)
}

// Errors every provider maps to.
var (
	// ErrAuth: the credentials are wrong, API access is off, or the İYS
	// subscription or brand is not active.
	ErrAuth = errors.New("iys provider: authentication failed")
	// ErrUnavailable: the integrator could not be reached or failed.
	ErrUnavailable = errors.New("iys provider: unavailable")
	// ErrInvalid: the integrator refused the request's values.
	ErrInvalid = errors.New("iys provider: request refused")
)

// RateLimitedError means the integrator asked to slow down.
type RateLimitedError struct{ RetryAfter time.Duration }

func (e *RateLimitedError) Error() string {
	return fmt.Sprintf("iys provider: rate limited (retry after %s)", e.RetryAfter)
}

var (
	mu       sync.RWMutex
	registry = map[string]Provider{}
)

// Register adds a provider (each provider package's init).
func Register(p Provider) {
	mu.Lock()
	defer mu.Unlock()
	registry[p.Key()] = p
}

// Lookup returns the provider of key.
func Lookup(key string) (Provider, bool) {
	mu.RLock()
	defer mu.RUnlock()
	p, ok := registry[key]
	return p, ok
}

// All lists the registered providers by key.
func All() []Provider {
	mu.RLock()
	defer mu.RUnlock()
	out := make([]Provider, 0, len(registry))
	for _, p := range registry {
		out = append(out, p)
	}
	slices.SortFunc(out, func(a, b Provider) int { return cmpString(a.Key(), b.Key()) })
	return out
}

func cmpString(a, b string) int {
	switch {
	case a < b:
		return -1
	case a > b:
		return 1
	}
	return 0
}

// Chunks splits n items into ranges of at most size.
func Chunks(n, size int) [][2]int {
	var out [][2]int
	for i := 0; i < n; i += size {
		out = append(out, [2]int{i, min(i+size, n)})
	}
	return out
}

// ConsentDate formats a time as İYS expects: Istanbul local time.
func ConsentDate(t time.Time) string { return t.In(Istanbul).Format("2006-01-02 15:04:05") }

// Istanbul is Türkiye's time zone (UTC+3, no daylight saving).
var Istanbul = func() *time.Location {
	if l, err := time.LoadLocation("Europe/Istanbul"); err == nil {
		return l
	}
	return time.FixedZone("TRT", 3*3600)
}()

// requestTimeout bounds each integrator request.
const requestTimeout = 10 * time.Second

// PostJSON sends body as JSON and returns the status and up to 1 MiB of the
// response. Transport errors and 5xx are ErrUnavailable; 429 is a
// RateLimitedError; extra headers are set as given.
func PostJSON(ctx context.Context, c *http.Client, url string, body any, headers map[string]string) (int, []byte, error) {
	b, err := json.Marshal(body)
	if err != nil {
		return 0, nil, err
	}
	ctx, cancel := context.WithTimeout(ctx, requestTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(b))
	if err != nil {
		return 0, nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	res, err := c.Do(req)
	if err != nil {
		return 0, nil, fmt.Errorf("%w: %w", ErrUnavailable, err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	switch {
	case res.StatusCode == http.StatusTooManyRequests:
		return res.StatusCode, raw, &RateLimitedError{RetryAfter: retryAfter(res.Header.Get("Retry-After"))}
	case res.StatusCode >= 500:
		return res.StatusCode, raw, fmt.Errorf("%w: HTTP %d", ErrUnavailable, res.StatusCode)
	}
	return res.StatusCode, raw, nil
}

func retryAfter(v string) time.Duration {
	if n, err := strconv.Atoi(v); err == nil && n > 0 {
		return time.Duration(n) * time.Second
	}
	return time.Minute
}
