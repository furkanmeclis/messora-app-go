-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The Meta business portfolio that owns the account's WhatsApp Business
-- Account (owner_business_info). Business-scoped user ids (BSUIDs) are only
-- unique within a portfolio, so contact identities record it. Filled by the
-- account sync; NULL until Meta has told us.
ALTER TABLE whatsapp_accounts ADD COLUMN business_portfolio_id text
    CHECK (business_portfolio_id IS NULL OR business_portfolio_id ~ '^[0-9]{1,64}$');

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-column
ALTER TABLE whatsapp_accounts DROP COLUMN IF EXISTS business_portfolio_id;
