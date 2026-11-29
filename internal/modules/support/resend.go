package support

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// Resend's receiving API (Phase 18 P15; https://resend.com/docs). The
// email.received webhook carries only metadata — "Webhooks do not include
// the email body, headers, or attachments, only their metadata" — so the
// whole message is fetched with GET /emails/receiving/{id} and the files
// with GET /emails/receiving/{id}/attachments (a download_url valid for
// an hour each).

// DefaultResendAPI is Resend's API.
const DefaultResendAPI = "https://api.resend.com"

// webhookTolerance is how far a webhook's timestamp may be from now
// (Svix, which signs Resend's webhooks, uses five minutes).
const webhookTolerance = 5 * time.Minute

var (
	errBadSignature = errors.New("support: bad webhook signature")
	errStale        = errors.New("support: stale webhook timestamp")
)

// verifySvix checks a Svix-signed webhook (Resend's): the signed content is
// "<svix-id>.<svix-timestamp>.<raw body>", HMAC-SHA256 with the secret
// (base64 after "whsec_"), compared with each "v1,<base64>" signature of
// the svix-signature header.
func verifySvix(secret, id, ts, sigs string, body []byte, now time.Time) error {
	key, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(strings.TrimSpace(secret), "whsec_"))
	if err != nil || len(key) == 0 || id == "" || ts == "" || sigs == "" {
		return errBadSignature
	}
	sec, err := strconv.ParseInt(ts, 10, 64)
	if err != nil {
		return errBadSignature
	}
	if d := now.Sub(time.Unix(sec, 0)); d > webhookTolerance || d < -webhookTolerance {
		return errStale
	}
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte(id + "." + ts + "."))
	mac.Write(body)
	want := mac.Sum(nil)
	for _, s := range strings.Fields(sigs) {
		v, sig, ok := strings.Cut(s, ",")
		if !ok || v != "v1" {
			continue
		}
		got, err := base64.StdEncoding.DecodeString(sig)
		if err == nil && hmac.Equal(got, want) {
			return nil
		}
	}
	return errBadSignature
}

// receivedEvent is the email.received webhook.
type receivedEvent struct {
	Type      string `json:"type"`
	CreatedAt string `json:"created_at"`
	Data      struct {
		EmailID     string   `json:"email_id"`
		From        string   `json:"from"`
		To          []string `json:"to"`
		Cc          []string `json:"cc"`
		ReceivedFor []string `json:"received_for"`
		MessageID   string   `json:"message_id"`
		Subject     string   `json:"subject"`
		Attachments []struct {
			ID       string `json:"id"`
			Filename string `json:"filename"`
		} `json:"attachments"`
	} `json:"data"`
}

// receivedEmail is GET /emails/receiving/{id}.
type receivedEmail struct {
	ID             string            `json:"id"`
	To             []string          `json:"to"`
	From           string            `json:"from"`
	Cc             []string          `json:"cc"`
	ReplyTo        []string          `json:"reply_to"`
	ReceivedFor    []string          `json:"received_for"`
	Subject        string            `json:"subject"`
	HTML           *string           `json:"html"`
	Text           *string           `json:"text"`
	Headers        map[string]string `json:"headers"`
	MessageID      string            `json:"message_id"`
	Authentication *struct {
		SPF   string `json:"spf"`
		DKIM  string `json:"dkim"`
		DMARC string `json:"dmarc"`
	} `json:"authentication"`
	Attachments []receivedAttachment `json:"attachments"`
}

type receivedAttachment struct {
	ID                 string  `json:"id"`
	Filename           string  `json:"filename"`
	ContentType        string  `json:"content_type"`
	ContentDisposition *string `json:"content_disposition"`
	ContentID          *string `json:"content_id"`
	Size               int64   `json:"size"`
	DownloadURL        string  `json:"download_url"`
}

// resendClient reads received e-mail with an API key.
type resendClient struct {
	base      string
	key       string
	http      *http.Client
	allowHTTP bool // test servers
}

func (c resendClient) get(ctx context.Context, path string, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.base+path, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+c.key)
	req.Header.Set("Accept", "application/json")
	res, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("resend: %w", err)
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 60<<20))
	if err != nil {
		return fmt.Errorf("resend: %w", err)
	}
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("resend: GET %s: %d %s", path, res.StatusCode, strings.TrimSpace(string(raw[:min(len(raw), 200)])))
	}
	return json.Unmarshal(raw, out)
}

// email is a received e-mail with its headers, bodies and attachments.
func (c resendClient) email(ctx context.Context, id string) (receivedEmail, error) {
	var e receivedEmail
	if err := c.get(ctx, "/emails/receiving/"+url.PathEscape(id), &e); err != nil {
		return e, err
	}
	if len(e.Attachments) == 0 {
		return e, nil
	}
	var list struct {
		Data []receivedAttachment `json:"data"`
	}
	if err := c.get(ctx, "/emails/receiving/"+url.PathEscape(id)+"/attachments?limit=100", &list); err != nil {
		return e, err
	}
	e.Attachments = list.Data
	return e, nil
}

// download fetches an attachment (at most limit bytes; more is an error).
func (c resendClient) download(ctx context.Context, a receivedAttachment, limit int64) ([]byte, error) {
	u, err := url.Parse(a.DownloadURL)
	if err != nil || u.Host == "" || (u.Scheme != "https" && (!c.allowHTTP || u.Scheme != "http")) {
		return nil, errors.New("resend: invalid attachment download URL")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u.String(), nil)
	if err != nil {
		return nil, err
	}
	res, err := c.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("resend: download: %w", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("resend: download: %d", res.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(res.Body, limit+1))
	if err != nil {
		return nil, fmt.Errorf("resend: download: %w", err)
	}
	if int64(len(raw)) > limit {
		return nil, errTooLarge
	}
	return raw, nil
}

var errTooLarge = errors.New("support: attachment too large")

// SetResendAPI points the inbound e-mail at another Resend API (tests'
// fake server; http download links allowed).
func (s *Service) SetResendAPI(base string, client *http.Client) {
	s.o.ResendAPI, s.o.HTTPClient, s.o.AllowHTTP = base, client, true
}
