-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Phase 18 P5: global search (Meilisearch). docs/PHASE-18.md §P5.
--
-- search_outbox is the indexing queue: triggers on every searchable table
-- record which records changed, in the transaction of the change; the
-- worker's search relay (system pool) drains it into tenant-tagged
-- search:sync tasks. One row per record (primary key): a record changed
-- a hundred times before the relay runs is indexed once. The task reads
-- the record as it is then, so the row carries no data.
CREATE TABLE search_outbox (
    tenant_id uuid        NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    entity    text        NOT NULL,
    entity_id uuid        NOT NULL,
    queued_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, entity, entity_id)
);
CREATE INDEX search_outbox_queued_idx ON search_outbox (queued_at);

-- What has been indexed for a tenant: the document schema version and the
-- last full reindex (a reconcile run reindexes a tenant whose version is
-- old or whose last reindex is a week old).
CREATE TABLE search_index_state (
    tenant_id     uuid        PRIMARY KEY DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    version       bigint      NOT NULL,
    reindexed_at  timestamptz NOT NULL,
    documents     bigint      NOT NULL DEFAULT 0,
    updated_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE search_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE search_outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON search_outbox USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE search_index_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE search_index_state FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON search_index_state USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Platform work changes memberships of any company (owner invitation,
-- account deactivation): their triggers queue the member's document.
GRANT SELECT, INSERT, UPDATE ON search_outbox TO messora_platform;
CREATE POLICY platform_access ON search_outbox TO messora_platform USING (true) WITH CHECK (true);

-- The permission of GET /search (every role; each type also needs its own
-- read permission).
INSERT INTO permissions (key, module, description) VALUES
    ('search.read', 'search', 'Search the workspace (each type also needs its own read permission)');
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'search.read' FROM roles r WHERE r.key IN ('owner', 'admin', 'manager', 'agent')
ON CONFLICT DO NOTHING;

-- search_queue(entity, id column, watched column…): statement-level trigger
-- that queues the changed rows. Inserts and deletes queue every row;
-- updates only rows where a watched column changed (no column: every
-- updated row). Transition tables keep bulk statements (imports, bulk
-- edits) to one INSERT … SELECT.
-- +goose StatementBegin
CREATE FUNCTION search_queue() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    entity  text := TG_ARGV[0];
    idcol   text := TG_ARGV[1];
    changed text := 'true';
    cols    text[];
BEGIN
    IF TG_OP = 'INSERT' THEN
        EXECUTE format('INSERT INTO search_outbox (tenant_id, entity, entity_id)
            SELECT DISTINCT n.tenant_id, %L, n.%I FROM new_rows n
            ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now()', entity, idcol);
    ELSIF TG_OP = 'DELETE' THEN
        EXECUTE format('INSERT INTO search_outbox (tenant_id, entity, entity_id)
            SELECT DISTINCT o.tenant_id, %L, o.%I FROM old_rows o
            ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now()', entity, idcol);
    ELSE
        IF TG_NARGS > 2 THEN
            cols := TG_ARGV[2:TG_NARGS - 1];
            SELECT string_agg(format('o.%1$I IS DISTINCT FROM n.%1$I', c), ' OR ') INTO changed FROM unnest(cols) AS c;
        END IF;
        EXECUTE format('INSERT INTO search_outbox (tenant_id, entity, entity_id)
            SELECT DISTINCT n.tenant_id, %L, n.%I FROM new_rows n
            JOIN old_rows o ON o.tenant_id = n.tenant_id AND o.%I = n.%I
            WHERE %s
            ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now()', entity, idcol, idcol, idcol, changed);
    END IF;
    RETURN NULL;
END $$;
-- +goose StatementEnd

-- Messages: campaign sends are not indexed (a campaign's audience gets the
-- same template; the campaign itself is searchable), nor messages without
-- text. A template message is found by its text as sent (P0 snapshot).
-- +goose StatementBegin
CREATE FUNCTION search_queue_messages() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO search_outbox (tenant_id, entity, entity_id)
        SELECT DISTINCT n.tenant_id, 'message', n.id FROM new_rows n
        WHERE n.campaign_id IS NULL AND (n.body <> '' OR n.template_snapshot IS NOT NULL)
        ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now();
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO search_outbox (tenant_id, entity, entity_id)
        SELECT DISTINCT o.tenant_id, 'message', o.id FROM old_rows o
        WHERE o.campaign_id IS NULL AND (o.body <> '' OR o.template_snapshot IS NOT NULL)
        ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now();
    ELSE
        INSERT INTO search_outbox (tenant_id, entity, entity_id)
        SELECT DISTINCT n.tenant_id, 'message', n.id FROM new_rows n
        JOIN old_rows o ON o.tenant_id = n.tenant_id AND o.id = n.id
        WHERE n.campaign_id IS NULL AND (o.body IS DISTINCT FROM n.body OR o.template_snapshot IS DISTINCT FROM n.template_snapshot)
        ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now();
    END IF;
    RETURN NULL;
END $$;
-- +goose StatementEnd

-- A renamed tag changes the documents of its contacts; a renamed person
-- the member documents of the companies visible to the session that
-- renamed them (others catch up in the next reconcile run).
-- +goose StatementBegin
CREATE FUNCTION search_queue_tag_rename() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO search_outbox (tenant_id, entity, entity_id)
    SELECT DISTINCT ct.tenant_id, 'contact', ct.contact_id
    FROM new_rows n JOIN old_rows o ON o.id = n.id
    JOIN contact_tags ct ON ct.tenant_id = n.tenant_id AND ct.tag_id = n.id
    WHERE o.name IS DISTINCT FROM n.name
    ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now();
    RETURN NULL;
END $$;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE FUNCTION search_queue_user_rename() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO search_outbox (tenant_id, entity, entity_id)
    SELECT DISTINCT m.tenant_id, 'user', m.user_id
    FROM new_rows n JOIN old_rows o ON o.id = n.id
    JOIN tenant_memberships m ON m.user_id = n.id
    WHERE o.name IS DISTINCT FROM n.name OR o.email IS DISTINCT FROM n.email
    ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now();
    RETURN NULL;
END $$;
-- +goose StatementEnd

-- One trigger per table and operation (a trigger with transition tables
-- fires for one event).
CREATE TRIGGER search_ins AFTER INSERT ON contacts REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('contact', 'id');
CREATE TRIGGER search_upd AFTER UPDATE ON contacts REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('contact', 'id', 'name', 'profile_name', 'phone_e164', 'email', 'attributes', 'var1', 'var2', 'var3', 'var4', 'var5');
CREATE TRIGGER search_del AFTER DELETE ON contacts REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('contact', 'id');

CREATE TRIGGER search_ins AFTER INSERT ON contact_tags REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('contact', 'contact_id');
CREATE TRIGGER search_del AFTER DELETE ON contact_tags REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('contact', 'contact_id');
CREATE TRIGGER search_upd AFTER UPDATE ON tags REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue_tag_rename();

CREATE TRIGGER search_ins AFTER INSERT ON conversations REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('conversation', 'id');
CREATE TRIGGER search_upd AFTER UPDATE ON conversations REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation', 'id', 'status', 'assignee_id', 'last_message_id', 'contact_id');
-- A new assignee changes who may find the conversation's messages.
CREATE TRIGGER search_acl AFTER UPDATE ON conversations REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation_acl', 'id', 'assignee_id');
CREATE TRIGGER search_del AFTER DELETE ON conversations REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('conversation', 'id');

CREATE TRIGGER search_ins AFTER INSERT ON messages REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue_messages();
CREATE TRIGGER search_upd AFTER UPDATE ON messages REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue_messages();
CREATE TRIGGER search_del AFTER DELETE ON messages REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue_messages();

CREATE TRIGGER search_ins AFTER INSERT ON campaigns REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('campaign', 'id');
CREATE TRIGGER search_upd AFTER UPDATE ON campaigns REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('campaign', 'id', 'name', 'status', 'template_name');
CREATE TRIGGER search_del AFTER DELETE ON campaigns REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('campaign', 'id');

CREATE TRIGGER search_ins AFTER INSERT ON message_templates REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('template', 'id');
CREATE TRIGGER search_upd AFTER UPDATE ON message_templates REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('template', 'id', 'name', 'language', 'status', 'components');
CREATE TRIGGER search_del AFTER DELETE ON message_templates REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('template', 'id');

CREATE TRIGGER search_ins AFTER INSERT ON automations REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('automation', 'id');
CREATE TRIGGER search_upd AFTER UPDATE ON automations REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('automation', 'id', 'name', 'description', 'active');
CREATE TRIGGER search_del AFTER DELETE ON automations REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('automation', 'id');

CREATE TRIGGER search_ins AFTER INSERT ON offers REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('offer', 'id');
CREATE TRIGGER search_upd AFTER UPDATE ON offers REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('offer', 'id', 'title', 'description', 'product', 'coupon_code', 'status');
CREATE TRIGGER search_del AFTER DELETE ON offers REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('offer', 'id');

CREATE TRIGGER search_ins AFTER INSERT ON ai_profiles REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('ai_profile', 'id');
CREATE TRIGGER search_upd AFTER UPDATE ON ai_profiles REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('ai_profile', 'id', 'name', 'status');
CREATE TRIGGER search_del AFTER DELETE ON ai_profiles REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('ai_profile', 'id');

CREATE TRIGGER search_ins AFTER INSERT ON webhook_endpoints REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('webhook', 'id');
CREATE TRIGGER search_upd AFTER UPDATE ON webhook_endpoints REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('webhook', 'id', 'url', 'description', 'event_types', 'active');
CREATE TRIGGER search_del AFTER DELETE ON webhook_endpoints REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('webhook', 'id');

CREATE TRIGGER search_ins AFTER INSERT ON tenant_memberships REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('user', 'user_id');
CREATE TRIGGER search_upd AFTER UPDATE ON tenant_memberships REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('user', 'user_id', 'role_id', 'status');
CREATE TRIGGER search_del AFTER DELETE ON tenant_memberships REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue('user', 'user_id');
CREATE TRIGGER search_upd AFTER UPDATE ON users REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search_queue_user_rename();

-- +goose Down
DROP TRIGGER IF EXISTS search_upd ON users;
DROP TRIGGER IF EXISTS search_ins ON tenant_memberships;
DROP TRIGGER IF EXISTS search_upd ON tenant_memberships;
DROP TRIGGER IF EXISTS search_del ON tenant_memberships;
DROP TRIGGER IF EXISTS search_ins ON webhook_endpoints;
DROP TRIGGER IF EXISTS search_upd ON webhook_endpoints;
DROP TRIGGER IF EXISTS search_del ON webhook_endpoints;
DROP TRIGGER IF EXISTS search_ins ON ai_profiles;
DROP TRIGGER IF EXISTS search_upd ON ai_profiles;
DROP TRIGGER IF EXISTS search_del ON ai_profiles;
DROP TRIGGER IF EXISTS search_ins ON offers;
DROP TRIGGER IF EXISTS search_upd ON offers;
DROP TRIGGER IF EXISTS search_del ON offers;
DROP TRIGGER IF EXISTS search_ins ON automations;
DROP TRIGGER IF EXISTS search_upd ON automations;
DROP TRIGGER IF EXISTS search_del ON automations;
DROP TRIGGER IF EXISTS search_ins ON message_templates;
DROP TRIGGER IF EXISTS search_upd ON message_templates;
DROP TRIGGER IF EXISTS search_del ON message_templates;
DROP TRIGGER IF EXISTS search_ins ON campaigns;
DROP TRIGGER IF EXISTS search_upd ON campaigns;
DROP TRIGGER IF EXISTS search_del ON campaigns;
DROP TRIGGER IF EXISTS search_ins ON messages;
DROP TRIGGER IF EXISTS search_upd ON messages;
DROP TRIGGER IF EXISTS search_del ON messages;
DROP TRIGGER IF EXISTS search_ins ON conversations;
DROP TRIGGER IF EXISTS search_upd ON conversations;
DROP TRIGGER IF EXISTS search_acl ON conversations;
DROP TRIGGER IF EXISTS search_del ON conversations;
DROP TRIGGER IF EXISTS search_upd ON tags;
DROP TRIGGER IF EXISTS search_ins ON contact_tags;
DROP TRIGGER IF EXISTS search_del ON contact_tags;
DROP TRIGGER IF EXISTS search_ins ON contacts;
DROP TRIGGER IF EXISTS search_upd ON contacts;
DROP TRIGGER IF EXISTS search_del ON contacts;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS search_queue_user_rename();
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS search_queue_tag_rename();
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS search_queue_messages();
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS search_queue();
DELETE FROM role_permissions WHERE permission_key = 'search.read';
DELETE FROM permissions WHERE key = 'search.read';
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS search_index_state;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS search_outbox;
