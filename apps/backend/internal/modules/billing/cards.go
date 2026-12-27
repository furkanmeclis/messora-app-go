package billing

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/netip"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing/paytr"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Card payments through PayTR (docs/BILLING.md "Card
// payments"). A proforma is paid on PayTR's payment page (iFrame API, 3-D
// Secure inside it); PayTR confirms the result to the callback address,
// whose hash is checked, and a successful payment is applied to the
// proforma through the same path as a confirmed bank transfer (pay →
// fulfil: period, plan, credits, balance, invoice record, payment_received
// e-mail). A company may keep its card at PayTR (Kart Saklama): Messora
// stores only PayTR's customer and card tokens, sealed, never the card
// number or CVV. With automatic renewal on, the billing job charges the
// default card a few days before the period ends and retries on failure;
// when every attempt failed the billing timeline (past due, grace, read-only)
// runs as for an unpaid transfer. The settings live in the platform
// panel (platform_settings.paytr; the key and salt sealed).

// PaytrSettingKey is the platform_settings key.
const PaytrSettingKey = "paytr"

// Associated data of the sealed PayTR values.
const (
	adPaytrKey       = "platform.paytr.merchant_key"
	adPaytrSalt      = "platform.paytr.merchant_salt"
	adPaytrUToken    = "billing.paytr.utoken" //nolint:gosec // associated data labels, not credentials
	adPaytrCToken    = "billing.paytr.ctoken" //nolint:gosec // associated data labels, not credentials
	adPaytrCallback  = "billing.paytr.callback_tokens"
	defaultRenewDays = 3
)

// DefaultRetryDays are the days after a failed renewal charge for each
// retry.
var DefaultRetryDays = []int{1, 3, 5}

// Error codes.
const (
	CodeCardsDisabled = "CARD_PAYMENTS_DISABLED"
	CodeNoSavedCard   = "NO_SAVED_CARD"
)

func errCardsDisabled() error {
	return apperr.Conflict(CodeCardsDisabled, "Card payments are not available; pay by bank transfer.")
}

type paytrStored struct {
	Enabled       bool       `json:"enabled"`
	MerchantID    string     `json:"merchant_id"`
	KeyEnc        []byte     `json:"merchant_key_enc,omitempty"`
	SaltEnc       []byte     `json:"merchant_salt_enc,omitempty"`
	TestMode      bool       `json:"test_mode"`
	AllowedIPs    []string   `json:"allowed_ips"`
	AutoRenewDays *int       `json:"auto_renew_days_before,omitempty"`
	RetryDays     []int      `json:"retry_days,omitempty"`
	UpdatedAt     *time.Time `json:"updated_at,omitempty"`
}

// PaytrConfig is the platform's PayTR set-up with its secrets opened (it
// never leaves the server).
type PaytrConfig struct {
	Enabled       bool
	MerchantID    string
	Key, Salt     string
	TestMode      bool
	AllowedIPs    []string
	AutoRenewDays int
	RetryDays     []int
	UpdatedAt     *time.Time
}

// Ready reports complete credentials.
func (c PaytrConfig) Ready() bool { return c.MerchantID != "" && c.Key != "" && c.Salt != "" }

// On reports whether companies can pay by card.
func (c PaytrConfig) On() bool { return c.Enabled && c.Ready() }

// IPAllowed reports whether a callback from ip is accepted: any address
// without a list, otherwise one of the addresses or CIDR ranges.
func (c PaytrConfig) IPAllowed(ip netip.Addr) bool {
	if len(c.AllowedIPs) == 0 {
		return true
	}
	for _, a := range c.AllowedIPs {
		if p, err := netip.ParsePrefix(a); err == nil && ip.IsValid() && p.Contains(ip) {
			return true
		}
		if x, err := netip.ParseAddr(a); err == nil && ip.IsValid() && x == ip {
			return true
		}
	}
	return false
}

func (s *Service) seal(v, ad string) ([]byte, error) {
	if s.o.Sealer == nil {
		return nil, errors.New("billing: no sealer")
	}
	return s.o.Sealer.Seal([]byte(v), ad)
}

func (s *Service) open(enc []byte, ad string) (string, error) {
	if len(enc) == 0 {
		return "", nil
	}
	if s.o.Sealer == nil {
		return "", errors.New("billing: no sealer")
	}
	b, err := s.o.Sealer.Open(enc, ad)
	return string(b), err
}

func (s *Service) readPaytr(ctx context.Context, q db.Querier) (paytrStored, error) {
	raw, err := q.GetPlatformSetting(tenant.System(ctx), PaytrSettingKey)
	if errors.Is(err, pgx.ErrNoRows) {
		return paytrStored{}, nil
	}
	if err != nil {
		return paytrStored{}, err
	}
	var st paytrStored
	if err := json.Unmarshal(raw, &st); err != nil {
		return paytrStored{}, fmt.Errorf("billing: paytr settings: %w", err)
	}
	return st, nil
}

func (s *Service) openPaytr(st paytrStored) (PaytrConfig, error) {
	c := PaytrConfig{Enabled: st.Enabled, MerchantID: st.MerchantID, TestMode: st.TestMode, AllowedIPs: st.AllowedIPs,
		AutoRenewDays: defaultRenewDays, RetryDays: DefaultRetryDays, UpdatedAt: st.UpdatedAt}
	if st.AutoRenewDays != nil {
		c.AutoRenewDays = *st.AutoRenewDays
	}
	if st.RetryDays != nil {
		c.RetryDays = st.RetryDays
	}
	var err error
	if c.Key, err = s.open(st.KeyEnc, adPaytrKey); err != nil {
		return c, fmt.Errorf("billing: open the PayTR key: %w", err)
	}
	if c.Salt, err = s.open(st.SaltEnc, adPaytrSalt); err != nil {
		return c, fmt.Errorf("billing: open the PayTR salt: %w", err)
	}
	return c, nil
}

// Paytr reads the PayTR configuration (every call reads it: switching it
// off applies at once).
func (s *Service) Paytr(ctx context.Context) (PaytrConfig, error) {
	st, err := s.readPaytr(ctx, s.q)
	if err != nil {
		return PaytrConfig{}, err
	}
	return s.openPaytr(st)
}

func (s *Service) client(c PaytrConfig) paytr.Config {
	return paytr.Config{MerchantID: c.MerchantID, Key: c.Key, Salt: c.Salt, TestMode: c.TestMode, BaseURL: s.o.PaytrBaseURL,
		IFrameBaseURL: s.o.PaytrIFrameURL, HTTP: s.o.PaytrHTTP}
}

// CallbackURL is PayTR's Bildirim URL of this installation.
func (s *Service) CallbackURL() string { return s.o.PaytrCallbackURL }

// cardInfo is what the billing page needs to offer card payments.
func (s *Service) cardInfo(ctx context.Context) api.CardPaymentsInfo {
	c, err := s.Paytr(ctx)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "read the PayTR settings", "err", err)
		return api.CardPaymentsInfo{}
	}
	return api.CardPaymentsInfo{Enabled: c.On(), TestMode: c.TestMode, AutoRenewDaysBefore: c.AutoRenewDays}
}

func paytrSettingsToAPI(c PaytrConfig, callback string) api.PaytrSettings {
	ips := c.AllowedIPs
	if ips == nil {
		ips = []string{}
	}
	return api.PaytrSettings{Enabled: c.Enabled, MerchantId: c.MerchantID, MerchantKeySet: c.Key != "", MerchantSaltSet: c.Salt != "",
		TestMode: c.TestMode, CallbackUrl: callback, AllowedIps: ips, AutoRenewDaysBefore: c.AutoRenewDays, RetryDays: c.RetryDays,
		UpdatedAt: c.UpdatedAt}
}

// PaytrSettings is the platform panel's view (secrets: only whether set).
func (s *Service) PaytrSettings(ctx context.Context) (api.PaytrSettings, error) {
	c, err := s.Paytr(ctx)
	if err != nil {
		return api.PaytrSettings{}, err
	}
	return paytrSettingsToAPI(c, s.CallbackURL()), nil
}

// UpdatePaytrSettings changes the settings (platform admin).
func (s *Service) UpdatePaytrSettings(ctx context.Context, req api.UpdatePaytrSettingsRequest) (api.PaytrSettings, error) {
	var out PaytrConfig
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		st, err := s.readPaytr(ctx, q)
		if err != nil {
			return err
		}
		changed := []string{}
		if req.MerchantId != nil {
			st.MerchantID = strings.TrimSpace(*req.MerchantId)
			changed = append(changed, "merchant_id")
		}
		secret := func(field string, v *string, dst *[]byte, ad string) error {
			if v == nil {
				return nil
			}
			x := strings.TrimSpace(*v)
			changed = append(changed, field)
			if x == "" {
				*dst = nil
				return nil
			}
			if len(x) < 8 || strings.ContainsAny(x, " \t\r\n") {
				return apperr.Validation(field, "This value looks too short (at least 8 characters, no spaces).")
			}
			enc, err := s.seal(x, ad)
			*dst = enc
			return err
		}
		if err := secret("merchant_key", req.MerchantKey, &st.KeyEnc, adPaytrKey); err != nil {
			return err
		}
		if err := secret("merchant_salt", req.MerchantSalt, &st.SaltEnc, adPaytrSalt); err != nil {
			return err
		}
		if req.TestMode != nil {
			st.TestMode = *req.TestMode
			changed = append(changed, "test_mode")
		}
		if req.AllowedIps != nil {
			ips := []string{}
			for i, a := range *req.AllowedIps {
				a = strings.TrimSpace(a)
				if a == "" {
					continue
				}
				_, perr := netip.ParsePrefix(a)
				_, aerr := netip.ParseAddr(a)
				if perr != nil && aerr != nil {
					return apperr.Validation(fmt.Sprintf("allowed_ips[%d]", i), "Enter an IP address or a CIDR range, e.g. 193.192.0.0/24.")
				}
				ips = append(ips, a)
			}
			st.AllowedIPs = ips
			changed = append(changed, "allowed_ips")
		}
		if req.AutoRenewDaysBefore != nil {
			d := *req.AutoRenewDaysBefore
			st.AutoRenewDays = &d
			changed = append(changed, "auto_renew_days_before")
		}
		if req.RetryDays != nil {
			rd := slices.Clone(*req.RetryDays)
			st.RetryDays = rd
			changed = append(changed, "retry_days")
		}
		if req.Enabled != nil {
			st.Enabled = *req.Enabled
			changed = append(changed, "enabled")
		}
		now := s.now()
		st.UpdatedAt = &now
		if out, err = s.openPaytr(st); err != nil {
			return err
		}
		if out.Enabled && !out.Ready() {
			return apperr.Validation("enabled", "Turning card payments on needs the merchant id, key and salt.")
		}
		if err := saveSetting(ctx, q, PaytrSettingKey, st); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.paytr_update", EntityType: "platform_settings",
			Changes: map[string]any{"fields": changed, "enabled": out.Enabled, "test_mode": out.TestMode}})
	})
	if err != nil {
		return api.PaytrSettings{}, err
	}
	return paytrSettingsToAPI(out, s.CallbackURL()), nil
}

// ── Checkout ───────────────────────────────────────────────────────────────

// newOrderID is a merchant_oid: a prefix (C checkout, R renewal), the
// proforma's reference and random characters (letters and digits only).
func newOrderID(prefix, reference string) string {
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	return prefix + reference + strings.ToUpper(hex.EncodeToString(b))
}

func randomRef(prefix string) string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	return prefix + strings.ToUpper(hex.EncodeToString(b))
}

// Return pages of the panel (English addresses). PayTR opens
// PaymentReturnPath inside its payment frame (merchant_ok_url,
// merchant_fail_url): a public page that only takes the whole window to
// the signed-in result page (PaymentSuccessPath, PaymentFailedPath), where
// the session cookie is sent again.
const (
	PaymentReturnPath  = "/payment/return"
	PaymentSuccessPath = BillingPath + "/payment-success"
	PaymentFailedPath  = BillingPath + "/payment-failed"
)

// Return statuses of PaymentReturnPath.
const (
	ReturnSuccess = "success"
	ReturnFailed  = "failed"
)

// returnURL is the return address of order on the workspace's panel.
func (s *Service) returnURL(ctx context.Context, id uuid.UUID, status, order string) string {
	origin, shared := "", false
	if s.o.LinkOrigin != nil {
		if o, sh, err := s.o.LinkOrigin(ctx, id); err == nil {
			origin, shared = o, sh
		}
	}
	v := url.Values{"status": {status}, "order": {order}}
	if shared {
		v.Set("workspace", id.String())
	}
	return strings.TrimRight(origin, "/") + PaymentReturnPath + "?" + v.Encode()
}

type buyerInfo struct {
	email, name, address, phone string
}

func (s *Service) buyer(ctx context.Context, q *db.Queries, actor *principal.Principal) buyerInfo {
	var b buyerInfo
	if p, err := q.GetBillingProfile(ctx); err == nil {
		b = buyerInfo{email: p.Email, name: p.Title, address: strings.TrimSpace(p.Address + " " + p.City), phone: p.Phone}
	}
	if b.email == "" && actor != nil {
		b.email = actor.Email
	}
	if b.phone == "" {
		b.phone = "0000000000"
	}
	if b.address == "" {
		b.address = "-"
	}
	if b.name == "" {
		b.name = "-"
	}
	return b
}

func basketOf(f db.Proforma) []paytr.Item {
	var lines []line
	_ = json.Unmarshal(f.Lines, &lines)
	// One line with what is owed (tax included): PayTR checks that the
	// basket adds up to the amount.
	name := "Messora " + f.Number
	if len(lines) > 0 {
		name = lines[0].DescriptionTR
	}
	return []paytr.Item{{Name: truncate(name, 120), Kurus: f.TotalKurus - f.PaidKurus, Quantity: 1}}
}

func userIP(ctx context.Context) string {
	ip := principal.Meta(ctx).IP
	if !ip.IsValid() {
		return "127.0.0.1"
	}
	return ip.String()
}

// Checkout opens PayTR's payment page for what proforma id still owes.
// consent is the buyer's consent to the contracts: a proforma nobody
// accepted them for (a renewal) needs it with its first card payment.
func (s *Service) Checkout(ctx context.Context, actor *principal.Principal, id uuid.UUID, storeCard bool, lang string,
	consent *api.ContractConsent) (api.CardCheckout, error) {
	cfg, err := s.Paytr(ctx)
	if err != nil {
		return api.CardCheckout{}, err
	}
	if !cfg.On() {
		return api.CardCheckout{}, errCardsDisabled()
	}
	tid := tenant.ID(ctx)
	var cp db.CardPayment
	var f db.Proforma
	var b buyerInfo
	var utoken string
	err = s.tenantTx(ctx, tid, func(ctx context.Context, q *db.Queries, fx *effects) error {
		sub, err := s.ensure(ctx, q)
		if err != nil {
			return err
		}
		if f, err = q.GetProformaForUpdate(ctx, id); errors.Is(err, pgx.ErrNoRows) {
			return errProformaNotFound
		} else if err != nil {
			return err
		}
		if f.Status != "open" && f.Status != "partially_paid" {
			return errProformaNotOpen()
		}
		if has, err := q.HasContractAcceptance(ctx, f.ID); err != nil {
			return err
		} else if !has {
			acc, err := s.accept(ctx, actor, consent)
			if err != nil {
				return err
			}
			if err := s.recordAcceptance(ctx, q, fx, tid, acc, order{kind: orderCardPayment, effect: effectCardPayment, f: f}); err != nil {
				return err
			}
		}
		if utoken, err = s.open(sub.PaytrUtokenEnc, adPaytrUToken); err != nil {
			return err
		}
		b = s.buyer(ctx, q, actor)
		cp, err = q.InsertCardPayment(ctx, db.InsertCardPaymentParams{ProformaID: f.ID, MerchantOid: newOrderID("C", f.Reference), Kind: "checkout",
			AmountKurus: f.TotalKurus - f.PaidKurus, Currency: f.Currency, StoreCard: storeCard, Attempt: 1, TestMode: cfg.TestMode, CreatedBy: actorID(actor)})
		if err != nil {
			return err
		}
		return audit.RecordInTenant(ctx, q, audit.Entry{Action: "billing.card_checkout", EntityType: "card_payment", EntityID: &cp.ID,
			Changes: map[string]any{"proforma": f.Number, "amount": FormatKurus(cp.AmountKurus), "currency": cp.Currency, "store_card": storeCard, "merchant_oid": cp.MerchantOid}})
	})
	if err != nil {
		return api.CardCheckout{}, err
	}
	if lang != "en" {
		lang = "tr"
	}
	c := s.client(cfg)
	token, err := c.IFrameToken(ctx, paytr.Checkout{OrderID: cp.MerchantOid, Email: b.email, UserIP: userIP(ctx), Kurus: cp.AmountKurus, Currency: cp.Currency,
		Basket: basketOf(f), UserName: b.name, Address: b.address, Phone: b.phone, Lang: lang, StoreCard: storeCard, UToken: utoken,
		OKURL: s.returnURL(ctx, tid, ReturnSuccess, cp.MerchantOid), FailURL: s.returnURL(ctx, tid, ReturnFailed, cp.MerchantOid),
		TimeoutMinutes: 30})
	if err != nil {
		s.o.Logger.WarnContext(ctx, "PayTR payment page", "merchant_oid", cp.MerchantOid, "err", err)
		_ = s.tenantTx(ctx, tid, func(ctx context.Context, q *db.Queries, _ *effects) error {
			_, err := q.MarkCardPaymentFailed(ctx, db.MarkCardPaymentFailedParams{ID: cp.ID, FailedReasonCode: "token", FailedReason: truncate(err.Error(), 500)})
			return err
		})
		return api.CardCheckout{}, apperr.Unavailable("CARD_CHECKOUT_FAILED", "PayTR did not open the payment page; try again or pay by bank transfer.")
	}
	return api.CardCheckout{MerchantOid: cp.MerchantOid, IframeUrl: c.IFrameURL(token), Amount: FormatKurus(cp.AmountKurus),
		Currency: api.BillingCurrency(cp.Currency), TestMode: cfg.TestMode}, nil
}

// ── The callback ───────────────────────────────────────────────────────────

// Callback outcomes.
const (
	OutcomeProcessed = "processed"
	OutcomeDuplicate = "duplicate"
	OutcomeRejected  = "rejected"
	OutcomeFailed    = "failed"
	OutcomeUnknown   = "unknown_order"
)

type callbackTokens struct {
	UToken string `json:"utoken,omitempty"`
	CToken string `json:"ctoken,omitempty"`
}

// redacted is the stored form of a callback: card tokens sealed apart.
func redacted(form url.Values) (map[string]any, callbackTokens) {
	out := map[string]any{}
	var tok callbackTokens
	for k, v := range form {
		val := strings.Join(v, ",")
		switch k {
		case "utoken":
			tok.UToken, val = val, "[sealed]"
		case "ctoken":
			tok.CToken, val = val, "[sealed]"
		}
		out[k] = truncate(val, 1000)
	}
	return out, tok
}

// CallbackResult is how the callback handler answers PayTR: OK (stop
// sending) or an error (PayTR tries again).
type CallbackResult struct {
	OK      bool
	Status  int
	Message string
	Outcome string
}

// HandleCallback records and processes one PayTR callback.
func (s *Service) HandleCallback(ctx context.Context, form url.Values, ip netip.Addr) CallbackResult {
	cfg, err := s.Paytr(ctx)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "PayTR callback: settings", "err", err)
		return CallbackResult{Status: 500, Message: "settings unavailable"}
	}
	payload, tok := redacted(form)
	raw, _ := json.Marshal(payload)
	var secrets []byte
	if tok.UToken != "" || tok.CToken != "" {
		b, _ := json.Marshal(tok)
		if secrets, err = s.seal(string(b), adPaytrCallback); err != nil {
			return CallbackResult{Status: 500, Message: "seal failed"}
		}
	}
	cb := paytr.ParseCallback(form)
	hashOK := s.client(cfg).Verify(form)
	ipOK := cfg.IPAllowed(ip)
	if len(cfg.AllowedIPs) == 0 {
		s.o.Logger.InfoContext(ctx, "PayTR callback without an address allowlist", "ip", ip.String())
	}
	var total *int64
	if _, ok := paytr.ParseKurus(form.Get("total_amount")); ok {
		total = &cb.TotalKurus
	}
	row := db.InsertPaytrCallbackParams{MerchantOid: truncate(cb.OrderID, 100), Status: truncate(cb.Status, 40), TotalKurus: total, HashOk: hashOK,
		RemoteIp: ip.String(), IpAllowed: ipOK, Payload: raw, SecretsEnc: secrets, Outcome: OutcomeFailed}
	if !hashOK || !ipOK {
		row.Outcome = OutcomeRejected
		row.Error = "the hash does not match"
		if !ipOK {
			row.Error = "the sender's address is not in the allowlist"
		}
	}
	var rec db.PaytrCallback
	if err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		var err error
		rec, err = q.InsertPaytrCallback(ctx, row)
		return err
	}); err != nil {
		s.o.Logger.ErrorContext(ctx, "PayTR callback: record", "err", err)
		return CallbackResult{Status: 500, Message: "could not record"}
	}
	if row.Outcome == OutcomeRejected {
		s.o.Logger.WarnContext(ctx, "PayTR callback rejected", "merchant_oid", logger.Safe(cb.OrderID), "ip", ip.String(), "reason", logger.Safe(row.Error))
		s.alertCallback(ctx, cb.OrderID, row.Error, "rejected", ip)
		status := 400
		if !ipOK {
			status = 403
		}
		return CallbackResult{Status: status, Message: "PAYTR notification failed: " + row.Error, Outcome: OutcomeRejected}
	}
	out := s.processRecorded(ctx, rec.ID, cb, tok)
	if out.Outcome == OutcomeFailed {
		s.alertCallback(ctx, cb.OrderID, out.Err, "failed", ip)
		return CallbackResult{Status: 500, Message: "processing failed", Outcome: out.Outcome}
	}
	return CallbackResult{OK: true, Status: 200, Message: "OK", Outcome: out.Outcome}
}

type processed struct {
	Outcome  string
	TenantID *uuid.UUID
	Payment  *uuid.UUID
	Err      string
}

// processRecorded applies callback cb and stores what happened on its
// record.
func (s *Service) processRecorded(ctx context.Context, recID uuid.UUID, cb paytr.Callback, tok callbackTokens) processed {
	out := s.applyCallback(ctx, cb, tok)
	if out.Outcome == OutcomeFailed {
		s.o.Logger.ErrorContext(ctx, "PayTR callback processing failed", "merchant_oid", logger.Safe(cb.OrderID), "err", logger.Safe(out.Err))
	}
	if err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		_, err := q.SetPaytrCallbackOutcome(ctx, db.SetPaytrCallbackOutcomeParams{ID: recID, Outcome: out.Outcome, Error: truncate(out.Err, 1000),
			TenantID: out.TenantID, CardPaymentID: out.Payment})
		return err
	}); err != nil {
		s.o.Logger.ErrorContext(ctx, "PayTR callback: store the outcome", "err", err)
	}
	return out
}

// applyCallback applies a verified callback to its card payment, once.
func (s *Service) applyCallback(ctx context.Context, cb paytr.Callback, tok callbackTokens) processed {
	cp, err := s.q.GetCardPaymentByOid(tenant.Platform(ctx), cb.OrderID)
	if errors.Is(err, pgx.ErrNoRows) {
		return processed{Outcome: OutcomeUnknown, Err: "no card payment with this merchant_oid"}
	}
	if err != nil {
		return processed{Outcome: OutcomeFailed, Err: err.Error()}
	}
	out := processed{TenantID: &cp.TenantID, Payment: &cp.ID}
	var outcome string
	if cb.Succeeded() {
		outcome, err = s.settleSuccess(ctx, cp.TenantID, cp.ID, collection{total: cb.TotalKurus, order: cb.PaymentKurus, currency: cb.Currency}, tok)
	} else {
		reason := cb.FailedMessage
		if reason == "" {
			reason = "declined"
		}
		outcome, err = s.settleFailure(ctx, cp.TenantID, cp.ID, cb.FailedCode, reason)
	}
	if err != nil {
		out.Outcome, out.Err = OutcomeFailed, err.Error()
		return out
	}
	out.Outcome = outcome
	return out
}

// collection is what PayTR says it collected for an order.
type collection struct {
	total int64
	// order is the order's amount (0: not reported).
	order    int64
	currency string
}

// check refuses money that is not what the order asked for: another amount
// or currency. PayTR's hash covers the total but not the currency, and an
// order without a currency is lira at PayTR, so a dollar order must come
// back naming dollars.
func (c collection) check(cp db.CardPayment) error {
	got := paytr.ISO(c.currency)
	if got == "" {
		got = TRY
	}
	if got != cp.Currency {
		return fmt.Errorf("PayTR collected in %s, the order is in %s", got, cp.Currency)
	}
	if c.total < cp.AmountKurus || (c.order != 0 && c.order != cp.AmountKurus) {
		return fmt.Errorf("PayTR collected %s for an order of %s, the order is %s", FormatKurus(c.total), FormatKurus(c.order), Money(cp.AmountKurus, cp.Currency))
	}
	return nil
}

// settleSuccess applies a successful card payment: the proforma is paid
// through the transfer path (fulfilment, invoice record, e-mail); money it
// no longer needs (paid meanwhile, or voided) becomes account credit. A
// stored card's token is kept and the cards are synced from PayTR.
func (s *Service) settleSuccess(ctx context.Context, tid, cpID uuid.UUID, got collection, tok callbackTokens) (string, error) {
	outcome := OutcomeProcessed
	err := s.tenantTx(ctx, tid, func(ctx context.Context, q *db.Queries, fx *effects) error {
		cp, err := q.GetCardPaymentForUpdate(ctx, cpID)
		if err != nil {
			return err
		}
		// Before the duplicate check: a second callback with another
		// currency or amount is an alert, not a repetition.
		if err := got.check(cp); err != nil {
			return err
		}
		if cp.Status == "paid" {
			outcome = OutcomeDuplicate
			return nil
		}
		if cp, err = q.MarkCardPaymentPaid(ctx, db.MarkCardPaymentPaidParams{ID: cp.ID, CollectedKurus: &got.total}); err != nil {
			return err
		}
		if err := q.ClearCardRetry(ctx, cp.ProformaID); err != nil {
			return err
		}
		sub, err := s.ensure(ctx, q)
		if err != nil {
			return err
		}
		f, err := q.GetProformaForUpdate(ctx, cp.ProformaID)
		if err != nil {
			return err
		}
		fx.cardPayment = &cp.ID
		left, err := s.pay(ctx, q, &sub, f, cp.AmountKurus, "card", nil, s.now(), nil, fx)
		if err != nil {
			return err
		}
		if left > 0 {
			if err := s.addCredit(ctx, q, &sub, left, cp.Currency, "card", nil, &f.ID, "Card payment "+cp.MerchantOid+" for "+f.Number, nil); err != nil {
				return err
			}
			if err := s.applyCredit(ctx, q, &sub, fx); err != nil {
				return err
			}
		}
		stored := false
		if tok.UToken != "" {
			enc, err := s.seal(tok.UToken, adPaytrUToken)
			if err != nil {
				return err
			}
			if err := q.SetSubscriptionUToken(ctx, enc); err != nil {
				return err
			}
			stored = true
		}
		ch := map[string]any{"merchant_oid": cp.MerchantOid, "proforma": f.Number, "amount": FormatKurus(cp.AmountKurus), "currency": cp.Currency, "kind": cp.Kind,
			"kept_as_credit": FormatKurus(left), "card_stored": stored}
		if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: "billing.card_payment", EntityType: "card_payment", EntityID: &cp.ID, Changes: ch}); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "tenant.card_payment", EntityType: "card_payment", EntityID: &cp.ID, Tenant: &tid, Changes: ch}); err != nil {
			return err
		}
		if stored || cp.StoreCard {
			fx.later(func(ctx context.Context) {
				if err := s.SyncCards(tenant.WithID(ctx, tid)); err != nil {
					s.o.Logger.WarnContext(ctx, "sync the stored cards from PayTR", "tenant_id", tid, "err", err)
				}
			})
		}
		return nil
	})
	return outcome, err
}

// settleFailure records a declined payment. An automatic renewal charge
// gets its next attempt (DefaultRetryDays) and the workspace an e-mail;
// after the last attempt the renewal waits for a manual payment and the
// timeline (past due, grace, read-only) goes on.
func (s *Service) settleFailure(ctx context.Context, tid, cpID uuid.UUID, code, reason string) (string, error) {
	cfg, err := s.Paytr(ctx)
	if err != nil {
		return "", err
	}
	outcome := OutcomeProcessed
	err = s.tenantTx(ctx, tid, func(ctx context.Context, q *db.Queries, fx *effects) error {
		cp, err := q.GetCardPaymentForUpdate(ctx, cpID)
		if err != nil {
			return err
		}
		if cp.Status != "pending" {
			outcome = OutcomeDuplicate
			return nil
		}
		var next *time.Time
		if cp.Kind == "recurring" && int(cp.Attempt) <= len(cfg.RetryDays) {
			n := s.now().AddDate(0, 0, cfg.RetryDays[cp.Attempt-1])
			next = &n
		}
		if cp, err = q.MarkCardPaymentFailed(ctx, db.MarkCardPaymentFailedParams{ID: cp.ID, FailedReasonCode: truncate(code, 40),
			FailedReason: truncate(reason, 500), NextAttemptAt: next}); err != nil {
			return err
		}
		ch := map[string]any{"merchant_oid": cp.MerchantOid, "kind": cp.Kind, "attempt": cp.Attempt, "reason": reason, "next_attempt_at": next}
		if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: "billing.card_payment_failed", EntityType: "card_payment", EntityID: &cp.ID,
			Changes: ch}); err != nil {
			return err
		}
		f, err := q.GetProforma(ctx, cp.ProformaID)
		if err != nil {
			return err
		}
		card := "••••"
		if cp.CardID != nil {
			if c, err := q.GetSavedCard(ctx, *cp.CardID); err == nil {
				card = cardName(c)
			}
		}
		if cp.Kind == "recurring" {
			fx.later(func(ctx context.Context) { s.mailCardFailed(ctx, tid, f, card, reason, next) })
		}
		// Every failed attempt (automatic or at checkout) is a
		// billing.payment_failed for the billing people, once: this runs
		// only for a pending attempt.
		failed := cp
		fx.later(func(ctx context.Context) { s.noticePaymentFailed(ctx, tid, f, failed, card, next) })
		return nil
	})
	return outcome, err
}

func cardName(c db.SavedCard) string {
	brand := c.Brand
	if brand == "" {
		brand = "Kart"
	} else {
		brand = strings.ToUpper(brand[:1]) + brand[1:]
	}
	return brand + " •••• " + c.Last4
}

// Reprocess applies a stored callback again (platform admin): for one
// whose processing failed or whose order was unknown. A payment applied
// before is not applied twice.
func (s *Service) Reprocess(ctx context.Context, id uuid.UUID) (db.ListPaytrCallbacksRow, error) {
	var rec db.PaytrCallback
	err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		var err error
		rec, err = q.GetPaytrCallbackForUpdate(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Callback not found.")
		}
		return err
	})
	if err != nil {
		return db.ListPaytrCallbacksRow{}, err
	}
	if !rec.HashOk {
		return db.ListPaytrCallbacksRow{}, apperr.Conflict("CALLBACK_NOT_VERIFIED", "This callback's hash did not match; it cannot be processed.")
	}
	var payload map[string]any
	_ = json.Unmarshal(rec.Payload, &payload)
	form := url.Values{}
	for k, v := range payload {
		form.Set(k, fmt.Sprint(v))
	}
	var tok callbackTokens
	if len(rec.SecretsEnc) > 0 {
		raw, err := s.open(rec.SecretsEnc, adPaytrCallback)
		if err != nil {
			return db.ListPaytrCallbacksRow{}, err
		}
		_ = json.Unmarshal([]byte(raw), &tok)
	}
	out := s.processRecorded(ctx, rec.ID, paytr.ParseCallback(form), tok)
	if err := s.platformTx(ctx, func(ctx context.Context, q *db.Queries, _ *effects) error {
		return audit.Record(ctx, q, audit.Entry{Action: "platform.paytr_reprocess", EntityType: "paytr_callback", EntityID: &rec.ID, Tenant: out.TenantID,
			Changes: map[string]any{"merchant_oid": rec.MerchantOid, "outcome": out.Outcome}})
	}); err != nil {
		return db.ListPaytrCallbacksRow{}, err
	}
	rows, err := s.q.ListPaytrCallbacks(tenant.Platform(ctx), db.ListPaytrCallbacksParams{MerchantOid: &rec.MerchantOid, Lim: 100})
	if err != nil {
		return db.ListPaytrCallbacksRow{}, err
	}
	for _, r := range rows {
		if r.ID == rec.ID {
			return r, nil
		}
	}
	return db.ListPaytrCallbacksRow{}, apperr.NotFound("Callback not found.")
}

// Callbacks lists the callback log (platform).
func (s *Service) Callbacks(ctx context.Context, outcome, oid *string) ([]db.ListPaytrCallbacksRow, error) {
	return s.q.ListPaytrCallbacks(tenant.Platform(ctx), db.ListPaytrCallbacksParams{Outcome: outcome, MerchantOid: oid, Lim: 500})
}

// ── Stored cards ───────────────────────────────────────────────────────────

func cardToAPI(c db.SavedCard) api.SavedCard {
	out := api.SavedCard{Id: c.ID, Last4: c.Last4, Brand: c.Brand, Bank: c.Bank, CardType: c.CardType, IsDefault: c.IsDefault, CreatedAt: c.CreatedAt}
	if c.ExpiryMonth != nil {
		m := int(*c.ExpiryMonth)
		out.ExpiryMonth = &m
	}
	if c.ExpiryYear != nil {
		y := int(*c.ExpiryYear)
		out.ExpiryYear = &y
	}
	return out
}

func cardsWith(ctx context.Context, q *db.Queries) ([]api.SavedCard, error) {
	rows, err := q.ListSavedCards(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]api.SavedCard, len(rows))
	for i, c := range rows {
		out[i] = cardToAPI(c)
	}
	return out, nil
}

// Cards lists the context tenant's stored cards.
func (s *Service) Cards(ctx context.Context) ([]api.SavedCard, error) { return cardsWith(ctx, s.q) }

func expiry(month, year string) (*int32, *int32) {
	var mp, yp *int32
	if m, err := strconv.Atoi(strings.TrimSpace(month)); err == nil && m >= 1 && m <= 12 {
		v := int32(m) //nolint:gosec // 1–12
		mp = &v
	}
	if y, err := strconv.Atoi(strings.TrimSpace(year)); err == nil {
		if y < 100 {
			y += 2000
		}
		if y >= 2000 && y <= 2100 {
			v := int32(y) //nolint:gosec // bounded
			yp = &v
		}
	}
	return mp, yp
}

func digitsOnly(s string) string {
	var b strings.Builder
	for _, r := range s {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

// SyncCards reads the context tenant's cards from PayTR (Kart Saklama
// list) and stores their tokens (sealed) and details.
func (s *Service) SyncCards(ctx context.Context) error {
	tid := tenant.ID(ctx)
	cfg, err := s.Paytr(ctx)
	if err != nil || !cfg.Ready() {
		return err
	}
	sub, err := s.q.GetSubscription(ctx)
	if err != nil {
		return err
	}
	utoken, err := s.open(sub.PaytrUtokenEnc, adPaytrUToken)
	if err != nil || utoken == "" {
		return err
	}
	cards, err := s.client(cfg).Cards(ctx, utoken)
	if err != nil {
		return err
	}
	return s.tenantTx(ctx, tid, func(ctx context.Context, q *db.Queries, _ *effects) error {
		for _, c := range cards {
			last4 := digitsOnly(c.Last4)
			if c.CToken == "" || len(last4) < 4 {
				continue
			}
			enc, err := s.seal(c.CToken, adPaytrCToken)
			if err != nil {
				return err
			}
			h := sha256.Sum256([]byte(c.CToken))
			m, y := expiry(c.Month, c.Year)
			if _, err := q.UpsertSavedCard(ctx, db.UpsertSavedCardParams{CtokenEnc: enc, CtokenHash: hex.EncodeToString(h[:]), Last4: last4[len(last4)-4:],
				Brand: truncate(c.Brand, 40), Bank: truncate(c.Bank, 100), CardType: truncate(c.Type, 20), ExpiryMonth: m, ExpiryYear: y,
				RequireCvv: c.RequireCVV == "1"}); err != nil {
				return err
			}
		}
		return nil
	})
}

// SetDefaultCard makes card id the one renewals charge.
func (s *Service) SetDefaultCard(ctx context.Context, id uuid.UUID) ([]api.SavedCard, error) {
	err := s.tenantTx(ctx, tenant.ID(ctx), func(ctx context.Context, q *db.Queries, _ *effects) error {
		if _, err := q.GetSavedCard(ctx, id); errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Card not found.")
		} else if err != nil {
			return err
		}
		if err := q.ClearDefaultCard(ctx); err != nil {
			return err
		}
		if _, err := q.SetDefaultCard(ctx, id); err != nil {
			return err
		}
		return audit.RecordInTenant(ctx, q, audit.Entry{Action: "billing.card_default", EntityType: "saved_card", EntityID: &id})
	})
	if err != nil {
		return nil, err
	}
	return s.Cards(ctx)
}

// DeleteCard deletes card id at PayTR and here; without a card left,
// automatic renewal is switched off.
func (s *Service) DeleteCard(ctx context.Context, id uuid.UUID) ([]api.SavedCard, error) {
	tid := tenant.ID(ctx)
	c, err := s.q.GetSavedCard(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, apperr.NotFound("Card not found.")
	}
	if err != nil {
		return nil, err
	}
	cfg, err := s.Paytr(ctx)
	if err != nil {
		return nil, err
	}
	if cfg.Ready() {
		sub, err := s.q.GetSubscription(ctx)
		if err != nil {
			return nil, err
		}
		utoken, err := s.open(sub.PaytrUtokenEnc, adPaytrUToken)
		if err != nil {
			return nil, err
		}
		ctoken, err := s.open(c.CtokenEnc, adPaytrCToken)
		if err != nil {
			return nil, err
		}
		if utoken != "" && ctoken != "" {
			if err := s.client(cfg).DeleteCard(ctx, utoken, ctoken); err != nil {
				s.o.Logger.WarnContext(ctx, "delete the card at PayTR", "err", err)
				return nil, apperr.Unavailable("CARD_DELETE_FAILED", "PayTR did not delete the card; try again later.")
			}
		}
	}
	err = s.tenantTx(ctx, tid, func(ctx context.Context, q *db.Queries, _ *effects) error {
		if _, err := q.DeleteSavedCard(ctx, id); err != nil {
			return err
		}
		if err := q.PromoteNewestCard(ctx); err != nil {
			return err
		}
		left, err := q.ListSavedCards(ctx)
		if err != nil {
			return err
		}
		if len(left) == 0 {
			if _, err := q.SetSubscriptionAutoRenew(ctx, false); err != nil {
				return err
			}
		}
		return audit.RecordInTenant(ctx, q, audit.Entry{Action: "billing.card_delete", EntityType: "saved_card", EntityID: &id,
			Changes: map[string]any{"last4": c.Last4}})
	})
	if err != nil {
		return nil, err
	}
	return s.Cards(ctx)
}

// SetAutoRenew switches automatic card renewal on or off.
func (s *Service) SetAutoRenew(ctx context.Context, on bool) error {
	return s.tenantTx(ctx, tenant.ID(ctx), func(ctx context.Context, q *db.Queries, _ *effects) error {
		if _, err := s.ensure(ctx, q); err != nil {
			return err
		}
		if on {
			if _, err := q.GetDefaultCard(ctx); errors.Is(err, pgx.ErrNoRows) {
				return apperr.Conflict(CodeNoSavedCard, "Save a card first: pay a proforma by card and choose to keep the card.")
			} else if err != nil {
				return err
			}
		}
		if _, err := q.SetSubscriptionAutoRenew(ctx, on); err != nil {
			return err
		}
		return audit.RecordInTenant(ctx, q, audit.Entry{Action: "billing.auto_renew", EntityType: "subscription", Changes: map[string]any{"enabled": on}})
	})
}

// ── Automatic renewal ──────────────────────────────────────────────────────

// autoRenew charges the default card for an open renewal in the billing
// job's transaction: the attempt is recorded now, the charge runs after the
// commit. Attempt 1 starts AutoRenewDays before the due date; a failed
// attempt names when the next one is due; none is left after RetryDays.
func (s *Service) autoRenew(ctx context.Context, q *db.Queries, sub db.Subscription, renewal db.Proforma, fx *effects, now time.Time) (bool, error) {
	if !sub.AutoRenew || (renewal.Status != "open" && renewal.Status != "partially_paid") {
		return false, nil
	}
	cfg, err := s.Paytr(ctx)
	if err != nil || !cfg.On() {
		return false, err
	}
	if now.Before(renewal.DueAt.AddDate(0, 0, -cfg.AutoRenewDays)) {
		return false, nil
	}
	attempt := int32(1)
	last, err := q.LastRecurringPayment(ctx, renewal.ID)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
	case err != nil:
		return false, err
	case last.Status == "pending" || last.Status == "paid":
		return false, nil
	case last.NextAttemptAt == nil || now.Before(*last.NextAttemptAt):
		return false, nil
	default:
		attempt = last.Attempt + 1
	}
	card, err := q.GetDefaultCard(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if err := q.ClearCardRetry(ctx, renewal.ID); err != nil {
		return false, err
	}
	cp, err := q.InsertCardPayment(ctx, db.InsertCardPaymentParams{ProformaID: renewal.ID, MerchantOid: newOrderID("R", renewal.Reference), Kind: "recurring",
		AmountKurus: renewal.TotalKurus - renewal.PaidKurus, Currency: renewal.Currency, CardID: &card.ID, Attempt: attempt, TestMode: cfg.TestMode})
	if err != nil {
		return false, err
	}
	if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: "billing.card_renewal", EntityType: "card_payment", EntityID: &cp.ID,
		Changes: map[string]any{"proforma": renewal.Number, "attempt": attempt, "card": card.Last4}}); err != nil {
		return false, err
	}
	utoken, err := s.open(sub.PaytrUtokenEnc, adPaytrUToken)
	if err != nil {
		return false, err
	}
	ctoken, err := s.open(card.CtokenEnc, adPaytrCToken)
	if err != nil {
		return false, err
	}
	b := s.buyer(ctx, q, nil)
	tid := renewal.TenantID
	f := renewal
	fx.later(func(ctx context.Context) { s.charge(tenant.WithID(ctx, tid), cfg, cp, f, b, utoken, ctoken) })
	return true, nil
}

// charge runs an automatic renewal charge and settles its synchronous
// answer (the callback that follows finds it settled).
func (s *Service) charge(ctx context.Context, cfg PaytrConfig, cp db.CardPayment, f db.Proforma, b buyerInfo, utoken, ctoken string) {
	tid := cp.TenantID
	if b.email == "" {
		b.email = "billing@" + tid.String() + ".invalid"
	}
	res, err := s.client(cfg).ChargeStored(ctx, paytr.Charge{OrderID: cp.MerchantOid, Email: b.email, UserIP: "127.0.0.1", Kurus: cp.AmountKurus, Currency: cp.Currency,
		Basket: basketOf(f), UserName: b.name, Address: b.address, Phone: b.phone, UToken: utoken, CToken: ctoken, Lang: "tr",
		OKURL: s.returnURL(ctx, tid, ReturnSuccess, cp.MerchantOid), FailURL: s.returnURL(ctx, tid, ReturnFailed, cp.MerchantOid)})
	switch {
	case err != nil:
		// Unknown result: the callback (or a status inquiry from the
		// platform panel) settles it; a network error is a failed attempt.
		s.o.Logger.WarnContext(ctx, "PayTR renewal charge", "merchant_oid", cp.MerchantOid, "err", err)
		var pe *paytr.Error
		if errors.As(err, &pe) {
			_, err = s.settleFailure(ctx, tid, cp.ID, "request", pe.Reason)
		} else {
			_, err = s.settleFailure(ctx, tid, cp.ID, "network", "PayTR could not be reached")
		}
	case res.Status == "success":
		_, err = s.settleSuccess(ctx, tid, cp.ID, collection{total: cp.AmountKurus, currency: cp.Currency}, callbackTokens{})
	case res.Status == "failed":
		_, err = s.settleFailure(ctx, tid, cp.ID, res.Code, res.Reason)
	default: // wait_callback
		return
	}
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "settle the renewal charge", "merchant_oid", cp.MerchantOid, "err", err)
	}
}

// ── Refunds, status and lists (platform) ───────────────────────────────────

// Refund refunds kurus (in the payment's currency) of card payment id
// through PayTR (platform admin).
// It does not undo the fulfilment.
func (s *Service) Refund(ctx context.Context, admin *principal.Principal, id uuid.UUID, kurus int64, reason string) (db.CardPayment, error) {
	reason = strings.TrimSpace(reason)
	cp, err := s.q.GetPlatformCardPayment(tenant.Platform(ctx), id)
	if errors.Is(err, pgx.ErrNoRows) {
		return cp, apperr.NotFound("Card payment not found.")
	}
	if err != nil {
		return cp, err
	}
	paid := cp.AmountKurus
	if cp.CollectedKurus != nil {
		paid = *cp.CollectedKurus
	}
	if cp.Status != "paid" {
		return cp, apperr.Conflict("CARD_PAYMENT_NOT_PAID", "Only a paid card payment can be refunded.")
	}
	if kurus <= 0 || cp.RefundedKurus+kurus > paid {
		return cp, apperr.Validation("amount", fmt.Sprintf("At most %s can be refunded.", Money(paid-cp.RefundedKurus, cp.Currency)))
	}
	cfg, err := s.Paytr(ctx)
	if err != nil {
		return cp, err
	}
	if !cfg.Ready() {
		return cp, errCardsDisabled()
	}
	ref := randomRef("RF")
	perr := s.client(cfg).Refund(ctx, cp.MerchantOid, kurus, ref)
	status, msg := "succeeded", ""
	if perr != nil {
		status, msg = "failed", truncate(perr.Error(), 500)
	}
	err = s.tenantTx(ctx, cp.TenantID, func(ctx context.Context, q *db.Queries, _ *effects) error {
		if perr == nil {
			if _, err := q.AddCardRefund(ctx, db.AddCardRefundParams{ID: cp.ID, Amount: kurus}); err != nil {
				return err
			}
			// A refund during a referral's hold cancels its reward.
			if s.o.Referrals != nil {
				if err := s.o.Referrals.Refunded(ctx, q, cp.TenantID, s.now()); err != nil {
					return err
				}
			}
		}
		if _, err := q.InsertCardRefund(ctx, db.InsertCardRefundParams{CardPaymentID: cp.ID, AmountKurus: kurus, Reason: truncate(reason, 500),
			Status: status, ReferenceNo: ref, Error: msg, CreatedBy: actorID(admin)}); err != nil {
			return err
		}
		ch := map[string]any{"merchant_oid": cp.MerchantOid, "amount": FormatKurus(kurus), "currency": cp.Currency, "reason": reason, "status": status, "reference_no": ref}
		if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: "billing.card_refund", EntityType: "card_payment", EntityID: &cp.ID, Changes: ch}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "tenant.card_refund", EntityType: "card_payment", EntityID: &cp.ID, Tenant: &cp.TenantID, Changes: ch})
	})
	if err != nil {
		return cp, err
	}
	if perr != nil {
		return cp, apperr.Unavailable("CARD_REFUND_FAILED", "PayTR refused the refund: "+msg)
	}
	return s.q.GetPlatformCardPayment(tenant.Platform(ctx), id)
}

// Inquiry asks PayTR about card payment id.
func (s *Service) Inquiry(ctx context.Context, id uuid.UUID) (api.CardPaymentInquiry, error) {
	cp, err := s.q.GetPlatformCardPayment(tenant.Platform(ctx), id)
	if errors.Is(err, pgx.ErrNoRows) {
		return api.CardPaymentInquiry{}, apperr.NotFound("Card payment not found.")
	}
	if err != nil {
		return api.CardPaymentInquiry{}, err
	}
	cfg, err := s.Paytr(ctx)
	if err != nil {
		return api.CardPaymentInquiry{}, err
	}
	st, err := s.client(cfg).Status(ctx, cp.MerchantOid)
	if err != nil {
		return api.CardPaymentInquiry{}, apperr.Unavailable("PAYTR_UNAVAILABLE", "PayTR did not answer: "+err.Error())
	}
	return api.CardPaymentInquiry{Paid: st.Paid, Amount: FormatKurus(st.Kurus), Currency: paytr.ISO(st.Currency), Collected: FormatKurus(st.TotalKurus),
		Refunded: FormatKurus(st.RefundedKurus), Reason: st.Reason}, nil
}

// CardPaymentToAPI renders a card payment.
func CardPaymentToAPI(c db.CardPayment, number string, refunds []db.CardRefund) api.CardPayment {
	out := api.CardPayment{Id: c.ID, MerchantOid: c.MerchantOid, ProformaId: c.ProformaID, ProformaNumber: number, Kind: api.CardPaymentKind(c.Kind),
		Status: api.CardPaymentStatus(c.Status), Amount: FormatKurus(c.AmountKurus), Currency: api.BillingCurrency(c.Currency), Collected: amountPtr(c.CollectedKurus),
		Refunded: FormatKurus(c.RefundedKurus), StoreCard: c.StoreCard, Attempt: int(c.Attempt), NextAttemptAt: c.NextAttemptAt,
		FailedReason: c.FailedReason, TestMode: c.TestMode, PaidAt: c.PaidAt, FailedAt: c.FailedAt, CreatedAt: c.CreatedAt, Refunds: []api.CardRefund{}}
	for _, r := range refunds {
		out.Refunds = append(out.Refunds, api.CardRefund{Id: r.ID, Amount: FormatKurus(r.AmountKurus), Reason: r.Reason, Status: api.CardRefundStatus(r.Status),
			ReferenceNo: r.ReferenceNo, Error: r.Error, CreatedAt: r.CreatedAt})
	}
	return out
}

// PlatformCardPayment renders any company's card payment with its refunds.
func (s *Service) PlatformCardPayment(ctx context.Context, cp db.CardPayment) (api.CardPayment, error) {
	var out api.CardPayment
	err := s.tenantTx(ctx, cp.TenantID, func(ctx context.Context, q *db.Queries, _ *effects) error {
		f, err := q.GetProforma(ctx, cp.ProformaID)
		if err != nil {
			return err
		}
		refunds, err := q.ListCardRefunds(ctx, cp.ID)
		if err != nil {
			return err
		}
		out = CardPaymentToAPI(cp, f.Number, refunds)
		if t, err := q.GetTenant(tenant.System(ctx), cp.TenantID); err == nil {
			out.Tenant = &api.TenantRef{Id: t.ID, Slug: t.Slug, Name: t.Name}
		}
		return nil
	})
	return out, err
}

// PlatformCardPayments lists card payments of every company.
func (s *Service) PlatformCardPayments(ctx context.Context, status *string, tid *uuid.UUID) ([]api.CardPayment, error) {
	rows, err := s.q.ListPlatformCardPayments(tenant.Platform(ctx), db.ListPlatformCardPaymentsParams{Status: status, TenantID: tid, Lim: 500})
	if err != nil {
		return nil, err
	}
	out := make([]api.CardPayment, len(rows))
	for i, r := range rows {
		cp := db.CardPayment{ID: r.ID, TenantID: r.TenantID, ProformaID: r.ProformaID, MerchantOid: r.MerchantOid, Kind: r.Kind, Status: r.Status,
			AmountKurus: r.AmountKurus, Currency: r.Currency, CollectedKurus: r.CollectedKurus, RefundedKurus: r.RefundedKurus, StoreCard: r.StoreCard, CardID: r.CardID,
			Attempt: r.Attempt, NextAttemptAt: r.NextAttemptAt, FailedReasonCode: r.FailedReasonCode, FailedReason: r.FailedReason, TestMode: r.TestMode,
			CreatedBy: r.CreatedBy, PaidAt: r.PaidAt, FailedAt: r.FailedAt, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt}
		var refunds []db.CardRefund
		if r.RefundedKurus > 0 {
			_ = s.tenantTx(ctx, r.TenantID, func(ctx context.Context, q *db.Queries, _ *effects) error {
				refunds, err = q.ListCardRefunds(ctx, r.ID)
				return err
			})
		}
		out[i] = CardPaymentToAPI(cp, r.ProformaNumber, refunds)
		out[i].Tenant = &api.TenantRef{Id: r.TenantID, Slug: r.TenantSlug, Name: r.TenantName}
	}
	return out, nil
}

// CardPayment is the context tenant's card payment by order number (the
// return page).
func (s *Service) CardPayment(ctx context.Context, oid string) (api.CardPayment, error) {
	cp, err := s.q.GetCardPaymentByOid(ctx, oid)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && cp.TenantID != tenant.ID(ctx)) {
		return api.CardPayment{}, apperr.NotFound("Card payment not found.")
	}
	if err != nil {
		return api.CardPayment{}, err
	}
	f, err := s.q.GetProforma(ctx, cp.ProformaID)
	if err != nil {
		return api.CardPayment{}, err
	}
	return CardPaymentToAPI(cp, f.Number, nil), nil
}

// CallbackToAPI renders a callback log row.
func CallbackToAPI(r db.ListPaytrCallbacksRow) api.PaytrCallback {
	out := api.PaytrCallback{Id: r.ID, ReceivedAt: r.ReceivedAt, MerchantOid: r.MerchantOid, Status: r.Status, Total: amountPtr(r.TotalKurus),
		HashOk: r.HashOk, RemoteIp: r.RemoteIp, IpAllowed: r.IpAllowed, Outcome: api.PaytrCallbackOutcome(r.Outcome), Error: r.Error,
		Attempts: int(r.Attempts), ProcessedAt: r.ProcessedAt, Payload: map[string]any{}}
	_ = json.Unmarshal(r.Payload, &out.Payload)
	if r.TenantID != nil {
		out.Tenant = &api.TenantRef{Id: *r.TenantID, Slug: deref(r.TenantSlug, ""), Name: deref(r.TenantName, "")}
	}
	return out
}

// alertCallback tells the platform's alert recipients that
// a PayTR callback was refused or could not be applied (once per
// cooldown; the callback log has the details and the re-process action).
func (s *Service) alertCallback(ctx context.Context, oid, reason, outcome string, ip netip.Addr) {
	tr := map[string]string{"rejected": "reddedildi", "failed": "işlenemedi"}[outcome]
	if _, err := alerts.Raise(context.WithoutCancel(ctx), alerts.Alert{Kind: alerts.PaymentCallbackFailed, Key: "payment_callback:paytr",
		Title: "PayTR callback " + outcome, TitleTR: "PayTR bildirimi " + tr,
		Fields: []alerts.Field{{Label: "Order", LabelTR: "Sipariş", Value: oid}, {Label: "Reason", LabelTR: "Neden", Value: truncate(reason, 300)},
			{Label: "Sender", LabelTR: "Gönderen", Value: ip.String()}}}); err != nil {
		s.o.Logger.WarnContext(ctx, "raise the payment callback alert", "err", err)
	}
}
