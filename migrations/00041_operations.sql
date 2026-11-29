-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Phase 18 P12: uptime monitoring, the public status page, alerts and error
-- tracking (docs/OPERATIONS.md "Durum sayfası, izleme ve uyarılar").
-- Every table here is a platform table: it belongs to no company. The
-- worker (messora_app, tenant.System) records checks and errors; the
-- platform admin panel (messora_platform) publishes incidents, changes the
-- alert rules and triages errors. All tables are new and empty, so plain
-- indexes are safe.

-- ── Monitor ────────────────────────────────────────────────────────────────
-- One row per probe (an internal check such as postgres, http_app or
-- cert:app.messora.tech): its raw result streak and its effective level
-- after hysteresis. detail is internal (shown to platform admins only).
CREATE TABLE status_probes (
    key             text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_:.-]{0,199}$'),
    level           text NOT NULL DEFAULT 'unknown' CHECK (level IN ('unknown', 'ok', 'warn', 'fail', 'skip')),
    raw_level       text NOT NULL DEFAULT 'unknown' CHECK (raw_level IN ('unknown', 'ok', 'warn', 'fail', 'skip')),
    -- Consecutive raw results that disagree with level (hysteresis).
    streak          bigint NOT NULL DEFAULT 0 CHECK (streak >= 0),
    latency_ms      bigint,
    value           double precision,
    detail          text NOT NULL DEFAULT '' CHECK (length(detail) <= 1000),
    last_checked_at timestamptz,
    changed_at      timestamptz NOT NULL DEFAULT now()
);

-- Raw probe results, one per probe and run (every minute); kept 14 days.
CREATE TABLE status_samples (
    probe      text NOT NULL,
    at         timestamptz NOT NULL DEFAULT now(),
    level      text NOT NULL CHECK (level IN ('ok', 'warn', 'fail', 'skip')),
    latency_ms bigint,
    value      double precision,
    PRIMARY KEY (probe, at)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX status_samples_at_idx ON status_samples (at);

-- The public components (app, api, webhooks, realtime, email, website) and
-- the state derived from their probes.
CREATE TABLE status_components (
    key        text PRIMARY KEY CHECK (key IN ('app', 'api', 'webhooks', 'realtime', 'email', 'website')),
    state      text NOT NULL DEFAULT 'operational'
               CHECK (state IN ('operational', 'degraded', 'partial_outage', 'major_outage')),
    changed_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO status_components (key) VALUES ('app'), ('api'), ('webhooks'), ('realtime'), ('email'), ('website');

-- One row per public component and UTC day: how many runs saw it in each
-- state (the 90-day uptime bars). Kept 400 days.
CREATE TABLE status_daily (
    component   text NOT NULL,
    day         date NOT NULL,
    samples     bigint NOT NULL DEFAULT 0 CHECK (samples >= 0),
    degraded    bigint NOT NULL DEFAULT 0 CHECK (degraded >= 0),
    down        bigint NOT NULL DEFAULT 0 CHECK (down >= 0),
    maintenance bigint NOT NULL DEFAULT 0 CHECK (maintenance >= 0),
    -- The worst state of the day (operational < degraded < partial_outage
    -- < major_outage; maintenance only when nothing worse happened).
    worst       text NOT NULL DEFAULT 'operational'
                CHECK (worst IN ('operational', 'degraded', 'partial_outage', 'major_outage', 'maintenance')),
    PRIMARY KEY (component, day)
);

-- ── Incidents and maintenance ──────────────────────────────────────────────
-- Shown on the status page once published. The monitor opens a draft
-- incident (auto) when a component stops being operational and resolves it
-- when every component of it recovers; admins edit and publish.
CREATE TABLE status_incidents (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    kind        text NOT NULL CHECK (kind IN ('incident', 'maintenance')),
    status      text NOT NULL CHECK (status IN ('investigating', 'identified', 'monitoring', 'resolved',
                                                'scheduled', 'in_progress', 'completed')),
    impact      text NOT NULL CHECK (impact IN ('degraded', 'partial_outage', 'major_outage', 'maintenance')),
    title_tr    text NOT NULL CHECK (length(title_tr) BETWEEN 1 AND 200),
    title_en    text NOT NULL CHECK (length(title_en) BETWEEN 1 AND 200),
    components  text[] NOT NULL DEFAULT '{}',
    published   boolean NOT NULL DEFAULT false,
    auto        boolean NOT NULL DEFAULT false,
    starts_at   timestamptz NOT NULL DEFAULT now(),
    -- The planned end of a maintenance window.
    ends_at     timestamptz,
    resolved_at timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT status_incidents_kind_status CHECK (
        (kind = 'incident' AND status IN ('investigating', 'identified', 'monitoring', 'resolved')) OR
        (kind = 'maintenance' AND status IN ('scheduled', 'in_progress', 'completed'))),
    CONSTRAINT status_incidents_window CHECK (ends_at IS NULL OR ends_at > starts_at)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX status_incidents_open_idx ON status_incidents (starts_at DESC) WHERE resolved_at IS NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX status_incidents_starts_idx ON status_incidents (starts_at DESC);

CREATE TABLE status_incident_updates (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    incident_id uuid NOT NULL REFERENCES status_incidents (id) ON DELETE CASCADE,
    status      text NOT NULL,
    body_tr     text NOT NULL CHECK (length(body_tr) BETWEEN 1 AND 2000),
    body_en     text NOT NULL CHECK (length(body_en) BETWEEN 1 AND 2000),
    created_at  timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX status_incident_updates_incident_idx ON status_incident_updates (incident_id, created_at);

-- ── Alerts ────────────────────────────────────────────────────────────────
-- Every alert raised (monitor transitions, certificates, backups, payment
-- callbacks, new errors…) and what became of it: sent, held back by the
-- quiet hours or the cooldown of its dedup key, switched off. The rules
-- and recipients are platform_settings.alerts. Kept 90 days.
CREATE TABLE alert_events (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    kind       text NOT NULL CHECK (kind ~ '^[a-z][a-z0-9_]{0,63}$'),
    dedup_key  text NOT NULL CHECK (length(dedup_key) BETWEEN 1 AND 300),
    severity   text NOT NULL CHECK (severity IN ('critical', 'warning', 'info')),
    title      text NOT NULL CHECK (length(title) BETWEEN 1 AND 300),
    detail     jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail) = 'object'),
    recovered  boolean NOT NULL DEFAULT false,
    outcome    text NOT NULL CHECK (outcome IN ('sent', 'quiet_hours', 'cooldown', 'disabled', 'no_recipients',
                                                'no_sender', 'failed')),
    recipients bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX alert_events_key_idx ON alert_events (dedup_key, created_at DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX alert_events_created_idx ON alert_events (created_at DESC);

-- ── Error tracking ─────────────────────────────────────────────────────────
-- Server panics and 5xx errors and the panel's unhandled browser errors,
-- grouped by fingerprint (source, normalised message, top frames). Message
-- and stack are scrubbed of secrets and personal data before they are
-- stored. Groups not seen for 30 days are removed.
CREATE TABLE error_events (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    fingerprint     text NOT NULL UNIQUE CHECK (fingerprint ~ '^[0-9a-f]{32}$'),
    source          text NOT NULL CHECK (source IN ('server', 'worker', 'web')),
    kind            text NOT NULL CHECK (kind IN ('panic', 'error', 'unhandled', 'rejection')),
    message         text NOT NULL CHECK (length(message) BETWEEN 1 AND 1000),
    route           text NOT NULL DEFAULT '' CHECK (length(route) <= 300),
    sample_stack    text NOT NULL DEFAULT '' CHECK (length(sample_stack) <= 16000),
    sample_request  text NOT NULL DEFAULT '' CHECK (length(sample_request) <= 200),
    release         text NOT NULL DEFAULT '' CHECK (length(release) <= 100),
    count           bigint NOT NULL DEFAULT 1 CHECK (count >= 1),
    status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'ignored')),
    first_seen      timestamptz NOT NULL DEFAULT now(),
    last_seen       timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX error_events_last_seen_idx ON error_events (last_seen DESC);

-- The platform panel publishes incidents, triages errors and reads the
-- monitor; the services keep their default privileges (migration 00028).
GRANT SELECT, INSERT, UPDATE, DELETE ON status_probes, status_samples, status_components, status_daily,
    status_incidents, status_incident_updates, alert_events, error_events TO messora_platform;

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS error_events;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS alert_events;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS status_incident_updates;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS status_incidents;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS status_daily;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS status_components;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS status_samples;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS status_probes;
