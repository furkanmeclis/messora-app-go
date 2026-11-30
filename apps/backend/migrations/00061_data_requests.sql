-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Company data requests (docs/PHASE-19.md P1): an owner asks for an export,
-- an anonymization or a deletion of the company's data.
--
-- A request and its timeline belong to the company (tenant_isolation).
-- The platform admin panel reads them across companies and approves or
-- rejects them with the platform role (platform_access); its writes scope
-- the transaction to the request's company first. The jobs that build an
-- export or erase a company run on the system pool.
--
-- Requests and their timeline are evidence of what was asked, accepted and
-- done: a company never deletes them and they survive the deletion of the
-- company's other data (with the invoices).

CREATE TABLE data_requests (
    id                  uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id           uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    kind                text NOT NULL CHECK (kind IN ('export', 'anonymize', 'delete')),
    status              text NOT NULL DEFAULT 'pending_approval'
                        CHECK (status IN ('pending_approval', 'queued', 'running', 'cooling_off', 'ready', 'completed',
                                          'rejected', 'cancelled', 'failed', 'expired')),
    note                text NOT NULL DEFAULT '' CHECK (length(note) <= 2000),
    requested_by        uuid REFERENCES users (id) ON DELETE SET NULL,
    -- The requester at the time of the request: the e-mails of a request
    -- still reach them after their account was anonymized.
    requester_email     text NOT NULL CHECK (length(requester_email) BETWEEN 3 AND 254),
    requester_name      text NOT NULL DEFAULT '' CHECK (length(requester_name) <= 200),
    requester_locale    text NOT NULL DEFAULT 'tr' CHECK (requester_locale IN ('tr', 'en')),
    -- The declarations accepted: [{"key", "text_tr", "text_en"}], their
    -- version, when, from where and by whom (requested_by).
    declarations        jsonb NOT NULL CHECK (jsonb_typeof(declarations) = 'array'),
    declaration_version text NOT NULL CHECK (length(declaration_version) BETWEEN 1 AND 40),
    declared_at         timestamptz NOT NULL DEFAULT now(),
    declared_ip         inet,
    declared_user_agent text NOT NULL DEFAULT '' CHECK (length(declared_user_agent) <= 500),
    auto_approved       boolean NOT NULL DEFAULT false,
    -- The platform admin who approved or rejected it.
    decided_by          uuid REFERENCES users (id) ON DELETE SET NULL,
    decided_at          timestamptz,
    decision_reason     text NOT NULL DEFAULT '' CHECK (length(decision_reason) <= 2000),
    -- The legal answer deadline (KVKK m. 13: 30 days) and when its alert
    -- was raised.
    due_at              timestamptz NOT NULL,
    alerted_at          timestamptz,
    -- When the job may run: the end of the cooling-off period of an
    -- anonymization or deletion, the approval of an export.
    run_after           timestamptz,
    started_at          timestamptz,
    completed_at        timestamptz,
    cancelled_at        timestamptz,
    -- squawk-ignore prefer-bigint-over-int
    attempts            integer NOT NULL DEFAULT 0,
    error               text NOT NULL DEFAULT '' CHECK (length(error) <= 1000),
    -- An export: the encrypted ZIP in the private store, its password
    -- sealed with the application's encryption key, the link's end.
    file_key            text CHECK (length(file_key) <= 300),
    file_size           bigint,
    password_enc        bytea,
    expires_at          timestamptz,
    -- squawk-ignore prefer-bigint-over-int
    download_count      integer NOT NULL DEFAULT 0,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT data_requests_tenant_id_key UNIQUE (tenant_id, id)
);
-- One open request of each kind per company.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX data_requests_one_open ON data_requests (tenant_id, kind)
    WHERE status IN ('pending_approval', 'queued', 'running', 'cooling_off');
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX data_requests_tenant_idx ON data_requests (tenant_id, created_at DESC);
-- The scheduler's work: due jobs, expiring exports, deadlines.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX data_requests_status_idx ON data_requests (status, run_after);

-- The status timeline of a request.
CREATE TABLE data_request_events (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    request_id  uuid NOT NULL,
    event       text NOT NULL CHECK (event ~ '^[a-z_]{1,40}$'),
    actor_kind  text NOT NULL CHECK (actor_kind IN ('customer', 'admin', 'system')),
    actor_id    uuid REFERENCES users (id) ON DELETE SET NULL,
    actor_name  text NOT NULL DEFAULT '' CHECK (length(actor_name) <= 200),
    note        text NOT NULL DEFAULT '' CHECK (length(note) <= 2000),
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT data_request_events_request_fkey FOREIGN KEY (tenant_id, request_id) REFERENCES data_requests (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX data_request_events_request_idx ON data_request_events (request_id, created_at);

ALTER TABLE data_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON data_requests USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE data_request_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_request_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON data_request_events USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- ── Privileges ─────────────────────────────────────────────────────────────
-- A company never deletes its requests or their timeline.
REVOKE DELETE ON data_requests, data_request_events FROM messora_app;
-- The platform panel decides on the requests of every company.
GRANT SELECT, INSERT, UPDATE ON data_requests, data_request_events TO messora_platform;
CREATE POLICY platform_access ON data_requests TO messora_platform USING (true) WITH CHECK (true);
CREATE POLICY platform_access ON data_request_events TO messora_platform USING (true) WITH CHECK (true);

-- Only the owner asks for the company's data to be exported, anonymized or
-- deleted.
INSERT INTO permissions (key, module, description) VALUES
    ('privacy.manage', 'privacy', 'Request an export, anonymization or deletion of the company''s data')
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'privacy.manage' FROM roles r WHERE r.key = 'owner'
ON CONFLICT DO NOTHING;

-- +goose Down
-- Down migrations intentionally drop what Up created.
DELETE FROM role_permissions WHERE permission_key = 'privacy.manage';
DELETE FROM permissions WHERE key = 'privacy.manage';
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS data_request_events;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS data_requests;
