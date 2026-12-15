-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The Meta business portfolio that owns the account's WhatsApp Business
-- Account (owner_business_info). Business-scoped user ids (BSUIDs) are only
-- unique within a portfolio, so contact identities record it. Filled by the
-- account sync; NULL until Meta has told us.
ALTER TABLE whatsapp_accounts ADD COLUMN business_portfolio_id text
    CHECK (business_portfolio_id IS NULL OR business_portfolio_id ~ '^[0-9]{1,64}$');

-- Serialises the webhooks of one person (key: parent BSUID, BSUID, phone
-- or username) until the transaction ends. Without a tenant it refuses
-- instead of silently taking no lock (a NULL key would lock nothing).
-- +goose StatementBegin
CREATE FUNCTION contact_identity_lock(key text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
    t uuid := app_tenant_id();
BEGIN
    IF t IS NULL THEN
        RAISE EXCEPTION 'contact_identity_lock needs a tenant' USING ERRCODE = '42501';
    END IF;
    IF key IS NULL OR key = '' THEN
        RAISE EXCEPTION 'contact_identity_lock needs a key' USING ERRCODE = '22023';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('messora.contact_identity:' || t::text || ':' || key, 0));
END
$$;
-- +goose StatementEnd

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS contact_identity_lock(text);
-- squawk-ignore ban-drop-column
ALTER TABLE whatsapp_accounts DROP COLUMN IF EXISTS business_portfolio_id;
