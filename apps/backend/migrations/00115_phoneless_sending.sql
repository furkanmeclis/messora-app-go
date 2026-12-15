-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Sending to contacts WhatsApp only names by a user id (BSUID) or a
-- username: they have no phone number (contacts.phone_e164 is NULL).

-- The user id shown for a contact: its newest BSUID, else its newest
-- parent one, '' when it has none.
-- +goose StatementBegin
CREATE FUNCTION contact_wa_user_id(contact uuid) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce((SELECT i.value FROM contact_identities i
        WHERE i.contact_id = contact AND i.kind IN ('bsuid', 'parent_bsuid')
        ORDER BY (i.kind = 'bsuid') DESC, i.created_at DESC, i.id DESC LIMIT 1), '');
$$;
-- +goose StatementEnd

-- The contact's newest username (without "@"), '' when it has none.
-- +goose StatementBegin
CREATE FUNCTION contact_wa_username(contact uuid) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce((SELECT i.value FROM contact_identities i
        WHERE i.contact_id = contact AND i.kind = 'username'
        ORDER BY i.created_at DESC, i.id DESC LIMIT 1), '');
$$;
-- +goose StatementEnd

-- The user id a number of portfolio can send to: a BSUID only means
-- something to the business portfolio it came from. '' when there is none.
-- +goose StatementBegin
CREATE FUNCTION contact_send_user_id(contact uuid, portfolio text) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce((SELECT i.value FROM contact_identities i
        WHERE i.contact_id = contact AND i.kind IN ('bsuid', 'parent_bsuid') AND i.business_portfolio_id = portfolio
        ORDER BY (i.kind = 'bsuid') DESC, i.created_at DESC, i.id DESC LIMIT 1), '');
$$;
-- +goose StatementEnd

-- Campaign recipients without a phone: NULL. UNIQUE (campaign_id,
-- phone_e164) stays for the others (NULLs never collide); the version
-- running during a deploy keeps its ON CONFLICT target.
-- squawk-ignore ban-drop-not-null
ALTER TABLE campaign_recipients ALTER COLUMN phone_e164 DROP NOT NULL;
-- Finds a recipient without a phone (InsertRecipient adds a contact once).
-- Not unique: a merge may leave one contact in a campaign twice. It is
-- empty now, so it is built in one quick scan.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX campaign_recipients_no_phone_idx ON campaign_recipients (campaign_id, contact_id) WHERE phone_e164 IS NULL;

-- Partner opt-outs are kept by phone number. A stop word from someone
-- without one is kept by contact, and holds for the phone the contact may
-- get later.
CREATE TABLE partner_contact_opt_outs (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    contact_id  uuid NOT NULL,
    reason      text NOT NULL DEFAULT '' CHECK (length(reason) <= 500),
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT partner_contact_opt_outs_contact_fkey FOREIGN KEY (tenant_id, contact_id) REFERENCES contacts (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT partner_contact_opt_outs_key UNIQUE (tenant_id, contact_id)
);
ALTER TABLE partner_contact_opt_outs ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_contact_opt_outs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON partner_contact_opt_outs USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The contact quota counts a contact without a phone by its id (the hash
-- of NULL is NULL, which refused the contact and lost its message).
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

-- A contact is found by its username: a new, moved (merge) or removed one
-- indexes the contact again. Phones are the contact's own trigger's.
-- +goose StatementBegin
CREATE FUNCTION search_queue_usernames() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        INSERT INTO search_outbox (tenant_id, entity, entity_id)
        SELECT DISTINCT o.tenant_id, 'contact', o.contact_id FROM old_rows o WHERE o.kind = 'username'
        ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now();
    ELSE
        INSERT INTO search_outbox (tenant_id, entity, entity_id)
        SELECT DISTINCT n.tenant_id, 'contact', n.contact_id FROM new_rows n WHERE n.kind = 'username'
        ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now();
    END IF;
    RETURN NULL;
END $$;
-- +goose StatementEnd
CREATE TRIGGER search_ins AFTER INSERT ON contact_identities REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue_usernames();
CREATE TRIGGER search_upd AFTER UPDATE ON contact_identities REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue_usernames();
CREATE TRIGGER search_del AFTER DELETE ON contact_identities REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue_usernames();

-- +goose Down
-- Down migrations intentionally drop what Up created.
DROP TRIGGER IF EXISTS search_del ON contact_identities;
DROP TRIGGER IF EXISTS search_upd ON contact_identities;
DROP TRIGGER IF EXISTS search_ins ON contact_identities;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS search_queue_usernames();
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION contact_quota_track() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO contact_quota_members (tenant_id, period_start, phone_hash)
    SELECT NEW.tenant_id, p.period_start, sha256(convert_to(NEW.phone_e164, 'UTF8'))
    FROM contact_quota_periods p
    WHERE p.tenant_id = NEW.tenant_id
    ORDER BY p.period_start DESC
    LIMIT 1
    ON CONFLICT DO NOTHING;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS partner_contact_opt_outs;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS campaign_recipients_no_phone_idx;
-- The old schema cannot hold recipients without a phone.
DELETE FROM campaign_recipients WHERE phone_e164 IS NULL;
-- squawk-ignore adding-not-nullable-field
ALTER TABLE campaign_recipients ALTER COLUMN phone_e164 SET NOT NULL;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS contact_send_user_id(uuid, text);
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS contact_wa_username(uuid);
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS contact_wa_user_id(uuid);
