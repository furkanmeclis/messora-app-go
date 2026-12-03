// Package turnstile verifies Cloudflare Turnstile challenge tokens for the
// unauthenticated sign-up and password-reset endpoints.
//
// The check is deliberately forgiving about availability and strict about
// intent: when no secret is configured the verifier is disabled and accepts
// every request (so panels and CI without Turnstile keep working), and when
// Cloudflare itself cannot be reached the request is allowed and the failure
// is logged (an outage of the challenge service must not lock people out of
// sign-up or password reset). Only a present-but-invalid or missing token,
// while a secret is configured and Cloudflare answers, is rejected.
package turnstile

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// siteVerifyURL is Cloudflare's token verification endpoint.
const siteVerifyURL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

// errFailed is returned when a token is missing or Cloudflare rejects it.
var errFailed = apperr.Forbidden("CAPTCHA_FAILED", "Could not verify that you are human. Please try again.")

// Verifier checks Turnstile tokens against Cloudflare. The zero value and a
// nil *Verifier are both safe and behave as disabled.
type Verifier struct {
	secret string
	url    string
	client *http.Client
	log    *slog.Logger
}

// New builds a verifier. An empty secret yields a disabled verifier that
// accepts every request. The logger may be nil.
func New(secret string, log *slog.Logger) *Verifier {
	if log == nil {
		log = slog.Default()
	}
	return &Verifier{
		secret: strings.TrimSpace(secret),
		url:    siteVerifyURL,
		client: &http.Client{Timeout: 5 * time.Second},
		log:    log,
	}
}

// Enabled reports whether a secret is configured.
func (v *Verifier) Enabled() bool { return v != nil && v.secret != "" }

// Verify checks the challenge token. It returns nil when the verifier is
// disabled or when Cloudflare cannot be reached (fail-open on outage), and a
// CAPTCHA_FAILED apperr when a secret is configured and the token is missing
// or Cloudflare reports it invalid.
func (v *Verifier) Verify(ctx context.Context, token string) error {
	if !v.Enabled() {
		return nil
	}
	token = strings.TrimSpace(token)
	if token == "" {
		return errFailed
	}

	form := url.Values{"secret": {v.secret}, "response": {token}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, v.url, strings.NewReader(form.Encode()))
	if err != nil {
		// A request we cannot even build is our fault, not the caller's.
		v.log.ErrorContext(ctx, "turnstile: build request failed", "err", err)
		return nil
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := v.client.Do(req)
	if err != nil {
		// Cloudflare unreachable: do not lock the user out.
		v.log.WarnContext(ctx, "turnstile: verify unreachable, allowing request", "err", err)
		return nil
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		v.log.WarnContext(ctx, "turnstile: unexpected status, allowing request", "status", resp.StatusCode)
		return nil
	}

	var out struct {
		Success    bool     `json:"success"`
		ErrorCodes []string `json:"error-codes"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		v.log.WarnContext(ctx, "turnstile: decode response failed, allowing request", "err", err)
		return nil
	}
	if !out.Success {
		v.log.InfoContext(ctx, "turnstile: token rejected", "error_codes", out.ErrorCodes)
		return errFailed
	}
	return nil
}
