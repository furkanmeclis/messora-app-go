-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Connections of installed integrations (docs/EXTENSIONS.md §13): one
-- installation of an extension may connect several accounts of the third
-- party (several WooCommerce stores of a workspace). The credentials are
-- sealed per field; inbound webhooks are recorded once (deduplicated) and
-- processed from the extensions queue; the runtime keeps a little state per
-- connection (the last status of an order) in extension_records. Automations
-- get a generic trigger, extension_event, whose events installed extensions
-- emit.

-- A connection to one account of the third party. status: pending (waiting
-- for the third party's approval, e.g. WooCommerce's wc-auth), connecting
-- (credentials stored, the extensions service tests them and registers its
-- webhooks), active, failing (the last check failed; error_code says why),
-- removing (the extension or the connection was removed: the service
-- deregisters its webhooks and then deletes the row and its credentials).
-- installation_id is set to NULL when the installation is removed, so the
-- service can still clean up on the third party's side.
CREATE TABLE extension_connections (
    id                   uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id            uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    installation_id      uuid,
    extension_key        text NOT NULL CHECK (extension_key ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
    name                 text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    -- The account's address (a store's URL), "" when the third party has
    -- none; one connection per address and extension.
    external_url         text NOT NULL DEFAULT '' CHECK (length(external_url) <= 2048),
    method               text NOT NULL CHECK (method IN ('api_key', 'oauth2')),
    status               text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'connecting', 'active', 'failing', 'removing')),
    error_code           text NOT NULL DEFAULT '' CHECK (length(error_code) <= 64),
    error_message        text NOT NULL DEFAULT '' CHECK (length(error_message) <= 500),
    -- squawk-ignore prefer-bigint-over-int
    consecutive_failures integer NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
    last_checked_at      timestamptz,
    last_ok_at           timestamptz,
    -- What the runtime set up at the third party (webhook ids), never a
    -- secret.
    remote               jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(remote) = 'object'),
    -- An authorization in progress: the SHA-256 of the state handed to the
    -- third party and until when the callback is accepted.
    connect_state_hash   bytea UNIQUE CHECK (connect_state_hash IS NULL OR octet_length(connect_state_hash) = 32),
    connect_expires_at   timestamptz,
    created_by           uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT extension_connections_installation_fkey FOREIGN KEY (tenant_id, installation_id)
        REFERENCES extension_installations (tenant_id, id) ON DELETE SET NULL (installation_id),
    CONSTRAINT extension_connections_tenant_id_id_key UNIQUE (tenant_id, id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX extension_connections_installation_idx ON extension_connections (tenant_id, installation_id);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX extension_connections_url_key ON extension_connections (tenant_id, extension_key, external_url)
    WHERE external_url <> '' AND status <> 'removing';

-- Secrets of a connection, one row per field, sealed with APP_ENCRYPTION_KEY
-- (associated data extension.<key>.<connection>.<field>). hint is what the
-- panel may show (the last four characters), "" for a value it must not.
CREATE TABLE extension_credentials (
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    connection_id uuid NOT NULL,
    field         text NOT NULL CHECK (field ~ '^[a-z][a-z0-9_]{0,39}$'),
    sealed        bytea NOT NULL CHECK (octet_length(sealed) <= 8192),
    hint          text NOT NULL DEFAULT '' CHECK (length(hint) <= 8),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (connection_id, field),
    CONSTRAINT extension_credentials_connection_fkey FOREIGN KEY (tenant_id, connection_id)
        REFERENCES extension_connections (tenant_id, id) ON DELETE CASCADE
);

-- Inbound webhooks of a connection, recorded once: dedup_key identifies the
-- real-world change (a redelivery has the same key and is answered without
-- being processed again). payload is kept only until it is processed;
-- rows are deleted after 30 days.
CREATE TABLE extension_deliveries (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    connection_id uuid NOT NULL,
    topic         text NOT NULL CHECK (length(topic) BETWEEN 1 AND 80),
    dedup_key     text NOT NULL CHECK (length(dedup_key) BETWEEN 1 AND 200),
    status        text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'processed', 'ignored', 'failed')),
    -- squawk-ignore prefer-bigint-over-int
    attempts      integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    error         text NOT NULL DEFAULT '' CHECK (length(error) <= 500),
    payload       jsonb,
    received_at   timestamptz NOT NULL DEFAULT now(),
    processed_at  timestamptz,
    CONSTRAINT extension_deliveries_connection_fkey FOREIGN KEY (tenant_id, connection_id)
        REFERENCES extension_connections (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT extension_deliveries_dedup_key UNIQUE (connection_id, dedup_key)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX extension_deliveries_received_idx ON extension_deliveries (tenant_id, received_at);

-- What a runtime remembers of the third party's objects (an order's last
-- status, to tell a status change from another update).
CREATE TABLE extension_records (
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    connection_id uuid NOT NULL,
    kind          text NOT NULL CHECK (kind ~ '^[a-z][a-z0-9_]{0,39}$'),
    external_id   text NOT NULL CHECK (length(external_id) BETWEEN 1 AND 200),
    data          jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(data) = 'object' AND octet_length(data::text) <= 8192),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (connection_id, kind, external_id),
    CONSTRAINT extension_records_connection_fkey FOREIGN KEY (tenant_id, connection_id)
        REFERENCES extension_connections (tenant_id, id) ON DELETE CASCADE
);

ALTER TABLE extension_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE extension_connections FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON extension_connections USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE extension_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE extension_credentials FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON extension_credentials USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE extension_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE extension_deliveries FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON extension_deliveries USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE extension_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE extension_records FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON extension_records USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The extensions service receives webhooks and authorization callbacks
-- without a tenant: these two functions name the tenant of a connection (by
-- its id, from the webhook's path) and of an authorization in progress (by
-- the state's hash), and nothing else. The service then works as that
-- tenant, under row-level security.
-- +goose StatementBegin
CREATE FUNCTION extension_connection_tenant(conn uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT tenant_id FROM extension_connections WHERE id = conn
$$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION extension_connection_tenant(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION extension_connection_tenant(uuid) TO messora_app;

-- +goose StatementBegin
CREATE FUNCTION extension_connect_state_tenant(state_hash bytea) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT tenant_id FROM extension_connections
    WHERE connect_state_hash = state_hash AND status = 'pending' AND connect_expires_at > now()
$$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION extension_connect_state_tenant(bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION extension_connect_state_tenant(bytea) TO messora_app;

-- The workspaces that have connections: the extensions service checks and
-- tidies their connections every minute, each as its own tenant.
-- +goose StatementBegin
CREATE FUNCTION extension_connection_tenants() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT DISTINCT tenant_id FROM extension_connections
$$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION extension_connection_tenants() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION extension_connection_tenants() TO messora_app;

-- Automations started by an installed extension's event (the trigger names
-- the extension, the event and optionally the connection).
-- squawk-ignore ban-drop-constraint
ALTER TABLE automations DROP CONSTRAINT automations_trigger_type_check;
ALTER TABLE automations ADD CONSTRAINT automations_trigger_type_check CHECK (trigger_type IN (
    'message_received', 'new_contact', 'tag_added', 'message_status', 'conversation_closed', 'subscription_request',
    'window_closing', 'no_reply', 'campaign_reply', 'reaction', 'ai_escalation', 'extension_event')) NOT VALID;

-- +goose Down
-- squawk-ignore ban-drop-constraint
ALTER TABLE automations DROP CONSTRAINT automations_trigger_type_check;
DELETE FROM automations WHERE trigger_type = 'extension_event';
ALTER TABLE automations ADD CONSTRAINT automations_trigger_type_check CHECK (trigger_type IN (
    'message_received', 'new_contact', 'tag_added', 'message_status', 'conversation_closed', 'subscription_request',
    'window_closing', 'no_reply', 'campaign_reply', 'reaction', 'ai_escalation')) NOT VALID;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS extension_connection_tenants();
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS extension_connect_state_tenant(bytea);
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS extension_connection_tenant(uuid);
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_records;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_deliveries;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_credentials;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_connections;
