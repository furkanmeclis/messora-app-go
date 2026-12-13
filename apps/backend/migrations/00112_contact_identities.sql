-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '10min';

-- The ways WhatsApp names a person: their phone number, their business-
-- scoped user id (BSUID) and its parent, and their username. A BSUID is
-- only unique within one Meta business portfolio, and a company may connect
-- numbers of several portfolios, so BSUIDs carry the portfolio they came
-- from; phones and usernames do not (business_portfolio_id stays NULL).
--
-- contacts.phone_e164 stays the contact's primary phone and becomes
-- optional: a contact known only by a BSUID or username has none. Queries
-- that create such a contact insert its identity in the same statement, so
-- every contact has a phone or an identity.
--
-- The phone identity mirrors contacts.phone_e164 through triggers, so every
-- way a contact is created (inbound, imports, the API, tests) records it.
CREATE TABLE contact_identities (
    id                    uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id             uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    contact_id            uuid NOT NULL,
    kind                  text NOT NULL CHECK (kind IN ('phone', 'bsuid', 'parent_bsuid', 'username')),
    value                 text NOT NULL CHECK (length(value) BETWEEN 1 AND 200),
    business_portfolio_id text CHECK (business_portfolio_id IS NULL OR (kind IN ('bsuid', 'parent_bsuid') AND length(business_portfolio_id) BETWEEN 1 AND 64)),
    created_at            timestamptz NOT NULL DEFAULT now(),
    -- A BSUID is only meaningful with its portfolio, and has Meta's shape
    -- (country code, optional ENT. for a parent id, then the id).
    CONSTRAINT contact_identities_bsuid_portfolio CHECK (kind NOT IN ('bsuid', 'parent_bsuid') OR business_portfolio_id IS NOT NULL),
    CONSTRAINT contact_identities_bsuid_format CHECK (kind NOT IN ('bsuid', 'parent_bsuid') OR value ~ '^[A-Z]{2}\.(ENT\.)?[A-Za-z0-9]{1,128}$'),
    CONSTRAINT contact_identities_contact_fkey FOREIGN KEY (tenant_id, contact_id) REFERENCES contacts (tenant_id, id) ON DELETE CASCADE
);
-- One owner per identity: the same BSUID in another portfolio is another
-- person.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX contact_identities_value_key ON contact_identities (tenant_id, kind, value, coalesce(business_portfolio_id, ''));
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX contact_identities_contact_idx ON contact_identities (contact_id);

ALTER TABLE contact_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_identities FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contact_identities USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- A phone once per company, and none at all for a contact known only by
-- its WhatsApp ids. Built under a temporary name now (SHARE lock: reads go
-- on); the old constraint is swapped for it at the end, so the ACCESS
-- EXCLUSIVE steps come last. ON CONFLICT on the phone names the predicate:
-- ON CONFLICT (tenant_id, phone_e164) WHERE phone_e164 IS NOT NULL.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX contacts_phone_e164_partial_key ON contacts (tenant_id, phone_e164) WHERE phone_e164 IS NOT NULL;

-- New contacts record their phone identity (one statement, so imports pay
-- one insert per batch). A phone already recorded for another contact (a
-- number that changed hands) is left to the merge review.
-- +goose StatementBegin
CREATE FUNCTION contact_phone_identity_ins() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO contact_identities (tenant_id, contact_id, kind, value)
    SELECT tenant_id, id, 'phone', phone_e164 FROM new_rows WHERE phone_e164 IS NOT NULL
    ON CONFLICT (tenant_id, kind, value, coalesce(business_portfolio_id, '')) DO NOTHING;
    RETURN NULL;
END $$;
-- +goose StatementEnd

-- An edited phone moves the contact's phone identity with it (a corrected
-- typo must not keep matching the wrong number). A number change keeps
-- the old number by inserting it again afterwards.
-- +goose StatementBegin
CREATE FUNCTION contact_phone_identity_upd() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.phone_e164 IS NOT NULL THEN
        DELETE FROM contact_identities
        WHERE tenant_id = OLD.tenant_id AND contact_id = OLD.id AND kind = 'phone' AND value = OLD.phone_e164;
    END IF;
    IF NEW.phone_e164 IS NOT NULL THEN
        INSERT INTO contact_identities (tenant_id, contact_id, kind, value)
        VALUES (NEW.tenant_id, NEW.id, 'phone', NEW.phone_e164)
        ON CONFLICT (tenant_id, kind, value, coalesce(business_portfolio_id, '')) DO NOTHING;
    END IF;
    RETURN NULL;
END $$;
-- +goose StatementEnd

CREATE TRIGGER phone_identity_ins AFTER INSERT ON contacts REFERENCING NEW TABLE AS new_rows
    FOR EACH STATEMENT EXECUTE FUNCTION contact_phone_identity_ins();
CREATE TRIGGER phone_identity_upd AFTER UPDATE OF phone_e164 ON contacts
    FOR EACH ROW WHEN (OLD.phone_e164 IS DISTINCT FROM NEW.phone_e164) EXECUTE FUNCTION contact_phone_identity_upd();

-- Every existing contact has a phone: one phone identity each.
INSERT INTO contact_identities (tenant_id, contact_id, kind, value)
SELECT tenant_id, id, 'phone', phone_e164 FROM contacts WHERE phone_e164 IS NOT NULL
ON CONFLICT (tenant_id, kind, value, coalesce(business_portfolio_id, '')) DO NOTHING;

-- Last, the steps that take ACCESS EXCLUSIVE on contacts.
-- squawk-ignore ban-drop-constraint
ALTER TABLE contacts DROP CONSTRAINT contacts_phone_e164_key;
-- The index takes over the dropped constraint's name; nothing refers to
-- the temporary one.
-- squawk-ignore renaming-object
ALTER INDEX contacts_phone_e164_partial_key RENAME TO contacts_phone_e164_key;
-- Deliberate: Go reads it through db.Contact.Phone() ("" when NULL) and
-- read queries through coalesce(phone_e164, '').
-- squawk-ignore ban-drop-not-null
ALTER TABLE contacts ALTER COLUMN phone_e164 DROP NOT NULL;

-- +goose Down
-- Down migrations intentionally drop what Up created. Contacts without a
-- phone cannot survive NOT NULL; they go with their messages.
DELETE FROM contacts WHERE phone_e164 IS NULL;
DROP TRIGGER IF EXISTS phone_identity_upd ON contacts;
DROP TRIGGER IF EXISTS phone_identity_ins ON contacts;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS contact_phone_identity_upd();
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS contact_phone_identity_ins();
-- squawk-ignore adding-not-nullable-field
ALTER TABLE contacts ALTER COLUMN phone_e164 SET NOT NULL;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS contacts_phone_e164_key;
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX contacts_phone_e164_key ON contacts (tenant_id, phone_e164);
-- squawk-ignore disallowed-unique-constraint
ALTER TABLE contacts ADD CONSTRAINT contacts_phone_e164_key UNIQUE USING INDEX contacts_phone_e164_key;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS contact_identities;
