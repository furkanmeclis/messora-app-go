-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Recipients a provider may no longer message (docs/PARTNERS.md
-- "Opt-outs"): from every sub-customer (customer_id NULL, global) or from
-- one. A stop word sent to a number in notification mode records a global
-- opt-out; the Partner API adds and removes them.

CREATE TABLE partner_opt_outs (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    phone_e164  text NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
    customer_id uuid,
    source      text NOT NULL CHECK (source IN ('api', 'keyword')),
    reason      text NOT NULL DEFAULT '' CHECK (length(reason) <= 500),
    actor_type  text NOT NULL CHECK (actor_type IN ('user', 'api_key', 'system')),
    actor_id    uuid,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT partner_opt_outs_customer_fkey FOREIGN KEY (tenant_id, customer_id) REFERENCES partner_customers (tenant_id, id),
    CONSTRAINT partner_opt_outs_key UNIQUE NULLS NOT DISTINCT (tenant_id, phone_e164, customer_id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_opt_outs_tenant_idx ON partner_opt_outs (tenant_id, id DESC);

ALTER TABLE partner_opt_outs ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_opt_outs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON partner_opt_outs USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS partner_opt_outs;
