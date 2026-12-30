// Package easytrade is the runtime of the EasyTrade CRM extension
// (extensions/easytrade-crm). Both sides implement the contract in
// docs/EASYTRADE-CRM.md; section numbers here are its.
package easytrade

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

// Key is the extension's key.
const Key = "easytrade-crm"

// Credentials of a connection.
const (
	fieldURL        = "crm_url"
	fieldToken      = "access_token"
	fieldHookSecret = "hook_secret"
)

const (
	clientID = "messora"
	// hookPath is the path of the webhook address the CRM sends to.
	hookPath = "events"
	// SignatureHeader signs an event (§4).
	SignatureHeader = "Messora-Signature"
	// maxSkew is how far an event's time may be off.
	maxSkew = 5 * time.Minute
)

// Runtime implements sdk.Runtime, sdk.Exchanger and sdk.Refresher.
type Runtime struct{ now func() time.Time }

// New returns the runtime.
func New() *Runtime { return &Runtime{now: time.Now} }

// Key implements sdk.Runtime.
func (*Runtime) Key() string { return Key }

type remote struct {
	Name    string `json:"name"`
	Version string `json:"version"`
}

// Exchange implements sdk.Exchanger (§1.4).
func (*Runtime) Exchange(ctx context.Context, c *sdk.Conn, code, verifier, redirectURI string) (map[string]string, error) {
	cl, err := newClient(c, "")
	if err != nil {
		return nil, err
	}
	var out struct {
		AccessToken string `json:"access_token"`
	}
	err = cl.do(ctx, http.MethodPost, "/token", map[string]string{"grant_type": "authorization_code", "code": code,
		"redirect_uri": redirectURI, "client_id": clientID, "code_verifier": verifier}, uuid.New(), &out)
	var refused *apiError
	if errors.As(err, &refused) {
		return nil, refused.asSDK()
	}
	if err != nil {
		return nil, err
	}
	if out.AccessToken == "" {
		return nil, sdk.Errorf(sdk.CodeRemote, true, "the CRM answered without a token")
	}
	return map[string]string{fieldToken: out.AccessToken}, nil
}

// Connect implements sdk.Runtime (§1.5): it proves the token, then hands the
// CRM the webhook address, its secret and the connection's API key. It is
// idempotent, so a check repairs a connection.
func (r *Runtime) Connect(ctx context.Context, c *sdk.Conn, h sdk.Host) (sdk.Setup, error) {
	cl, err := api(c)
	if err != nil {
		return sdk.Setup{}, err
	}
	if err := cl.ping(ctx); err != nil {
		return sdk.Setup{}, err
	}
	key, err := h.APIKey(ctx)
	if err != nil {
		return sdk.Setup{}, err
	}
	secret, err := h.Secret(ctx, fieldHookSecret)
	if err != nil {
		return sdk.Setup{}, err
	}
	var out struct {
		CRM remote `json:"crm"`
	}
	err = cl.do(ctx, http.MethodPut, "/connection", map[string]any{
		"connection_id": c.ID.String(),
		"workspace":     map[string]string{"name": c.Workspace.Name, "url": c.Workspace.URL},
		"api_base":      c.Workspace.APIBase, "api_key": key,
		"hook_url": c.HookURL(hookPath), "hook_secret": secret,
	}, uuid.New(), &out)
	if err != nil {
		return sdk.Setup{}, plain(err)
	}
	raw, err := json.Marshal(out.CRM)
	return sdk.Setup{Remote: raw}, err
}

func (c *client) ping(ctx context.Context) error {
	var out struct {
		OK bool `json:"ok"`
	}
	if err := c.get(ctx, "/ping", &out); err != nil {
		return plain(err)
	}
	if !out.OK {
		return sdk.Errorf(sdk.CodeRemote, false, "the CRM answers that it is not ready")
	}
	return nil
}

// Probe implements sdk.Runtime.
func (*Runtime) Probe(ctx context.Context, c *sdk.Conn) error {
	cl, err := api(c)
	if err != nil {
		return err
	}
	return cl.ping(ctx)
}

// Disconnect implements sdk.Runtime: the token ends in the CRM; one that
// ended already is fine.
func (*Runtime) Disconnect(ctx context.Context, c *sdk.Conn) error {
	if c.Creds[fieldToken] == "" {
		return nil
	}
	cl, err := api(c)
	if err != nil {
		return err
	}
	err = cl.do(ctx, http.MethodDelete, "/connection", nil, uuid.New(), nil)
	var refused *apiError
	if errors.As(err, &refused) || sdk.CodeOf(err) == sdk.CodeAuth {
		return nil
	}
	return err
}

// Callback implements sdk.Runtime: the authorization goes through Exchange.
func (*Runtime) Callback(context.Context, *sdk.Conn, *http.Request, []byte) (map[string]string, error) {
	return nil, sdk.Errorf(sdk.CodeInvalid, true, "not a callback of this extension")
}

// Sign makes the signature header of a body (§4).
func Sign(secret string, at time.Time, body []byte) string {
	t := strconv.FormatInt(at.Unix(), 10)
	return "t=" + t + ",v1=" + hex.EncodeToString(mac(secret, t, body))
}

func mac(secret, t string, body []byte) []byte {
	m := hmac.New(sha256.New, []byte(secret))
	m.Write([]byte(t + "."))
	m.Write(body)
	return m.Sum(nil)
}

// verify checks the signature header and that its time is recent.
func verify(secret, header string, body []byte, now time.Time) bool {
	var t string
	var sigs []string
	for part := range strings.SplitSeq(header, ",") {
		k, v, _ := strings.Cut(strings.TrimSpace(part), "=")
		switch k {
		case "t":
			t = v
		case "v1":
			sigs = append(sigs, v)
		}
	}
	sec, err := strconv.ParseInt(t, 10, 64)
	if secret == "" || err != nil || now.Sub(time.Unix(sec, 0)).Abs() > maxSkew {
		return false
	}
	want := mac(secret, t, body)
	for _, s := range sigs {
		if got, err := hex.DecodeString(s); err == nil && hmac.Equal(got, want) {
			return true
		}
	}
	return false
}

// Webhook implements sdk.Runtime (§4).
func (r *Runtime) Webhook(_ context.Context, c *sdk.Conn, path string, h http.Header, body []byte) (sdk.Delivery, error) {
	if path != hookPath || !verify(c.Creds[fieldHookSecret], h.Get(SignatureHeader), body, r.now()) {
		return sdk.Delivery{}, sdk.ErrUnauthorized
	}
	var e struct {
		ID   uuid.UUID `json:"id"`
		Type string    `json:"type"`
	}
	if err := json.Unmarshal(body, &e); err != nil || e.ID == uuid.Nil {
		return sdk.Delivery{}, sdk.Errorf(sdk.CodeInvalid, true, "the event cannot be read")
	}
	if _, ok := events[e.Type]; !ok {
		return sdk.Delivery{}, sdk.ErrIgnore
	}
	return sdk.Delivery{Topic: e.Type, DedupKey: e.ID.String(), Payload: body}, nil
}

// plain gives a refusal of the CRM the host's form.
func plain(err error) error {
	var refused *apiError
	if errors.As(err, &refused) {
		return refused.asSDK()
	}
	return err
}
