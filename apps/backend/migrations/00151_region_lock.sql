-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The company's region is changed as platform work (the tenants table)
-- scoped to the company (app.tenant_id); the owner may change it only
-- until the first billing document, so the platform role reads whether a
-- proforma or an invoice exists. Row-level security keeps it to the
-- company of the transaction.
GRANT SELECT ON proformas, invoices TO messora_platform;

-- +goose Down
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

REVOKE SELECT ON proformas, invoices FROM messora_platform;
