-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- What an integration with people, options and a contact card needs
-- (docs/EXTENSIONS.md §13.8): the workspace address an authorization was
-- made for, a key of the public API that belongs to the connection, and four
-- tables: what the extension did or has to do (extension_operations), what it
-- last read of a contact's record (extension_contacts), the choices it read
-- (extension_options) and who of the third party is which member
-- (extension_people).

-- The workspace's own address the connection was made for, and where the
-- member's browser returns to after the third party's approval.
ALTER TABLE extension_connections ADD COLUMN workspace_url text NOT NULL DEFAULT '';
ALTER TABLE extension_connections ADD COLUMN return_url text NOT NULL DEFAULT '';

-- A key made for a connection ends with it (the application revokes it when
-- the connection is removed) and can never start a campaign.
ALTER TABLE api_keys ADD COLUMN connection_id uuid;
ALTER TABLE api_keys ADD CONSTRAINT api_keys_connection_id_fkey FOREIGN KEY (tenant_id, connection_id)
    REFERENCES extension_connections (tenant_id, id) ON DELETE SET NULL (connection_id) NOT VALID;
ALTER TABLE api_keys ADD CONSTRAINT api_keys_connection_scopes_check
    CHECK (connection_id IS NULL OR NOT ('campaigns.start' = ANY (scopes))) NOT VALID;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX api_keys_connection_idx ON api_keys (connection_id) WHERE connection_id IS NOT NULL;

-- An endpoint registered with a connection's key goes with the connection.
ALTER TABLE webhook_endpoints ADD COLUMN connection_id uuid;
ALTER TABLE webhook_endpoints ADD CONSTRAINT webhook_endpoints_connection_id_fkey FOREIGN KEY (tenant_id, connection_id)
    REFERENCES extension_connections (tenant_id, id) ON DELETE CASCADE NOT VALID;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX webhook_endpoints_connection_idx ON webhook_endpoints (connection_id) WHERE connection_id IS NOT NULL;

-- One piece of work at the third party: an automation's step, a member's
-- action on the contact card, a refresh of the card. The id is the
-- idempotency key of its calls (with retry_seq, which a retry by hand raises
-- after a refusal). params and event hold what the work needs and are emptied
-- when it is done; finished rows are deleted after 30 days.
CREATE TABLE extension_operations (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    connection_id   uuid NOT NULL,
    kind            text NOT NULL CHECK (kind IN ('action', 'refresh')),
    action          text NOT NULL DEFAULT '' CHECK (length(action) <= 40),
    source          text NOT NULL CHECK (source IN ('automation', 'member', 'system')),
    user_id         uuid REFERENCES users (id) ON DELETE SET NULL,
    contact_id      uuid,
    run_id          uuid,
    step_id         text NOT NULL DEFAULT '' CHECK (length(step_id) <= 100),
    params          jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(params) = 'object'),
    event           jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(event) = 'object'),
    status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'failed')),
    -- squawk-ignore prefer-bigint-over-int
    attempts        integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    -- squawk-ignore prefer-bigint-over-int
    retry_seq       integer NOT NULL DEFAULT 0 CHECK (retry_seq >= 0),
    error_code      text NOT NULL DEFAULT '' CHECK (length(error_code) <= 64),
    error           text NOT NULL DEFAULT '' CHECK (length(error) <= 500),
    created_at      timestamptz NOT NULL DEFAULT now(),
    queued_at       timestamptz NOT NULL DEFAULT now(),
    finished_at     timestamptz,
    CONSTRAINT extension_operations_connection_fkey FOREIGN KEY (tenant_id, connection_id)
        REFERENCES extension_connections (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT extension_operations_contact_fkey FOREIGN KEY (tenant_id, contact_id)
        REFERENCES contacts (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX extension_operations_list_idx ON extension_operations (connection_id, id DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX extension_operations_pending_idx ON extension_operations (connection_id, contact_id, id) WHERE status = 'pending';
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX extension_operations_contact_idx ON extension_operations (tenant_id, contact_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX extension_operations_user_idx ON extension_operations (user_id) WHERE user_id IS NOT NULL;

-- What a connection last read of a contact's record: external_id is the
-- record ("" when the third party has none), card the values the panel's
-- card and the AI show, person_id who looks after the contact there.
CREATE TABLE extension_contacts (
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    connection_id uuid NOT NULL,
    contact_id    uuid NOT NULL,
    external_id   text NOT NULL DEFAULT '' CHECK (length(external_id) <= 200),
    external_url  text NOT NULL DEFAULT '' CHECK (length(external_url) <= 2048),
    person_id     text NOT NULL DEFAULT '' CHECK (length(person_id) <= 200),
    ambiguous     boolean NOT NULL DEFAULT false,
    card          jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(card) = 'object' AND octet_length(card::text) <= 16384),
    synced_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (connection_id, contact_id),
    CONSTRAINT extension_contacts_connection_fkey FOREIGN KEY (tenant_id, connection_id)
        REFERENCES extension_connections (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT extension_contacts_contact_fkey FOREIGN KEY (tenant_id, contact_id)
        REFERENCES contacts (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX extension_contacts_external_idx ON extension_contacts (connection_id, external_id) WHERE external_id <> '';
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX extension_contacts_contact_idx ON extension_contacts (tenant_id, contact_id);

-- Choices read from the third party (stages, results …): the last list stays
-- while the third party cannot be reached.
CREATE TABLE extension_options (
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    connection_id uuid NOT NULL,
    source        text NOT NULL CHECK (source ~ '^[a-z][a-z0-9_]{0,39}$'),
    options       jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(options) = 'array' AND octet_length(options::text) <= 262144),
    synced_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (connection_id, source),
    CONSTRAINT extension_options_connection_fkey FOREIGN KEY (tenant_id, connection_id)
        REFERENCES extension_connections (tenant_id, id) ON DELETE CASCADE
);

-- The third party's people and the member each one is: matched by e-mail
-- address until a member chooses (manual).
CREATE TABLE extension_people (
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    connection_id uuid NOT NULL,
    external_id   text NOT NULL CHECK (length(external_id) BETWEEN 1 AND 200),
    name          text NOT NULL DEFAULT '' CHECK (length(name) <= 200),
    email         text NOT NULL DEFAULT '' CHECK (length(email) <= 254),
    user_id       uuid REFERENCES users (id) ON DELETE SET NULL,
    manual        boolean NOT NULL DEFAULT false,
    updated_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (connection_id, external_id),
    CONSTRAINT extension_people_connection_fkey FOREIGN KEY (tenant_id, connection_id)
        REFERENCES extension_connections (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX extension_people_user_idx ON extension_people (user_id) WHERE user_id IS NOT NULL;

ALTER TABLE extension_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE extension_operations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON extension_operations USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE extension_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE extension_contacts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON extension_contacts USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE extension_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE extension_options FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON extension_options USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE extension_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE extension_people FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON extension_people USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Who sees a contact's record of a connected system beside the conversation,
-- and who may add to it there.
INSERT INTO permissions (key, module, description) VALUES
    ('contact_cards.read', 'extensions', 'View a customer''s record in a connected system'),
    ('contact_cards.write', 'extensions', 'Add notes, tasks and appointments to a customer''s record in a connected system');
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, p.key FROM roles r CROSS JOIN (VALUES ('contact_cards.read'), ('contact_cards.write')) AS p (key)
WHERE r.key IN ('owner', 'admin', 'manager', 'agent')
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions WHERE permission_key IN ('contact_cards.read', 'contact_cards.write');
DELETE FROM permissions WHERE key IN ('contact_cards.read', 'contact_cards.write');
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_people;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_options;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_contacts;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_operations;
-- A connection's endpoints and keys would outlive it without the columns.
DELETE FROM webhook_endpoints WHERE connection_id IS NOT NULL;
UPDATE api_keys SET revoked_at = now() WHERE connection_id IS NOT NULL AND revoked_at IS NULL;
-- squawk-ignore ban-drop-column
ALTER TABLE webhook_endpoints DROP COLUMN IF EXISTS connection_id;
-- squawk-ignore ban-drop-column
ALTER TABLE api_keys DROP COLUMN IF EXISTS connection_id;
-- squawk-ignore ban-drop-column
ALTER TABLE extension_connections DROP COLUMN IF EXISTS return_url;
-- squawk-ignore ban-drop-column
ALTER TABLE extension_connections DROP COLUMN IF EXISTS workspace_url;
