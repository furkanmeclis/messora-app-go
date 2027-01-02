// Package whatsapptest is a programmable stand-in for Meta's Graph API. It
// lets tests (and the local E2E stack) exercise every send outcome —
// success, Meta error codes, slow responses, dropped connections — without
// ever contacting Meta.
package whatsapptest

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

// Behavior scripts the response to one send request.
type Behavior struct {
	// ErrorCode/HTTPStatus return a Graph API error (e.g. 130429, 429).
	ErrorCode  int
	HTTPStatus int
	// Delay before answering (exceed the client timeout to simulate one).
	Delay time.Duration
	// DropConnection reads the request, then closes the connection without
	// a response: the classic ambiguous outcome.
	DropConnection bool
	// BareStatus answers with this status and a non-JSON body (gateway error).
	BareStatus int
	// ErrorBody answers with HTTPStatus and this JSON body as it is (an
	// error without a code, or with code 0).
	ErrorBody string
}

// Sent is a recorded outbound message.
type Sent struct {
	PhoneNumberID string
	Token         string
	Message       whatsapp.Message
	// Raw is the request body exactly as received.
	Raw   json.RawMessage
	WAMID string // empty when the scripted behavior failed
	// At is when the request arrived (throughput tests).
	At time.Time
}

// MarkReadCall is a recorded read receipt / typing indicator request.
type MarkReadCall struct {
	PhoneNumberID string
	Token         string
	WAMID         string
	Typing        bool
	Raw           json.RawMessage
}

// SMBSyncCall is a recorded POST /{phone-number-id}/smb_app_data.
type SMBSyncCall struct {
	PhoneNumberID string
	Token         string
	Kind          whatsapp.SMBSyncKind
	RequestID     string // empty when the scripted error answered
}

// Server is the mock.
type Server struct {
	*httptest.Server
	mu        sync.Mutex
	script    []Behavior
	sent      []Sent
	numbers   map[string][]whatsapp.PhoneNumber // waba → numbers
	templates map[string][]whatsapp.TemplateInfo
	media     map[string][]byte
	uploads   int // media uploads received
	mediaType map[string]string
	tokens    map[string]bool // accepted access tokens; empty = accept all
	tokenInfo map[string]TokenInfo
	exchanged map[string]string // short-lived token → long-lived token
	currency  map[string]string // waba → currency
	owners    map[string]string // waba → owner business (portfolio) id
	pricing   map[string][]whatsapp.PricingDataPoint
	pricingQ  []string          // pricing_analytics field expansions requested
	created   []json.RawMessage // template creation bodies, as received
	edits     []json.RawMessage // template edit bodies, as received
	// editRefusal is what Meta answers a template edit with (nil: takes it).
	editRefusal *whatsapp.APIError
	subscribed  map[string][]string                      // waba → subscribed app IDs
	overrides   map[string]string                        // waba + " " + app ID → override_callback_uri
	webhookCfg  map[string]whatsapp.WebhookConfiguration // phone number ID → webhook_configuration
	// Embedded Signup (Tech Provider).
	codes      map[string]signupCode // single-use code → what it grants
	apps       map[string]string     // app ID → app secret (scripted apps only)
	appSubs    map[string][]whatsapp.AppSubscription
	registered map[string]string // phone number ID → PIN
	failures   map[string][]failure
	outages    map[string]failure // like failures, until EndOutage
	delays     map[string]time.Duration
	calls      map[string]int // requests by "METHOD edge"
	autoSignup bool
	// Messora's own business (portfolio.go).
	portfolio portfolio
	markReads []MarkReadCall
	smbSyncs  []SMBSyncCall
	smbErrors map[whatsapp.SMBSyncKind]int
	smbDone   map[string]bool               // phone number ID + kind Meta accepted: it does so once
	smbDrops  map[whatsapp.SMBSyncKind]bool // accept the next request, lose the answer
}

type signupCode struct {
	token, appID string
}

type failure struct {
	status, code int
	msg          string
}

// DefaultAppID is the app debug_token reports for a token whose info is not
// scripted, and the app POST /{waba}/subscribed_apps subscribes.
const DefaultAppID = "1234"

// DefaultWABA is the WhatsApp Business Account the "messages" notification
// builders put in entry[].id (Meta sends the WABA that owns the number).
// Use ForWABA for another account.
const DefaultWABA = "102030405060"

// DefaultBusinessID is the business portfolio that owns a WABA whose owner
// is not scripted (GET /{waba}?fields=owner_business_info).
const DefaultBusinessID = "908070605040"

// Subscribed returns the apps subscribed to waba's webhooks.
func (s *Server) Subscribed(waba string) []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]string(nil), s.subscribed[waba]...)
}

// SetSubscribed scripts the apps subscribed to waba (none to clear).
func (s *Server) SetSubscribed(waba string, appIDs ...string) {
	s.mu.Lock()
	s.subscribed[waba] = appIDs
	s.mu.Unlock()
}

func (s *Server) subscribedApps(w http.ResponseWriter, r *http.Request, waba, token string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	app := DefaultAppID
	if info, ok := s.tokenInfo[token]; ok && info.AppID != "" {
		app = info.AppID
	}
	if r.Method == http.MethodDelete {
		keep := []string{}
		for _, a := range s.subscribed[waba] {
			if a != app {
				keep = append(keep, a)
			}
		}
		s.subscribed[waba] = keep
		writeJSON(w, http.StatusOK, map[string]any{"success": true})
		return
	}
	if r.Method == http.MethodPost {
		for _, a := range s.subscribed[waba] {
			if a == app {
				writeJSON(w, http.StatusOK, map[string]any{"success": true})
				return
			}
		}
		s.subscribed[waba] = append(s.subscribed[waba], app)
		writeJSON(w, http.StatusOK, map[string]any{"success": true})
		return
	}
	data := []any{}
	for _, a := range s.subscribed[waba] {
		d := map[string]any{"whatsapp_business_api_data": map[string]string{"id": a, "name": "App " + a}}
		if uri := s.overrides[waba+" "+a]; uri != "" {
			d["override_callback_uri"] = uri
		}
		data = append(data, d)
	}
	writeJSON(w, http.StatusOK, map[string]any{"data": data})
}

// SetSubscriptionOverride scripts the WABA's alternate callback URL for
// app (override_callback_uri in GET /{waba}/subscribed_apps; "" clears it).
func (s *Server) SetSubscriptionOverride(waba, appID, uri string) {
	s.mu.Lock()
	s.overrides[waba+" "+appID] = uri
	s.mu.Unlock()
}

// SetWebhookConfiguration scripts GET /{phone-number-id}?fields=webhook_configuration.
// A number without one answers without the field.
func (s *Server) SetWebhookConfiguration(phoneNumberID string, cfg whatsapp.WebhookConfiguration) {
	s.mu.Lock()
	s.webhookCfg[phoneNumberID] = cfg
	s.mu.Unlock()
}

func (s *Server) webhookConfiguration(w http.ResponseWriter, id string) {
	s.mu.Lock()
	cfg, ok := s.webhookCfg[id]
	s.mu.Unlock()
	out := map[string]any{"id": id}
	if ok {
		c := map[string]string{}
		for k, v := range map[string]string{"phone_number": cfg.PhoneNumber, "whatsapp_business_account": cfg.WhatsAppBusinessAccount, "application": cfg.Application} {
			if v != "" {
				c[k] = v
			}
		}
		out["webhook_configuration"] = c
	}
	writeJSON(w, http.StatusOK, out)
}

// SetCurrency scripts GET /{waba}?fields=currency.
func (s *Server) SetCurrency(waba, currency string) {
	s.mu.Lock()
	s.currency[waba] = currency
	s.mu.Unlock()
}

// SetOwnerBusiness scripts GET /{waba}?fields=owner_business_info; "-"
// answers without the field (a token that may not read it).
func (s *Server) SetOwnerBusiness(waba, businessID string) {
	s.mu.Lock()
	s.owners[waba] = businessID
	s.mu.Unlock()
}

// SetPricingAnalytics scripts the data points pricing_analytics returns for
// a WABA (a nil Cost omits "cost", as for accounts on a partner's credit
// line).
func (s *Server) SetPricingAnalytics(waba string, points []whatsapp.PricingDataPoint) {
	s.mu.Lock()
	s.pricing[waba] = points
	s.mu.Unlock()
}

// PricingQueries returns the pricing_analytics field expansions requested.
func (s *Server) PricingQueries() []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]string(nil), s.pricingQ...)
}

// SetThroughput changes a registered number's throughput level.
func (s *Server) SetThroughput(waba, phoneNumberID, level string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.numbers[waba] {
		if s.numbers[waba][i].ID == phoneNumberID {
			s.numbers[waba][i].Throughput.Level = level
		}
	}
}

// SetNameStatus changes a registered number's name_status and new_name_status.
func (s *Server) SetNameStatus(waba, phoneNumberID, status, newStatus string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.numbers[waba] {
		if s.numbers[waba][i].ID == phoneNumberID {
			s.numbers[waba][i].NameStatus, s.numbers[waba][i].NewNameStatus = status, newStatus
		}
	}
}

// SetOnBizApp changes a registered number's is_on_biz_app and platform_type.
func (s *Server) SetOnBizApp(waba, phoneNumberID string, on *bool, platformType string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.numbers[waba] {
		if s.numbers[waba][i].ID == phoneNumberID {
			s.numbers[waba][i].IsOnBizApp, s.numbers[waba][i].PlatformType = on, platformType
		}
	}
}

// wabaFields answers GET /{waba}?fields=… (currency, pricing_analytics);
// false when id is not a known WABA.
func (s *Server) wabaFields(w http.ResponseWriter, r *http.Request, waba string) bool {
	fields := r.URL.Query().Get("fields")
	s.mu.Lock()
	defer s.mu.Unlock()
	_, known := s.numbers[waba]
	if !known {
		_, known = s.currency[waba]
	}
	if !known {
		return false
	}
	switch {
	case strings.HasPrefix(fields, "pricing_analytics"):
		s.pricingQ = append(s.pricingQ, fields)
		points := s.pricing[waba]
		if points == nil {
			points = []whatsapp.PricingDataPoint{}
		}
		writeJSON(w, http.StatusOK, map[string]any{"id": waba, "pricing_analytics": map[string]any{
			"data": []any{map[string]any{"data_points": points}}}})
	case fields == "owner_business_info":
		switch owner := s.owners[waba]; owner {
		case "-":
			writeJSON(w, http.StatusOK, map[string]any{"id": waba})
		case "":
			writeJSON(w, http.StatusOK, map[string]any{"id": waba, "owner_business_info": map[string]string{"id": DefaultBusinessID, "name": "Acme"}})
		default:
			writeJSON(w, http.StatusOK, map[string]any{"id": waba, "owner_business_info": map[string]string{"id": owner, "name": "Acme"}})
		}
	case fields == "currency":
		cur := s.currency[waba]
		if cur == "" {
			cur = "USD"
		}
		writeJSON(w, http.StatusOK, map[string]any{"id": waba, "currency": cur})
	default:
		writeJSON(w, http.StatusOK, map[string]any{"id": waba})
	}
	return true
}

// TokenInfo scripts debug_token for one token. The zero value of a token
// that was never scripted is a valid, permanent System User token with
// both WhatsApp scopes on every asset.
type TokenInfo struct {
	Invalid   bool
	Error     string
	AppID     string // DefaultAppID when empty
	Type      string
	ExpiresAt int64 // unix seconds, 0 = never
	Scopes    []string
	Targets   map[string][]string
}

// SetTokenInfo scripts what debug_token reports for token.
func (s *Server) SetTokenInfo(token string, info TokenInfo) {
	s.mu.Lock()
	s.tokenInfo[token] = info
	s.mu.Unlock()
}

// AllowExchange makes oauth/access_token trade short for long.
func (s *Server) AllowExchange(short, long string) {
	s.mu.Lock()
	s.exchanged[short] = long
	s.mu.Unlock()
}

func (s *Server) debugToken(w http.ResponseWriter, r *http.Request) {
	tok := r.URL.Query().Get("input_token")
	s.mu.Lock()
	info, scripted := s.tokenInfo[tok]
	restricted := len(s.tokens) > 0 && !s.tokens[tok]
	s.mu.Unlock()
	if !scripted {
		info = TokenInfo{Type: "SYSTEM_USER", Invalid: restricted}
		if restricted {
			info.Error = "Error validating access token: Session has expired"
		}
	}
	if info.Type == "" {
		info.Type = "SYSTEM_USER"
	}
	if info.Scopes == nil {
		info.Scopes = []string{"whatsapp_business_management", "whatsapp_business_messaging"}
	}
	if info.AppID == "" {
		info.AppID = DefaultAppID
	}
	granular := []map[string]any{}
	for scope, ids := range info.Targets {
		granular = append(granular, map[string]any{"scope": scope, "target_ids": ids})
	}
	data := map[string]any{"app_id": info.AppID, "type": info.Type, "is_valid": !info.Invalid,
		"expires_at": info.ExpiresAt, "data_access_expires_at": 0, "scopes": info.Scopes, "granular_scopes": granular}
	if info.Invalid {
		data["error"] = map[string]any{"code": 190, "subcode": 463, "message": info.Error}
	}
	writeJSON(w, http.StatusOK, map[string]any{"data": data})
}

func (s *Server) exchange(w http.ResponseWriter, r *http.Request) {
	if code := r.URL.Query().Get("code"); code != "" {
		s.exchangeCode(w, r, code)
		return
	}
	s.mu.Lock()
	long, ok := s.exchanged[r.URL.Query().Get("fb_exchange_token")]
	s.mu.Unlock()
	if !ok {
		graphError(w, http.StatusBadRequest, 190, "Invalid OAuth access token")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"access_token": long, "token_type": "bearer", "expires_in": 5183944})
}

// ── Embedded Signup (Tech Provider) ────────────────────────────────────────

// SetApp scripts a Meta app: the code exchange then requires its secret
// and app tokens ("id|secret") are checked against it.
func (s *Server) SetApp(appID, secret string) {
	s.mu.Lock()
	s.apps[appID] = secret
	s.mu.Unlock()
}

// Signup is what an Embedded Signup grants: Meta's popup ends with a code
// that trades for a business token with access to WABA and its number.
type Signup struct {
	AppID         string // the Tech Provider's app (DefaultAppID when empty)
	WABA          string
	PhoneNumberID string
	Display       string // display phone number
	VerifiedName  string
	Status        string // the number's status before registration ("PENDING" when empty)
	// OnBizApp and PlatformType are the number's is_on_biz_app and
	// platform_type (coexistence); left out when nil and "".
	OnBizApp     *bool
	PlatformType string
}

// AddSignup provisions what one Embedded Signup creates on Meta's side (the
// WABA, its number, a business token restricted to the WABA) and returns
// the single-use code and the business token.
func (s *Server) AddSignup(sg Signup) (code, token string) {
	if sg.AppID == "" {
		sg.AppID = DefaultAppID
	}
	if sg.Status == "" {
		sg.Status = "PENDING"
	}
	code, token = newID("es-code-"), newID("EAAB-business-")
	s.provision(sg, code, token)
	return code, token
}

func (s *Server) provision(sg Signup, code, token string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	known := false
	for _, n := range s.numbers[sg.WABA] {
		known = known || n.ID == sg.PhoneNumberID
	}
	if !known {
		s.numbers[sg.WABA] = append(s.numbers[sg.WABA], whatsapp.PhoneNumber{ID: sg.PhoneNumberID, DisplayPhoneNumber: sg.Display,
			VerifiedName: sg.VerifiedName, QualityRating: "GREEN", Status: sg.Status, CodeVerificationStatus: "VERIFIED",
			IsOnBizApp: sg.OnBizApp, PlatformType: sg.PlatformType})
	}
	s.codes[code] = signupCode{token: token, appID: sg.AppID}
	if len(s.tokens) > 0 {
		s.tokens[token] = true
	}
	s.tokenInfo[token] = TokenInfo{AppID: sg.AppID, Type: "SYSTEM_USER",
		Scopes:  []string{"whatsapp_business_management", "whatsapp_business_messaging", "business_management"},
		Targets: map[string][]string{"whatsapp_business_management": {sg.WABA}, "whatsapp_business_messaging": {sg.WABA}}}
}

// autoSignupCode recognises the codes of the E2E stack's fake SDK,
// "e2e-es.<waba>.<phone number id>", and provisions them on first use.
func (s *Server) autoSignupCode(code string) {
	parts := strings.Split(code, ".")
	if len(parts) != 3 || parts[0] != "e2e-es" || !digits(parts[1]) || !digits(parts[2]) {
		return
	}
	s.mu.Lock()
	_, issued := s.codes[code]
	_, used := s.codes["used:"+code]
	s.mu.Unlock()
	if !issued && !used {
		s.provision(Signup{AppID: DefaultAppID, WABA: parts[1], PhoneNumberID: parts[2], Display: "+90 555 " + parts[2][max(0, len(parts[2])-7):],
			VerifiedName: "E2E İşletme", Status: "PENDING"}, code, "EAAB-e2e-"+parts[1])
	}
}

func digits(v string) bool {
	if v == "" || len(v) > 32 {
		return false
	}
	for _, c := range v {
		if c < '0' || c > '9' {
			return false
		}
	}
	return true
}

func (s *Server) exchangeCode(w http.ResponseWriter, r *http.Request, code string) {
	q := r.URL.Query()
	if s.autoSignup {
		s.autoSignupCode(code)
	}
	s.mu.Lock()
	c, ok := s.codes[code]
	secret, scripted := s.apps[q.Get("client_id")]
	badSecret := scripted && secret != q.Get("client_secret")
	otherApp := ok && c.appID != q.Get("client_id")
	if ok && !badSecret && !otherApp {
		delete(s.codes, code) // single use
		s.codes["used:"+code] = signupCode{}
	}
	s.mu.Unlock()
	switch {
	case badSecret:
		graphError(w, http.StatusBadRequest, 1, "Error validating client secret.")
	case !ok:
		graphError(w, http.StatusBadRequest, 100, "This authorization code has been used or has expired.")
	case otherApp:
		graphError(w, http.StatusBadRequest, 100, "The code was issued to another app.")
	default:
		writeJSON(w, http.StatusOK, map[string]any{"access_token": c.token, "token_type": "bearer"})
	}
}

// appTokenOK checks an app token ("id|secret") against a scripted app;
// other bearer tokens, and apps that were not scripted, pass.
func (s *Server) appTokenOK(r *http.Request) bool {
	id, secret, ok := strings.Cut(strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer "), "|")
	if !ok {
		return true
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	want, scripted := s.apps[id]
	return !scripted || want == secret
}

// SetAppSubscription scripts GET /{app-id}/subscriptions.
func (s *Server) SetAppSubscription(appID string, sub whatsapp.AppSubscription) {
	s.mu.Lock()
	s.appSubs[appID] = []whatsapp.AppSubscription{sub}
	s.mu.Unlock()
}

func (s *Server) appSubscriptions(w http.ResponseWriter, appID string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	data := []any{}
	for _, sub := range s.appSubs[appID] {
		fields := []any{}
		for _, f := range sub.Fields {
			fields = append(fields, map[string]string{"name": f, "version": "v26.0"})
		}
		data = append(data, map[string]any{"object": sub.Object, "callback_url": sub.CallbackURL, "active": sub.Active, "fields": fields})
	}
	writeJSON(w, http.StatusOK, map[string]any{"data": data})
}

// Registered returns the PIN a number was registered with ("" if never).
func (s *Server) Registered(phoneNumberID string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.registered[phoneNumberID]
}

// Registrations counts the register calls that succeeded.
func (s *Server) Registrations() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.registered)
}

func (s *Server) register(w http.ResponseWriter, r *http.Request, phoneNumberID string) {
	var body struct {
		Product string `json:"messaging_product"`
		PIN     string `json:"pin"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Product != "whatsapp" || len(body.PIN) != 6 || !digits(body.PIN) {
		graphError(w, http.StatusBadRequest, 100, "Invalid parameter: pin must be 6 digits")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.registered[phoneNumberID] = body.PIN
	for waba := range s.numbers {
		for i := range s.numbers[waba] {
			if s.numbers[waba][i].ID == phoneNumberID {
				s.numbers[waba][i].Status = "CONNECTED"
			}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

// FailOnce makes the next request matching method and edge fail with a
// Graph error. edge is the path's last part after the node id
// ("subscribed_apps", "register", "phone_numbers"), "" for the node itself,
// "oauth" for the code exchange and "debug_token".
func (s *Server) FailOnce(method, edge string, code int, msg string) {
	s.mu.Lock()
	k := method + " " + edge
	s.failures[k] = append(s.failures[k], failure{status: http.StatusBadRequest, code: code, msg: msg})
	s.mu.Unlock()
}

// Outage makes every method request for edge fail with status and code
// until EndOutage.
func (s *Server) Outage(method, edge string, status, code int) {
	s.mu.Lock()
	s.outages[method+" "+edge] = failure{status: status, code: code, msg: "scripted outage"}
	s.mu.Unlock()
}

// EndOutage ends what Outage started.
func (s *Server) EndOutage(method, edge string) {
	s.mu.Lock()
	delete(s.outages, method+" "+edge)
	s.mu.Unlock()
}

// Delay makes every method request for edge wait d before it is looked at;
// one whose caller gave up meanwhile has no effect. 0 ends it.
func (s *Server) Delay(method, edge string, d time.Duration) {
	s.mu.Lock()
	s.delays[method+" "+edge] = d
	s.mu.Unlock()
}

// delayed waits as Delay says; true when the caller is gone.
func (s *Server) delayed(r *http.Request, edge string) bool {
	s.mu.Lock()
	d := s.delays[r.Method+" "+edge]
	s.mu.Unlock()
	if d <= 0 {
		return false
	}
	// Reading the body lets the server notice that the caller is gone.
	b, _ := io.ReadAll(r.Body)
	r.Body = io.NopCloser(bytes.NewReader(b))
	select {
	case <-r.Context().Done():
		return true
	case <-time.After(d):
		return false
	}
}

// Calls is how many method requests for edge arrived.
func (s *Server) Calls(method, edge string) int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.calls[method+" "+edge]
}

// scriptedFailure answers a request FailOnce or Outage scripted; false
// otherwise.
func (s *Server) scriptedFailure(w http.ResponseWriter, method, edge string) bool {
	s.mu.Lock()
	k := method + " " + edge
	s.calls[k]++
	if f, ok := s.outages[k]; ok {
		s.mu.Unlock()
		graphError(w, f.status, f.code, f.msg)
		return true
	}
	list := s.failures[k]
	if len(list) == 0 {
		s.mu.Unlock()
		return false
	}
	f := list[0]
	s.failures[k] = list[1:]
	s.mu.Unlock()
	graphError(w, f.status, f.code, f.msg)
	return true
}

// New starts a mock Graph API.
func New() *Server {
	s := newServer()
	s.Server = httptest.NewServer(http.HandlerFunc(s.serve))
	return s
}

// NewHandler returns the mock as an http.Handler for embedding in another
// server (E2E stack).
func NewHandler() (*Server, http.Handler) {
	s := newServer()
	return s, http.HandlerFunc(s.serve)
}

// NewAutoSignupHandler is NewHandler for the E2E stack (messora fake-meta):
// Embedded Signup codes of the form "e2e-es.<waba>.<phone number id>",
// which the E2E fake SDK hands out, provision their WABA and number on
// first use, and the Tech Provider app's subscription answers as set up.
func NewAutoSignupHandler(appID, callbackURL string) (*Server, http.Handler) {
	s := newServer()
	s.autoSignup = true
	// Only the business tokens it hands out work: a made-up token (the
	// connect form's error path) is refused as by Meta.
	s.tokens["\x00no-token"] = true
	if appID != "" {
		s.appSubs[appID] = []whatsapp.AppSubscription{{Object: "whatsapp_business_account", CallbackURL: callbackURL, Active: true,
			Fields: []string{"messages", "message_template_status_update", "account_update"}}}
	}
	return s, http.HandlerFunc(s.serve)
}

func newServer() *Server {
	return &Server{numbers: map[string][]whatsapp.PhoneNumber{}, templates: map[string][]whatsapp.TemplateInfo{},
		media: map[string][]byte{}, mediaType: map[string]string{}, tokens: map[string]bool{},
		tokenInfo: map[string]TokenInfo{}, exchanged: map[string]string{}, currency: map[string]string{}, owners: map[string]string{},
		pricing: map[string][]whatsapp.PricingDataPoint{}, subscribed: map[string][]string{},
		overrides: map[string]string{}, webhookCfg: map[string]whatsapp.WebhookConfiguration{},
		codes: map[string]signupCode{}, apps: map[string]string{}, appSubs: map[string][]whatsapp.AppSubscription{},
		registered: map[string]string{}, failures: map[string][]failure{}, outages: map[string]failure{}, delays: map[string]time.Duration{}, calls: map[string]int{}, smbErrors: map[whatsapp.SMBSyncKind]int{},
		smbDone: map[string]bool{}, smbDrops: map[whatsapp.SMBSyncKind]bool{}}
}

// Script queues behaviors for the next send requests (FIFO); once exhausted
// every send succeeds.
func (s *Server) Script(b ...Behavior) {
	s.mu.Lock()
	s.script = append(s.script, b...)
	s.mu.Unlock()
}

// Sent returns recorded messages.
func (s *Server) Sent() []Sent {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]Sent(nil), s.sent...)
}

// AddPhoneNumber registers a number under a WABA.
func (s *Server) AddPhoneNumber(waba string, n whatsapp.PhoneNumber) {
	s.mu.Lock()
	s.numbers[waba] = append(s.numbers[waba], n)
	s.mu.Unlock()
}

// RemovePhoneNumber takes a number off a WABA.
func (s *Server) RemovePhoneNumber(waba, phoneNumberID string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	keep := []whatsapp.PhoneNumber{}
	for _, n := range s.numbers[waba] {
		if n.ID != phoneNumberID {
			keep = append(keep, n)
		}
	}
	s.numbers[waba] = keep
}

// SetNumberStatus changes a registered number's status (PENDING, CONNECTED).
func (s *Server) SetNumberStatus(waba, phoneNumberID, status string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.numbers[waba] {
		if s.numbers[waba][i].ID == phoneNumberID {
			s.numbers[waba][i].Status = status
		}
	}
}

// AddTemplate registers a template under a WABA.
func (s *Server) AddTemplate(waba string, t whatsapp.TemplateInfo) {
	s.mu.Lock()
	s.templates[waba] = append(s.templates[waba], t)
	s.mu.Unlock()
}

// RequireToken makes the mock reject other tokens with error 190.
func (s *Server) RequireToken(t string) {
	s.mu.Lock()
	s.tokens[t] = true
	s.mu.Unlock()
}

func newID(prefix string) string {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	return prefix + hex.EncodeToString(b)
}

// numericID is a random id of digits, like Meta's object ids.
func numericID() string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	n := uint64(0)
	for _, x := range b {
		n = n<<8 | uint64(x)
	}
	return fmt.Sprint(1e15 + n%9e15)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func graphError(w http.ResponseWriter, status, code int, msg string) {
	writeJSON(w, status, map[string]any{"error": map[string]any{
		"message": fmt.Sprintf("(#%d) %s", code, msg), "type": "OAuthException", "code": code,
		"error_data": map[string]any{"messaging_product": "whatsapp", "details": msg}, "fbtrace_id": "mock",
	}})
}

func (s *Server) serve(w http.ResponseWriter, r *http.Request) {
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if strings.HasPrefix(r.URL.Path, "/media-download/") {
		s.download(w, r, strings.TrimPrefix(r.URL.Path, "/media-download/"))
		return
	}
	if len(parts) < 2 || !strings.HasPrefix(parts[0], "v") {
		http.NotFound(w, r)
		return
	}
	edge := ""
	if len(parts) > 2 {
		edge = parts[2]
	}
	if parts[1] == "oauth" || parts[1] == "debug_token" {
		edge = parts[1]
	}
	if s.delayed(r, edge) || s.scriptedFailure(w, r.Method, edge) {
		return
	}
	// Token endpoints authenticate with an app token, not the inspected one.
	switch parts[1] {
	case "debug_token":
		if !s.appTokenOK(r) {
			graphError(w, http.StatusBadRequest, 190, "Invalid OAuth access token - Cannot parse access token")
			return
		}
		s.debugToken(w, r)
		return
	case "oauth":
		s.exchange(w, r)
		return
	}
	if edge == "subscriptions" && r.Method == http.MethodGet {
		if !s.appTokenOK(r) {
			graphError(w, http.StatusBadRequest, 190, "Invalid OAuth access token - Cannot parse access token")
			return
		}
		s.appSubscriptions(w, parts[1])
		return
	}
	// Resumable upload: POST /{app}/uploads opens a session, POST
	// /upload:<id> takes the bytes and returns the handle.
	if strings.HasPrefix(parts[1], "upload:") && r.Method == http.MethodPost {
		data, _ := io.ReadAll(r.Body)
		if r.URL.Query().Get("sig") != "mock-sig" {
			graphError(w, http.StatusBadRequest, 100, "Invalid upload session signature")
			return
		}
		if r.Header.Get("file_offset") != "0" || len(data) == 0 {
			graphError(w, http.StatusBadRequest, 100, "Invalid upload")
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"h": "4::mock-handle-" + parts[1][len("upload:"):]})
		return
	}
	if len(parts) == 3 && parts[2] == "uploads" && r.Method == http.MethodPost {
		writeJSON(w, http.StatusOK, map[string]any{"id": newID("upload:") + "?sig=mock-sig"})
		return
	}
	token := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	s.mu.Lock()
	restricted := len(s.tokens) > 0 && !s.tokens[token]
	s.mu.Unlock()
	if restricted || token == "" {
		graphError(w, http.StatusUnauthorized, 190, "Error validating access token")
		return
	}
	id := parts[1]
	if s.portfolioRequest(w, r, id, edge, token) {
		return
	}
	switch {
	case r.Method == http.MethodPost && edge == "messages":
		s.send(w, r, id, token)
	case r.Method == http.MethodPost && edge == "smb_app_data":
		s.smbAppData(w, r, id, token)
	case r.Method == http.MethodGet && edge == "phone_numbers":
		s.mu.Lock()
		data := slices.Clone(s.numbers[id]) // encoded without the lock
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, map[string]any{"data": data})
	case r.Method == http.MethodGet && edge == "" && r.URL.Query().Get("fields") == "webhook_configuration":
		s.webhookConfiguration(w, id)
	case r.Method == http.MethodGet && edge == "" && strings.HasPrefix(id, "media"):
		s.getMedia(w, r, id)
	case r.Method == http.MethodGet && edge == "" && s.wabaFields(w, r, id):
	case edge == "" && s.templateNode(w, r, id):
	case r.Method == http.MethodGet && edge == "":
		s.mu.Lock()
		defer s.mu.Unlock()
		for _, list := range s.numbers {
			for _, n := range list {
				if n.ID == id {
					writeJSON(w, http.StatusOK, n)
					return
				}
			}
		}
		graphError(w, http.StatusBadRequest, 100, "Unsupported get request")
	case edge == "subscribed_apps" && (r.Method == http.MethodGet || r.Method == http.MethodPost || r.Method == http.MethodDelete):
		s.subscribedApps(w, r, id, token)
	case r.Method == http.MethodPost && edge == "register":
		s.register(w, r, id)
	case edge == "message_templates":
		s.templatesHandler(w, r, id)
	case r.Method == http.MethodPost && edge == "media":
		s.upload(w, r)
	default:
		graphError(w, http.StatusBadRequest, 100, "Unsupported request")
	}
}

func (s *Server) send(w http.ResponseWriter, r *http.Request, pnid, token string) {
	body, _ := io.ReadAll(r.Body)
	var rd struct {
		Status          string `json:"status"`
		MessageID       string `json:"message_id"`
		TypingIndicator *struct {
			Type string `json:"type"`
		} `json:"typing_indicator"`
	}
	if json.Unmarshal(body, &rd) == nil && rd.Status == "read" {
		if rd.MessageID == "" {
			graphError(w, http.StatusBadRequest, 131008, "Required parameter is missing")
			return
		}
		s.mu.Lock()
		s.markReads = append(s.markReads, MarkReadCall{PhoneNumberID: pnid, Token: token, WAMID: rd.MessageID,
			Typing: rd.TypingIndicator != nil && rd.TypingIndicator.Type == "text", Raw: append(json.RawMessage(nil), body...)})
		s.mu.Unlock()
		writeJSON(w, http.StatusOK, map[string]any{"success": true})
		return
	}
	var m whatsapp.Message
	if err := json.Unmarshal(body, &m); err != nil || (m.To == "" && m.Recipient == "") || m.Type == "" {
		graphError(w, http.StatusBadRequest, 131008, "Required parameter is missing")
		return
	}
	if whatsapp.IsUserID(strings.TrimPrefix(m.To, "+")) {
		// Meta answers 200 with a message id and drops the message; a test
		// must see that mistake.
		graphError(w, http.StatusBadRequest, 100, "a business-scoped user id belongs in recipient, not in to")
		return
	}
	s.mu.Lock()
	var b Behavior
	if len(s.script) > 0 {
		b, s.script = s.script[0], s.script[1:]
	}
	s.mu.Unlock()

	if b.Delay > 0 {
		select {
		case <-time.After(b.Delay):
		case <-r.Context().Done():
			s.record(pnid, token, m, body, "") // Meta may still process it
			return
		}
	}
	switch {
	case b.DropConnection:
		s.record(pnid, token, m, body, newID("wamid.")) // processed, but the answer is lost
		if hj, ok := w.(http.Hijacker); ok {
			if c, _, err := hj.Hijack(); err == nil {
				_ = c.(*net.TCPConn).SetLinger(0)
				_ = c.Close()
				return
			}
		}
		panic(http.ErrAbortHandler)
	case b.BareStatus != 0:
		w.WriteHeader(b.BareStatus)
		_, _ = w.Write([]byte("<html>upstream error</html>"))
		return
	case b.ErrorBody != "":
		s.record(pnid, token, m, body, "")
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(b.HTTPStatus)
		_, _ = w.Write([]byte(b.ErrorBody))
		return
	case b.ErrorCode != 0:
		status := b.HTTPStatus
		if status == 0 {
			status = http.StatusBadRequest
		}
		s.record(pnid, token, m, body, "")
		graphError(w, status, b.ErrorCode, "scripted error")
		return
	}
	wamid := newID("wamid.")
	s.record(pnid, token, m, body, wamid)
	contact := map[string]string{"input": m.To, "wa_id": strings.TrimPrefix(m.To, "+")}
	if m.To == "" {
		contact = map[string]string{"input": m.Recipient, "user_id": m.Recipient}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"messaging_product": "whatsapp",
		"contacts":          []any{contact},
		"messages":          []any{map[string]string{"id": wamid}},
	})
}

// smbAppData answers a coexistence sync request (contacts or history).
func (s *Server) smbAppData(w http.ResponseWriter, r *http.Request, pnid, token string) {
	var body struct {
		Product  string `json:"messaging_product"`
		SyncType string `json:"sync_type"`
	}
	var kind whatsapp.SMBSyncKind
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Product != "whatsapp" {
		graphError(w, http.StatusBadRequest, 100, "Invalid parameter")
		return
	}
	kind = whatsapp.SMBSyncKind(body.SyncType)
	if kind != whatsapp.SMBSyncContacts && kind != whatsapp.SMBSyncHistory {
		graphError(w, http.StatusBadRequest, 100, "Invalid parameter: sync_type")
		return
	}
	s.mu.Lock()
	if code := s.smbErrors[kind]; code != 0 {
		s.smbSyncs = append(s.smbSyncs, SMBSyncCall{PhoneNumberID: pnid, Token: token, Kind: kind})
		s.mu.Unlock()
		graphError(w, http.StatusBadRequest, code, "scripted smb_app_data error")
		return
	}
	// Meta takes each kind once per number.
	if s.smbDone[pnid+string(kind)] {
		s.smbSyncs = append(s.smbSyncs, SMBSyncCall{PhoneNumberID: pnid, Token: token, Kind: kind})
		s.mu.Unlock()
		graphError(w, http.StatusBadRequest, 2593107, "You have exceeded the maximum number of times to call the synchronization api for this phone number.")
		return
	}
	s.smbDone[pnid+string(kind)] = true
	id := newID("smbreq.")
	s.smbSyncs = append(s.smbSyncs, SMBSyncCall{PhoneNumberID: pnid, Token: token, Kind: kind, RequestID: id})
	drop := s.smbDrops[kind]
	delete(s.smbDrops, kind)
	s.mu.Unlock()
	if drop {
		panic(http.ErrAbortHandler) // the connection closes without an answer
	}
	writeJSON(w, http.StatusOK, map[string]any{"messaging_product": "whatsapp", "request_id": id})
}

// MarkReads returns the read receipt / typing requests received.
func (s *Server) MarkReads() []MarkReadCall {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]MarkReadCall(nil), s.markReads...)
}

// SMBSyncs returns the smb_app_data requests received.
func (s *Server) SMBSyncs() []SMBSyncCall {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]SMBSyncCall(nil), s.smbSyncs...)
}

// DropSMBSyncAnswer makes the next smb_app_data request of kind succeed at
// Meta while its answer never arrives.
func (s *Server) DropSMBSyncAnswer(kind whatsapp.SMBSyncKind) {
	s.mu.Lock()
	s.smbDrops[kind] = true
	s.mu.Unlock()
}

// SignUpAgain makes Meta take the number's smb_app_data requests again, as
// after the number was disconnected in the app and signed up anew.
func (s *Server) SignUpAgain(phoneNumberID string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, kind := range []whatsapp.SMBSyncKind{whatsapp.SMBSyncContacts, whatsapp.SMBSyncHistory} {
		delete(s.smbDone, phoneNumberID+string(kind))
	}
}

// SetSMBSyncError makes every smb_app_data request of kind fail with the
// Graph error code (e.g. 2593109 for declined history); 0 clears it.
func (s *Server) SetSMBSyncError(kind whatsapp.SMBSyncKind, code int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if code == 0 {
		delete(s.smbErrors, kind)
		return
	}
	s.smbErrors[kind] = code
}

func (s *Server) record(pnid, token string, m whatsapp.Message, body []byte, wamid string) {
	s.mu.Lock()
	s.sent = append(s.sent, Sent{PhoneNumberID: pnid, Token: token, Message: m, Raw: append(json.RawMessage(nil), body...), WAMID: wamid, At: time.Now()})
	s.mu.Unlock()
}

// CreatedTemplates returns the bodies of template creation requests, as
// Meta received them.
func (s *Server) CreatedTemplates() []json.RawMessage {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]json.RawMessage(nil), s.created...)
}

// ApproveTemplate marks a created template APPROVED (as Meta's review
// would), so a sync brings it in as sendable.
func (s *Server) ApproveTemplate(waba, name string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i, t := range s.templates[waba] {
		if t.Name == name {
			s.templates[waba][i].Status = "APPROVED"
		}
	}
}

// SetTemplateStatus changes a template's status (and rejection reason) as
// Meta's review would, without sending a webhook: a later sync finds it.
func (s *Server) SetTemplateStatus(waba, name, language, status, reason string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i, t := range s.templates[waba] {
		if t.Name == name && t.Language == language {
			s.templates[waba][i].Status, s.templates[waba][i].RejectedReason = status, reason
		}
	}
}

// ChangeTemplate changes a template as Meta would, without a webhook.
func (s *Server) ChangeTemplate(waba, name, language string, change func(*whatsapp.TemplateInfo)) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i, t := range s.templates[waba] {
		if t.Name == name && t.Language == language {
			change(&s.templates[waba][i])
		}
	}
}

// RefuseTemplateEdits makes Meta refuse the edits that follow with code and
// message; code 0 takes them again.
func (s *Server) RefuseTemplateEdits(code int, message string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.editRefusal = nil
	if code != 0 {
		s.editRefusal = &whatsapp.APIError{Code: code, Message: message, FBTraceID: "mock"}
	}
}

// RefuseTemplateEditsAs is RefuseTemplateEdits with the whole error: the
// subcode, Meta's words for people and the trace ID.
func (s *Server) RefuseTemplateEditsAs(e whatsapp.APIError) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.editRefusal = &e
}

// TemplateEdits are the bodies of the edits Meta took, oldest first.
func (s *Server) TemplateEdits() []json.RawMessage {
	s.mu.Lock()
	defer s.mu.Unlock()
	return slices.Clone(s.edits)
}

// templateNode reads (GET) or edits (POST) one template; an edited one goes
// back to review. It reports whether id is a template.
func (s *Server) templateNode(w http.ResponseWriter, r *http.Request, id string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	for waba, list := range s.templates {
		for i, t := range list {
			if t.ID != id {
				continue
			}
			if r.Method == http.MethodGet {
				writeJSON(w, http.StatusOK, t)
				return true
			}
			if r.Method != http.MethodPost {
				return false
			}
			if e := s.editRefusal; e != nil {
				writeJSON(w, http.StatusBadRequest, map[string]any{"error": map[string]any{
					"message": fmt.Sprintf("(#%d) %s", e.Code, e.Message), "type": "OAuthException", "code": e.Code, "error_subcode": e.Subcode,
					"error_user_title": e.UserTitle, "error_user_msg": e.UserMsg, "fbtrace_id": e.FBTraceID}})
				return true
			}
			body, _ := io.ReadAll(r.Body)
			if err := json.Unmarshal(body, &t); err != nil {
				graphError(w, http.StatusBadRequest, 100, "Invalid template")
				return true
			}
			t.ID, t.Status, t.RejectedReason = id, "PENDING", "NONE"
			s.templates[waba][i] = t
			s.edits = append(s.edits, body)
			writeJSON(w, http.StatusOK, map[string]any{"success": true})
			return true
		}
	}
	return false
}

func (s *Server) templatesHandler(w http.ResponseWriter, r *http.Request, waba string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, http.StatusOK, map[string]any{"data": s.templates[waba], "paging": map[string]any{}})
	case http.MethodPost:
		body, _ := io.ReadAll(r.Body)
		var t whatsapp.TemplateInfo
		if err := json.Unmarshal(body, &t); err != nil || t.Name == "" {
			graphError(w, http.StatusBadRequest, 100, "Invalid template")
			return
		}
		s.created = append(s.created, body)
		// Meta's template ids are numeric (status webhooks send them as numbers).
		t.ID, t.Status = numericID(), "PENDING"
		s.templates[waba] = append(s.templates[waba], t)
		writeJSON(w, http.StatusOK, map[string]any{"id": t.ID, "status": t.Status, "category": t.Category})
	case http.MethodDelete:
		name := r.URL.Query().Get("name")
		keep := s.templates[waba][:0]
		for _, t := range s.templates[waba] {
			if t.Name != name {
				keep = append(keep, t)
			}
		}
		s.templates[waba] = keep
		writeJSON(w, http.StatusOK, map[string]any{"success": true})
	}
}

func (s *Server) upload(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 64<<20)
	if err := r.ParseMultipartForm(32 << 20); err != nil { //nolint:gosec // G120: body bounded by MaxBytesReader above (test mock)
		graphError(w, http.StatusBadRequest, 131053, "Media upload error")
		return
	}
	f, hdr, err := r.FormFile("file")
	if err != nil {
		graphError(w, http.StatusBadRequest, 131053, "Media upload error")
		return
	}
	defer f.Close()
	data, _ := io.ReadAll(f)
	id := newID("media")
	s.mu.Lock()
	s.uploads++
	s.media[id], s.mediaType[id] = data, hdr.Header.Get("Content-Type")
	s.mu.Unlock()
	writeJSON(w, http.StatusOK, map[string]string{"id": id})
}

// Uploads is the number of media uploads received.
func (s *Server) Uploads() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.uploads
}

// Media returns an uploaded (or added) media file and its content type.
func (s *Server) Media(id string) ([]byte, string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.media[id], s.mediaType[id]
}

// AddMedia makes a media ID resolvable (inbound media in tests).
func (s *Server) AddMedia(id, mimeType string, data []byte) {
	s.mu.Lock()
	s.media[id], s.mediaType[id] = data, mimeType
	s.mu.Unlock()
}

func (s *Server) getMedia(w http.ResponseWriter, r *http.Request, id string) {
	s.mu.Lock()
	data, ok := s.media[id]
	mt := s.mediaType[id]
	s.mu.Unlock()
	if !ok {
		graphError(w, http.StatusBadRequest, 100, "Unknown media")
		return
	}
	scheme := "http"
	if r.TLS != nil {
		scheme = "https"
	}
	writeJSON(w, http.StatusOK, map[string]any{"id": id, "mime_type": mt, "file_size": len(data),
		"sha256": "", "url": fmt.Sprintf("%s://%s/media-download/%s", scheme, r.Host, id), "messaging_product": "whatsapp"})
}

func (s *Server) download(w http.ResponseWriter, r *http.Request, id string) {
	if !strings.HasPrefix(r.Header.Get("Authorization"), "Bearer ") {
		w.WriteHeader(http.StatusUnauthorized)
		return
	}
	s.mu.Lock()
	data, ok := s.media[id]
	mt := s.mediaType[id]
	s.mu.Unlock()
	if !ok {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", mt)
	_, _ = w.Write(data)
}

// ── Webhook helpers ────────────────────────────────────────────────────────

// InboundText builds a "messages" notification with one text message.
func InboundText(phoneNumberID, from, wamid, body, profileName string, at time.Time) []byte {
	return notification(phoneNumberID, map[string]any{
		"contacts": []any{map[string]any{"wa_id": from, "profile": map[string]string{"name": profileName}}},
		"messages": []any{map[string]any{"from": from, "id": wamid, "timestamp": fmt.Sprint(at.Unix()), "type": "text",
			"text": map[string]string{"body": body}}},
	})
}

// InboundAdText builds a notification with one text message that came from
// a click-to-WhatsApp ad: Meta's referral object rides on the message.
func InboundAdText(phoneNumberID, from, wamid, body string, referral map[string]any, at time.Time) []byte {
	return notification(phoneNumberID, map[string]any{
		"contacts": []any{map[string]any{"wa_id": from, "profile": map[string]string{"name": ""}}},
		"messages": []any{map[string]any{"from": from, "id": wamid, "timestamp": fmt.Sprint(at.Unix()), "type": "text",
			"text": map[string]string{"body": body}, "referral": referral}},
	})
}

// InboundMedia builds a notification with one media message.
func InboundMedia(phoneNumberID, from, wamid, mediaType, mediaID, mime, caption string, at time.Time) []byte {
	return notification(phoneNumberID, map[string]any{
		"contacts": []any{map[string]any{"wa_id": from, "profile": map[string]string{"name": ""}}},
		"messages": []any{map[string]any{"from": from, "id": wamid, "timestamp": fmt.Sprint(at.Unix()), "type": mediaType,
			mediaType: map[string]string{"id": mediaID, "mime_type": mime, "caption": caption}}},
	})
}

// InboundReaction builds a notification with one reaction (emoji) of the
// customer to the message reactedTo (a wamid); an empty emoji removes it.
func InboundReaction(phoneNumberID, from, wamid, reactedTo, emoji string, at time.Time) []byte {
	return notification(phoneNumberID, map[string]any{
		"contacts": []any{map[string]any{"wa_id": from, "profile": map[string]string{"name": ""}}},
		"messages": []any{map[string]any{"from": from, "id": wamid, "timestamp": fmt.Sprint(at.Unix()), "type": "reaction",
			"reaction": map[string]string{"message_id": reactedTo, "emoji": emoji}}},
	})
}

// InboundReply builds a notification with one text message that quotes
// the message replyTo (a wamid), as when the customer swipes to reply.
func InboundReply(phoneNumberID, from, wamid, replyTo, body string, at time.Time) []byte {
	return notification(phoneNumberID, map[string]any{
		"contacts": []any{map[string]any{"wa_id": from, "profile": map[string]string{"name": ""}}},
		"messages": []any{map[string]any{"from": from, "id": wamid, "timestamp": fmt.Sprint(at.Unix()), "type": "text",
			"text": map[string]string{"body": body}, "context": map[string]string{"from": "15550000000", "id": replyTo}}},
	})
}

// StatusUpdate builds a "messages" notification with one status, with
// Meta's pricing object when pricing is given (Meta sends it on either the
// "sent" or the "delivered" status).
func StatusUpdate(phoneNumberID, wamid, status, recipient, callback string, at time.Time, errCode int, pricing ...whatsapp.Pricing) []byte {
	st := map[string]any{"id": wamid, "status": status, "timestamp": fmt.Sprint(at.Unix()), "recipient_id": recipient}
	if len(pricing) > 0 {
		st["pricing"] = pricing[0]
	}
	if callback != "" {
		st["biz_opaque_callback_data"] = callback
	}
	if errCode != 0 {
		st["errors"] = []any{map[string]any{"code": errCode, "title": "Message failed", "error_data": map[string]string{"details": "scripted failure"}}}
	}
	return notification(phoneNumberID, map[string]any{"statuses": []any{st}})
}

// InboundFromUserID builds a notification with one text message from a
// customer known only by BSUID (username adopter): no "from" and no wa_id.
func InboundFromUserID(phoneNumberID, userID, username, wamid, body string, at time.Time) []byte {
	return notification(phoneNumberID, map[string]any{
		"contacts": []any{map[string]any{"user_id": userID, "profile": map[string]string{"name": "", "username": username}}},
		"messages": []any{map[string]any{"from_user_id": userID, "id": wamid, "timestamp": fmt.Sprint(at.Unix()), "type": "text",
			"text": map[string]string{"body": body}}},
	})
}

// Sender names the customer of a notification the way Meta may: by phone
// (WaID), business-scoped user id and its parent, and username. Empty
// fields are left out of the payload.
type Sender struct {
	WaID, UserID, ParentUserID, Username, Name string
}

func (s Sender) contact() map[string]any {
	c := map[string]any{"profile": map[string]string{"name": s.Name, "username": s.Username}}
	for k, v := range map[string]string{"wa_id": s.WaID, "user_id": s.UserID, "parent_user_id": s.ParentUserID} {
		if v != "" {
			c[k] = v
		}
	}
	return c
}

func (s Sender) message(wamid string, at time.Time) map[string]any {
	m := map[string]any{"id": wamid, "timestamp": fmt.Sprint(at.Unix())}
	if s.WaID != "" {
		m["from"] = s.WaID
	}
	if s.UserID != "" {
		m["from_user_id"] = s.UserID
	}
	return m
}

// InboundFrom builds a notification with one text message from sender.
func InboundFrom(phoneNumberID string, sender Sender, wamid, body string, at time.Time) []byte {
	m := sender.message(wamid, at)
	m["type"], m["text"] = "text", map[string]string{"body": body}
	return notification(phoneNumberID, map[string]any{"contacts": []any{sender.contact()}, "messages": []any{m}})
}

// SystemMessage builds a notification with one "system" message
// (user_changed_number, user_changed_user_id) from sender.
func SystemMessage(phoneNumberID string, sender Sender, wamid string, sys whatsapp.System, at time.Time) []byte {
	m := sender.message(wamid, at)
	m["type"], m["system"] = "system", sys
	return notification(phoneNumberID, map[string]any{"contacts": []any{sender.contact()}, "messages": []any{m}})
}

// StatusForUser builds a notification with one status that names the
// recipient by business-scoped user id (recipient may be empty, as for
// username-only users).
func StatusForUser(phoneNumberID, wamid, status, recipient, userID, parentUserID, callback string, at time.Time) []byte {
	st := map[string]any{"id": wamid, "status": status, "timestamp": fmt.Sprint(at.Unix()), "recipient_user_id": userID}
	if recipient != "" {
		st["recipient_id"] = recipient
	}
	if parentUserID != "" {
		st["recipient_parent_user_id"] = parentUserID
	}
	if callback != "" {
		st["biz_opaque_callback_data"] = callback
	}
	return notification(phoneNumberID, map[string]any{"statuses": []any{st}})
}

// EchoMessage builds a "smb_message_echoes" notification: the business
// sent a text to the customer to from the WhatsApp Business app.
func EchoMessage(phoneNumberID, to, wamid, body string, at time.Time) []byte {
	return fieldNotification("smb_message_echoes", phoneNumberID, map[string]any{
		"message_echoes": []any{map[string]any{"from": "15550000000", "to": to, "id": wamid, "timestamp": fmt.Sprint(at.Unix()),
			"type": "text", "text": map[string]string{"body": body}}},
	})
}

// EchoToUser is EchoMessage to a customer Meta names like to: without a
// WaID there is no "to", only the user ids.
func EchoToUser(phoneNumberID string, to Sender, wamid, body string, at time.Time) []byte {
	m := map[string]any{"from": "15550000000", "id": wamid, "timestamp": fmt.Sprint(at.Unix()), "type": "text", "text": map[string]string{"body": body}}
	for k, v := range map[string]string{"to": to.WaID, "to_user_id": to.UserID, "to_parent_user_id": to.ParentUserID} {
		if v != "" {
			m[k] = v
		}
	}
	return fieldNotification("smb_message_echoes", phoneNumberID, map[string]any{"contacts": []any{to.contact()}, "message_echoes": []any{m}})
}

// HistoryChunk builds a "history" notification with one chunk of threads.
func HistoryChunk(phoneNumberID string, phase, chunkOrder, progress int, threads ...whatsapp.HistoryThread) []byte {
	return fieldNotification("history", phoneNumberID, map[string]any{
		"history": []any{map[string]any{
			"metadata": map[string]int{"phase": phase, "chunk_order": chunkOrder, "progress": progress},
			"threads":  threads,
		}},
	})
}

// StateSync builds a "smb_app_state_sync" notification with contact changes.
func StateSync(phoneNumberID string, items ...whatsapp.StateSyncItem) []byte {
	return fieldNotification("smb_app_state_sync", phoneNumberID, map[string]any{"state_sync": items})
}

// AccountDisconnect builds an "account_update" notification with
// disconnection_info (PARTNER_REMOVED when the business leaves coexistence).
func AccountDisconnect(waba, event, reason, initiatedBy string) []byte {
	return AccountUpdate(waba, event, map[string]any{
		"disconnection_info": map[string]string{"reason": reason, "initiated_by": initiatedBy}})
}

// TemplateStatus builds a "message_template_status_update" notification.
func TemplateStatus(waba, templateID, name, language, event, reason string) []byte {
	b, _ := json.Marshal(map[string]any{"object": "whatsapp_business_account", "entry": []any{map[string]any{
		"id": waba, "changes": []any{map[string]any{"field": "message_template_status_update", "value": map[string]any{
			"event": event, "message_template_id": json.Number(templateID), "message_template_name": name,
			"message_template_language": language, "reason": reason}}}}}})
	return b
}

// AccountChange builds a WABA-level notification for field (account_update,
// phone_number_quality_update, business_capability_update,
// message_template_quality_update, user_preferences …) with value as is.
func AccountChange(waba, field string, value any) []byte {
	b, _ := json.Marshal(map[string]any{"object": "whatsapp_business_account", "entry": []any{map[string]any{
		"id": waba, "time": time.Now().Unix(), "changes": []any{map[string]any{"field": field, "value": value}}}}})
	return b
}

// QualityUpdate builds a "phone_number_quality_update" notification.
// limit is max_daily_conversations_per_business ("" to omit).
func QualityUpdate(waba, displayPhoneNumber, event, currentLimit, limit string) []byte {
	v := map[string]any{"display_phone_number": displayPhoneNumber, "event": event}
	if currentLimit != "" {
		v["current_limit"] = currentLimit
	}
	if limit != "" {
		v["max_daily_conversations_per_business"] = limit
	}
	return AccountChange(waba, "phone_number_quality_update", v)
}

// NameUpdate builds a "phone_number_name_update" notification.
func NameUpdate(waba, displayPhoneNumber, decision, name, rejection string) []byte {
	v := map[string]any{"display_phone_number": displayPhoneNumber, "decision": decision,
		"requested_verified_name": name, "rejection_reason": nil}
	if rejection != "" {
		v["rejection_reason"] = rejection
	}
	return AccountChange(waba, "phone_number_name_update", v)
}

// AccountUpdate builds an "account_update" notification; extra fields
// (phone_number, restriction_info, ban_info …) are merged into the value.
func AccountUpdate(waba, event string, extra map[string]any) []byte {
	v := map[string]any{"event": event}
	for k, x := range extra {
		v[k] = x
	}
	return AccountChange(waba, "account_update", v)
}

// TemplateQuality builds a "message_template_quality_update" notification.
func TemplateQuality(waba, templateID, name, language, previous, current string) []byte {
	return AccountChange(waba, "message_template_quality_update", map[string]any{
		"previous_quality_score": previous, "new_quality_score": current, "message_template_id": json.Number(templateID),
		"message_template_name": name, "message_template_language": language})
}

// CapabilityUpdate builds a "business_capability_update" notification.
func CapabilityUpdate(waba, limit string, maxPhoneNumbersPerWABA int) []byte {
	return AccountChange(waba, "business_capability_update", map[string]any{
		"max_daily_conversations_per_business": limit, "max_phone_numbers_per_waba": maxPhoneNumbersPerWABA})
}

// UserPreferences builds a "user_preferences" notification (a user stopped
// or resumed marketing messages).
func UserPreferences(waba, phoneNumberID string, prefs ...whatsapp.UserPreference) []byte {
	contacts := make([]any, 0, len(prefs))
	for _, p := range prefs {
		contacts = append(contacts, map[string]any{"wa_id": p.WaID, "user_id": p.UserID, "profile": map[string]string{"name": ""}})
	}
	return AccountChange(waba, "user_preferences", map[string]any{
		"messaging_product": "whatsapp",
		"metadata":          map[string]string{"display_phone_number": "15550000000", "phone_number_id": phoneNumberID},
		"contacts":          contacts, "user_preferences": prefs})
}

func notification(phoneNumberID string, value map[string]any) []byte {
	return fieldNotification("messages", phoneNumberID, value)
}

func fieldNotification(field, phoneNumberID string, value map[string]any) []byte {
	value["messaging_product"] = "whatsapp"
	value["metadata"] = map[string]string{"display_phone_number": "15550000000", "phone_number_id": phoneNumberID}
	b, _ := json.Marshal(map[string]any{"object": "whatsapp_business_account", "entry": []any{map[string]any{
		"id": DefaultWABA, "changes": []any{map[string]any{"field": field, "value": value}}}}})
	return b
}

// ForWABA returns body with every entry[].id set to waba.
func ForWABA(waba string, body []byte) []byte {
	var n map[string]any
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.UseNumber() // ids stay exact
	if dec.Decode(&n) != nil {
		return body
	}
	entries, _ := n["entry"].([]any)
	for _, e := range entries {
		if m, ok := e.(map[string]any); ok {
			m["id"] = waba
		}
	}
	b, err := json.Marshal(n)
	if err != nil {
		return body
	}
	return b
}

// Deliver POSTs a signed webhook body to url.
func Deliver(ctx context.Context, url, appSecret string, body []byte) (int, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Hub-Signature-256", whatsapp.Sign(body, appSecret))
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, resp.Body)
	return resp.StatusCode, nil
}
