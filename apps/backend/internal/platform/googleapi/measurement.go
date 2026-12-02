package googleapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"time"
)

// Event is one event for Google Analytics 4, sent from the server
// (Measurement Protocol) for a visitor the website's tag already knows.
type Event struct {
	Name string
	// ClientID and SessionID are the website's tag's ids of the visitor and
	// the session; SessionID may be empty.
	ClientID, SessionID string
	At                  time.Time
	// AdConsent: the visitor allowed marketing cookies.
	AdConsent bool
}

// Measurement sends events to one web data stream. It never prints its
// secret.
type Measurement struct {
	stream, secret, base string
	http                 *http.Client
}

// NewMeasurement returns a sender for the stream (G-…) and its API secret. A
// nil hc uses a client with sane timeouts.
func NewMeasurement(stream, secret string, ep Endpoints, hc *http.Client) *Measurement {
	if hc == nil {
		hc = &http.Client{Timeout: callTimeout}
	}
	return &Measurement{stream: stream, secret: secret, base: ep.Measurement, http: hc}
}

// Send sends one event. Google answers 2xx whatever it thinks of the event
// or the secret, so no error only means it arrived. notTaken reports that
// Google did not take it, so that sending it again cannot count it twice.
func (m *Measurement) Send(ctx context.Context, e Event) (notTaken bool, err error) {
	params := map[string]any{"engagement_time_msec": 1}
	if e.SessionID != "" {
		params["session_id"] = e.SessionID
	}
	consent := "DENIED"
	if e.AdConsent {
		consent = "GRANTED"
	}
	body, err := json.Marshal(map[string]any{
		"client_id": e.ClientID, "timestamp_micros": e.At.UnixMicro(),
		"consent": map[string]string{"ad_user_data": consent, "ad_personalization": consent},
		"events":  []any{map[string]any{"name": e.Name, "params": params}},
	})
	if err != nil {
		return true, err
	}
	ctx, cancel := context.WithTimeout(ctx, callTimeout)
	defer cancel()
	q := url.Values{"measurement_id": {m.stream}, "api_secret": {m.secret}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, m.base+"/mp/collect?"+q.Encode(), bytes.NewReader(body))
	if err != nil {
		return true, &Error{Kind: KindInvalid, Message: "The request could not be made."} // err names the address with the secret
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := m.http.Do(req)
	if err != nil {
		var ue *url.Error
		if errors.As(err, &ue) {
			err = ue.Err // without the address, which holds the secret
		}
		var op *net.OpError
		return errors.As(err, &op) && op.Op == "dial", &Error{Kind: KindUnavailable, Message: "Google could not be reached.", err: err}
	}
	defer func() { _ = res.Body.Close() }()
	_, _ = io.Copy(io.Discard, io.LimitReader(res.Body, maxBody))
	if res.StatusCode < 200 || res.StatusCode > 299 {
		return true, apiError(res.StatusCode, nil)
	}
	return false, nil
}
