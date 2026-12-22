-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- SLA (departments-sla, departments spec D14): per-department targets,
-- clocks counted in the department's business hours, and their events.
-- Uninstalling the extension keeps every row; clocks wait (paused) until
-- it is active again.
CREATE TABLE sla_policies (
    id                     uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id              uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    department_id          uuid NOT NULL,
    -- NULL: the conversation policy (and the fallback of every priority).
    ticket_priority        text CHECK (ticket_priority IN ('low', 'normal', 'high', 'urgent')),
    -- squawk-ignore prefer-bigint-over-int
    first_response_minutes integer CHECK (first_response_minutes BETWEEN 1 AND 525600),
    -- squawk-ignore prefer-bigint-over-int
    next_response_minutes  integer CHECK (next_response_minutes BETWEEN 1 AND 525600),
    -- squawk-ignore prefer-bigint-over-int
    resolution_minutes     integer CHECK (resolution_minutes BETWEEN 1 AND 525600),
    -- squawk-ignore prefer-bigint-over-int
    warn_before_minutes    integer NOT NULL DEFAULT 15 CHECK (warn_before_minutes BETWEEN 0 AND 10080),
    created_at             timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT sla_policies_department_id_fkey FOREIGN KEY (tenant_id, department_id)
        REFERENCES departments (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX sla_policies_department_priority_idx ON sla_policies (department_id, coalesce(ticket_priority, ''));
ALTER TABLE sla_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE sla_policies FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON sla_policies USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

CREATE TABLE sla_clocks (
    id                       uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id                uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    subject_kind             text NOT NULL CHECK (subject_kind IN ('conversation', 'ticket')),
    subject_id               uuid NOT NULL,
    kind                     text NOT NULL CHECK (kind IN ('first_response', 'next_response', 'resolution')),
    -- The department whose policy and business hours the clock follows
    -- (no foreign key: an archived or deleted department keeps its clocks).
    department_id            uuid NOT NULL,
    -- squawk-ignore prefer-bigint-over-int
    target_minutes           integer NOT NULL,
    -- squawk-ignore prefer-bigint-over-int
    warn_before_minutes      integer NOT NULL DEFAULT 15,
    started_at               timestamptz NOT NULL,
    business_elapsed_seconds bigint NOT NULL DEFAULT 0,
    running_since            timestamptz,
    due_at                   timestamptz,
    warned_assignee_at       timestamptz,
    warned_lead_at           timestamptz,
    met_at                   timestamptz,
    breached_at              timestamptz,
    state                    text NOT NULL DEFAULT 'running' CHECK (state IN ('running', 'paused', 'met', 'breached', 'stopped')),
    created_at               timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX sla_clocks_subject_idx ON sla_clocks (subject_kind, subject_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX sla_clocks_running_idx ON sla_clocks (tenant_id, due_at) WHERE state = 'running';
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX sla_clocks_breached_idx ON sla_clocks (tenant_id, breached_at) WHERE breached_at IS NOT NULL;
ALTER TABLE sla_clocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE sla_clocks FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON sla_clocks USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

CREATE TABLE sla_events (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    clock_id   uuid NOT NULL REFERENCES sla_clocks (id) ON DELETE CASCADE,
    kind       text NOT NULL CHECK (kind IN ('started', 'paused', 'resumed', 'warned', 'breached', 'met', 'stopped')),
    at         timestamptz NOT NULL,
    data       jsonb NOT NULL DEFAULT '{}'
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX sla_events_clock_idx ON sla_events (clock_id, id);
ALTER TABLE sla_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE sla_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON sla_events USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- When the assignee was told that the customer's 24-hour window closes.
ALTER TABLE conversations ADD COLUMN window_warned_at timestamptz;

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE conversations DROP COLUMN IF EXISTS window_warned_at;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS sla_events;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS sla_clocks;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS sla_policies;
