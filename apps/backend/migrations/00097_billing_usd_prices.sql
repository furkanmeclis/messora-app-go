-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';

-- The one-time conversion of the stored lira prices to dollars
-- (docs/BILLING.md "The changeover"). The lira values stay where they are;
-- the dollar values go to the columns and keys 00096 added. Every price can
-- be changed in the platform admin afterwards.
--
-- Two rates are used, and both are recorded in platform_settings
-- "billing_changeover":
--
--   list_usd_try    42.3833, TCMB's forex selling rate of its bulletin of
--                   27 November 2026 (2026/228). Plan and tier prices,
--                   credit packs, top-ups, company prices and codes.
--   wallet_usd_try  the rate message charges used until now
--                   (billing_pricing.fx_usd_try, 42.00 when never set). A
--                   converted balance therefore buys exactly the messages it
--                   bought before.
--
-- List prices are rounded to prices people are used to seeing: from $20 the
-- nearest price ending in 9, below that whole dollars; a yearly price that
-- was ten monthly prices stays ten monthly prices. A company's own price
-- and codes are agreements, so they are converted to the exact cent.

-- +goose StatementBegin
CREATE FUNCTION billing_usd_list_cents(tl numeric, rate numeric) RETURNS bigint
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN tl IS NULL THEN NULL
        WHEN tl <= 0 THEN 0
        WHEN tl / rate < 20 THEN greatest(round(tl / rate), 1)::bigint * 100
        ELSE (round((tl / rate - 9) / 10) * 10 + 9)::bigint * 100
    END
$$;
-- +goose StatementEnd

-- +goose StatementBegin
DO $$
DECLARE
    list_rate   constant numeric := 42.3833;
    wallet_rate numeric := 42.00;
    vat_bp      bigint := 2000;
    old         jsonb;
    t           record;
BEGIN
    SELECT value INTO old FROM platform_settings WHERE key = 'billing_pricing';
    IF old ->> 'fx_usd_try' ~ '^[0-9]{1,6}(\.[0-9]{1,6})?$' AND (old ->> 'fx_usd_try')::numeric > 0 THEN
        wallet_rate := (old ->> 'fx_usd_try')::numeric;
    END IF;
    IF old ->> 'vat_rate_percent' ~ '^[0-9]{1,2}(\.[0-9]{1,2})?$' THEN
        vat_bp := round((old ->> 'vat_rate_percent')::numeric * 100)::bigint;
    END IF;
    INSERT INTO platform_settings (key, value)
    VALUES ('billing_changeover', jsonb_build_object('list_usd_try', list_rate::text, 'wallet_usd_try', wallet_rate::text, 'at', now()))
    ON CONFLICT (key) DO NOTHING;

    -- The one rate there was: Turkish VAT, for everyone.
    INSERT INTO tax_rates (country, name, rate_bp, is_default) VALUES ('TR', 'KDV', vat_bp, true);

    -- Plans. A plan whose currency an admin had set to USD showed its
    -- number as dollars: it is taken as dollars. Any other currency is not
    -- converted and its plan has no price until an admin sets one.
    UPDATE plans SET
        price_monthly_cents = CASE currency WHEN 'TRY' THEN billing_usd_list_cents(price_monthly, list_rate)
                                            WHEN 'USD' THEN (price_monthly * 100)::bigint END,
        price_yearly_cents = CASE currency
            WHEN 'TRY' THEN CASE WHEN price_yearly = price_monthly * 10 THEN billing_usd_list_cents(price_monthly, list_rate) * 10
                                 ELSE billing_usd_list_cents(price_yearly, list_rate) END
            WHEN 'USD' THEN (price_yearly * 100)::bigint END;

    -- Contact tiers: the dollar prices next to the lira ones.
    UPDATE plans p SET contact_tiers = (
        SELECT jsonb_agg(x.tier || jsonb_build_object(
                   'monthly_usd', CASE WHEN p.currency = 'USD' THEN round(x.m, 2)::text
                                       ELSE round(billing_usd_list_cents(x.m, list_rate) / 100.0, 2)::text END,
                   'yearly_usd', CASE WHEN x.y IS NULL OR x.y = x.m * 10 THEN NULL
                                      WHEN p.currency = 'USD' THEN round(x.y, 2)::text
                                      ELSE round(billing_usd_list_cents(x.y, list_rate) / 100.0, 2)::text END)
               ORDER BY x.i)
        FROM (SELECT e.tier, e.i, (e.tier ->> 'monthly_price')::numeric AS m, (e.tier ->> 'yearly_price')::numeric AS y
              FROM jsonb_array_elements(p.contact_tiers) WITH ORDINALITY AS e(tier, i)) x)
    WHERE jsonb_array_length(p.contact_tiers) > 0 AND p.currency IN ('TRY', 'USD');

    -- The pricing setting, when one was saved (otherwise the code's dollar
    -- defaults apply). Top-up amounts go to the nearest 5 dollars; the
    -- launch set becomes the launch set in dollars.
    IF old IS NOT NULL THEN
        INSERT INTO platform_settings (key, value)
        SELECT 'billing_pricing_usd',
               (old - 'vat_rate_percent' - 'fx_usd_try' - 'fx_updated_at') || jsonb_build_object(
                   'prices_include_tax', false,
                   'ai_credit_packs', (SELECT coalesce(jsonb_agg(e.p || jsonb_build_object('price',
                           round(billing_usd_list_cents((e.p ->> 'price')::numeric, list_rate) / 100.0, 2)::text) ORDER BY e.i), '[]')
                       FROM jsonb_array_elements(coalesce(nullif(old -> 'ai_credit_packs', 'null'), '[]')) WITH ORDINALITY AS e(p, i)),
                   'message_topups', CASE
                       WHEN old -> 'message_topups' = '["1000.00", "2500.00", "5000.00", "10000.00"]'::jsonb
                           THEN '["25.00", "50.00", "100.00", "250.00"]'::jsonb
                       ELSE (SELECT coalesce(jsonb_agg(v.usd ORDER BY v.n), '[]') FROM (
                           SELECT DISTINCT greatest(round(a::numeric / list_rate / 5) * 5, 5) AS n,
                                  round(greatest(round(a::numeric / list_rate / 5) * 5, 5), 2)::text AS usd
                           FROM jsonb_array_elements_text(coalesce(nullif(old -> 'message_topups', 'null'), '[]')) AS a) v) END,
                   'min_message_topup', round(greatest(round(coalesce(old ->> 'min_message_topup', '1000')::numeric / list_rate / 5) * 5, 5), 2)::text,
                   'low_balance_threshold', round(round(coalesce(old ->> 'low_balance_threshold', '200')::numeric / list_rate), 2)::text)
        ON CONFLICT (key) DO NOTHING;
    END IF;

    -- Codes: exact amounts. A minimum is lowered to the dollar price of the
    -- cheapest plan price that met it, so rounding a list price down never
    -- ends a code.
    UPDATE promo_codes c SET
        amount_cents = CASE WHEN c.amount_kurus IS NOT NULL THEN greatest(round(c.amount_kurus / list_rate), 1)::bigint END,
        min_amount_cents = CASE WHEN c.min_amount_kurus IS NOT NULL THEN least(greatest(round(c.min_amount_kurus / list_rate), 1)::bigint, (
            SELECT min(v.usd) FROM plans p
            CROSS JOIN LATERAL (VALUES (p.price_monthly, p.price_monthly_cents), (p.price_yearly, p.price_yearly_cents)) AS v(tl, usd)
            WHERE p.currency = 'TRY' AND v.usd > 0 AND v.tl * 100 >= c.min_amount_kurus)) END
    WHERE c.amount_kurus IS NOT NULL OR c.min_amount_kurus IS NOT NULL;

    -- Referral rewards that add message balance: the settings' tiers and the
    -- rewards earned but not granted yet. The lira amount stays as
    -- balance_try. Wallet rate: it is balance, not a price.
    UPDATE platform_settings s SET value = jsonb_set(s.value, '{tiers}', (
        SELECT jsonb_agg(CASE WHEN e.t -> 'reward' ->> 'kind' = 'message_balance' AND e.t -> 'reward' ->> 'balance' IS NOT NULL
            THEN jsonb_set(e.t, '{reward}', (e.t -> 'reward') || jsonb_build_object('balance_try', e.t -> 'reward' ->> 'balance',
                'balance', greatest(round((e.t -> 'reward' ->> 'balance')::numeric / wallet_rate, 2), 0.01)::text))
            ELSE e.t END ORDER BY e.i)
        FROM jsonb_array_elements(s.value -> 'tiers') WITH ORDINALITY AS e(t, i)))
    WHERE s.key = 'referral_programme' AND jsonb_typeof(s.value -> 'tiers') = 'array' AND jsonb_array_length(s.value -> 'tiers') > 0;

    -- Company by company: the tenant tables are under row-level security
    -- for an owner that is not a superuser.
    FOR t IN SELECT id FROM tenants LOOP
        PERFORM set_config('app.tenant_id', t.id::text, true);
        UPDATE subscriptions SET custom_price_cents = round(custom_price_kurus / list_rate)::bigint
        WHERE tenant_id = t.id AND custom_price_kurus IS NOT NULL;
        UPDATE invoices i SET tax_rate_bp = f.vat_rate_bp FROM proformas f
        WHERE i.tenant_id = t.id AND f.tenant_id = i.tenant_id AND f.id = i.proforma_id;
        UPDATE referral_rewards SET spec = spec || jsonb_build_object('balance_try', spec ->> 'balance',
            'balance', greatest(round((spec ->> 'balance')::numeric / wallet_rate, 2), 0.01)::text)
        WHERE tenant_id = t.id AND status = 'pending' AND kind = 'message_balance' AND spec ->> 'balance' IS NOT NULL;
        PERFORM message_wallet_convert(wallet_rate);
    END LOOP;
    PERFORM set_config('app.tenant_id', '', true);
END;
$$;
-- +goose StatementEnd

-- squawk-ignore ban-drop-function
DROP FUNCTION billing_usd_list_cents(numeric, numeric);

-- +goose Down
-- The lira prices were never changed; the dollar values go with the columns
-- of 00096. Referral balances get their lira amount back.
-- +goose StatementBegin
DO $$
DECLARE
    t record;
BEGIN
    UPDATE platform_settings s SET value = jsonb_set(s.value, '{tiers}', (
        SELECT jsonb_agg(CASE WHEN e.t -> 'reward' ? 'balance_try'
            THEN jsonb_set(e.t, '{reward}', ((e.t -> 'reward') - 'balance_try') || jsonb_build_object('balance', e.t -> 'reward' ->> 'balance_try'))
            ELSE e.t END ORDER BY e.i)
        FROM jsonb_array_elements(s.value -> 'tiers') WITH ORDINALITY AS e(t, i)))
    WHERE s.key = 'referral_programme' AND jsonb_typeof(s.value -> 'tiers') = 'array' AND jsonb_array_length(s.value -> 'tiers') > 0;
    FOR t IN SELECT id FROM tenants LOOP
        PERFORM set_config('app.tenant_id', t.id::text, true);
        UPDATE referral_rewards SET spec = (spec - 'balance_try') || jsonb_build_object('balance', spec ->> 'balance_try')
        WHERE tenant_id = t.id AND spec ? 'balance_try';
    END LOOP;
    PERFORM set_config('app.tenant_id', '', true);
END;
$$;
-- +goose StatementEnd
DELETE FROM platform_settings WHERE key IN ('billing_changeover', 'billing_pricing_usd');
DELETE FROM tax_rates;
UPDATE plans SET price_monthly_cents = NULL, price_yearly_cents = NULL;
UPDATE plans p SET contact_tiers = (
    SELECT jsonb_agg(e.tier - 'monthly_usd' - 'yearly_usd' ORDER BY e.i) FROM jsonb_array_elements(p.contact_tiers) WITH ORDINALITY AS e(tier, i))
WHERE jsonb_array_length(p.contact_tiers) > 0;
