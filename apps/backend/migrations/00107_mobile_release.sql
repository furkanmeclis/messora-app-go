-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Mobile app release 1.0.1 (docs/MOBILE-101.md): the app's own crash and
-- error reports, grouped into issues, and the source maps that symbolicate
-- them. The required and latest app versions live in platform_settings
-- (key mobile_app_versions), like the other platform settings.
--
-- These are platform tables (no tenant): a report belongs to an
-- installation, not to a workspace, and may come from a signed-out app.
-- Nothing here identifies a person: the installation ID is stored hashed,
-- messages and stacks are scrubbed of e-mail addresses and phone numbers.

-- An issue is a group of reports with the same fingerprint (kind, name and
-- top symbolicated frames).
CREATE TABLE mobile_error_issues (
    id                  uuid PRIMARY KEY DEFAULT uuidv7(),
    fingerprint         text NOT NULL UNIQUE CHECK (fingerprint ~ '^[0-9a-f]{32}$'),
    kind                text NOT NULL CHECK (kind IN ('js_error', 'js_fatal', 'native_crash', 'anr')),
    name                text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    message             text NOT NULL DEFAULT '' CHECK (length(message) <= 1000),
    -- The top application frame ("App.tsx in onPress").
    culprit             text NOT NULL DEFAULT '' CHECK (length(culprit) <= 300),
    platforms           text[] NOT NULL DEFAULT '{}',
    status              text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'ignored')),
    -- The newest app version that had the issue when it was resolved: a
    -- report from a newer version reopens it (a regression).
    resolved_in_version text CHECK (length(resolved_in_version) <= 40),
    resolved_at         timestamptz,
    count               bigint NOT NULL DEFAULT 1 CHECK (count >= 1),
    installs            bigint NOT NULL DEFAULT 0 CHECK (installs >= 0),
    first_version       text NOT NULL DEFAULT '' CHECK (length(first_version) <= 40),
    last_version        text NOT NULL DEFAULT '' CHECK (length(last_version) <= 40),
    first_seen          timestamptz NOT NULL DEFAULT now(),
    last_seen           timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX mobile_error_issues_last_seen_idx ON mobile_error_issues (last_seen DESC);

-- Every report, kept 90 days.
CREATE TABLE mobile_error_events (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    issue_id        uuid NOT NULL REFERENCES mobile_error_issues (id) ON DELETE CASCADE,
    received_at     timestamptz NOT NULL DEFAULT now(),
    occurred_at     timestamptz NOT NULL,
    platform        text NOT NULL CHECK (platform IN ('ios', 'android')),
    app_version     text NOT NULL CHECK (length(app_version) BETWEEN 1 AND 40),
    build_number    text NOT NULL DEFAULT '' CHECK (length(build_number) <= 40),
    update_id       text CHECK (length(update_id) <= 64),
    runtime_version text NOT NULL DEFAULT '' CHECK (length(runtime_version) <= 64),
    os_version      text NOT NULL DEFAULT '' CHECK (length(os_version) <= 40),
    device_model    text NOT NULL DEFAULT '' CHECK (length(device_model) <= 100),
    locale          text NOT NULL DEFAULT '' CHECK (length(locale) <= 20),
    kind            text NOT NULL CHECK (kind IN ('js_error', 'js_fatal', 'native_crash', 'anr')),
    name            text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    message         text NOT NULL DEFAULT '' CHECK (length(message) <= 1000),
    -- The stack as shown (symbolicated when a source map matched) and, when
    -- symbolicated, the stack as the app sent it.
    stack           text NOT NULL DEFAULT '' CHECK (length(stack) <= 32000),
    raw_stack       text NOT NULL DEFAULT '' CHECK (length(raw_stack) <= 32000),
    symbolicated    boolean NOT NULL DEFAULT false,
    screen          text NOT NULL DEFAULT '' CHECK (length(screen) <= 200),
    breadcrumbs     text[] NOT NULL DEFAULT '{}' CHECK (cardinality(breadcrumbs) <= 30),
    -- sha256 of the app's random installation ID (first 16 bytes, hex).
    install_hash    text NOT NULL CHECK (install_hash ~ '^[0-9a-f]{32}$'),
    signed_in       boolean NOT NULL DEFAULT false
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX mobile_error_events_issue_idx ON mobile_error_events (issue_id, received_at DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX mobile_error_events_received_idx ON mobile_error_events (received_at);

-- The installations an issue affected (counted once each).
CREATE TABLE mobile_error_issue_installs (
    issue_id     uuid NOT NULL REFERENCES mobile_error_issues (id) ON DELETE CASCADE,
    install_hash text NOT NULL CHECK (install_hash ~ '^[0-9a-f]{32}$'),
    PRIMARY KEY (issue_id, install_hash)
);

-- How often each app version had the issue.
CREATE TABLE mobile_error_issue_versions (
    issue_id    uuid NOT NULL REFERENCES mobile_error_issues (id) ON DELETE CASCADE,
    platform    text NOT NULL CHECK (platform IN ('ios', 'android')),
    app_version text NOT NULL CHECK (length(app_version) BETWEEN 1 AND 40),
    count       bigint NOT NULL DEFAULT 1 CHECK (count >= 1),
    last_seen   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (issue_id, platform, app_version)
);

-- Source maps uploaded by the build pipeline (EAS), in the private object
-- store. A build's embedded bundle is keyed by version and build number,
-- an over-the-air update by its update ID.
CREATE TABLE mobile_source_maps (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    platform     text NOT NULL CHECK (platform IN ('ios', 'android')),
    app_version  text NOT NULL CHECK (length(app_version) BETWEEN 1 AND 40),
    build_number text NOT NULL DEFAULT '' CHECK (length(build_number) <= 40),
    update_id    text NOT NULL DEFAULT '' CHECK (length(update_id) <= 64),
    storage_key  text NOT NULL CHECK (length(storage_key) <= 512),
    size         bigint NOT NULL CHECK (size > 0),
    uploaded_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (platform, app_version, build_number, update_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON mobile_error_issues, mobile_error_events, mobile_error_issue_installs,
    mobile_error_issue_versions, mobile_source_maps TO messora_platform;

-- The Versions page counts the active devices below a minimum version
-- across workspaces (read only).
GRANT SELECT ON mobile_devices TO messora_platform;
CREATE POLICY platform_lookup ON mobile_devices FOR SELECT TO messora_platform USING (true);

-- Home screen widgets: the app says whether any are installed; those
-- devices get a silent widget_refresh push when the inbox counts change, at
-- most one per device every five minutes (widget_push_at).
ALTER TABLE mobile_devices
    ADD COLUMN widgets_enabled boolean NOT NULL DEFAULT false,
    ADD COLUMN widget_push_at  timestamptz;

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE mobile_devices DROP COLUMN IF EXISTS widget_push_at, DROP COLUMN IF EXISTS widgets_enabled;
DROP POLICY IF EXISTS platform_lookup ON mobile_devices;
REVOKE SELECT ON mobile_devices FROM messora_platform;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS mobile_source_maps;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS mobile_error_issue_versions;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS mobile_error_issue_installs;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS mobile_error_events;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS mobile_error_issues;
