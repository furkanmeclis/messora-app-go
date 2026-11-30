-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The help center (messora.tech/help) exists now. Until it did, the
-- platform's help-center address was left empty (the sign-in screens then
-- linked the support page); installations that saved Messora's own branding get
-- the new default. Another brand, or an address set by the admin, stays.
UPDATE platform_settings
SET value = jsonb_set(value, '{help_url}', '"https://messora.tech/help"'), updated_at = now()
WHERE key = 'branding'
  AND coalesce(value ->> 'help_url', '') = ''
  AND value ->> 'website_url' = 'https://messora.tech';

-- +goose Down
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

UPDATE platform_settings
SET value = jsonb_set(value, '{help_url}', '""'), updated_at = now()
WHERE key = 'branding' AND value ->> 'help_url' = 'https://messora.tech/help';
