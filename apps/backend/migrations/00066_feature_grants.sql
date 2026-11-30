-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Time-limited plan features (rewards: a bonus code, later the referral
-- programme). The entitlements provider switches a feature on while a
-- grant covers the moment, on top of the plan; when the grant ends the
-- plan's own features apply again.
CREATE TABLE tenant_feature_grants (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    feature    text NOT NULL CHECK (length(feature) BETWEEN 1 AND 60),
    starts_at  timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    -- What granted it: promo_code (a redemption), referral, admin.
    source     text NOT NULL CHECK (source IN ('promo_code', 'referral', 'admin')),
    source_id  uuid,
    note       text NOT NULL DEFAULT '' CHECK (length(note) <= 500),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT tenant_feature_grants_window CHECK (expires_at > starts_at)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX tenant_feature_grants_tenant_idx ON tenant_feature_grants (tenant_id, expires_at DESC);

ALTER TABLE tenant_feature_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_feature_grants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tenant_feature_grants USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Granted by the billing service's platform transactions; the
-- application role reads them (the entitlements provider).
REVOKE INSERT, UPDATE, DELETE ON tenant_feature_grants FROM messora_app;
GRANT SELECT, INSERT, UPDATE ON tenant_feature_grants TO messora_platform;

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS tenant_feature_grants;
