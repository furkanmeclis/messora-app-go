-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';

-- Phase 18 P6: per-user notifications (docs/NOTIFICATIONS.md). An event
-- (notify.Send, written to the outbox in the producer's transaction) is
-- delivered by the worker to each recipient as an in-app notification,
-- a web push message and/or an e-mail, as the person's preferences say.
-- Every table is tenant-scoped: a person's notifications, preferences and
-- devices of one workspace are invisible in another.

-- ── In-app notifications ───────────────────────────────────────────────────
-- One row per recipient. Repeated events of the same kind about the same
-- object (group_key, e.g. a conversation) within the coalescing window
-- update the unread row instead of adding one (count, updated_at).
CREATE TABLE notifications (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id      uuid NOT NULL,
    kind         text NOT NULL CHECK (kind ~ '^[a-z_]+\.[a-z_]+$'),
    category     text NOT NULL CHECK (category ~ '^[a-z_]+$'),
    group_key    text NOT NULL DEFAULT '' CHECK (length(group_key) <= 200),
    -- Rendered in the recipient's language when created (push and e-mail
    -- use the same words).
    title        text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
    body         text NOT NULL DEFAULT '' CHECK (length(body) <= 1000),
    -- A path inside the panel (/inbox?c=…), never an absolute URL.
    link         text NOT NULL DEFAULT '' CHECK (link = '' OR link ~ '^/[^/]'),
    data         jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(data) = 'object'),
    -- squawk-ignore prefer-bigint-over-int
    count        integer NOT NULL DEFAULT 1 CHECK (count >= 1),
    read_at      timestamptz,
    -- False when the person turned the in-app channel off for this kind:
    -- the row still carries the push or e-mail, but the notification
    -- center does not list it.
    in_app       boolean NOT NULL DEFAULT true,
    -- E-mail waiting for the recipient's digest (hourly/daily or quiet
    -- hours); cleared when the digest is sent.
    email_pending boolean NOT NULL DEFAULT false,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (tenant_id, user_id) REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);
-- New table, empty: plain indexes are safe.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX notifications_user_idx ON notifications (tenant_id, user_id, id DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX notifications_unread_idx ON notifications (tenant_id, user_id) WHERE read_at IS NULL AND in_app;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX notifications_group_idx ON notifications (tenant_id, user_id, kind, group_key, updated_at DESC)
    WHERE read_at IS NULL AND group_key <> '';
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX notifications_email_idx ON notifications (tenant_id, user_id) WHERE email_pending;

-- Which event reached which recipient: a retried delivery task skips
-- people it already handled (idempotency). Kept 7 days.
CREATE TABLE notification_receipts (
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    event_key  text NOT NULL CHECK (length(event_key) BETWEEN 1 AND 200),
    user_id    uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, event_key, user_id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX notification_receipts_created_idx ON notification_receipts (tenant_id, created_at);

-- ── Preferences ────────────────────────────────────────────────────────────
-- A person's choices in one workspace. events maps a notification kind to
-- {"in_app": bool, "push": bool, "email": bool}; a missing kind or channel
-- takes the workspace default, then the catalogue's default.
CREATE TABLE notification_preferences (
    tenant_id      uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id        uuid NOT NULL,
    events         jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(events) = 'object'),
    -- immediate: one e-mail per notification; hourly/daily: a digest.
    email_digest   text CHECK (email_digest IN ('immediate', 'hourly', 'daily')),
    -- Quiet hours in the person's time zone (minutes after midnight); no
    -- push or immediate e-mail between start and end (in-app still).
    quiet_enabled  boolean NOT NULL DEFAULT false,
    -- squawk-ignore prefer-bigint-over-smallint
    quiet_start    smallint NOT NULL DEFAULT 1320 CHECK (quiet_start BETWEEN 0 AND 1439),
    -- squawk-ignore prefer-bigint-over-smallint
    quiet_end      smallint NOT NULL DEFAULT 480 CHECK (quiet_end BETWEEN 0 AND 1439),
    last_digest_at timestamptz,
    updated_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, user_id),
    FOREIGN KEY (tenant_id, user_id) REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);

-- The workspace's defaults for its people (Settings → Notifications).
CREATE TABLE notification_workspace_defaults (
    tenant_id    uuid PRIMARY KEY DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    events       jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(events) = 'object'),
    email_digest text NOT NULL DEFAULT 'immediate' CHECK (email_digest IN ('immediate', 'hourly', 'daily')),
    updated_by   uuid REFERENCES users (id) ON DELETE SET NULL,
    updated_at   timestamptz NOT NULL DEFAULT now()
);

-- ── Web push devices ───────────────────────────────────────────────────────
-- A browser's push subscription (PushManager.subscribe with the platform's
-- VAPID key). One endpoint belongs to one person per workspace; the push
-- service's 404/410 deletes it.
CREATE TABLE push_subscriptions (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id      uuid NOT NULL,
    endpoint     text NOT NULL CHECK (endpoint ~ '^https?://' AND length(endpoint) <= 1000),
    p256dh       text NOT NULL CHECK (length(p256dh) BETWEEN 80 AND 100),
    auth         text NOT NULL CHECK (length(auth) BETWEEN 16 AND 30),
    user_agent   text NOT NULL DEFAULT '' CHECK (length(user_agent) <= 300),
    -- squawk-ignore prefer-bigint-over-int
    failures     integer NOT NULL DEFAULT 0 CHECK (failures >= 0),
    last_used_at timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, endpoint),
    FOREIGN KEY (tenant_id, user_id) REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX push_subscriptions_user_idx ON push_subscriptions (tenant_id, user_id);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON notifications USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE notification_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON notification_receipts USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON notification_preferences USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE notification_workspace_defaults ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_workspace_defaults FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON notification_workspace_defaults USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON push_subscriptions USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS push_subscriptions;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS notification_workspace_defaults;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS notification_preferences;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS notification_receipts;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS notifications;
