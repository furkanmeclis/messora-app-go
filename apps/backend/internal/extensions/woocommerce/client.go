package woocommerce

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

// apiPath is WooCommerce's REST API under a store's address (pretty
// permalinks; docs: woocommerce.github.io/woocommerce-rest-api-docs).
const apiPath = "/wp-json/wc/v3"

// maxResponse bounds what is read of one answer.
const maxResponse = 4 << 20

// client calls one store's REST API with its consumer key and secret:
// HTTP Basic over https, and the key in the query once when a host strips
// the Authorization header (WooCommerce accepts both over https).
type client struct {
	base   string
	key    string
	secret string
	http   *http.Client
}

func newClient(c *sdk.Conn) (*client, error) {
	store := strings.TrimRight(c.ExternalURL, "/")
	if store == "" {
		store = strings.TrimRight(c.Creds[fieldStoreURL], "/")
	}
	key, secret := c.Creds[fieldConsumerKey], c.Creds[fieldConsumerSecret]
	if store == "" || key == "" || secret == "" {
		return nil, sdk.Errorf(sdk.CodeAuth, true, "the store's address or keys are missing")
	}
	h := c.HTTP
	if h == nil {
		h = &http.Client{Timeout: 20 * time.Second}
	}
	return &client{base: store + apiPath, key: key, secret: secret, http: h}, nil
}

// apiError is WooCommerce's error body.
type apiError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

// do sends one request and decodes a 2xx answer into out (nil: ignored).
func (c *client) do(ctx context.Context, method, path string, query url.Values, body, out any) error {
	err := c.send(ctx, method, path, query, body, out, false)
	var e *sdk.Error
	if errors.As(err, &e) && e.Code == sdk.CodeAuth && e.Message == errHeaderStripped {
		return c.send(ctx, method, path, query, body, out, true)
	}
	return err
}

// errHeaderStripped marks a 401 that may come from a host dropping the
// Authorization header: the request is sent once more with the key in the
// query.
const errHeaderStripped = "woocommerce_rest_cannot_view"

func (c *client) send(ctx context.Context, method, path string, query url.Values, body, out any, inQuery bool) error {
	u, err := url.Parse(c.base + path)
	if err != nil {
		return sdk.Errorf(sdk.CodeInvalid, true, "bad store address")
	}
	q := u.Query()
	for k, vs := range query {
		for _, v := range vs {
			q.Add(k, v)
		}
	}
	if inQuery {
		q.Set("consumer_key", c.key)
		q.Set("consumer_secret", c.secret)
	}
	u.RawQuery = q.Encode()
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return err
		}
		rd = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, u.String(), rd)
	if err != nil {
		return sdk.Errorf(sdk.CodeInvalid, true, "bad request")
	}
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if !inQuery {
		req.SetBasicAuth(c.key, c.secret)
	}
	res, err := c.http.Do(req)
	if err != nil {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		return sdk.Errorf(sdk.CodeUnreachable, false, "the store cannot be reached")
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, maxResponse))
	if err != nil {
		return sdk.Errorf(sdk.CodeUnreachable, false, "the store's answer was cut off")
	}
	if res.StatusCode >= 200 && res.StatusCode < 300 {
		if out == nil {
			return nil
		}
		if err := json.Unmarshal(raw, out); err != nil {
			// A page instead of JSON: the address is not a WooCommerce
			// REST API (plain permalinks, a maintenance page, a firewall).
			return sdk.Errorf(sdk.CodeInvalid, true, "the store did not answer with WooCommerce data; check the address and that permalinks are not \"Plain\"")
		}
		return nil
	}
	var ae apiError
	_ = json.Unmarshal(raw, &ae)
	msg := strings.TrimSpace(ae.Message)
	if msg == "" {
		msg = http.StatusText(res.StatusCode)
	}
	switch {
	case res.StatusCode == http.StatusUnauthorized:
		if !inQuery && (ae.Code == "woocommerce_rest_cannot_view" || ae.Code == "woocommerce_rest_authentication_error" || ae.Code == "") {
			return sdk.Errorf(sdk.CodeAuth, true, errHeaderStripped)
		}
		return sdk.Errorf(sdk.CodeAuth, true, "%s", msg)
	case res.StatusCode == http.StatusForbidden:
		return sdk.Errorf(sdk.CodeForbidden, true, "%s", msg)
	case res.StatusCode == http.StatusNotFound:
		return &notFound{msg: msg, code: ae.Code}
	case res.StatusCode == http.StatusTooManyRequests:
		e := sdk.Errorf(sdk.CodeRateLimited, false, "the store limits requests")
		e.RetryAfter = retryAfter(res.Header.Get("Retry-After"))
		return e
	case res.StatusCode >= 500:
		return sdk.Errorf(sdk.CodeRemote, false, "the store answered %d", res.StatusCode)
	default:
		return sdk.Errorf(sdk.CodeRemote, true, "%s", msg)
	}
}

// notFound is a 404: a missing object (an order, a webhook) or, for the
// API itself, a store without WooCommerce's REST API.
type notFound struct{ msg, code string }

func (e *notFound) Error() string { return "not found: " + e.msg }

func isNotFound(err error) bool {
	var nf *notFound
	return errors.As(err, &nf)
}

// asRemote turns a 404 of the API itself into a permanent connection
// error.
func asRemote(err error) error {
	var nf *notFound
	if errors.As(err, &nf) {
		if nf.code == "rest_no_route" || nf.code == "" {
			return sdk.Errorf(sdk.CodeInvalid, true, "WooCommerce's REST API was not found at this address")
		}
		return sdk.Errorf(sdk.CodeRemote, true, "%s", nf.msg)
	}
	return err
}

func retryAfter(v string) time.Duration {
	if n, err := strconv.Atoi(strings.TrimSpace(v)); err == nil && n > 0 {
		return min(time.Duration(n)*time.Second, time.Hour)
	}
	if t, err := http.ParseTime(v); err == nil {
		if d := time.Until(t); d > 0 {
			return min(d, time.Hour)
		}
	}
	return time.Minute
}

// path joins an API path with an id.
func idPath(prefix string, id int64) string { return fmt.Sprintf("%s/%d", prefix, id) }
