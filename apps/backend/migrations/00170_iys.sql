-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- İYS (docs/IYS.md): the company's İYS settings, the status cache per
-- Turkish (+90) number, the opt-out reports to send to İYS, and the
-- companies the platform admin exempted from the İYS requirement.

-- One row per company that set up the İYS extension. Credentials, the sole
-- trader's ID number and the NetGSM webhook token are sealed
-- (crypto.Sealer); nothing here is returned in plain text except the hint.
CREATE TABLE iys_settings (
    tenant_id          uuid PRIMARY KEY DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    provider           text NOT NULL CHECK (provider IN ('iletimerkezi', 'netgsm', 'direct')),
    iys_code           text CHECK (iys_code ~ '^[0-9]{1,12}$'),
    brand_code         text CHECK (brand_code ~ '^[0-9]{1,12}$'),
    sender_kind        text NOT NULL DEFAULT 'company' CHECK (sender_kind IN ('company', 'sole_trader')),
    trade_name         text CHECK (length(trade_name) <= 200),
    mersis             text CHECK (mersis ~ '^[0-9]{16}$'),
    sole_trader_name   text CHECK (length(sole_trader_name) <= 120),
    sole_trader_id_enc bytea,
    recipient_type     text NOT NULL DEFAULT 'BIREYSEL' CHECK (recipient_type IN ('BIREYSEL', 'TACIR')),
    report_mode        text NOT NULL DEFAULT 'approval' CHECK (report_mode IN ('off', 'automatic', 'approval')),
    notify_user_ids    uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality(notify_user_ids) <= 20),
    credentials_enc    bytea,
    credentials_hint   text CHECK (length(credentials_hint) <= 40),
    webhook_token_enc  bytea,
    verified_at        timestamptz,
    updated_by         uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE iys_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE iys_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON iys_settings USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- What the company's İYS integrator last said for a number (MESAJ, and
-- ARAMA when the integrator answers it). NONE: no record in İYS.
CREATE TABLE iys_statuses (
    tenant_id      uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    phone_e164     text NOT NULL CHECK (phone_e164 ~ '^\+90[0-9]{10}$'),
    message_status text NOT NULL CHECK (message_status IN ('ONAY', 'RET', 'NONE')),
    call_status    text CHECK (call_status IN ('ONAY', 'RET', 'NONE')),
    source         text NOT NULL CHECK (source IN ('check', 'webhook', 'pull')),
    checked_at     timestamptz NOT NULL,
    PRIMARY KEY (tenant_id, phone_e164)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX iys_statuses_checked_idx ON iys_statuses (tenant_id, checked_at);
ALTER TABLE iys_statuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE iys_statuses FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON iys_statuses USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- An opt-out (or consent) to report to İYS as MESAJ, within three business
-- days (docs/IYS.md §6).
CREATE TABLE iys_reports (
    id             uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id      uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    contact_id     uuid REFERENCES contacts (id) ON DELETE SET NULL,
    phone_e164     text NOT NULL CHECK (phone_e164 ~ '^\+90[0-9]{10}$'),
    status         text NOT NULL CHECK (status IN ('RET', 'ONAY')),
    channel        text NOT NULL DEFAULT 'MESAJ' CHECK (channel IN ('MESAJ')),
    recipient_type text NOT NULL CHECK (recipient_type IN ('BIREYSEL', 'TACIR')),
    consent_at     timestamptz NOT NULL,
    source         text NOT NULL CHECK (source IN ('keyword', 'manual', 'import', 'api', 'automation', 'meta_user_preferences')),
    due_at         timestamptz NOT NULL,
    state          text NOT NULL CHECK (state IN ('awaiting_approval', 'queued', 'sent', 'failed', 'cancelled')),
    attempts       bigint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_try_at    timestamptz,
    last_error     text CHECK (length(last_error) <= 1000),
    provider_ref   text CHECK (length(provider_ref) <= 200),
    cancel_reason  text CHECK (length(cancel_reason) <= 500),
    due_notified_at timestamptz,
    failure_notified_at timestamptz,
    decided_by     uuid REFERENCES users (id) ON DELETE SET NULL,
    decided_at     timestamptz,
    sent_at        timestamptz,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX iys_reports_due_idx ON iys_reports (tenant_id, state, due_at);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX iys_reports_contact_idx ON iys_reports (contact_id, created_at DESC);
-- A retried observer does not queue the same change twice.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX iys_reports_once_idx ON iys_reports (tenant_id, phone_e164, status, consent_at);
ALTER TABLE iys_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE iys_reports FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON iys_reports USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Companies the platform admin exempted from the İYS requirement. A
-- platform table: written by messora_platform only, read by the app.
CREATE TABLE iys_exemptions (
    tenant_id  uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    reason     text NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
    created_by uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE INSERT, UPDATE, DELETE ON iys_exemptions FROM messora_app;
GRANT SELECT ON iys_exemptions TO messora_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON iys_exemptions TO messora_platform;
-- The platform admin's company page shows whether İYS is set up.
GRANT SELECT ON iys_settings TO messora_platform;

INSERT INTO permissions (key, module, description) VALUES
    ('iys.read', 'iys', 'See İYS settings, reports and checks'),
    ('iys.manage', 'iys', 'Change İYS settings and decide İYS reports');
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'iys.read' FROM roles r WHERE r.key IN ('owner', 'admin', 'manager')
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'iys.manage' FROM roles r WHERE r.key IN ('owner', 'admin')
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions WHERE permission_key IN ('iys.read', 'iys.manage');
DELETE FROM permissions WHERE key IN ('iys.read', 'iys.manage');
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS iys_exemptions;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS iys_reports;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS iys_statuses;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS iys_settings;
