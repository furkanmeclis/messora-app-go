-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Which variable of a template carries the sub-customer's display name
-- (docs/PARTNERS.md "Company name"), for every language of the template:
-- "header.<key>" or "body.<key>", where key is the variable's name or
-- number. Without a row a variable named company_name is filled.

CREATE TABLE partner_template_settings (
    tenant_id             uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    template_name         text NOT NULL CHECK (template_name ~ '^[a-z0-9_]+$' AND length(template_name) <= 512),
    company_name_variable text NOT NULL CHECK (company_name_variable ~ '^(header|body)\.[A-Za-z0-9_]{1,64}$'),
    updated_by            uuid,
    updated_at            timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, template_name)
);

ALTER TABLE partner_template_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_template_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON partner_template_settings USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS partner_template_settings;
