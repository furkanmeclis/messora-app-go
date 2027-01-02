// Package paytrfake is a fake PayTR for tests and the E2E stack (`messora
// fake-meta` serves it too): the iFrame token, a payment page with "pay"
// and "decline" buttons, callbacks signed like PayTR's, stored cards,
// stored card charges, refunds and the status inquiry. It checks every
// request's hash with the merchant's key and salt, as PayTR does. Never
// for production.
package paytrfake

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"html/template"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/billing/paytr"
)

// Order is an order the fake knows.
type Order struct {
	OrderID string
	Email   string
	Kurus   int64
	// Currency is PayTR's name of the order's currency (TL, USD).
	Currency  string
	OKURL     string
	FailURL   string
	StoreCard bool
	UToken    string
	Status    string // pending, success, failed
	Refunded  int64
	Recurring bool
	Basket    string
}

// Server is the fake.
type Server struct {
	MerchantID, Key, Salt string
	// CallbackURL receives the callbacks (PayTR's Bildirim URL).
	CallbackURL string
	HTTP        *http.Client

	mu     sync.Mutex
	orders map[string]*Order // by merchant_oid
	tokens map[string]string // iFrame token → merchant_oid
	cards  map[string][]paytr.Card
	// failCharges makes the next n stored card charges fail.
	failCharges int
	callbacks   int
}

// New returns a fake for one merchant.
func New(merchantID, key, salt, callbackURL string) *Server {
	return &Server{MerchantID: merchantID, Key: key, Salt: salt, CallbackURL: callbackURL, HTTP: &http.Client{Timeout: 10 * time.Second},
		orders: map[string]*Order{}, tokens: map[string]string{}, cards: map[string][]paytr.Card{}}
}

// FailCharges makes the next n stored card charges fail.
func (s *Server) FailCharges(n int) {
	s.mu.Lock()
	s.failCharges = n
	s.mu.Unlock()
}

// Order returns an order (a copy).
func (s *Server) Order(id string) (Order, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	o, ok := s.orders[id]
	if !ok {
		return Order{}, false
	}
	return *o, true
}

// Orders lists every order.
func (s *Server) Orders() []Order {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]Order, 0, len(s.orders))
	for _, o := range s.orders {
		out = append(out, *o)
	}
	return out
}

// Callbacks counts the callbacks sent.
func (s *Server) Callbacks() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.callbacks
}

// currency is the currency of order id (TL for an unknown one).
func (s *Server) currency(id string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	if o, ok := s.orders[id]; ok {
		return o.Currency
	}
	return "TL"
}

func randHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// Handler serves the fake's routes.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /odeme/api/get-token", s.getToken)
	mux.HandleFunc("GET /odeme/guvenli/{token}", s.page)
	mux.HandleFunc("POST /odeme/guvenli/{token}", s.pay)
	mux.HandleFunc("POST /odeme", s.charge)
	mux.HandleFunc("POST /odeme/capi/list", s.listCards)
	mux.HandleFunc("POST /odeme/capi/delete", s.deleteCard)
	mux.HandleFunc("POST /odeme/iade", s.refund)
	mux.HandleFunc("POST /odeme/durum-sorgu", s.status)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte("ok")) })
	return mux
}

func reply(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, reason string) {
	reply(w, map[string]string{"status": "failed", "reason": reason, "err_no": "001", "err_msg": reason})
}

func (s *Server) check(r *http.Request, parts ...string) bool {
	return r.PostFormValue("merchant_id") == s.MerchantID && r.PostFormValue("paytr_token") == paytr.Token(s.Key, s.Salt, parts...)
}

func (s *Server) getToken(w http.ResponseWriter, r *http.Request) {
	f := func(k string) string { return r.PostFormValue(k) }
	if !s.check(r, f("merchant_id"), f("user_ip"), f("merchant_oid"), f("email"), f("payment_amount"), f("user_basket"),
		f("no_installment"), f("max_installment"), f("currency"), f("test_mode")) {
		fail(w, "paytr_token gecersiz")
		return
	}
	k, ok := paytr.ParseKurus(f("payment_amount"))
	if !ok || !paytr.OrderID.MatchString(f("merchant_oid")) {
		fail(w, "payment_amount veya merchant_oid gecersiz")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if o, ok := s.orders[f("merchant_oid")]; ok && o.Status != "pending" {
		fail(w, "merchant_oid daha once kullanilmis")
		return
	}
	tok := randHex(16)
	s.orders[f("merchant_oid")] = &Order{OrderID: f("merchant_oid"), Email: f("email"), Kurus: k, OKURL: f("merchant_ok_url"),
		FailURL: f("merchant_fail_url"), Currency: f("currency"), StoreCard: f("store_card") == "1", UToken: f("utoken"), Status: "pending", Basket: f("user_basket")}
	s.tokens[tok] = f("merchant_oid")
	reply(w, map[string]string{"status": "success", "token": tok})
}

var pageTmpl = template.Must(template.New("page").Parse(`<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><title>PayTR test ödeme</title>
<style>body{font-family:sans-serif;padding:24px}button{padding:10px 16px;margin-right:8px}</style></head>
<body><h1>PayTR (test)</h1>
<p>Sipariş <code>{{.OrderID}}</code> · Tutar <strong data-testid="fake-paytr-amount">{{.Amount}} {{.Currency}}</strong></p>
<p>Test kartı: 4355 0843 5508 4358 · 12/30 · 000</p>
<form method="post"><input type="hidden" name="result" value="success">
<label><input type="checkbox" name="store" value="1"{{if .StoreCard}} checked{{end}}> Kartımı kaydet</label><br><br>
<button type="submit" data-testid="fake-paytr-pay">Öde</button></form>
<form method="post"><input type="hidden" name="result" value="failed"><button type="submit" data-testid="fake-paytr-decline">Reddet</button></form>
</body></html>`))

func (s *Server) page(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	id, ok := s.tokens[r.PathValue("token")]
	var o Order
	if ok {
		o = *s.orders[id]
	}
	s.mu.Unlock()
	if !ok {
		http.Error(w, "token gecersiz", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_ = pageTmpl.Execute(w, map[string]any{"OrderID": o.OrderID, "Amount": paytr.Decimal(o.Kurus), "Currency": o.Currency, "StoreCard": o.StoreCard})
}

// pay completes the page: the callback is sent (and must be answered OK)
// before the browser is sent to the shop's return page.
func (s *Server) pay(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	id, ok := s.tokens[r.PathValue("token")]
	var o *Order
	if ok {
		o = s.orders[id]
	}
	s.mu.Unlock()
	if !ok || o.Status != "pending" {
		http.Error(w, "token gecersiz", http.StatusNotFound)
		return
	}
	success := r.PostFormValue("result") == "success"
	extra := url.Values{}
	if success && (r.PostFormValue("store") == "1" || o.StoreCard) {
		ut := s.storeCard(o.UToken)
		extra.Set("utoken", ut)
	}
	status := "failed"
	if success {
		status = "success"
	}
	s.finish(o.OrderID, status)
	_ = s.SendCallback(r.Context(), o.OrderID, status, o.Kurus, extra)
	target := o.FailURL
	if success {
		target = o.OKURL
	}
	// Like PayTR's page: the frame goes on to the shop's return page.
	http.Redirect(w, r, target, http.StatusSeeOther)
}

func (s *Server) finish(id, status string) {
	s.mu.Lock()
	if o, ok := s.orders[id]; ok {
		o.Status = status
	}
	s.mu.Unlock()
}

// storeCard stores a test card under utoken (a new one when empty).
func (s *Server) storeCard(utoken string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	if utoken == "" {
		utoken = "UT" + randHex(12)
	}
	s.cards[utoken] = append(s.cards[utoken], paytr.Card{CToken: "CT" + randHex(12), Last4: "4358", Month: "12", Year: "30",
		Bank: "Test Bank", Name: "PAYTR TEST", Brand: "visa", Type: "credit", RequireCVV: "0"})
	return utoken
}

// SendCallback posts a signed callback for order id to CallbackURL and
// reports whether it was answered with OK.
func (s *Server) SendCallback(ctx context.Context, id, status string, kurus int64, extra url.Values) error {
	if s.CallbackURL == "" {
		return nil
	}
	total := strconv.FormatInt(kurus, 10)
	f := url.Values{}
	for k, v := range extra {
		f[k] = v
	}
	f.Set("merchant_oid", id)
	f.Set("status", status)
	f.Set("total_amount", total)
	f.Set("payment_amount", total)
	f.Set("payment_type", "card")
	if f.Get("currency") == "" {
		f.Set("currency", s.currency(id))
	}
	f.Set("installment_count", "1")
	f.Set("merchant_id", s.MerchantID)
	f.Set("test_mode", "1")
	if status != "success" {
		f.Set("failed_reason_code", "2")
		f.Set("failed_reason_msg", "Kart reddedildi (test)")
	}
	f.Set("hash", paytr.CallbackHash(s.Key, s.Salt, id, status, total))
	req, err := http.NewRequestWithContext(context.WithoutCancel(ctx), http.MethodPost, s.CallbackURL, strings.NewReader(f.Encode()))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := s.HTTP.Do(req)
	if err != nil {
		return err
	}
	defer func() { _ = res.Body.Close() }()
	var b bytes.Buffer
	_, _ = b.ReadFrom(res.Body)
	s.mu.Lock()
	s.callbacks++
	s.mu.Unlock()
	if b.String() != "OK" {
		return fmt.Errorf("callback answered %d %q", res.StatusCode, b.String())
	}
	return nil
}

func (s *Server) charge(w http.ResponseWriter, r *http.Request) {
	f := func(k string) string { return r.PostFormValue(k) }
	if !s.check(r, f("merchant_id"), f("user_ip"), f("merchant_oid"), f("email"), f("payment_amount"), f("payment_type"),
		f("installment_count"), f("currency"), f("test_mode"), f("non_3d")) {
		fail(w, "paytr_token gecersiz")
		return
	}
	k, ok := paytr.ParseDecimal(f("payment_amount"))
	if !ok {
		fail(w, "payment_amount gecersiz")
		return
	}
	s.mu.Lock()
	found := false
	for _, c := range s.cards[f("utoken")] {
		if c.CToken == f("ctoken") {
			found = true
		}
	}
	declined := s.failCharges > 0
	if declined {
		s.failCharges--
	}
	s.orders[f("merchant_oid")] = &Order{OrderID: f("merchant_oid"), Email: f("email"), Kurus: k, Currency: f("currency"), Status: "pending", Recurring: true, UToken: f("utoken")}
	s.mu.Unlock()
	status := "success"
	if !found || declined {
		status = "failed"
	}
	s.finish(f("merchant_oid"), status)
	// PayTR sends the callback as well, at the same time as the synchronous
	// answer: either may be handled first (idempotent).
	go func(id string) { _ = s.SendCallback(context.Background(), id, status, k, nil) }(f("merchant_oid"))
	if status == "success" {
		reply(w, map[string]string{"status": "success"})
		return
	}
	reason := "Yetersiz bakiye (test)"
	if !found {
		reason = "Kayitli kart bulunamadi"
	}
	reply(w, map[string]string{"status": "failed", "failed_reason_code": "6", "failed_reason_msg": reason})
}

func (s *Server) listCards(w http.ResponseWriter, r *http.Request) {
	if !s.check(r, r.PostFormValue("utoken")) {
		fail(w, "paytr_token gecersiz")
		return
	}
	s.mu.Lock()
	cards := append([]paytr.Card{}, s.cards[r.PostFormValue("utoken")]...)
	s.mu.Unlock()
	reply(w, cards)
}

func (s *Server) deleteCard(w http.ResponseWriter, r *http.Request) {
	if !s.check(r, r.PostFormValue("ctoken"), r.PostFormValue("utoken")) {
		fail(w, "paytr_token gecersiz")
		return
	}
	s.mu.Lock()
	ut := r.PostFormValue("utoken")
	cards := s.cards[ut][:0]
	for _, c := range s.cards[ut] {
		if c.CToken != r.PostFormValue("ctoken") {
			cards = append(cards, c)
		}
	}
	s.cards[ut] = cards
	s.mu.Unlock()
	reply(w, map[string]string{"status": "success"})
}

func (s *Server) refund(w http.ResponseWriter, r *http.Request) {
	f := func(k string) string { return r.PostFormValue(k) }
	if !s.check(r, f("merchant_id"), f("merchant_oid"), f("return_amount")) {
		fail(w, "paytr_token gecersiz")
		return
	}
	k, ok := paytr.ParseDecimal(f("return_amount"))
	s.mu.Lock()
	defer s.mu.Unlock()
	o, found := s.orders[f("merchant_oid")]
	if !ok || !found || o.Status != "success" || o.Refunded+k > o.Kurus {
		fail(w, "iade yapilamadi")
		return
	}
	o.Refunded += k
	reply(w, map[string]string{"status": "success", "merchant_oid": o.OrderID, "return_amount": f("return_amount"), "reference_no": f("reference_no")})
}

func (s *Server) status(w http.ResponseWriter, r *http.Request) {
	f := func(k string) string { return r.PostFormValue(k) }
	if !s.check(r, f("merchant_id"), f("merchant_oid")) {
		fail(w, "paytr_token gecersiz")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	o, ok := s.orders[f("merchant_oid")]
	if !ok {
		fail(w, "siparis bulunamadi")
		return
	}
	st := "failed"
	if o.Status == "success" {
		st = "success"
	}
	out := map[string]any{"status": st, "payment_amount": paytr.Decimal(o.Kurus), "payment_total": paytr.Decimal(o.Kurus), "currency": o.Currency,
		"returns": []map[string]string{}}
	if o.Refunded > 0 {
		out["returns"] = []map[string]string{{"return_amount": paytr.Decimal(o.Refunded), "reference_no": "R"}}
	}
	reply(w, out)
}

// DecodeBasket reads an iFrame basket (tests).
func DecodeBasket(b string) ([][]any, error) {
	raw, err := base64.StdEncoding.DecodeString(b)
	if err != nil {
		return nil, err
	}
	var out [][]any
	return out, json.Unmarshal(raw, &out)
}
