-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- The provider's credit tariff (docs/PARTNERS.md "Template tariff"): how
-- many credits a send of a template costs its sub-customer. language ''
-- applies to every language of the template; a language's own row wins.
-- A template without a row costs 1 credit.

CREATE TABLE partner_template_costs (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    template_name text NOT NULL CHECK (template_name ~ '^[a-z0-9_]+$' AND length(template_name) <= 512),
    language      text NOT NULL DEFAULT '' CHECK (language = '' OR language ~ '^[A-Za-z]{2,3}(_[A-Za-z0-9]{2,8})?$'),
    credits       bigint NOT NULL CHECK (credits BETWEEN 0 AND 1000000),
    updated_by    uuid,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT partner_template_costs_key UNIQUE (tenant_id, template_name, language)
);

ALTER TABLE partner_template_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_template_costs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON partner_template_costs USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS partner_template_costs;
