// Package paytr is the client of PayTR (www.paytr.com), the card payment
// provider of Messora (docs/BILLING.md "Card payments").
//
// Sources: PayTR's developer documentation (dev.paytr.com: iFrame API
// steps 1 and 2, Direkt API, Kart Saklama API, İade, Durum Sorgu) and
// PayTR's own reference code (github.com/paytr/paytr-postman, the
// paytr-whmcs and magento2-payment plugins), which carry the hash formulas
// byte for byte. Every request is a form POST; every hash is
// base64(HMAC-SHA256(<fields> + merchant_salt, merchant_key)).
//
// Amounts: the iFrame API and its callback use integer kuruş ("payment_amount":
// TL × 100); the Direkt API (stored card charges) and the refund API use a
// TL decimal with a dot and two decimals ("12.34").
package paytr

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// DefaultBaseURL is PayTR's API.
const DefaultBaseURL = "https://www.paytr.com"

// Config is a merchant's credentials (PayTR panel → Bilgi).
type Config struct {
	MerchantID string
	Key        string
	Salt       string
	TestMode   bool
	// BaseURL is the API (DefaultBaseURL; a fake in tests and E2E).
	BaseURL string
	// IFrameBaseURL is where browsers load the payment page (BaseURL by
	// default; differs when a fake runs behind another address).
	IFrameBaseURL string
	HTTP          *http.Client
}

func (c Config) base() string {
	if c.BaseURL == "" {
		return DefaultBaseURL
	}
	return strings.TrimRight(c.BaseURL, "/")
}

func (c Config) client() *http.Client {
	if c.HTTP != nil {
		return c.HTTP
	}
	return &http.Client{Timeout: 30 * time.Second}
}

func (c Config) testMode() string {
	if c.TestMode {
		return "1"
	}
	return "0"
}

// Token is PayTR's request hash: base64(HMAC-SHA256(concat(parts) + salt,
// key)).
func Token(key, salt string, parts ...string) string {
	m := hmac.New(sha256.New, []byte(key))
	for _, p := range parts {
		m.Write([]byte(p))
	}
	m.Write([]byte(salt))
	return base64.StdEncoding.EncodeToString(m.Sum(nil))
}

// PayTR's names of the currencies we charge in. A merchant account takes
// foreign currencies only after PayTR enabled them.
const (
	currencyTL  = "TL"
	currencyUSD = "USD"
)

// Code is PayTR's name of an ISO currency.
func Code(iso string) (string, error) {
	switch iso {
	case "TRY":
		return currencyTL, nil
	case currencyUSD:
		return currencyUSD, nil
	}
	return "", fmt.Errorf("paytr: currency %q is not supported", iso)
}

// ISO is the ISO code of a currency PayTR named ("" when it named none).
func ISO(code string) string {
	if code = strings.ToUpper(strings.TrimSpace(code)); code == currencyTL {
		return "TRY"
	}
	return code
}

// Decimal renders minor units as PayTR's decimal ("1290.50").
func Decimal(kurus int64) string {
	sign := ""
	if kurus < 0 {
		sign, kurus = "-", -kurus
	}
	return fmt.Sprintf("%s%d.%02d", sign, kurus/100, kurus%100)
}

// ParseKurus reads an integer minor-unit field of a callback ("34500").
func ParseKurus(s string) (int64, bool) {
	if !kurusRE.MatchString(s) {
		return 0, false
	}
	n, err := strconv.ParseInt(s, 10, 64)
	return n, err == nil
}

var kurusRE = regexp.MustCompile(`^[0-9]{1,15}$`)

// ParseDecimal reads a decimal of a response ("345.00", "345", "10,8") into
// minor units.
func ParseDecimal(s string) (int64, bool) {
	s = strings.ReplaceAll(strings.TrimSpace(s), ",", ".")
	whole, frac, _ := strings.Cut(s, ".")
	if whole == "" || len(frac) > 2 || !kurusRE.MatchString(whole) || (frac != "" && !kurusRE.MatchString(frac)) {
		return 0, false
	}
	for len(frac) < 2 {
		frac += "0"
	}
	w, err1 := strconv.ParseInt(whole, 10, 64)
	f, err2 := strconv.ParseInt(frac, 10, 64)
	return w*100 + f, err1 == nil && err2 == nil
}

// Item is a basket line.
type Item struct {
	Name     string
	Kurus    int64 // unit price
	Quantity int
}

func basketJSON(items []Item) []byte {
	rows := make([][]any, len(items))
	for i, it := range items {
		rows[i] = []any{it.Name, Decimal(it.Kurus), it.Quantity}
	}
	b, _ := json.Marshal(rows)
	return b
}

// BasketIFrame is the iFrame API's user_basket: base64 of the JSON
// [[name, "unit price", quantity], …] (UTF-8).
func BasketIFrame(items []Item) string {
	return base64.StdEncoding.EncodeToString(basketJSON(items))
}

// BasketDirect is the Direkt API's user_basket: the same JSON, HTML-escaped
// (PayTR's reference code: htmlentities(json_encode(...))).
func BasketDirect(items []Item) string { return html.EscapeString(string(basketJSON(items))) }

// OrderID is a merchant_oid: letters and digits only, at most 64.
var OrderID = regexp.MustCompile(`^[A-Za-z0-9]{1,64}$`)

// ── iFrame API step 1: the payment token ──────────────────────────────────

// Checkout is a payment page request.
type Checkout struct {
	OrderID  string
	Email    string
	UserIP   string
	Kurus    int64  // payment_amount in minor units of Currency
	Currency string // ISO: USD or TRY
	Basket   []Item
	UserName string
	Address  string
	Phone    string
	OKURL    string
	FailURL  string
	Lang     string // tr or en
	// StoreCard asks PayTR to store the card (Kart Saklama; the merchant
	// account must have it enabled) under UToken, or a new customer token
	// when UToken is empty.
	StoreCard bool
	UToken    string
	// TimeoutMinutes bounds the page (PayTR's default is 30).
	TimeoutMinutes int
}

// Error is PayTR's refusal of a request.
type Error struct {
	Op     string
	Reason string
}

func (e *Error) Error() string { return "paytr " + e.Op + ": " + e.Reason }

// ErrConfig is a merchant without credentials.
var ErrConfig = errors.New("paytr: the merchant id, key and salt are required")

func (c Config) ready() error {
	if c.MerchantID == "" || c.Key == "" || c.Salt == "" {
		return ErrConfig
	}
	return nil
}

func (c Config) post(ctx context.Context, op, path string, form url.Values, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.base()+path, strings.NewReader(form.Encode()))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Accept", "application/json")
	res, err := c.client().Do(req)
	if err != nil {
		return fmt.Errorf("paytr %s: %w", op, err)
	}
	defer func() { _ = res.Body.Close() }()
	body, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return fmt.Errorf("paytr %s: %w", op, err)
	}
	if res.StatusCode >= 300 {
		return &Error{Op: op, Reason: fmt.Sprintf("HTTP %d: %s", res.StatusCode, strings.TrimSpace(string(body[:min(len(body), 300)])))}
	}
	if err := json.Unmarshal(body, out); err != nil {
		return &Error{Op: op, Reason: "unexpected answer: " + strings.TrimSpace(string(body[:min(len(body), 300)]))}
	}
	return nil
}

// statusReply is the common envelope of PayTR's JSON answers.
type statusReply struct {
	Status string `json:"status"`
	Reason string `json:"reason"`
	ErrNo  string `json:"err_no"`
	ErrMsg string `json:"err_msg"`
}

func (r statusReply) failure(op string) error {
	if r.Status == "success" {
		return nil
	}
	reason := r.Reason
	if reason == "" {
		reason = strings.TrimSpace(r.ErrNo + " " + r.ErrMsg)
	}
	if reason == "" {
		reason = "status " + r.Status
	}
	return &Error{Op: op, Reason: reason}
}

// IFrameToken asks for the payment page of co (iFrame API step 1). The page
// is IFrameURL(token).
func (c Config) IFrameToken(ctx context.Context, co Checkout) (string, error) {
	if err := c.ready(); err != nil {
		return "", err
	}
	if !OrderID.MatchString(co.OrderID) {
		return "", fmt.Errorf("paytr: merchant_oid %q is not 1–64 letters and digits", co.OrderID)
	}
	basket := BasketIFrame(co.Basket)
	amount := strconv.FormatInt(co.Kurus, 10)
	noInstallment, maxInstallment := "1", "0"
	currency, err := Code(co.Currency)
	if err != nil {
		return "", err
	}
	token := Token(c.Key, c.Salt, c.MerchantID, co.UserIP, co.OrderID, co.Email, amount, basket, noInstallment, maxInstallment, currency, c.testMode())
	f := url.Values{}
	f.Set("merchant_id", c.MerchantID)
	f.Set("user_ip", co.UserIP)
	f.Set("merchant_oid", co.OrderID)
	f.Set("email", co.Email)
	f.Set("payment_amount", amount)
	f.Set("paytr_token", token)
	f.Set("user_basket", basket)
	f.Set("debug_on", "0")
	f.Set("no_installment", noInstallment)
	f.Set("max_installment", maxInstallment)
	f.Set("user_name", truncate(co.UserName, 60))
	f.Set("user_address", truncate(co.Address, 400))
	f.Set("user_phone", truncate(co.Phone, 20))
	f.Set("merchant_ok_url", co.OKURL)
	f.Set("merchant_fail_url", co.FailURL)
	f.Set("timeout_limit", strconv.Itoa(max(co.TimeoutMinutes, 0)))
	f.Set("currency", currency)
	f.Set("test_mode", c.testMode())
	f.Set("lang", co.Lang)
	if co.StoreCard {
		f.Set("store_card", "1")
		if co.UToken != "" {
			f.Set("utoken", co.UToken)
		}
	}
	var r struct {
		statusReply
		Token string `json:"token"`
	}
	if err := c.post(ctx, "get-token", "/odeme/api/get-token", f, &r); err != nil {
		return "", err
	}
	if err := r.failure("get-token"); err != nil {
		return "", err
	}
	if r.Token == "" {
		return "", &Error{Op: "get-token", Reason: "no token in the answer"}
	}
	return r.Token, nil
}

// IFrameURL is the payment page of token.
func (c Config) IFrameURL(token string) string {
	base := c.IFrameBaseURL
	if base == "" {
		base = c.base()
	}
	return strings.TrimRight(base, "/") + "/odeme/guvenli/" + url.PathEscape(token)
}

func truncate(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n])
}

// ── iFrame API step 2: the callback (Bildirim URL) ────────────────────────

// Callback is PayTR's notification of a payment's result. PayTR repeats it
// until it gets the plain text "OK", so it must be processed idempotently
// (by OrderID).
type Callback struct {
	OrderID       string
	Status        string // success or failed
	TotalKurus    int64  // what was collected (with installment interest)
	PaymentKurus  int64  // the order's amount
	Hash          string
	FailedCode    string
	FailedMessage string
	TestMode      bool
	PaymentType   string
	Currency      string
	Installments  string
	// UToken and CToken are present when the card was stored.
	UToken string
	CToken string
}

// Succeeded reports a successful payment.
func (cb Callback) Succeeded() bool { return cb.Status == "success" }

// ParseCallback reads a callback form (its hash is checked by Verify).
func ParseCallback(form url.Values) Callback {
	cb := Callback{OrderID: form.Get("merchant_oid"), Status: form.Get("status"), Hash: form.Get("hash"),
		FailedCode: form.Get("failed_reason_code"), FailedMessage: form.Get("failed_reason_msg"), TestMode: form.Get("test_mode") == "1",
		PaymentType: form.Get("payment_type"), Currency: form.Get("currency"), Installments: form.Get("installment_count"),
		UToken: form.Get("utoken"), CToken: form.Get("ctoken")}
	cb.TotalKurus, _ = ParseKurus(form.Get("total_amount"))
	cb.PaymentKurus, _ = ParseKurus(form.Get("payment_amount"))
	return cb
}

// CallbackHash is the hash PayTR signs a callback with:
// base64(HMAC-SHA256(merchant_oid + salt + status + total_amount, key)).
func CallbackHash(key, salt, orderID, status, totalAmount string) string {
	m := hmac.New(sha256.New, []byte(key))
	m.Write([]byte(orderID + salt + status + totalAmount))
	return base64.StdEncoding.EncodeToString(m.Sum(nil))
}

// Verify checks a callback form's hash in constant time.
func (c Config) Verify(form url.Values) bool {
	if c.Key == "" || c.Salt == "" {
		return false
	}
	want := CallbackHash(c.Key, c.Salt, form.Get("merchant_oid"), form.Get("status"), form.Get("total_amount"))
	return hmac.Equal([]byte(want), []byte(form.Get("hash")))
}

// ── Direkt API: charging a stored card ────────────────────────────────────

// Charge is a charge of a stored card without the customer (automatic
// renewal): non-3D, recurring, synchronous.
type Charge struct {
	OrderID  string
	Email    string
	UserIP   string
	Kurus    int64  // in minor units of Currency
	Currency string // ISO: USD or TRY
	Basket   []Item
	UserName string
	Address  string
	Phone    string
	UToken   string
	CToken   string
	OKURL    string
	FailURL  string
	Lang     string
}

// ChargeResult is the synchronous answer (sync_mode=1). Status success:
// paid; failed: refused (Reason); wait_callback: the result arrives by
// callback.
type ChargeResult struct {
	Status string
	Reason string
	Code   string
}

// ChargeStored charges a stored card (Kart Saklama, recurring payment:
// recurring_payment=1, non_3d=1, sync_mode=1). The callback follows in any
// case.
func (c Config) ChargeStored(ctx context.Context, ch Charge) (ChargeResult, error) {
	if err := c.ready(); err != nil {
		return ChargeResult{}, err
	}
	currency, err := Code(ch.Currency)
	if err != nil {
		return ChargeResult{}, err
	}
	amount, paymentType, installments, non3D := Decimal(ch.Kurus), "card", "0", "1"
	token := Token(c.Key, c.Salt, c.MerchantID, ch.UserIP, ch.OrderID, ch.Email, amount, paymentType, installments, currency, c.testMode(), non3D)
	f := url.Values{}
	f.Set("merchant_id", c.MerchantID)
	f.Set("user_ip", ch.UserIP)
	f.Set("merchant_oid", ch.OrderID)
	f.Set("email", ch.Email)
	f.Set("payment_type", paymentType)
	f.Set("payment_amount", amount)
	f.Set("currency", currency)
	f.Set("test_mode", c.testMode())
	f.Set("non_3d", non3D)
	f.Set("merchant_ok_url", ch.OKURL)
	f.Set("merchant_fail_url", ch.FailURL)
	f.Set("user_name", truncate(ch.UserName, 60))
	f.Set("user_address", truncate(ch.Address, 400))
	f.Set("user_phone", truncate(ch.Phone, 20))
	f.Set("user_basket", BasketDirect(ch.Basket))
	f.Set("debug_on", "0")
	f.Set("client_lang", ch.Lang)
	f.Set("paytr_token", token)
	f.Set("installment_count", installments)
	f.Set("utoken", ch.UToken)
	f.Set("ctoken", ch.CToken)
	f.Set("recurring_payment", "1")
	f.Set("sync_mode", "1")
	var r struct {
		statusReply
		FailedCode string `json:"failed_reason_code"`
		FailedMsg  string `json:"failed_reason_msg"`
	}
	if err := c.post(ctx, "charge", "/odeme", f, &r); err != nil {
		return ChargeResult{}, err
	}
	out := ChargeResult{Status: r.Status, Code: r.FailedCode, Reason: r.FailedMsg}
	if out.Reason == "" {
		out.Reason = r.Reason
	}
	if out.Reason == "" && r.ErrMsg != "" {
		out.Reason = r.ErrMsg
	}
	return out, nil
}

// ── Kart Saklama API: stored cards ────────────────────────────────────────

// Card is a stored card as PayTR lists it (never the number).
type Card struct {
	CToken     string `json:"ctoken"`
	Last4      string `json:"last_4"`
	Month      string `json:"month"`
	Year       string `json:"year"`
	Bank       string `json:"c_bank"`
	Name       string `json:"c_name"`
	Brand      string `json:"c_brand"`
	Type       string `json:"c_type"`
	RequireCVV string `json:"require_cvv"`
}

// Cards lists the cards stored under utoken: POST /odeme/capi/list,
// hash = utoken.
func (c Config) Cards(ctx context.Context, utoken string) ([]Card, error) {
	if err := c.ready(); err != nil {
		return nil, err
	}
	f := url.Values{}
	f.Set("merchant_id", c.MerchantID)
	f.Set("utoken", utoken)
	f.Set("paytr_token", Token(c.Key, c.Salt, utoken))
	var raw json.RawMessage
	if err := c.post(ctx, "card-list", "/odeme/capi/list", f, &raw); err != nil {
		return nil, err
	}
	// The list is a JSON array; an error is an object with status.
	var cards []Card
	if err := json.Unmarshal(raw, &cards); err == nil {
		return cards, nil
	}
	var r struct {
		statusReply
		Cards []Card `json:"cards"`
	}
	if err := json.Unmarshal(raw, &r); err != nil {
		return nil, &Error{Op: "card-list", Reason: "unexpected answer"}
	}
	if r.Cards != nil {
		return r.Cards, nil
	}
	if err := r.failure("card-list"); err != nil {
		return nil, err
	}
	return nil, nil
}

// DeleteCard deletes a stored card: POST /odeme/capi/delete, hash =
// ctoken + utoken.
func (c Config) DeleteCard(ctx context.Context, utoken, ctoken string) error {
	if err := c.ready(); err != nil {
		return err
	}
	f := url.Values{}
	f.Set("merchant_id", c.MerchantID)
	f.Set("ctoken", ctoken)
	f.Set("utoken", utoken)
	f.Set("paytr_token", Token(c.Key, c.Salt, ctoken, utoken))
	var r statusReply
	if err := c.post(ctx, "card-delete", "/odeme/capi/delete", f, &r); err != nil {
		return err
	}
	return r.failure("card-delete")
}

// ── Refund and status ─────────────────────────────────────────────────────

// Refund returns kurus (in the order's currency) of order orderID (all or
// part): POST /odeme/iade,
// hash = merchant_id + merchant_oid + return_amount. referenceNo makes the
// refund identifiable (letters and digits).
func (c Config) Refund(ctx context.Context, orderID string, kurus int64, referenceNo string) error {
	if err := c.ready(); err != nil {
		return err
	}
	amount := Decimal(kurus)
	f := url.Values{}
	f.Set("merchant_id", c.MerchantID)
	f.Set("merchant_oid", orderID)
	f.Set("return_amount", amount)
	f.Set("paytr_token", Token(c.Key, c.Salt, c.MerchantID, orderID, amount))
	if referenceNo != "" {
		f.Set("reference_no", referenceNo)
	}
	var r statusReply
	if err := c.post(ctx, "refund", "/odeme/iade", f, &r); err != nil {
		return err
	}
	return r.failure("refund")
}

// Status is an order's state at PayTR.
type Status struct {
	// Paid: PayTR reports the payment as successful.
	Paid bool
	// Kurus is the order's amount, TotalKurus what was collected.
	Kurus, TotalKurus int64
	// RefundedKurus is the sum of the refunds.
	RefundedKurus int64
	// Currency is PayTR's name of the order's currency ("" = not told).
	Currency string
	Reason   string
}

// Status asks PayTR about an order: POST /odeme/durum-sorgu, hash =
// merchant_id + merchant_oid.
func (c Config) Status(ctx context.Context, orderID string) (Status, error) {
	if err := c.ready(); err != nil {
		return Status{}, err
	}
	f := url.Values{}
	f.Set("merchant_id", c.MerchantID)
	f.Set("merchant_oid", orderID)
	f.Set("paytr_token", Token(c.Key, c.Salt, c.MerchantID, orderID))
	var r struct {
		statusReply
		PaymentAmount string `json:"payment_amount"`
		PaymentTotal  string `json:"payment_total"`
		Currency      string `json:"currency"`
		Returns       []struct {
			ReturnAmount string `json:"return_amount"`
		} `json:"returns"`
	}
	if err := c.post(ctx, "status", "/odeme/durum-sorgu", f, &r); err != nil {
		return Status{}, err
	}
	out := Status{Paid: r.Status == "success", Currency: r.Currency, Reason: strings.TrimSpace(r.ErrNo + " " + r.ErrMsg)}
	out.Kurus, _ = ParseDecimal(r.PaymentAmount)
	out.TotalKurus, _ = ParseDecimal(r.PaymentTotal)
	for _, x := range r.Returns {
		if k, ok := ParseDecimal(x.ReturnAmount); ok {
			out.RefundedKurus += k
		}
	}
	return out, nil
}
