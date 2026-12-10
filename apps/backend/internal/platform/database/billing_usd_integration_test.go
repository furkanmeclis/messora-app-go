//go:build integration

package database_test

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"

	"github.com/furkanmeclis/messora-app-go/internal/testutil"
	"github.com/furkanmeclis/messora-app-go/migrations"
)

// 00104 and 00105 on a database that sold in lira: prices are converted
// once, documents and payments stay lira as issued, the message balance
// moves to dollars with its lira amount on record, and going down gives the
// lira state back.
func TestMigrationMovesPricesToDollars(t *testing.T) {
	ctx := context.Background()
	owner := testutil.Postgres(t)
	sqlDB := stdlib.OpenDBFromPool(owner)
	defer sqlDB.Close()
	p, err := goose.NewProvider(goose.DialectPostgres, sqlDB, migrations.FS)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := p.UpTo(ctx, 103); err != nil {
		t.Fatal(err)
	}
	exec := func(q string, args ...any) {
		t.Helper()
		if _, err := owner.Exec(ctx, q, args...); err != nil {
			t.Fatalf("%s: %v", q, err)
		}
	}
	// text reads one row as JSON.
	row := func(q string) string {
		t.Helper()
		var s *string
		if err := owner.QueryRow(ctx, "SELECT (SELECT to_jsonb(x)::text FROM ("+q+") x)").Scan(&s); err != nil {
			t.Fatalf("%s: %v", q, err)
		}
		if s == nil {
			return ""
		}
		return *s
	}
	want := func(name, got, exp string) {
		t.Helper()
		var a, b any
		if json.Unmarshal([]byte(got), &a) != nil || json.Unmarshal([]byte(exp), &b) != nil {
			t.Fatalf("%s: %q / %q", name, got, exp)
		}
		x, _ := json.Marshal(a)
		y, _ := json.Marshal(b)
		if string(x) != string(y) {
			t.Errorf("%s:\n got %s\nwant %s", name, x, y)
		}
	}
	exec(`SELECT set_config('app.tenant_id', '00000000-0000-0000-0000-000000000001', false)`)
	exec(`
INSERT INTO tenants (id, slug, name) VALUES ('0193a000-0000-7000-8000-0000000000a2', 'second', 'Second');
INSERT INTO platform_settings (key, value) VALUES ('billing_pricing', '{"vat_rate_percent": "18", "fx_usd_try": "41.5", "fx_updated_at": "2026-11-27T13:00:00Z",
  "marketing_markup_percent": "20", "other_markup_usd": "0.0006", "min_message_topup": "1000.00", "low_balance_threshold": "200.00",
  "message_topups": ["1000.00", "2500.00", "5000.00", "10000.00"],
  "ai_credit_packs": [{"key": "c1000", "credits": 1000, "price": "590.00"}, {"key": "c5000", "credits": 5000, "price": "2490.00"}, {"key": "c20000", "credits": 20000, "price": "7990.00"}]}');
INSERT INTO platform_settings (key, value) VALUES ('referral_programme', '{"enabled": true, "tiers": [{"referrals": 1, "reward": {"kind": "ai_credits", "credits": 5}},
  {"referrals": 3, "reward": {"kind": "message_balance", "balance": "415.00"}}]}')
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
INSERT INTO plans (key, name_tr, name_en, limits, features, currency, price_monthly, price_yearly, contact_tiers, public) VALUES
  ('was-usd', 'u', 'u', '{}', '{}', 'USD', 49, 490, '[{"key": "a", "max_contacts": 10, "monthly_price": "0.00"}, {"key": "b", "max_contacts": 0, "monthly_price": "12.50", "yearly_price": "100.00"}]', false),
  ('was-eur', 'e', 'e', '{}', '{}', 'EUR', 49, NULL, '[]', false),
  ('tiered', 't', 't', '{}', '{}', 'TRY', 1500, 14000, '[{"key": "a", "max_contacts": 10, "monthly_price": "0.00"}, {"key": "b", "max_contacts": 0, "monthly_price": "490.00", "yearly_price": "4500.00"}]', false),
  ('free', 'f', 'f', '{}', '{}', 'TRY', 0, 0, '[]', false);
INSERT INTO subscriptions (tenant_id, code, custom_price_kurus, account_credit_kurus, period_start, period_end)
  VALUES ('00000000-0000-0000-0000-000000000001', 'A7K2', 1250000, 29200, now(), now() + interval '1 month');
INSERT INTO proformas (id, number, reference, kind, status, plan_key, billing_cycle, lines, net_kurus, vat_rate_bp, vat_kurus, total_kurus, paid_kurus, buyer, seller, due_at) VALUES
  ('0193a000-0000-7000-8000-000000000001', 'PF-1', 'MSRA7K200001', 'subscription', 'paid', 'growth', 'monthly', '[]', 299000, 1800, 53820, 352820, 352820, '{}', '{}', now()),
  ('0193a000-0000-7000-8000-000000000002', 'PF-2', 'MSRA7K200002', 'subscription', 'open', 'growth', 'monthly', '[]', 299000, 2000, 59800, 358800, 0, '{}', '{}', now());
INSERT INTO card_payments (proforma_id, merchant_oid, kind, status, amount_kurus, collected_kurus) VALUES ('0193a000-0000-7000-8000-000000000001', 'C1', 'checkout', 'paid', 352820, 352820);
INSERT INTO billing_payments (proforma_id, source, amount_kurus, received_on) VALUES ('0193a000-0000-7000-8000-000000000001', 'transfer', 352820, now());
INSERT INTO invoices (proforma_id, net_kurus, vat_kurus, total_kurus, buyer, seller) VALUES ('0193a000-0000-7000-8000-000000000001', 299000, 53820, 352820, '{}', '{}');
INSERT INTO message_wallets (balance_micros) VALUES (100000001);
INSERT INTO message_wallet_entries (kind, amount_micros, balance_after) VALUES ('top_up', 100000001, 100000001);
INSERT INTO referral_rewards (tier, kind, spec, status) VALUES (1, 'message_balance', '{"kind": "message_balance", "balance": "41.50"}', 'pending'),
  (2, 'message_balance', '{"kind": "message_balance", "balance": "41.50"}', 'granted');
INSERT INTO promo_codes (code, kind, amount_kurus, duration, min_amount_kurus) VALUES ('FIX500', 'fixed', 50000, 'once', 299000);
INSERT INTO promo_codes (code, kind, amount_kurus) VALUES ('BAKIYE', 'message_balance', 10000);
INSERT INTO promo_codes (code, kind, percent_bp, duration, min_amount_kurus) VALUES ('YUZDE10', 'percent', 1000, 'once', 500000);
SELECT set_config('app.tenant_id', '0193a000-0000-7000-8000-0000000000a2', false);
INSERT INTO message_wallets (balance_micros) VALUES (-4150000);
RESET app.tenant_id;`)
	lira := `SELECT (SELECT jsonb_agg(to_jsonb(w) - 'updated_at' ORDER BY balance_micros) FROM (SELECT tenant_id, balance_micros FROM message_wallets) w) AS wallets,
		(SELECT jsonb_agg(jsonb_build_array(key, price_monthly, price_yearly, currency, contact_tiers) ORDER BY key) FROM plans) AS plans,
		(SELECT value FROM platform_settings WHERE key = 'referral_programme') AS referral,
		(SELECT jsonb_agg(spec ORDER BY tier) FROM referral_rewards) AS rewards,
		(SELECT jsonb_agg(jsonb_build_array(number, currency, net_kurus, vat_rate_bp, vat_kurus, total_kurus, paid_kurus, status) ORDER BY number) FROM proformas) AS proformas`
	before := row(lira)

	if _, err := p.UpTo(ctx, 105); err != nil {
		t.Fatal(err)
	}
	want("plans", row(`SELECT jsonb_object_agg(key, jsonb_build_array(price_monthly_cents, price_yearly_cents)) AS p FROM plans`),
		`{"p": {"starter": [2900, 29000], "growth": [6900, 69000], "pro": [14900, 149000], "enterprise": [34900, null], "free": [0, 0],
		  "was-usd": [4900, 49000], "was-eur": [null, null], "tiered": [3900, 32900]}}`)
	want("tiers", row(`SELECT jsonb_object_agg(key, (SELECT jsonb_agg(jsonb_build_array(e->>'monthly_price', e->>'monthly_usd', e->>'yearly_usd')) FROM jsonb_array_elements(contact_tiers) e)) AS t
		FROM plans WHERE key IN ('was-usd', 'tiered')`),
		`{"t": {"tiered": [["0.00", "0.00", null], ["490.00", "12.00", "109.00"]], "was-usd": [["0.00", "0.00", null], ["12.50", "12.50", "100.00"]]}}`)
	want("pricing", row(`SELECT value FROM platform_settings WHERE key = 'billing_pricing_usd'`),
		`{"value": {"prices_include_tax": false, "marketing_markup_percent": "20", "other_markup_usd": "0.0006", "min_message_topup": "25.00", "low_balance_threshold": "5.00",
		  "message_topups": ["25.00", "50.00", "100.00", "250.00"],
		  "ai_credit_packs": [{"key": "c1000", "credits": 1000, "price": "14.00"}, {"key": "c5000", "credits": 5000, "price": "59.00"}, {"key": "c20000", "credits": 20000, "price": "189.00"}]}}`)
	want("changeover", row(`SELECT value - 'at' AS v FROM platform_settings WHERE key = 'billing_changeover'`), `{"v": {"list_usd_try": "42.3833", "wallet_usd_try": "41.5"}}`)
	want("tax", row(`SELECT country, name, rate_bp, valid_from, valid_to, is_default FROM tax_rates`),
		`{"country": "TR", "name": "KDV", "rate_bp": 1800, "valid_from": null, "valid_to": null, "is_default": true}`)
	want("codes", row(`SELECT jsonb_object_agg(code, jsonb_build_array(amount_kurus, amount_cents, min_amount_kurus, min_amount_cents)) AS c FROM promo_codes`),
		`{"c": {"FIX500": [50000, 1180, 299000, 6900], "BAKIYE": [10000, 236, null, null], "YUZDE10": [null, null, 500000, 11797]}}`)
	// 12,500 TL exactly; the lira account credit waits for an admin.
	want("subscription", row(`SELECT custom_price_kurus, custom_price_cents, account_credit_kurus, account_credit_cents FROM subscriptions`),
		`{"custom_price_kurus": 1250000, "custom_price_cents": 29493, "account_credit_kurus": 29200, "account_credit_cents": 0}`)
	// 100.000001 TL / 41.5 = 2.409639 USD; a debt is converted too.
	want("wallets", row(`SELECT jsonb_agg(jsonb_build_array(balance_micros, try_converted_micros, balance_usd_micros) ORDER BY balance_micros DESC) AS w FROM message_wallets`),
		`{"w": [[100000001, 100000001, 2409639], [-4150000, -4150000, -100000]]}`)
	want("wallet entries", row(`SELECT jsonb_agg(jsonb_build_array(kind, currency, amount_micros, balance_after, original_try_micros, fx_rate::text) ORDER BY amount_micros) AS e FROM message_wallet_entries`),
		`{"e": [["conversion", "USD", -100000, -100000, -4150000, "41.500000"], ["conversion", "USD", 2409639, 2409639, 100000001, "41.500000"], ["top_up", "TRY", 100000001, 100000001, null, null]]}`)
	want("rewards", row(`SELECT jsonb_agg(spec ORDER BY tier) AS s FROM referral_rewards`),
		`{"s": [{"kind": "message_balance", "balance": "1.00", "balance_try": "41.50"}, {"kind": "message_balance", "balance": "41.50"}]}`)
	want("referral tiers", row(`SELECT value -> 'tiers' AS t FROM platform_settings WHERE key = 'referral_programme'`),
		`{"t": [{"referrals": 1, "reward": {"kind": "ai_credits", "credits": 5}}, {"referrals": 3, "reward": {"kind": "message_balance", "balance": "10.00", "balance_try": "415.00"}}]}`)
	// What was issued and paid stays what it was.
	want("documents", row(`SELECT (SELECT jsonb_agg(jsonb_build_array(number, currency, total_kurus, tax_name, tax_country, vat_rate_bp, prices_include_tax) ORDER BY number) FROM proformas) AS p,
		(SELECT jsonb_build_array(currency, total_kurus, tax_rate_bp, try_rate) FROM invoices) AS i, (SELECT currency FROM card_payments) AS c, (SELECT currency FROM billing_payments) AS b`),
		`{"p": [["PF-1", "TRY", 352820, "KDV", "TR", 1800, false], ["PF-2", "TRY", 358800, "KDV", "TR", 2000, false]], "i": ["TRY", 352820, 1800, null], "c": "TRY", "b": "TRY"}`)

	// A payment must be in its proforma's currency, whatever writes it.
	exec(`SELECT set_config('app.tenant_id', '00000000-0000-0000-0000-000000000001', false)`)
	for _, q := range []string{
		`INSERT INTO card_payments (proforma_id, merchant_oid, kind, amount_kurus, currency) VALUES ('0193a000-0000-7000-8000-000000000002', 'C2', 'checkout', 8280, 'USD')`,
		`INSERT INTO billing_payments (proforma_id, source, amount_kurus, received_on, currency) VALUES ('0193a000-0000-7000-8000-000000000002', 'transfer', 8280, now(), 'USD')`,
	} {
		if _, err := owner.Exec(ctx, q); err == nil || !strings.Contains(err.Error(), "_currency_fkey") {
			t.Errorf("%s: %v", q, err)
		}
	}
	exec(`INSERT INTO proformas (id, number, reference, kind, currency, lines, net_kurus, vat_rate_bp, vat_kurus, total_kurus, buyer, seller, due_at)
		VALUES ('0193a000-0000-7000-8000-000000000003', 'PF-3', 'MSRA7K200003', 'ai_credits', 'USD', '[]', 6900, 2000, 1380, 8280, '{}', '{}', now())`)
	// The old release does not know the column: its lira order for a dollar
	// proforma is refused instead of charging the number as lira.
	if _, err := owner.Exec(ctx, `INSERT INTO card_payments (proforma_id, merchant_oid, kind, amount_kurus) VALUES ('0193a000-0000-7000-8000-000000000003', 'C3', 'checkout', 8280)`); err == nil {
		t.Error("the old release opened a lira order for a dollar proforma")
	}
	// What the old release still books during the deploy is converted once.
	exec(`UPDATE message_wallets SET balance_micros = balance_micros + 41500000`)
	exec(`SELECT message_wallet_convert(41.5)`)
	exec(`SELECT message_wallet_convert(41.5)`)
	want("late lira", row(`SELECT balance_usd_micros AS usd FROM message_wallets WHERE tenant_id = '00000000-0000-0000-0000-000000000001'`), `{"usd": 3409639}`)
	exec(`UPDATE message_wallets SET balance_micros = balance_micros - 41500000`)

	// Down: the lira state of before.
	exec(`RESET app.tenant_id`)
	if _, err := p.DownTo(ctx, 103); err != nil {
		t.Fatal(err)
	}
	want("after down", row(lira), before)
	if _, err := p.UpTo(ctx, 105); err != nil {
		t.Fatalf("up again: %v", err)
	}
}

// A database that never stored prices gets the defaults: the launch prices
// in dollars and Turkish VAT.
func TestMigrationDollarsOnAFreshInstall(t *testing.T) {
	ctx := context.Background()
	owner := testutil.TenantDB(t).Owner
	var n int
	var rate string
	if err := owner.QueryRow(ctx, `SELECT count(*) FROM platform_settings WHERE key = 'billing_pricing_usd'`).Scan(&n); err != nil || n != 0 {
		t.Fatalf("a pricing setting was made up: %d %v", n, err)
	}
	if err := owner.QueryRow(ctx, `SELECT value ->> 'wallet_usd_try' FROM platform_settings WHERE key = 'billing_changeover'`).Scan(&rate); err != nil || rate != "42.00" {
		t.Fatalf("wallet rate %q %v", rate, err)
	}
	if err := owner.QueryRow(ctx, `SELECT count(*) FROM tax_rates WHERE country = 'TR' AND rate_bp = 2000 AND is_default AND exemption_code IS NULL`).Scan(&n); err != nil || n != 1 {
		t.Fatalf("tax rates %d %v", n, err)
	}
	// Every other country: no VAT, a service export (exemption code 302).
	if err := owner.QueryRow(ctx, `SELECT count(*) FROM tax_rates WHERE country IS NULL AND rate_bp = 0 AND NOT is_default AND exemption_code = '302'
		AND exemption_note LIKE '%11/1-a%'`).Scan(&n); err != nil || n != 1 {
		t.Fatalf("the rate of other countries %d %v", n, err)
	}
}

// 00106: the first TL price rate is TCMB's latest stored forex buying rate
// without a margin, buyers abroad get the exempt rate unless a rate of
// every other country exists, and going down removes it all.
func TestMigrationTwoCurrencies(t *testing.T) {
	ctx := context.Background()
	owner := testutil.Postgres(t)
	sqlDB := stdlib.OpenDBFromPool(owner)
	defer sqlDB.Close()
	p, err := goose.NewProvider(goose.DialectPostgres, sqlDB, migrations.FS)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := p.UpTo(ctx, 105); err != nil {
		t.Fatal(err)
	}
	exec := func(q string) {
		t.Helper()
		if _, err := owner.Exec(ctx, q); err != nil {
			t.Fatalf("%s: %v", q, err)
		}
	}
	count := func(q string) int {
		t.Helper()
		var n int
		if err := owner.QueryRow(ctx, q).Scan(&n); err != nil {
			t.Fatalf("%s: %v", q, err)
		}
		return n
	}
	exec(`DELETE FROM fx_rates`)
	exec(`INSERT INTO fx_rates (day, currency, source, forex_buying, forex_selling, rate) VALUES
		('2026-12-07', 'USD', 'tcmb', 42.1000, 42.2000, 42.1000), ('2026-12-08', 'USD', 'tcmb', 42.3833, 42.4597, 42.3833),
		('2026-12-08', 'EUR', 'tcmb', 49.0000, 49.1000, 49.0000), ('2026-12-09', 'USD', 'manual', NULL, NULL, 45.0000)`)
	if _, err := p.UpTo(ctx, 106); err != nil {
		t.Fatal(err)
	}
	var rate, source, day string
	var margin int64
	if err := owner.QueryRow(ctx, `SELECT rate::text, source, tcmb_day::text, margin_bp FROM try_price_rates`).Scan(&rate, &source, &day, &margin); err != nil ||
		rate != "42.383300" || source != "tcmb" || day != "2026-12-08" || margin != 0 {
		t.Fatalf("first rate %s %s %s %d %v", rate, source, day, margin, err)
	}
	if n := count(`SELECT count(*) FROM try_price_rates WHERE next_update_on > current_date`); n != 1 {
		t.Fatalf("next update planned: %d", n)
	}
	if n := count(`SELECT count(*) FROM tax_rates WHERE country IS NULL AND rate_bp = 0 AND exemption_code = '302'`); n != 1 {
		t.Fatalf("the rate of other countries: %d", n)
	}
	// An exemption is a 0 % rate with a three-digit code.
	for _, q := range []string{
		`INSERT INTO tax_rates (country, name, rate_bp, exemption_code) VALUES ('DE', 'VAT', 1900, '302')`,
		`INSERT INTO tax_rates (country, name, rate_bp, exemption_code) VALUES ('DE', 'VAT', 0, '3020')`,
	} {
		if _, err := owner.Exec(ctx, q); err == nil {
			t.Errorf("accepted: %s", q)
		}
	}
	if n := count(`SELECT count(*) FROM proformas WHERE tax_exemption_code IS NOT NULL`) + count(`SELECT count(*) FROM invoices WHERE tax_exemption_note <> ''`); n != 0 {
		t.Fatalf("documents of before got an exemption: %d", n)
	}

	if _, err := p.DownTo(ctx, 105); err != nil {
		t.Fatal(err)
	}
	if n := count(`SELECT count(*) FROM information_schema.tables WHERE table_name = 'try_price_rates'`) +
		count(`SELECT count(*) FROM information_schema.columns WHERE column_name IN ('exemption_code', 'tax_exemption_code', 'tax_exemption_note')`) +
		count(`SELECT count(*) FROM tax_rates WHERE country IS NULL`); n != 0 {
		t.Fatalf("down left %d things", n)
	}
	// A rate of every other country that exists is kept as it is.
	exec(`INSERT INTO tax_rates (country, name, rate_bp) VALUES (NULL, 'Export', 0)`)
	if _, err := p.UpTo(ctx, 106); err != nil {
		t.Fatalf("up again: %v", err)
	}
	if n := count(`SELECT count(*) FROM tax_rates WHERE country IS NULL`); n != 1 || count(`SELECT count(*) FROM tax_rates WHERE country IS NULL AND name = 'Export'`) != 1 {
		t.Fatalf("an existing rate of other countries was replaced: %d", n)
	}
}
