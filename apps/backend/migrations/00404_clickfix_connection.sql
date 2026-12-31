-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The ClickFix connection (docs/CLICKFIX.md). A connection is a row of
-- extension_connections (extension_key clickfix), so its API key and webhook
-- endpoint belong to it as those of the other integrations do; what is
-- ClickFix's own stands here. The extensions service leaves these rows
-- alone: the main app's clickfix module opens and ends them.

-- One connection: the ClickFix organisation it is for, the version of its
-- settings (raised by every change, so that the receiver applies the newest
-- only) and its state. pending: approved, waiting for ClickFix to activate
-- it until activate_before; active; revoked: its key is dead, the endpoint
-- waits for the connection.revoked event until purge_after.
CREATE TABLE clickfix_connections (
    connection_id     uuid PRIMARY KEY,
    tenant_id         uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    client_id         text NOT NULL CHECK (client_id IN ('clickfix', 'clickfix-dev')),
    organization_id   uuid NOT NULL,
    organization_name text NOT NULL CHECK (length(organization_name) BETWEEN 1 AND 120),
    status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'revoked')),
    settings_version  bigint NOT NULL DEFAULT 1 CHECK (settings_version > 0),
    activate_before   timestamptz NOT NULL,
    activated_at      timestamptz,
    revoked_at        timestamptz,
    revoke_reason     text CHECK (revoke_reason IN ('disconnected', 'uninstalled', 'replaced', 'plan')),
    purge_after       timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT clickfix_connections_connection_fkey FOREIGN KEY (tenant_id, connection_id)
        REFERENCES extension_connections (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT clickfix_connections_tenant_id_id_key UNIQUE (tenant_id, connection_id)
);
-- One active connection per workspace and organisation.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX clickfix_connections_organization_key ON clickfix_connections (tenant_id, organization_id) WHERE status = 'active';

-- The numbers a connection sees and who answers automatically on each.
-- active follows the connection's status: the unique index keeps a number
-- open to one active connection at a time, also when two are activated at
-- the same moment.
CREATE TABLE clickfix_numbers (
    connection_id   uuid NOT NULL,
    phone_number_id uuid NOT NULL,
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    ai_replies      text NOT NULL DEFAULT 'messora' CHECK (ai_replies IN ('messora', 'clickfix', 'off')),
    automations     text NOT NULL DEFAULT 'messora' CHECK (automations IN ('messora', 'clickfix', 'off')),
    active          boolean NOT NULL DEFAULT false,
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (connection_id, phone_number_id),
    CONSTRAINT clickfix_numbers_connection_fkey FOREIGN KEY (tenant_id, connection_id)
        REFERENCES clickfix_connections (tenant_id, connection_id) ON DELETE CASCADE,
    CONSTRAINT clickfix_numbers_phone_number_fkey FOREIGN KEY (tenant_id, phone_number_id)
        REFERENCES phone_numbers (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX clickfix_numbers_open_key ON clickfix_numbers (phone_number_id) WHERE active;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX clickfix_numbers_number_idx ON clickfix_numbers (tenant_id, phone_number_id);

-- A number that leaves a connection, also because it was deleted, raises the
-- settings version, so that ClickFix applies the shorter list.
-- +goose StatementBegin
CREATE FUNCTION clickfix_number_left() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
    UPDATE clickfix_connections SET settings_version = settings_version + 1, updated_at = now() WHERE connection_id = OLD.connection_id;
    RETURN NULL;
END $$;
-- +goose StatementEnd
CREATE TRIGGER clickfix_number_left AFTER DELETE ON clickfix_numbers FOR EACH ROW EXECUTE FUNCTION clickfix_number_left();

-- A connect request that waits for the extension's installation (30
-- minutes), and the code an approved one gave (5 minutes, used once, stored
-- as its SHA-256). choice holds the numbers the member opened.
CREATE TABLE clickfix_requests (
    id                uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id         uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id           uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    client_id         text NOT NULL CHECK (client_id IN ('clickfix', 'clickfix-dev')),
    redirect_uri      text NOT NULL CHECK (length(redirect_uri) <= 500),
    state             text NOT NULL CHECK (length(state) BETWEEN 1 AND 1000),
    code_challenge    text NOT NULL CHECK (length(code_challenge) BETWEEN 43 AND 128),
    organization_id   uuid NOT NULL,
    organization_name text NOT NULL CHECK (length(organization_name) BETWEEN 1 AND 120),
    choice            jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(choice) = 'array'),
    code_hash         bytea UNIQUE CHECK (code_hash IS NULL OR octet_length(code_hash) = 32),
    expires_at        timestamptz NOT NULL,
    used_at           timestamptz,
    connection_id     uuid,
    created_at        timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX clickfix_requests_user_idx ON clickfix_requests (tenant_id, user_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX clickfix_requests_users_idx ON clickfix_requests (user_id);

ALTER TABLE clickfix_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE clickfix_connections FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON clickfix_connections USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE clickfix_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE clickfix_numbers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON clickfix_numbers USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE clickfix_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE clickfix_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON clickfix_requests USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- When an agent of either side wrote in a conversation of a number open to a
-- connection: the AI and the automations of both sides are silent there from
-- then on, until a person lifts it or the closed conversation is reopened by
-- the customer. It has no effect on numbers without a connection.
ALTER TABLE conversations ADD COLUMN automatic_replies_paused_at timestamptz;

-- Who wrote a message sent through a connection: the person, AI or
-- automation of the other system. The name is shown to the team, never to
-- the customer.
ALTER TABLE messages ADD COLUMN connection_id uuid;
ALTER TABLE messages ADD COLUMN sender_kind text;
ALTER TABLE messages ADD COLUMN sender_id text;
ALTER TABLE messages ADD COLUMN sender_name text;
ALTER TABLE messages ADD CONSTRAINT messages_sender_check CHECK (
    (connection_id IS NULL AND sender_kind IS NULL AND sender_id IS NULL AND sender_name IS NULL)
    OR (connection_id IS NOT NULL AND sender_kind IN ('agent', 'ai', 'automation')
        AND length(sender_id) <= 100 AND length(sender_name) <= 80)) NOT VALID;

-- What an outgoing event is about, so that a ClickFix connection's endpoint
-- gets the events of its open numbers only. audience: all (every endpoint
-- subscribed to the type; a connection only when the number or the contact
-- is open to it) or connection (connections' endpoints only; with
-- connection_id that one's only).
ALTER TABLE outgoing_webhook_events ADD COLUMN audience text NOT NULL DEFAULT 'all';
ALTER TABLE outgoing_webhook_events ADD COLUMN phone_number_id uuid;
ALTER TABLE outgoing_webhook_events ADD COLUMN contact_id uuid;
ALTER TABLE outgoing_webhook_events ADD COLUMN connection_id uuid;
ALTER TABLE outgoing_webhook_events ADD CONSTRAINT outgoing_webhook_events_audience_check
    CHECK (audience IN ('all', 'connection')) NOT VALID;

-- Whether an event may go to an endpoint of connection conn. Every endpoint
-- that is not a ClickFix connection's gets the events for all. A ClickFix
-- connection's gets, while it is active, the events of its open numbers and
-- of the contacts with a conversation on them, and those addressed to it;
-- before its activation only the test event, after its end only
-- connection.revoked. The row-level security of the caller applies.
-- +goose StatementBegin
CREATE FUNCTION webhook_event_reaches(ev outgoing_webhook_events, conn uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
    SELECT CASE
        WHEN cc.connection_id IS NULL THEN ev.audience = 'all'
        WHEN ev.type = 'webhook.test' THEN cc.status <> 'revoked'
        WHEN ev.connection_id IS NOT NULL THEN ev.connection_id = cc.connection_id
            AND (cc.status = 'active' OR (cc.status = 'revoked' AND ev.type = 'connection.revoked'))
        WHEN cc.status <> 'active' THEN false
        WHEN ev.phone_number_id IS NOT NULL THEN EXISTS (SELECT 1 FROM clickfix_numbers n
            WHERE n.connection_id = cc.connection_id AND n.phone_number_id = ev.phone_number_id AND n.active)
        WHEN ev.contact_id IS NOT NULL THEN EXISTS (SELECT 1 FROM clickfix_numbers n
            JOIN conversations c ON c.phone_number_id = n.phone_number_id AND c.contact_id = ev.contact_id
            WHERE n.connection_id = cc.connection_id AND n.active)
        ELSE false END
    FROM (SELECT conn AS id) x LEFT JOIN clickfix_connections cc ON cc.connection_id = x.id
$$;
-- +goose StatementEnd

-- +goose Down
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS webhook_event_reaches(outgoing_webhook_events, uuid);
-- squawk-ignore ban-drop-column
ALTER TABLE outgoing_webhook_events DROP COLUMN IF EXISTS connection_id;
-- squawk-ignore ban-drop-column
ALTER TABLE outgoing_webhook_events DROP COLUMN IF EXISTS contact_id;
-- squawk-ignore ban-drop-column
ALTER TABLE outgoing_webhook_events DROP COLUMN IF EXISTS phone_number_id;
-- squawk-ignore ban-drop-column
ALTER TABLE outgoing_webhook_events DROP COLUMN IF EXISTS audience;
-- squawk-ignore ban-drop-column
ALTER TABLE messages DROP COLUMN IF EXISTS sender_name;
-- squawk-ignore ban-drop-column
ALTER TABLE messages DROP COLUMN IF EXISTS sender_id;
-- squawk-ignore ban-drop-column
ALTER TABLE messages DROP COLUMN IF EXISTS sender_kind;
-- squawk-ignore ban-drop-column
ALTER TABLE messages DROP COLUMN IF EXISTS connection_id;
-- squawk-ignore ban-drop-column
ALTER TABLE conversations DROP COLUMN IF EXISTS automatic_replies_paused_at;
-- The keys of ClickFix's connections end with them; the endpoints go with
-- the connections.
UPDATE api_keys SET revoked_at = now() WHERE revoked_at IS NULL
    AND connection_id IN (SELECT id FROM extension_connections WHERE extension_key = 'clickfix');
DELETE FROM extension_connections WHERE extension_key = 'clickfix';
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS clickfix_requests;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS clickfix_numbers;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS clickfix_connections;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS clickfix_number_left();
