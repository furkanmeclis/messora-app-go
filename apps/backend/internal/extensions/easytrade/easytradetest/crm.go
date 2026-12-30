// Package easytradetest is a CRM that keeps the contract of
// docs/EASYTRADE-CRM.md, for tests: consent, token, customers, writes and
// signed events. Section numbers are the contract's.
package easytradetest

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"io"
	"maps"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/easytrade"
)

// Host is the CRM's address in tests.
const Host = "crm.example.com"

// Write is one accepted write to a customer.
type Write struct {
	Method, Path string
	Body         map[string]any
}

type grant struct {
	redirect, challenge, workspace string
	expires                        time.Time
	used                           bool
}

type kept struct {
	body   string
	status int
	answer []byte
}

// Connection is what Messora handed over (§1.5).
type Connection struct {
	ID        string `json:"connection_id"`
	Workspace struct {
		Name string `json:"name"`
		URL  string `json:"url"`
	} `json:"workspace"`
	APIBase    string `json:"api_base"`
	APIKey     string `json:"api_key"`
	HookURL    string `json:"hook_url"`
	HookSecret string `json:"hook_secret"`
}

// CRM is the fake. Its exported fields may be read between requests.
type CRM struct {
	srv *httptest.Server
	mu  sync.Mutex

	down      bool
	codes     map[string]*grant
	token     string
	approved  string // the workspace of the token
	conn      *Connection
	customers map[string]map[string]any
	order     []string // oldest update first
	writes    []Write
	keys      map[string]kept
	calls     int
	seq       int
}

// New starts a CRM without customers.
func New() *CRM {
	c := &CRM{codes: map[string]*grant{}, customers: map[string]map[string]any{}, keys: map[string]kept{}}
	c.srv = httptest.NewServer(http.HandlerFunc(c.serve))
	return c
}

// Close stops it.
func (c *CRM) Close() { c.srv.Close() }

type transport struct{ c *CRM }

func (t transport) RoundTrip(r *http.Request) (*http.Response, error) {
	t.c.mu.Lock()
	down := t.c.down
	t.c.mu.Unlock()
	if down || r.URL.Host != Host || r.URL.Scheme != "https" {
		return nil, &url.Error{Op: r.Method, URL: r.URL.Host, Err: io.ErrUnexpectedEOF}
	}
	u, _ := url.Parse(t.c.srv.URL)
	r = r.Clone(r.Context())
	r.URL.Scheme, r.URL.Host = u.Scheme, u.Host
	return http.DefaultTransport.RoundTrip(r)
}

// Transport reaches the CRM at https://Host.
func (c *CRM) Transport() http.RoundTripper { return transport{c} }

// SetDown makes the CRM unreachable.
func (c *CRM) SetDown(down bool) { c.mu.Lock(); c.down = down; c.mu.Unlock() }

// Connection returns what Messora handed over, nil without a connection.
func (c *CRM) Connection() *Connection { c.mu.Lock(); defer c.mu.Unlock(); return c.conn }

// Token reports whether a token is valid.
func (c *CRM) Token() bool { c.mu.Lock(); defer c.mu.Unlock(); return c.token != "" }

// Writes returns the accepted writes to customers so far.
func (c *CRM) Writes() []Write { c.mu.Lock(); defer c.mu.Unlock(); return slices.Clone(c.writes) }

// Calls counts the API requests.
func (c *CRM) Calls() int { c.mu.Lock(); defer c.mu.Unlock(); return c.calls }

// Approve is the consent of a CRM user (§1.2–1.3): it checks the request and
// answers the address the browser is sent to.
func (c *CRM) Approve(authorize string, valid time.Duration) (string, error) {
	u, err := url.Parse(authorize)
	if err != nil {
		return "", err
	}
	q := u.Query()
	if u.Host != Host || u.Path != "/messora/connect" || q.Get("response_type") != "code" || q.Get("client_id") != "messora" ||
		q.Get("code_challenge_method") != "S256" || len(q.Get("code_challenge")) != 43 || q.Get("state") == "" ||
		!strings.HasPrefix(q.Get("workspace"), "https://") {
		return "", &url.Error{Op: "consent", URL: authorize, Err: io.ErrUnexpectedEOF}
	}
	code := random()
	c.mu.Lock()
	c.codes[code] = &grant{redirect: q.Get("redirect_uri"), challenge: q.Get("code_challenge"), workspace: q.Get("workspace"), expires: time.Now().Add(valid)}
	c.mu.Unlock()
	return q.Get("redirect_uri") + "?" + url.Values{"code": {code}, "state": {q.Get("state")}}.Encode(), nil
}

// Decline is the consent screen's "no".
func (c *CRM) Decline(authorize string) string {
	u, _ := url.Parse(authorize)
	q := u.Query()
	return q.Get("redirect_uri") + "?" + url.Values{"error": {"access_denied"}, "state": {q.Get("state")}}.Encode()
}

// Add adds a customer and returns its id.
func (c *CRM) Add(name, phone string, more map[string]any) string {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.add(name, phone, more)
}

func (c *CRM) add(name, phone string, more map[string]any) string {
	c.seq++
	id := strconv.Itoa(1000 + c.seq)
	cust := map[string]any{"id": id, "name": name, "phone": phone, "email": nil, "status": pair("active", "Aktif"), "source": "web",
		"sector": nil, "representative": map[string]any{"id": "7", "name": "Rep One", "email": "rep.one@example.com"},
		"stage": pair("new", "Yeni"), "last_call_outcome": nil, "next_appointment_at": nil, "marketing": "unknown", "messora_contact_id": nil,
		"url": "https://" + Host + "/customers/" + id, "last_note": nil, "open_quotation": nil, "last_sale": nil, "open_tasks": 0}
	maps.Copy(cust, more)
	c.customers[id] = cust
	c.touch(id)
	return id
}

func (c *CRM) touch(id string) {
	c.seq++
	c.customers[id]["updated_at"] = time.Now().UTC().Add(time.Duration(c.seq) * time.Millisecond).Format(time.RFC3339Nano)
	c.order = append(slices.DeleteFunc(c.order, func(x string) bool { return x == id }), id)
}

// Set changes a customer in the CRM itself.
func (c *CRM) Set(id string, values map[string]any) {
	c.mu.Lock()
	defer c.mu.Unlock()
	maps.Copy(c.customers[id], values)
	c.touch(id)
}

// Customer returns the customer object of an event (§3, without the card).
func (c *CRM) Customer(id string) map[string]any {
	c.mu.Lock()
	defer c.mu.Unlock()
	return object(c.customers[id])
}

// Count is the number of customers.
func (c *CRM) Count() int { c.mu.Lock(); defer c.mu.Unlock(); return len(c.customers) }

func object(cust map[string]any) map[string]any {
	out := maps.Clone(cust)
	for _, k := range []string{"last_note", "open_quotation", "last_sale", "open_tasks"} {
		delete(out, k)
	}
	return out
}

func pair(v, l string) map[string]any { return map[string]any{"value": v, "label": l} }

func random() string {
	b := make([]byte, 32)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// Event is an event about a customer as it is now (§4).
func (c *CRM) Event(typ, customer string, extra map[string]any) map[string]any {
	data := map[string]any{}
	if customer != "" {
		data["customer"] = c.Customer(customer)
	}
	maps.Copy(data, extra)
	return map[string]any{"id": uuid.NewString(), "type": typ, "occurred_at": time.Now().UTC().Format(time.RFC3339), "origin": "crm",
		"bulk": false, "data": data}
}

// Send delivers an event to the connection's webhook address through hc,
// signed at the given time, and answers the status.
func (c *CRM) Send(ctx context.Context, hc *http.Client, event map[string]any, at time.Time, secret string) (int, error) {
	conn := c.Connection()
	if secret == "" {
		secret = conn.HookSecret
	}
	body, err := json.Marshal(event)
	if err != nil {
		return 0, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, conn.HookURL, bytes.NewReader(body))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set(easytrade.SignatureHeader, easytrade.Sign(secret, at, body))
	res, err := hc.Do(req)
	if err != nil {
		return 0, err
	}
	return res.StatusCode, res.Body.Close()
}

type refusal struct {
	status    int
	code, msg string
}

func answer(status int, v any) (int, []byte) {
	b, _ := json.Marshal(v)
	return status, b
}

func (r refusal) answer() (int, []byte) {
	return answer(r.status, map[string]any{"error": map[string]string{"code": r.code, "message": r.msg}})
}

func (c *CRM) serve(w http.ResponseWriter, r *http.Request) {
	raw, _ := io.ReadAll(r.Body)
	c.mu.Lock()
	defer c.mu.Unlock()
	c.calls++
	status, body := c.handle(r, raw)
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_, _ = w.Write(body) //nolint:gosec // JSON of a test server
}

func (c *CRM) handle(r *http.Request, raw []byte) (int, []byte) {
	path, ok := strings.CutPrefix(r.URL.Path, "/api/messora/v1")
	if !ok {
		return refusal{404, "NOT_FOUND", "no such page"}.answer()
	}
	var in map[string]any
	if len(raw) > 0 && json.Unmarshal(raw, &in) != nil {
		return refusal{422, "INVALID", "not JSON"}.answer()
	}
	if path == "/token" {
		return c.exchange(in)
	}
	if c.token == "" || r.Header.Get("Authorization") != "Bearer "+c.token {
		return refusal{401, "UNAUTHENTICATED", "no such token"}.answer()
	}
	if r.Method == http.MethodGet {
		return c.route(r.Method, path, in)
	}
	key := r.Header.Get("Idempotency-Key")
	if key == "" {
		return refusal{422, "IDEMPOTENCY_KEY_MISSING", "Idempotency-Key is required"}.answer()
	}
	call := r.Method + " " + path + "\n" + string(raw)
	if k, ok := c.keys[key]; ok {
		if k.body != call {
			return refusal{409, "IDEMPOTENCY_KEY_REUSED", "the key was used for another request"}.answer()
		}
		return k.status, k.answer
	}
	status, body := c.route(r.Method, path, in)
	if status < 500 {
		c.keys[key] = kept{body: call, status: status, answer: body}
	}
	return status, body
}

func (c *CRM) exchange(in map[string]any) (int, []byte) {
	code, _ := in["code"].(string)
	verifier, _ := in["code_verifier"].(string)
	sum := sha256.Sum256([]byte(verifier))
	g := c.codes[code]
	if g == nil || g.used || time.Now().After(g.expires) || in["redirect_uri"] != g.redirect || in["client_id"] != "messora" ||
		in["grant_type"] != "authorization_code" || base64.RawURLEncoding.EncodeToString(sum[:]) != g.challenge {
		return refusal{422, "INVALID_GRANT", "the code is not valid"}.answer()
	}
	g.used = true
	c.token, c.approved = random(), g.workspace
	return answer(200, map[string]string{"access_token": c.token, "token_type": "Bearer"})
}

// Meta is the answer of GET /meta.
var Meta = map[string]any{
	"stages":          []any{pair("new", "Yeni"), pair("meeting", "Görüşme"), pair("won", "Kazanıldı")},
	"meeting_results": []any{map[string]any{"value": "interested", "label": "İlgileniyor", "writable": true}, map[string]any{"value": "sold", "label": "Satış", "writable": false}},
	"call_outcomes":   []any{pair("reached", "Ulaşıldı"), pair("not_reached", "Ulaşılamadı"), pair("call_later", "Tekrar ara")},
	"statuses":        []any{pair("active", "Aktif"), pair("inactive", "Pasif")},
	"representatives": []any{map[string]any{"value": "7", "label": "Rep One", "email": "rep.one@example.com"}, map[string]any{"value": "8", "label": "Rep Two", "email": "rep.two@example.com"}},
	"sectors":         []any{pair("retail", "Perakende")},
	"task_types":      []any{},
}

func (c *CRM) route(method, path string, in map[string]any) (int, []byte) {
	crm := map[string]string{"name": "EasyTrade CRM", "version": "1.0.0"}
	switch method + " " + path {
	case "GET /ping":
		return answer(200, map[string]any{"ok": true, "crm": crm})
	case "GET /meta":
		return answer(200, Meta)
	case "PUT /connection":
		b, _ := json.Marshal(in)
		var conn Connection
		_ = json.Unmarshal(b, &conn)
		if conn.Workspace.URL != c.approved {
			return refusal{409, "WORKSPACE_MISMATCH", "another workspace was approved"}.answer()
		}
		if conn.APIKey == "" || conn.HookSecret == "" || !strings.HasPrefix(conn.HookURL, "https://") || !strings.HasPrefix(conn.APIBase, conn.Workspace.URL) {
			return refusal{422, "INVALID", "the connection is not complete"}.answer()
		}
		c.conn = &conn
		return answer(200, map[string]any{"crm": crm})
	case "DELETE /connection":
		c.token, c.conn = "", nil
		return 204, nil
	case "POST /customers/lookup":
		cust, ambiguous := c.match(in)
		if cust == nil {
			return answer(200, map[string]any{"customer": nil, "ambiguous": false})
		}
		return answer(200, map[string]any{"customer": object(cust), "ambiguous": ambiguous})
	case "POST /customers":
		return c.create(in)
	}
	rest, ok := strings.CutPrefix(path, "/customers/")
	id, sub, _ := strings.Cut(rest, "/")
	cust := c.customers[id]
	if !ok || cust == nil {
		return refusal{404, "NOT_FOUND", "no such customer"}.answer()
	}
	if method == http.MethodGet && sub == "" {
		return answer(200, cust)
	}
	if sub != "link" && sub != "notes" && sub != "tasks" && cust["messora_contact_id"] == nil {
		if _, ambiguous := c.match(map[string]any{"phone": cust["phone"]}); ambiguous {
			return refusal{409, "CUSTOMER_AMBIGUOUS", "several customers have this phone"}.answer()
		}
	}
	out := map[string]any{}
	switch method + " " + sub {
	case "PUT link":
		cust["messora_contact_id"] = in["messora_contact_id"]
		return answer(200, map[string]any{"customer": object(cust)})
	case "PATCH ":
		for _, k := range []string{"name", "email", "sector"} {
			if v, ok := in[k]; ok {
				cust[k] = v
			}
		}
		if v, ok := in["status"].(string); ok {
			cust["status"] = pair(v, v)
		}
		out["customer"] = object(cust)
	case "POST notes":
		cust["last_note"] = map[string]any{"text": in["text"], "at": time.Now().UTC().Format(time.RFC3339)}
		out["note"] = map[string]string{"id": "1"}
	case "POST tasks":
		n, _ := cust["open_tasks"].(int)
		cust["open_tasks"] = n + 1
		out["task"] = map[string]string{"id": "1"}
	case "POST meetings":
		if in["result"] == "sold" {
			return refusal{422, "RESULT_NOT_WRITABLE", "this result cannot be written"}.answer()
		}
		if v, ok := in["stage"].(string); ok {
			cust["stage"] = pair(v, v)
		}
		if v, ok := in["appointment_at"]; ok {
			cust["next_appointment_at"] = v
		}
		out["meeting"] = map[string]string{"id": "1"}
	case "POST transfer-requests":
		out["transfer_request"] = map[string]string{"id": "1", "status": "pending"}
	case "PUT messaging-consent":
		cust["marketing"] = in["marketing"]
		out["customer"] = object(cust)
	default:
		return refusal{404, "NOT_FOUND", "no such call"}.answer()
	}
	c.touch(id)
	c.writes = append(c.writes, Write{Method: method, Path: path, Body: in})
	return answer(200, out)
}

// match is the contract's matching rule (§2).
func (c *CRM) match(in map[string]any) (map[string]any, bool) {
	if id, ok := in["messora_contact_id"]; ok {
		for _, cust := range c.customers {
			if cust["messora_contact_id"] == id {
				return cust, false
			}
		}
	}
	phone, ok := in["phone"].(string)
	if !ok {
		return nil, false
	}
	var found []map[string]any // newest first
	for _, id := range slices.Backward(c.order) {
		if c.customers[id]["phone"] == phone {
			found = append(found, c.customers[id])
		}
	}
	if len(found) == 0 {
		return nil, false
	}
	for _, cust := range found {
		if cust["status"].(map[string]any)["value"] != "inactive" {
			return cust, len(found) > 1
		}
	}
	return found[0], len(found) > 1
}

func (c *CRM) create(in map[string]any) (int, []byte) {
	phone, _ := in["phone"].(string)
	if !strings.HasPrefix(phone, "+905") {
		return refusal{422, "PHONE_NOT_SUPPORTED", "only Turkish mobile numbers"}.answer()
	}
	if cust, _ := c.match(in); cust != nil {
		cust["messora_contact_id"] = in["messora_contact_id"]
		return answer(200, map[string]any{"customer": object(cust), "created": false})
	}
	if e, ok := in["email"]; ok {
		for _, cust := range c.customers {
			if cust["email"] == e {
				return refusal{409, "EMAIL_IN_USE", "the address belongs to another customer"}.answer()
			}
		}
	}
	name, _ := in["name"].(string)
	id := c.add(name, phone, map[string]any{"email": in["email"], "messora_contact_id": in["messora_contact_id"], "source": in["source"]})
	c.writes = append(c.writes, Write{Method: http.MethodPost, Path: "/customers", Body: in})
	return answer(200, map[string]any{"customer": object(c.customers[id]), "created": true})
}
