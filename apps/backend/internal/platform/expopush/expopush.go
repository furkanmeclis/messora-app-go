// Package expopush sends push notifications through Expo's push service
// (one integration for FCM and APNs) and reads their receipts
// (https://docs.expo.dev/push-notifications/sending-notifications/).
package expopush

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// DefaultURL is Expo's push API.
const DefaultURL = "https://exp.host/--/api/v2/push"

// MaxBatch is the most messages (and receipt IDs) one request may carry.
const MaxBatch = 100

// ErrorDeviceNotRegistered is Expo's answer for a token that is gone
// (uninstalled app, revoked permission): the token must not be used again.
const ErrorDeviceNotRegistered = "DeviceNotRegistered"

// Message is one push notification.
type Message struct {
	To         string            `json:"to"`
	Title      string            `json:"title,omitempty"`
	Body       string            `json:"body,omitempty"`
	Data       map[string]string `json:"data,omitempty"`
	Sound      string            `json:"sound,omitempty"`
	Priority   string            `json:"priority,omitempty"`
	TTL        int               `json:"ttl,omitempty"`
	ChannelID  string            `json:"channelId,omitempty"`
	CollapseID string            `json:"collapseId,omitempty"`
	ThreadID   string            `json:"threadId,omitempty"`
	Badge      *int              `json:"badge,omitempty"`
	// ContentAvailable wakes the iOS app in the background (a silent push
	// without title, body or sound); Android gets a data-only message.
	ContentAvailable bool `json:"_contentAvailable,omitempty"`
}

// Ticket is Expo's answer for one message: ok with a receipt ID, or an
// error (Details.Error, e.g. DeviceNotRegistered).
type Ticket struct {
	Status  string  `json:"status"`
	ID      string  `json:"id,omitempty"`
	Message string  `json:"message,omitempty"`
	Details Details `json:"details,omitzero"`
}

// Details of an error ticket or receipt.
type Details struct {
	Error string `json:"error,omitempty"`
}

// OK reports a successful ticket or receipt.
func (t Ticket) OK() bool { return t.Status == "ok" }

// Receipt is the outcome of a delivered ticket (after FCM/APNs answered).
type Receipt = Ticket

// Client talks to Expo.
type Client struct {
	URL   string
	Token string // the project's access token (enhanced push security); optional
	HTTP  *http.Client
}

// New returns a client for url (DefaultURL when empty).
func New(url, token string, hc *http.Client) *Client {
	if url == "" {
		url = DefaultURL
	}
	if hc == nil {
		hc = &http.Client{Timeout: 15 * time.Second}
	}
	return &Client{URL: strings.TrimRight(url, "/"), Token: token, HTTP: hc}
}

// Send pushes up to MaxBatch messages; tickets come in the same order.
func (c *Client) Send(ctx context.Context, msgs []Message) ([]Ticket, error) {
	if len(msgs) == 0 {
		return nil, nil
	}
	if len(msgs) > MaxBatch {
		return nil, fmt.Errorf("expopush: %d messages, at most %d", len(msgs), MaxBatch)
	}
	var out struct {
		Data   []Ticket `json:"data"`
		Errors []struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		} `json:"errors"`
	}
	if err := c.post(ctx, "/send", msgs, &out); err != nil {
		return nil, err
	}
	if len(out.Errors) > 0 {
		return nil, fmt.Errorf("expopush: %s: %s", out.Errors[0].Code, out.Errors[0].Message)
	}
	if len(out.Data) != len(msgs) {
		return nil, fmt.Errorf("expopush: %d tickets for %d messages", len(out.Data), len(msgs))
	}
	return out.Data, nil
}

// Receipts reads the receipts of up to MaxBatch ticket IDs; IDs Expo does
// not know yet are missing from the map.
func (c *Client) Receipts(ctx context.Context, ids []string) (map[string]Receipt, error) {
	if len(ids) == 0 {
		return map[string]Receipt{}, nil
	}
	if len(ids) > MaxBatch {
		return nil, fmt.Errorf("expopush: %d receipt IDs, at most %d", len(ids), MaxBatch)
	}
	var out struct {
		Data map[string]Receipt `json:"data"`
	}
	if err := c.post(ctx, "/getReceipts", map[string][]string{"ids": ids}, &out); err != nil {
		return nil, err
	}
	if out.Data == nil {
		out.Data = map[string]Receipt{}
	}
	return out.Data, nil
}

// ErrUnauthorized is a refused access token.
var ErrUnauthorized = errors.New("expopush: access token refused")

func (c *Client) post(ctx context.Context, path string, in, out any) error {
	body, err := json.Marshal(in)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.URL+path, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	if c.Token != "" {
		req.Header.Set("Authorization", "Bearer "+c.Token)
	}
	res, err := c.HTTP.Do(req)
	if err != nil {
		return fmt.Errorf("expopush: %w", err)
	}
	defer func() { _ = res.Body.Close() }()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 4<<20))
	if err != nil {
		return fmt.Errorf("expopush: %w", err)
	}
	switch {
	case res.StatusCode == http.StatusUnauthorized || res.StatusCode == http.StatusForbidden:
		return ErrUnauthorized
	case res.StatusCode != http.StatusOK:
		return fmt.Errorf("expopush: %s: %s", res.Status, bytes.TrimSpace(raw[:min(len(raw), 200)]))
	}
	if err := json.Unmarshal(raw, out); err != nil {
		return fmt.Errorf("expopush: decode: %w", err)
	}
	return nil
}
