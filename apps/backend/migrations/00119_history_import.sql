-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- What a number that stays in the WhatsApp Business app brings along
-- (docs/WHATSAPP.md "Phone app data"): messages written on the phone
-- (source phone), the chats from before (source history) and the address
-- book.

-- 00120 validates these; NOT VALID already holds for every new row.
-- squawk-ignore ban-drop-constraint
ALTER TABLE messages DROP CONSTRAINT messages_source_check;
ALTER TABLE messages ADD CONSTRAINT messages_source_check
    CHECK (source IN ('api', 'panel', 'webhook', 'campaign', 'automation', 'ai', 'partner', 'phone', 'history')) NOT VALID;
-- squawk-ignore ban-drop-constraint
ALTER TABLE messages DROP CONSTRAINT messages_sent_by_check;
ALTER TABLE messages ADD CONSTRAINT messages_sent_by_check
    CHECK (sent_by IS NULL OR sent_by IN ('user', 'api_key', 'system', 'ai', 'phone')) NOT VALID;
-- A message written on the phone can be edited or deleted there.
ALTER TABLE messages ADD COLUMN edited_at timestamptz, ADD COLUMN revoked_at timestamptz;

-- address_book_name is what the phone's address book calls the person
-- (address_book_at: as of when); the team's own name is never touched.
-- counted: counts towards the plan's contacts. An imported contact does not
-- until a message is exchanged with them through Messora.
ALTER TABLE contacts
    ADD COLUMN address_book_name text NOT NULL DEFAULT '',
    ADD COLUMN address_book_at   timestamptz,
    ADD COLUMN counted           boolean NOT NULL DEFAULT true;

-- squawk-ignore ban-drop-constraint
ALTER TABLE consent_events DROP CONSTRAINT consent_events_source_check;
ALTER TABLE consent_events ADD CONSTRAINT consent_events_source_check CHECK (source IN (
    'manual', 'bulk', 'api', 'import', 'keyword', 'meta_user_preferences', 'meta_error', 'automation', 'inbound',
    'imported_from_phone')) NOT VALID;

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION contact_quota_track() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NOT NEW.counted THEN
        RETURN NULL;
    END IF;
    INSERT INTO contact_quota_members (tenant_id, period_start, phone_hash)
    SELECT NEW.tenant_id, p.period_start, sha256(convert_to(coalesce(NEW.phone_e164, 'contact:' || NEW.id::text), 'UTF8'))
    FROM contact_quota_periods p
    WHERE p.tenant_id = NEW.tenant_id
    ORDER BY p.period_start DESC
    LIMIT 1
    ON CONFLICT DO NOTHING;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd
CREATE TRIGGER contacts_quota_track_counted
    AFTER UPDATE OF counted ON contacts
    FOR EACH ROW WHEN (NEW.counted AND NOT OLD.counted) EXECUTE FUNCTION contact_quota_track();

-- The import works on the kept events themselves. An imported one is
-- deleted at once; processed_at is no longer written. phase and chunk_order
-- are Meta's (history); next_item is how far a large event was imported;
-- one that failed keeps its reason and is tried again at retry_at.
ALTER TABLE coexistence_events
    -- squawk-ignore prefer-bigint-over-int
    ADD COLUMN phase       integer,
    -- squawk-ignore prefer-bigint-over-int
    ADD COLUMN chunk_order integer,
    -- squawk-ignore prefer-bigint-over-int
    ADD COLUMN next_item   integer NOT NULL DEFAULT 0,
    -- squawk-ignore prefer-bigint-over-int
    ADD COLUMN attempts    integer NOT NULL DEFAULT 0,
    ADD COLUMN retry_at    timestamptz,
    ADD COLUMN last_error  text;

-- One row per number: how far its import is. Its lock is what makes one
-- import per number run at a time. history is NULL until Meta sent a part
-- of the history or said that the business declined to share it.
CREATE TABLE coexistence_imports (
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    phone_number_id text NOT NULL, -- Meta's id
    history         text CHECK (history IN ('running', 'done', 'declined')),
    -- squawk-ignore prefer-bigint-over-int
    progress        integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100), -- Meta's percentage
    contacts        bigint NOT NULL DEFAULT 0,
    messages        bigint NOT NULL DEFAULT 0,
    skipped         bigint NOT NULL DEFAULT 0, -- of people who were deleted during the import
    finished_at     timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, phone_number_id)
);
ALTER TABLE coexistence_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE coexistence_imports FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON coexistence_imports USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- People deleted while a number's import is running: what is kept of the
-- import, or still comes, must not bring them back (docs/WHATSAPP.md "Phone
-- app data"). One row per phone, WhatsApp user id and username of theirs, as
-- an HMAC with a key only the server has: the row names nobody. The rows go
-- with the import, 38 days after the deletion at the latest.
CREATE TABLE coexistence_forgotten (
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    phone_number_id text NOT NULL, -- Meta's id, of the number that is imported
    identity_hash   bytea NOT NULL,
    forgotten_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, phone_number_id, identity_hash)
);
ALTER TABLE coexistence_forgotten ENABLE ROW LEVEL SECURITY;
ALTER TABLE coexistence_forgotten FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON coexistence_forgotten USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Deleted people still to be taken out of the raw webhooks in webhook_events
-- (whatsapp:webhook_cleanup, every 6 hours), named in the same way.
CREATE TABLE webhook_forget (
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    identity_hash bytea NOT NULL,
    requested_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, identity_hash)
);
ALTER TABLE webhook_forget ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_forget FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON webhook_forget USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- Down migrations intentionally drop what Up created. The old schema has no
-- word for these messages: the imported ones stay, under the nearest one.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS webhook_forget;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS coexistence_forgotten;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS coexistence_imports;
ALTER TABLE coexistence_events
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS phase,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS chunk_order,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS next_item,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS attempts,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS retry_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS last_error;
DROP TRIGGER IF EXISTS contacts_quota_track_counted ON contacts;
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION contact_quota_track() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO contact_quota_members (tenant_id, period_start, phone_hash)
    SELECT NEW.tenant_id, p.period_start, sha256(convert_to(coalesce(NEW.phone_e164, 'contact:' || NEW.id::text), 'UTF8'))
    FROM contact_quota_periods p
    WHERE p.tenant_id = NEW.tenant_id
    ORDER BY p.period_start DESC
    LIMIT 1
    ON CONFLICT DO NOTHING;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd
UPDATE consent_events SET source = 'import' WHERE source = 'imported_from_phone';
-- squawk-ignore ban-drop-constraint
ALTER TABLE consent_events DROP CONSTRAINT consent_events_source_check;
ALTER TABLE consent_events ADD CONSTRAINT consent_events_source_check CHECK (source IN (
    'manual', 'bulk', 'api', 'import', 'keyword', 'meta_user_preferences', 'meta_error', 'automation', 'inbound')) NOT VALID;
ALTER TABLE contacts
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS address_book_name,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS address_book_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS counted;
UPDATE messages SET source = CASE direction WHEN 'inbound' THEN 'webhook' ELSE 'api' END,
    sent_by = CASE WHEN sent_by = 'phone' THEN 'system' ELSE sent_by END
WHERE source IN ('phone', 'history') OR sent_by = 'phone';
-- squawk-ignore ban-drop-constraint
ALTER TABLE messages DROP CONSTRAINT messages_source_check;
ALTER TABLE messages ADD CONSTRAINT messages_source_check
    CHECK (source IN ('api', 'panel', 'webhook', 'campaign', 'automation', 'ai', 'partner')) NOT VALID;
-- squawk-ignore ban-drop-constraint
ALTER TABLE messages DROP CONSTRAINT messages_sent_by_check;
ALTER TABLE messages ADD CONSTRAINT messages_sent_by_check
    CHECK (sent_by IS NULL OR sent_by IN ('user', 'api_key', 'system', 'ai')) NOT VALID;
ALTER TABLE messages
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS edited_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS revoked_at;
