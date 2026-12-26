-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- A number of Messora's own business portfolio is connected for a company by
-- a platform admin, with the system user token of the platform settings.
-- Such an account has no token of its own: it uses the one stored there now,
-- so replacing that token needs no change here.
ALTER TABLE whatsapp_accounts ADD COLUMN platform_managed boolean NOT NULL DEFAULT false;
ALTER TABLE meta_onboardings ADD COLUMN platform_managed boolean NOT NULL DEFAULT false;
-- The platform admin confirmed that the number leaves the WhatsApp Business
-- app or its present provider.
ALTER TABLE meta_onboardings ADD COLUMN takeover_confirmed_at timestamptz;

-- The platform admin sees which accounts and numbers are connected, and to
-- which company. Only these columns: no token, no name, no health data.
GRANT SELECT (id, tenant_id, waba_id, status, platform_managed) ON whatsapp_accounts TO messora_platform;
CREATE POLICY platform_read ON whatsapp_accounts FOR SELECT TO messora_platform USING (true);
GRANT SELECT (id, tenant_id, account_id, phone_number_id) ON phone_numbers TO messora_platform;
CREATE POLICY platform_read ON phone_numbers FOR SELECT TO messora_platform USING (true);

-- +goose Down
DROP POLICY IF EXISTS platform_read ON phone_numbers;
REVOKE SELECT (id, tenant_id, account_id, phone_number_id) ON phone_numbers FROM messora_platform;
DROP POLICY IF EXISTS platform_read ON whatsapp_accounts;
REVOKE SELECT (id, tenant_id, waba_id, status, platform_managed) ON whatsapp_accounts FROM messora_platform;
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-column
ALTER TABLE meta_onboardings DROP COLUMN IF EXISTS takeover_confirmed_at;
-- squawk-ignore ban-drop-column
ALTER TABLE meta_onboardings DROP COLUMN IF EXISTS platform_managed;
-- squawk-ignore ban-drop-column
ALTER TABLE whatsapp_accounts DROP COLUMN IF EXISTS platform_managed;
