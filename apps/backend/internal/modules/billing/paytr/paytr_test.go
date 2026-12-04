package paytr_test

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/billing/paytr"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing/paytr/paytrfake"
)

// The vectors were computed independently (Python hmac/hashlib, the way
// PayTR's PHP reference code does: base64_encode(hash_hmac('sha256',
// $str.$salt, $key, true))) with the field orders of PayTR's
// documentation.
const key, salt = "HJ8kTQ3rWs1v", "aB9cD2eF7gH4"

func TestTokenVectors(t *testing.T) {
	basket := paytr.BasketIFrame([]paytr.Item{{Name: "Messora Büyüme planı · aylık", Kurus: 358800, Quantity: 1}})
	if basket != "W1siTWVzc29yYSBCw7x5w7xtZSBwbGFuxLEgwrcgYXlsxLFrIiwiMzU4OC4wMCIsMV1d" {
		t.Fatalf("basket %s", basket)
	}
	cases := []struct {
		name, got, want string
	}{
		// iFrame step 1: merchant_id + user_ip + merchant_oid + email + payment_amount (kuruş) + user_basket
		// + no_installment + max_installment + currency + test_mode.
		{"get-token", paytr.Token(key, salt, "123456", "85.34.78.112", "MC0001", "ayse@acme.test", "358800", basket, "1", "0", "TL", "1"),
			"srtcRsGML6V2n/eOpnVZmB1zy0EFhhPnl0Spa2CsSzc="},
		// Step 2: merchant_oid + salt + status + total_amount.
		{"callback", paytr.CallbackHash(key, salt, "MC0001", "success", "358800"), "iawbGLlHbzZVxvWfWcH7Klp3nW5GyJI8tQueRU2COsU="},
		// Refund: merchant_id + merchant_oid + return_amount (TL decimal).
		{"refund", paytr.Token(key, salt, "123456", "MC0001", paytr.Decimal(10050)), "Ejfa2MwZXmDAIffPDpOuic2FGcxfoCZKSMT/OQJiwuM="},
		// Card list: utoken; card delete: ctoken + utoken.
		{"card-list", paytr.Token(key, salt, "UT1"), "dq8qg4wSIbQXRhcWZre66KPI82JRSWNVYl+xOT4nZVo="},
		{"card-delete", paytr.Token(key, salt, "CT1", "UT1"), "qY55eaRUvswO0o9HK0f6AFPZXVb6xUyOkNSinpI1XU4="},
		// Direkt API: … + payment_amount (TL) + payment_type + installment_count + currency + test_mode + non_3d.
		{"direct", paytr.Token(key, salt, "123456", "85.34.78.112", "MR0001", "ayse@acme.test", paytr.Decimal(358800), "card", "0", "TL", "1", "1"),
			"meSgRdQaINx+YfLYpcQ0Ly3TtW4jPGrA+JgM84LB/Ps="},
	}
	for _, c := range cases {
		if c.got != c.want {
			t.Errorf("%s: %s, want %s", c.name, c.got, c.want)
		}
	}
}

func TestAmounts(t *testing.T) {
	for k, s := range map[int64]string{0: "0.00", 5: "0.05", 358800: "3588.00", 129050: "1290.50", -120: "-1.20"} {
		if got := paytr.Decimal(k); got != s {
			t.Errorf("Decimal(%d) = %s, want %s", k, got, s)
		}
	}
	for s, want := range map[string]int64{"3588.00": 358800, "3588": 358800, "3588.5": 358850, "0.05": 5, "10,8": 1080, "1,00": 100} {
		if got, ok := paytr.ParseDecimal(s); !ok || got != want {
			t.Errorf("ParseDecimal(%s) = %d %v", s, got, ok)
		}
	}
	for _, bad := range []string{"", "1.234", "-1", "a", "1,234", "1.234,56"} {
		if _, ok := paytr.ParseDecimal(bad); ok {
			t.Errorf("ParseDecimal(%q) accepted", bad)
		}
	}
	if k, ok := paytr.ParseKurus("358800"); !ok || k != 358800 {
		t.Fatal("ParseKurus")
	}
	if _, ok := paytr.ParseKurus("35.88"); ok {
		t.Fatal("ParseKurus accepted a decimal")
	}
	if d := paytr.BasketDirect([]paytr.Item{{Name: `A "B" & C`, Kurus: 100, Quantity: 2}}); d != `[[&#34;A \&#34;B\&#34; \u0026 C&#34;,&#34;1.00&#34;,2]]` {
		t.Fatalf("direct basket %q", d)
	}
}

func TestVerify(t *testing.T) {
	c := paytr.Config{MerchantID: "123456", Key: key, Salt: salt}
	f := url.Values{"merchant_oid": {"MC0001"}, "status": {"success"}, "total_amount": {"358800"},
		"hash": {"iawbGLlHbzZVxvWfWcH7Klp3nW5GyJI8tQueRU2COsU="}}
	if !c.Verify(f) {
		t.Fatal("a correct hash was refused")
	}
	f.Set("total_amount", "358801")
	if c.Verify(f) {
		t.Fatal("a changed amount passed")
	}
	if (paytr.Config{}).Verify(f) {
		t.Fatal("verified without credentials")
	}
	cb := paytr.ParseCallback(url.Values{"merchant_oid": {"X"}, "status": {"failed"}, "total_amount": {"100"}, "failed_reason_code": {"2"}, "utoken": {"U"}})
	if cb.Succeeded() || cb.TotalKurus != 100 || cb.FailedCode != "2" || cb.UToken != "U" {
		t.Fatalf("callback %+v", cb)
	}
}

// The client against the fake: token, page, callback, stored card,
// charge, refund, status.
func TestClientAgainstFake(t *testing.T) {
	var mu sync.Mutex
	var got []url.Values
	shop := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = r.ParseForm()
		mu.Lock()
		got = append(got, r.PostForm)
		mu.Unlock()
		_, _ = io.WriteString(w, "OK")
	}))
	defer shop.Close()
	fake := paytrfake.New("123456", key, salt, shop.URL)
	srv := httptest.NewServer(fake.Handler())
	defer srv.Close()
	c := paytr.Config{MerchantID: "123456", Key: key, Salt: salt, TestMode: true, BaseURL: srv.URL}
	ctx := context.Background()

	if _, err := (paytr.Config{MerchantID: "1", Key: "wrong", Salt: salt, BaseURL: srv.URL}).IFrameToken(ctx, paytr.Checkout{OrderID: "A1", Kurus: 1, Currency: "USD"}); err == nil {
		t.Fatal("a wrong key got a token")
	}
	tok, err := c.IFrameToken(ctx, paytr.Checkout{OrderID: "MC0001", Email: "a@b.test", UserIP: "1.2.3.4", Kurus: 358800, Currency: "USD",
		Basket: []paytr.Item{{Name: "Plan", Kurus: 358800, Quantity: 1}}, OKURL: "https://x/ok", FailURL: "https://x/fail", Lang: "tr", StoreCard: true})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasSuffix(c.IFrameURL(tok), "/odeme/guvenli/"+tok) {
		t.Fatal(c.IFrameURL(tok))
	}
	noFollow := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := noFollow.PostForm(c.IFrameURL(tok), url.Values{"result": {"success"}, "store": {"1"}})
	if err != nil {
		t.Fatal(err)
	}
	_ = res.Body.Close()
	if res.StatusCode != http.StatusSeeOther || res.Header.Get("Location") != "https://x/ok" {
		t.Fatalf("return: %d %s", res.StatusCode, res.Header.Get("Location"))
	}
	mu.Lock()
	if len(got) != 1 || !c.Verify(got[0]) || got[0].Get("status") != "success" || got[0].Get("utoken") == "" || got[0].Get("currency") != "USD" {
		t.Fatalf("callback %v", got)
	}
	ut := got[0].Get("utoken")
	mu.Unlock()
	cards, err := c.Cards(ctx, ut)
	if err != nil || len(cards) != 1 || cards[0].Last4 != "4358" {
		t.Fatalf("cards %v %v", cards, err)
	}
	r, err := c.ChargeStored(ctx, paytr.Charge{OrderID: "MR0001", Email: "a@b.test", UserIP: "1.2.3.4", Kurus: 358800, Currency: "TRY", UToken: ut, CToken: cards[0].CToken,
		Basket: []paytr.Item{{Name: "Plan", Kurus: 358800, Quantity: 1}}})
	if err != nil || r.Status != "success" {
		t.Fatalf("charge %+v %v", r, err)
	}
	fake.FailCharges(1)
	r, err = c.ChargeStored(ctx, paytr.Charge{OrderID: "MR0002", Email: "a@b.test", UserIP: "1.2.3.4", Kurus: 100, Currency: "USD", UToken: ut, CToken: cards[0].CToken})
	if err != nil || r.Status != "failed" || r.Reason == "" {
		t.Fatalf("declined charge %+v %v", r, err)
	}
	if st, err := c.Status(ctx, "MR0001"); err != nil || paytr.ISO(st.Currency) != "TRY" {
		t.Fatalf("a lira charge: %+v %v", st, err)
	}
	// A request without a currency PayTR would take as lira is not sent.
	if _, err := c.IFrameToken(ctx, paytr.Checkout{OrderID: "NOCUR", Kurus: 100}); err == nil {
		t.Fatal("asked without a currency")
	}
	if _, err := c.ChargeStored(ctx, paytr.Charge{OrderID: "NOCUR", Kurus: 100, Currency: "EUR"}); err == nil {
		t.Fatal("charged in a currency we do not use")
	}
	if err := c.Refund(ctx, "MC0001", 10050, "R1"); err != nil {
		t.Fatal(err)
	}
	if err := c.Refund(ctx, "MC0001", 358800, "R2"); err == nil {
		t.Fatal("refunded more than was paid")
	}
	st, err := c.Status(ctx, "MC0001")
	if err != nil || !st.Paid || st.Kurus != 358800 || paytr.ISO(st.Currency) != "USD" || st.RefundedKurus != 10050 {
		t.Fatalf("status %+v %v", st, err)
	}
	if err := c.DeleteCard(ctx, ut, cards[0].CToken); err != nil {
		t.Fatal(err)
	}
	if cards, _ := c.Cards(ctx, ut); len(cards) != 0 {
		t.Fatal("card not deleted")
	}
}
