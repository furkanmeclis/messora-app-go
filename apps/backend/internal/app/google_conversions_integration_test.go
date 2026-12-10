//go:build integration

package app

import (
	"context"
	"encoding/csv"
	"fmt"
	"net/http"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/google/googlefake"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Conversions of the public website (docs/GOOGLE.md "Conversions").

func (h *harness) signupFrom(email string, attribution map[string]any) uuid.UUID {
	h.t.Helper()
	body := map[string]any{"name": "Deniz", "email": email, "password": ownerPassword, "company_name": email, "locale": "tr", "accept_terms": true}
	if attribution != nil {
		body["attribution"] = attribution
	}
	r := h.do(fromNewIP(call{host: platformHost, method: "POST", path: "/api/v1/auth/signup", body: body}))
	h.expect(r, 201, "")
	return uuid.MustParse(r.data()["tenant"].(map[string]any)["id"].(string))
}

func (h *harness) sql(query string, args ...any) {
	h.t.Helper()
	if _, err := h.owner.Exec(context.Background(), query, args...); err != nil {
		h.t.Fatal(err)
	}
}

var paidNo int

// paid records a proforma paid in full by the source.
func (h *harness) paid(id uuid.UUID, at time.Time, netKurus int64, source string) uuid.UUID {
	h.t.Helper()
	paidNo++
	pf := uuid.New()
	total := netKurus * 120 / 100
	h.sql(`INSERT INTO proformas (id, tenant_id, number, reference, kind, status, lines, net_kurus, vat_rate_bp, vat_kurus, total_kurus, paid_kurus, paid_at, buyer, seller, due_at)
		VALUES ($1, $2, $3, $4, 'subscription', 'paid', '[]', $5, 2000, $6, $7, $7, $8, '{}', '{}', now())`,
		pf, id, fmt.Sprintf("CV-%d", paidNo), fmt.Sprintf("MSR%09d", paidNo), netKurus, total-netKurus, total, at)
	var card *uuid.UUID
	if source == "card" {
		c := uuid.New()
		card = &c
		h.sql(`INSERT INTO card_payments (id, tenant_id, proforma_id, merchant_oid, kind, status, amount_kurus, collected_kurus, paid_at)
			VALUES ($1, $2, $3, $4, 'checkout', 'paid', $5, $5, $6)`, c, id, pf, fmt.Sprintf("CV%d", paidNo), total, at)
	}
	h.sql(`INSERT INTO billing_payments (tenant_id, proforma_id, source, amount_kurus, received_on, card_payment_id) VALUES ($1, $2, $3, $4, $5, $6)`,
		id, pf, source, total, at, card)
	return pf
}

func TestGoogleSignupEvents(t *testing.T) {
	h, admin, f, _ := googleHarness(t)
	ctx := context.Background()
	tick := func(want int) {
		t.Helper()
		n, err := h.svc.google.SignupsTick(ctx)
		if err != nil || n != want {
			t.Fatalf("sent %d, want %d: %v", n, want, err)
		}
	}
	ids := func(id uuid.UUID) (client, session *string, sent *time.Time) {
		t.Helper()
		if err := h.owner.QueryRow(ctx, `SELECT ga_client_id, ga_session_id, ga_sent_at FROM tenant_attribution WHERE tenant_id = $1`, id).Scan(&client, &session, &sent); err != nil {
			t.Fatal(err)
		}
		return
	}

	allowed := h.signupFrom("ga@example.com", map[string]any{"ga_client_id": "1234567890.1764700000", "ga_session_id": "1764700000",
		"last_touch": map[string]any{"source": "google"}})
	both := h.signupFrom("both@example.com", map[string]any{"ga_client_id": "5.6", "marketing_consent": true})
	odd := h.signupFrom("odd@example.com", map[string]any{"ga_client_id": "ada@example.com", "ga_session_id": "1"})
	plain := h.signupFrom("no-consent@example.com", map[string]any{"last_touch": map[string]any{"source": "google"}})
	for _, id := range []uuid.UUID{odd, plain} {
		if c, s, _ := ids(id); c != nil || s != nil {
			t.Fatalf("an id was stored: %v %v", c, s)
		}
	}

	// Without the API secret nothing is sent.
	h.connectGoogle(admin, f)
	h.expect(h.verify("ga@example.com"), 200, "")
	h.expect(h.verify("no-consent@example.com"), 200, "")
	tick(0)
	h.expect(h.admin(admin, "PATCH", "/google/settings", map[string]any{"ga4_api_secret": "no spaces, please"}), 422, "VALIDATION_ERROR")
	r := h.admin(admin, "PATCH", "/google/settings", map[string]any{"ga4_api_secret": googlefake.MeasurementPlaceholder})
	h.expect(r, 200, "")
	if r.data()["ga4_api_secret"].(map[string]any)["source"] != "panel" {
		t.Fatalf("settings: %s", r.raw)
	}
	var kept string
	if err := h.owner.QueryRow(ctx, `SELECT (SELECT value::text FROM platform_settings WHERE key = 'google') ||
		(SELECT string_agg(changes::text, ' ') FROM platform_audit_logs)`).Scan(&kept); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(kept+string(r.raw), googlefake.MeasurementPlaceholder) {
		t.Fatal("the API secret is readable")
	}

	// Google is down: the event waits and the sign-up knows nothing of it.
	f.Fail("/mp/collect", 503, "", "down")
	if n, err := h.svc.google.SignupsTick(ctx); err == nil || n != 0 || strings.Contains(err.Error(), googlefake.MeasurementPlaceholder) {
		t.Fatalf("while Google is down: %d %v", n, err)
	}
	h.expect(h.verify("both@example.com"), 200, "")
	f.Fail("/mp/collect", 0, "", "")

	// Two completed sign-ups with consent, once each.
	tick(2)
	tick(0)
	ev := f.Events()
	if len(ev) != 2 || ev[0].Stream != "G-ABC1234567" {
		t.Fatalf("events: %v", ev)
	}
	// Exactly this and nothing about the company or the person.
	at := ev[0].Body["timestamp_micros"].(float64)
	delete(ev[0].Body, "timestamp_micros")
	if want := map[string]any{"client_id": "1234567890.1764700000",
		"consent": map[string]any{"ad_user_data": "DENIED", "ad_personalization": "DENIED"},
		"events":  []any{map[string]any{"name": "sign_up", "params": map[string]any{"session_id": "1764700000", "engagement_time_msec": 1.0}}}}; !reflect.DeepEqual(ev[0].Body, want) {
		t.Fatalf("event: %v", ev[0].Body)
	}
	if d := time.Since(time.UnixMicro(int64(at))); d < 0 || d > 5*time.Minute {
		t.Fatalf("event time: %v", d)
	}
	if ev[1].Body["consent"].(map[string]any)["ad_user_data"] != "GRANTED" {
		t.Fatalf("event with marketing consent: %v", ev[1].Body)
	}
	for _, id := range []uuid.UUID{allowed, both} {
		if c, s, sent := ids(id); c != nil || s != nil || sent == nil {
			t.Fatalf("after sending: %v %v %v", c, s, sent)
		}
	}

	// An address confirmed too late: the id is deleted, nothing is sent.
	late := h.signupFrom("late@example.com", map[string]any{"ga_client_id": "7.8", "ga_session_id": "9"})
	h.sql(`UPDATE tenant_attribution SET verified_at = now(), signup_at = now() - interval '49 hours' WHERE tenant_id = $1`, late)
	tick(0)
	if c, s, sent := ids(late); c != nil || s != nil || sent != nil || len(f.Events()) != 2 {
		t.Fatalf("a late sign-up: %v %v %v", c, s, sent)
	}
}

func TestGoogleConversions(t *testing.T) {
	h, admin, _, _ := googleHarness(t)
	now := time.Now().UTC()
	click := func(consent bool, id, value, campaign string, age time.Duration) map[string]any {
		return map[string]any{"marketing_consent": consent, "last_touch": map[string]any{"source": "google", "medium": "cpc", "campaign": campaign,
			id: value, "at": now.Add(-age).Format(time.RFC3339)}}
	}
	signup := func(email string, a map[string]any) uuid.UUID {
		t.Helper()
		id := h.signupFrom(email, a)
		h.expect(h.verify(email), 200, "")
		return id
	}
	day := 24 * time.Hour
	ads := signup("ads@example.com", click(true, "gclid", "Cj0KCQiAexample-gclid_1", "spring", 2*day))
	signup("ios@example.com", click(true, "wbraid", "ClkKCAjwexamplewbraid", "spring", day))
	refused := signup("refused@example.com", click(false, "gclid", "Cj0KCQiAexample-gclid_2", "spring", day))
	old := signup("old@example.com", click(true, "gclid", "Cj0KCQiAexample-gclid_3", "autumn", 91*day))
	formula := signup("formula@example.com", click(true, "gclid", "=HYPERLINK(1)", "odd", day))
	// A newsletter after an ad: the last visit and the last Google click differ.
	news := signup("news@example.com", map[string]any{"marketing_consent": true,
		"first_touch": map[string]any{"source": "google", "medium": "cpc", "campaign": "brand", "gbraid": "0AAAAAexamplegbraid", "at": now.Add(-5 * day).Format(time.RFC3339)},
		"last_touch":  map[string]any{"source": "newsletter", "medium": "email", "campaign": "december"}})
	h.signupFrom("unconfirmed@example.com", click(true, "gclid", "Cj0KCQiAexample-gclid_4", "spring", day))

	h.paid(ads, now.Add(-time.Minute), 129_950, "transfer")
	h.paid(ads, now.Add(-time.Second), 500_000, "card") // the second payment
	h.paid(refused, now.Add(-time.Minute), 10_000, "card")
	h.paid(old, now.Add(-time.Minute), 10_000, "card")
	// Not money: credit that was given, a test card, a payment given back.
	h.paid(formula, now.Add(-time.Minute), 10_000, "account_credit")
	h.sql(`UPDATE card_payments SET test_mode = true WHERE proforma_id = $1`, h.paid(formula, now.Add(-time.Minute), 10_000, "card"))
	h.sql(`UPDATE card_payments SET refunded_kurus = collected_kurus WHERE proforma_id = $1`, h.paid(news, now.Add(-time.Minute), 10_000, "card"))

	if owner, _ := h.setupOwner(); h.do(call{method: "GET", path: "/api/v1/platform/google/conversions", token: owner}).status == 200 {
		t.Fatal("a workspace owner reads the conversions")
	}
	r := h.admin(admin, "GET", "/google/conversions", nil)
	h.expect(r, 200, "")
	d := r.data()
	row := func(source, campaign string) map[string]any {
		for _, it := range d["items"].([]any) {
			if x := it.(map[string]any); x["source"] == source && x["campaign"] == campaign {
				return x
			}
		}
		return nil
	}
	if tot := d["totals"].(map[string]any); tot["signups"] != 6.0 || tot["first_payments"] != 3.0 || tot["value"] != "1499.50" || d["analytics_enabled"] != false {
		t.Fatalf("totals: %s", r.raw)
	}
	if x := row("google", "spring"); x == nil || x["signups"] != 3.0 || x["first_payments"] != 2.0 || x["value"] != "1399.50" || row("newsletter", "december") == nil {
		t.Fatalf("last visit: %s", r.raw)
	}
	if e := d["exports"].([]any); e[0].(map[string]any)["rows"] != 3.0 || e[1].(map[string]any)["rows"] != 1.0 {
		t.Fatalf("exports: %s", r.raw)
	}
	r = h.admin(admin, "GET", "/google/conversions?touch=first", nil)
	h.expect(r, 200, "")
	if d = r.data(); row("google", "brand") == nil || row("newsletter", "december") != nil {
		t.Fatalf("first visit: %s", r.raw)
	}
	h.expect(h.admin(admin, "GET", "/google/conversions?touch=middle", nil), 422, "")

	// The Google Ads files.
	export := func(query string) [][]string {
		t.Helper()
		req, _ := http.NewRequest("GET", h.srv.URL+"/api/v1/platform/google/conversions/export?"+query, nil)
		req.Host = adminHost
		req.Header.Set(httpx.BFFHeader, bffSecret)
		req.Header.Set(tenant.HostHeader, adminHost)
		req.Header.Set("Authorization", "Bearer "+admin)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = res.Body.Close() }()
		rows, err := csv.NewReader(res.Body).ReadAll()
		if err != nil || res.StatusCode != 200 || !strings.Contains(res.Header.Get("Content-Disposition"), "messora-google-ads-") {
			t.Fatalf("export: %d %s %v", res.StatusCode, res.Header, err)
		}
		raw := fmt.Sprint(rows)
		for _, secret := range []string{"example.com", ads.String(), "gclid_2", "gclid_3", "gclid_4", "HYPERLINK"} {
			if strings.Contains(raw, secret) {
				t.Fatalf("%q is in the file: %s", secret, raw)
			}
		}
		return rows
	}
	ist := time.FixedZone("", 3*3600)
	pay := export("kind=first_payments")
	if want := [][]string{
		{"Google Click ID", "GBRAID", "WBRAID", "Conversion Name", "Conversion Time", "Conversion Value", "Conversion Currency", "Ad User Data", "Ad Personalization"},
		{"Cj0KCQiAexample-gclid_1", "", "", "Messora First Payment", now.Add(-time.Minute).In(ist).Format("2006-01-02T15:04:05-0700"), "1299.50", "TRY", "Granted", "Granted"},
	}; !reflect.DeepEqual(pay, want) {
		t.Fatalf("first payments:\n%v\nwant\n%v", pay, want)
	}
	ups := export("kind=signups")
	if len(ups) != 4 || ups[2][2] != "ClkKCAjwexamplewbraid" || ups[3][1] != "0AAAAAexamplegbraid" || ups[1][3] != "Messora Sign-up" || ups[1][5] != "" {
		t.Fatalf("sign-ups: %v", ups)
	}
	if rows := export("kind=signups&from=2026-01-01&to=2026-01-31"); len(rows) != 1 {
		t.Fatalf("another period: %v", rows)
	}
	h.expect(h.admin(admin, "GET", "/google/conversions/export?kind=everything", nil), 422, "")
	if n := h.platformCount(`SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.google_conversions_export' AND changes->>'rows' IN ('1', '3', '0')`); n != 3 {
		t.Fatalf("%d downloads audited", n)
	}
}

// The platform admin's switches close each part without a deploy.
func TestGoogleConversionSwitches(t *testing.T) {
	h, admin, f, _ := googleHarness(t)
	ctx := context.Background()
	h.connectGoogle(admin, f)
	h.expect(h.admin(admin, "PATCH", "/google/settings", map[string]any{"ga4_api_secret": googlefake.MeasurementPlaceholder}), 200, "")
	r := h.admin(admin, "GET", "/google/settings", nil)
	if d := r.data(); d["ads_conversions_enabled"] != true || d["signup_events_enabled"] != true {
		t.Fatalf("on by default: %s", r.raw)
	}

	// An Analytics id stored while the event was on.
	waiting := h.signupFrom("waiting@example.com", map[string]any{"ga_client_id": "1.2", "ga_session_id": "3"})
	h.expect(h.verify("waiting@example.com"), 200, "")

	r = h.admin(admin, "PATCH", "/google/settings", map[string]any{"ads_conversions_enabled": false, "signup_events_enabled": false})
	h.expect(r, 200, "")
	if d := r.data(); d["ads_conversions_enabled"] != false || d["signup_events_enabled"] != false || d["ga4_measurement_id"].(map[string]any)["value"] != "G-ABC1234567" {
		t.Fatalf("switched off: %s", r.raw)
	}
	if n := h.platformCount(`SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.google_settings_update'
		AND changes->'ads_conversions_enabled' = '[true, false]' AND changes->'signup_events_enabled' = '[true, false]'`); n != 1 {
		t.Fatalf("%d switch changes audited", n)
	}
	// The same value again changes nothing.
	h.expect(h.admin(admin, "PATCH", "/google/settings", map[string]any{"ads_conversions_enabled": false}), 200, "")
	if n := h.audits("platform.google_settings_update", ""); n != 3 {
		t.Fatalf("%d settings changes audited", n)
	}

	// No click id and no Analytics id of a new sign-up; its consent is known.
	off := h.signupFrom("off@example.com", map[string]any{"marketing_consent": true, "ga_client_id": "4.5", "ga_session_id": "6",
		"last_touch": map[string]any{"source": "google", "medium": "cpc", "campaign": "spring", "gclid": "Cj0KCQiAexample-gclid_9", "fbclid": "IwAR0example"}})
	h.expect(h.verify("off@example.com"), 200, "")
	var (
		consent           bool
		gclid, fbclid, ga *string
		source, campaign  *string
	)
	if err := h.owner.QueryRow(ctx, `SELECT marketing_consent, lt_gclid, lt_fbclid, ga_client_id, lt_source, lt_campaign FROM tenant_attribution WHERE tenant_id = $1`, off).
		Scan(&consent, &gclid, &fbclid, &ga, &source, &campaign); err != nil {
		t.Fatal(err)
	}
	if !consent || gclid != nil || fbclid != nil || ga != nil || deref(source) != "google" || deref(campaign) != "spring" {
		t.Fatalf("stored while off: %v %v %v %v %v %v", consent, gclid, fbclid, ga, source, campaign)
	}

	// No file, and the page knows why.
	h.expect(h.admin(admin, "GET", "/google/conversions/export?kind=signups", nil), 409, "GOOGLE_ADS_CONVERSIONS_OFF")
	if n := h.audits("platform.google_conversions_export", ""); n != 0 {
		t.Fatalf("%d refused downloads audited", n)
	}
	r = h.admin(admin, "GET", "/google/conversions", nil)
	h.expect(r, 200, "")
	if d := r.data(); d["ads_conversions_enabled"] != false || d["signup_events_enabled"] != false || d["analytics_enabled"] != true {
		t.Fatalf("report: %s", r.raw)
	}

	// Nothing is sent; the waiting id is still deleted after 48 hours.
	if n, err := h.svc.google.SignupsTick(ctx); err != nil || n != 0 || len(f.Events()) != 0 {
		t.Fatalf("sent while off: %d %v %v", n, err, f.Events())
	}
	h.sql(`UPDATE tenant_attribution SET signup_at = now() - interval '49 hours' WHERE tenant_id = $1`, waiting)
	if _, err := h.svc.google.SignupsTick(ctx); err != nil {
		t.Fatal(err)
	}
	if err := h.owner.QueryRow(ctx, `SELECT ga_client_id FROM tenant_attribution WHERE tenant_id = $1`, waiting).Scan(&ga); err != nil || ga != nil {
		t.Fatalf("an old id was kept: %v %v", ga, err)
	}

	// On again: a new sign-up is sent and its click id is kept.
	h.expect(h.admin(admin, "PATCH", "/google/settings", map[string]any{"ads_conversions_enabled": true, "signup_events_enabled": true}), 200, "")
	on := h.signupFrom("on@example.com", map[string]any{"marketing_consent": true, "ga_client_id": "7.8",
		"last_touch": map[string]any{"source": "google", "gclid": "Cj0KCQiAexample-gclid_8"}})
	h.expect(h.verify("on@example.com"), 200, "")
	if n, err := h.svc.google.SignupsTick(ctx); err != nil || n != 1 {
		t.Fatalf("sent when on: %d %v", n, err)
	}
	if err := h.owner.QueryRow(ctx, `SELECT lt_gclid FROM tenant_attribution WHERE tenant_id = $1`, on).Scan(&gclid); err != nil || deref(gclid) != "Cj0KCQiAexample-gclid_8" {
		t.Fatalf("click id when on: %v %v", gclid, err)
	}
	r = h.admin(admin, "GET", "/google/conversions", nil)
	h.expect(r, 200, "")
	if d := r.data(); d["ads_conversions_enabled"] != true || d["exports"].([]any)[0].(map[string]any)["rows"] != 1.0 {
		t.Fatalf("report when on: %s", r.raw)
	}
}

func deref(v *string) string {
	if v == nil {
		return ""
	}
	return *v
}
