package easytrade

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

const (
	// apiPath is the connection API on the CRM's address (contract §2).
	apiPath = "/api/messora/v1"
	// maxResponse bounds an answer that is read.
	maxResponse = 2 << 20
)

// Error codes of the contract the runtime acts on.
const (
	codeEmailInUse = "EMAIL_IN_USE"
	codeAmbiguous  = "CUSTOMER_AMBIGUOUS"
)

// apiError is a refusal of the CRM with its own code. No answer holds data
// of another customer; the message is the CRM's text for a person.
type apiError struct {
	status  int
	code    string
	message string
}

func (e *apiError) Error() string {
	if e.code == "" {
		return e.message
	}
	return e.message + " (" + e.code + ")"
}

// asSDK turns a refusal into the error the host records: asking again would
// be refused again.
func (e *apiError) asSDK() error {
	return sdk.Errorf(sdk.CodeInvalid, true, "%s", e.Error())
}

type client struct {
	http  *http.Client
	base  string
	token string
}

func newClient(c *sdk.Conn, token string) (*client, error) {
	base := strings.TrimRight(c.Creds[fieldURL], "/")
	if base == "" {
		base = strings.TrimRight(c.ExternalURL, "/")
	}
	if !strings.HasPrefix(base, "https://") {
		return nil, sdk.Errorf(sdk.CodeInvalid, true, "the CRM's address is missing")
	}
	return &client{http: c.HTTP, base: base + apiPath, token: token}, nil
}

// api is the client with the connection's token; without one the CRM side
// ended the connection.
func api(c *sdk.Conn) (*client, error) {
	token := c.Creds[fieldToken]
	if token == "" {
		return nil, sdk.Errorf(sdk.CodeRevoked, true, "the connection was ended in the CRM; remove it and connect again")
	}
	return newClient(c, token)
}

// get reads path into out.
func (c *client) get(ctx context.Context, path string, out any) error {
	return c.do(ctx, http.MethodGet, path, nil, uuid.Nil, out)
}

// do sends one request. key identifies the piece of work a write belongs to
// (uuid.Nil for a call that needs no Idempotency-Key of its own): the header
// is made of it, the call and the body, so a retry repeats it and another
// body never meets IDEMPOTENCY_KEY_REUSED.
func (c *client) do(ctx context.Context, method, path string, body any, key uuid.UUID, out any) error {
	var raw []byte
	if body != nil {
		var err error
		if raw, err = json.Marshal(body); err != nil {
			return err
		}
	}
	req, err := http.NewRequestWithContext(ctx, method, c.base+path, bytes.NewReader(raw))
	if err != nil {
		return sdk.Errorf(sdk.CodeInvalid, true, "bad request")
	}
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if c.token != "" {
		req.Header.Set("Authorization", "Bearer "+c.token)
	}
	if method != http.MethodGet {
		req.Header.Set("Idempotency-Key", uuid.NewSHA1(key, append([]byte(method+" "+path+"\n"), raw...)).String())
	}
	res, err := c.http.Do(req)
	if err != nil {
		if ctx.Err() != nil {
			return sdk.Errorf(sdk.CodeUnreachable, false, "the CRM did not answer in time")
		}
		return sdk.Errorf(sdk.CodeUnreachable, false, "the CRM cannot be reached")
	}
	defer res.Body.Close()
	answer, err := io.ReadAll(io.LimitReader(res.Body, maxResponse))
	if err != nil {
		return sdk.Errorf(sdk.CodeUnreachable, false, "the CRM's answer was cut off")
	}
	if res.StatusCode >= 200 && res.StatusCode < 300 {
		if out == nil {
			return nil
		}
		if err := json.Unmarshal(answer, out); err != nil {
			return sdk.Errorf(sdk.CodeRemote, false, "the CRM's answer cannot be read")
		}
		return nil
	}
	var e struct {
		Error struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
	}
	_ = json.Unmarshal(answer, &e)
	msg := strings.TrimSpace(e.Error.Message)
	if msg == "" {
		msg = "the CRM answered " + strconv.Itoa(res.StatusCode)
	}
	switch {
	case res.StatusCode == http.StatusUnauthorized && c.token != "":
		return sdk.Errorf(sdk.CodeAuth, true, "the CRM no longer accepts the connection; remove it and connect again")
	case res.StatusCode == http.StatusForbidden:
		return sdk.Errorf(sdk.CodeForbidden, true, "%s", msg)
	case res.StatusCode == http.StatusTooManyRequests:
		e := sdk.Errorf(sdk.CodeRateLimited, false, "the CRM limits requests")
		e.RetryAfter = time.Minute
		if n, err := strconv.Atoi(res.Header.Get("Retry-After")); err == nil && n > 0 {
			e.RetryAfter = min(time.Duration(n)*time.Second, time.Hour)
		}
		return e
	case res.StatusCode == http.StatusRequestTimeout || res.StatusCode >= 500:
		return sdk.Errorf(sdk.CodeRemote, false, "the CRM answered %d", res.StatusCode)
	case res.StatusCode >= 300 && res.StatusCode < 400:
		return sdk.Errorf(sdk.CodeInvalid, true, "the address leads to another one; enter the CRM's own address")
	}
	return &apiError{status: res.StatusCode, code: e.Error.Code, message: msg}
}

func customerPath(id, rest string) string { return "/customers/" + url.PathEscape(id) + rest }
