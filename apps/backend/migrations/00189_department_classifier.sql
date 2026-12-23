-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Departments mode's external classifier (departments spec D7): the
-- company's own service that names a conversation's department. One per
-- workspace; the signing secret is sealed (internal/platform/crypto), the
-- previous one stays valid for a day after a rotation.
CREATE TABLE department_classifier (
    tenant_id              uuid PRIMARY KEY DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    url                    text NOT NULL DEFAULT '' CHECK (length(url) <= 2048),
    secret_sealed          bytea,
    secret_last4           text NOT NULL DEFAULT '',
    prev_secret_sealed     bytea,
    prev_secret_expires_at timestamptz,
    -- direct: Messora reads the answer from the response; webhook: the
    -- company answers later through POST /conversations/{id}/route.
    mode                   text NOT NULL DEFAULT 'direct' CHECK (mode IN ('direct', 'webhook')),
    timeout_ms             bigint NOT NULL DEFAULT 3000 CHECK (timeout_ms BETWEEN 500 AND 5000),
    wait_seconds           bigint NOT NULL DEFAULT 60 CHECK (wait_seconds BETWEEN 10 AND 300),
    send_phone             boolean NOT NULL DEFAULT true,
    -- The contact's custom fields (attributes keys) sent along.
    contact_fields         text[] NOT NULL DEFAULT '{}',
    -- The circuit breaker: consecutive failures, and until when calls are
    -- skipped after five.
    breaker_failures       bigint NOT NULL DEFAULT 0,
    breaker_open_until     timestamptz,
    updated_at             timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE department_classifier ENABLE ROW LEVEL SECURITY;
ALTER TABLE department_classifier FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON department_classifier USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The log of classifier calls (30 days; a log, so no foreign keys).
CREATE TABLE department_classifier_calls (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    conversation_id uuid,
    mode            text NOT NULL CHECK (mode IN ('direct', 'webhook')),
    test            boolean NOT NULL DEFAULT false,
    latency_ms      bigint NOT NULL DEFAULT 0,
    outcome         text NOT NULL CHECK (outcome IN ('ok', 'timeout', 'http_error', 'invalid_json', 'unknown_department', 'breaker_open', 'late',
                                                     'not_member')),
    http_status     bigint,
    department_id   uuid,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX department_classifier_calls_recent ON department_classifier_calls (tenant_id, created_at DESC);
ALTER TABLE department_classifier_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE department_classifier_calls FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON department_classifier_calls USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS department_classifier_calls;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS department_classifier;
