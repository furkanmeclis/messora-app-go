-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- A provider's sub-customers (docs/PARTNERS.md): records inside the
-- provider's workspace, not workspaces of their own. external_id is the
-- provider's own key for the customer (unique per provider);
-- display_name is the company name its messages carry.

CREATE TABLE partner_customers (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    external_id   text NOT NULL CHECK (length(external_id) BETWEEN 1 AND 128 AND external_id !~ '[[:cntrl:]]'),
    name          text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    display_name  text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 100),
    contact_name  text CHECK (length(contact_name) <= 200),
    contact_email text CHECK (length(contact_email) <= 254),
    contact_phone text CHECK (length(contact_phone) <= 40),
    status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    metadata      jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT partner_customers_tenant_id_key UNIQUE (tenant_id, id),
    CONSTRAINT partner_customers_external_id_key UNIQUE (tenant_id, external_id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_customers_tenant_idx ON partner_customers (tenant_id, id DESC);

ALTER TABLE partner_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_customers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON partner_customers USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- A sub-customer is suspended, never deleted: its credit ledger refers to
-- it.
REVOKE DELETE ON partner_customers FROM messora_app;
-- The platform panel reads providers' customers (reports).
GRANT SELECT ON partner_customers TO messora_platform;
CREATE POLICY platform_read ON partner_customers FOR SELECT TO messora_platform USING (true);

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS partner_customers;
