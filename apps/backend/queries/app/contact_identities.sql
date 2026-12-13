-- The ways WhatsApp names a contact (phone, BSUID, parent BSUID, username).
-- Phone identities follow contacts.phone_e164 through triggers; the others
-- are recorded here. business_portfolio_id is set for BSUIDs only.

-- name: FindContactByIdentity :one
SELECT contact_id FROM contact_identities
WHERE kind = @kind AND value = @value AND coalesce(business_portfolio_id, '') = coalesce(sqlc.narg(business_portfolio_id)::text, '');

-- name: AddContactIdentity :one
-- Records an identity of a contact. It returns the contact that owns the
-- identity: the given one, or another contact that already has it (the
-- caller decides whether that is a merge).
WITH ins AS (
    INSERT INTO contact_identities (contact_id, kind, value, business_portfolio_id)
    VALUES (@contact_id, @kind, @value, sqlc.narg(business_portfolio_id))
    ON CONFLICT (tenant_id, kind, value, coalesce(business_portfolio_id, '')) DO NOTHING
    RETURNING contact_id
)
SELECT contact_id FROM ins
UNION ALL
SELECT ci.contact_id FROM contact_identities ci
WHERE NOT EXISTS (SELECT 1 FROM ins)
  AND ci.kind = @kind AND ci.value = @value
  AND coalesce(ci.business_portfolio_id, '') = coalesce(sqlc.narg(business_portfolio_id)::text, '');

-- name: CreateContactWithIdentity :one
-- A contact WhatsApp names only by a user id or username: no phone, the
-- identity inserted in the same statement, so no contact is left with
-- neither. Returns the new contact's id; fails on a duplicate identity, so
-- look it up first.
WITH c AS (
    INSERT INTO contacts (wa_id, profile_name, created_by_inbound_at, profile_status)
    VALUES (NULL, @profile_name, now(), 'new')
    RETURNING id
), i AS (
    INSERT INTO contact_identities (contact_id, kind, value, business_portfolio_id)
    SELECT c.id, @kind, @value, sqlc.narg(business_portfolio_id) FROM c
)
SELECT id FROM c;

-- name: ListContactIdentities :many
SELECT * FROM contact_identities WHERE contact_id = @contact_id ORDER BY kind, created_at;

-- name: SetContactPhoneFromWhatsApp :exec
-- The phone WhatsApp reported for a contact known by its BSUID: filled in,
-- or changed when the person moved to another number (the caller keeps
-- the old one as an identity).
UPDATE contacts SET phone_e164 = @phone_e164::text, wa_id = coalesce(sqlc.narg(wa_id), wa_id), updated_at = now()
WHERE id = @id;

-- name: RefreshInboundContactProfile :exec
-- The WhatsApp profile name of a contact found by its BSUID (the phone
-- path does this in UpsertInboundContact).
UPDATE contacts SET profile_name = @profile_name, updated_at = now()
WHERE id = @id AND @profile_name::text <> '' AND profile_name IS DISTINCT FROM @profile_name::text;

-- name: LockContactIdentity :exec
-- Serialises the webhooks of one person (key: their parent BSUID, BSUID,
-- phone or username) until the transaction ends, so two messages processed
-- at once do not create two contacts.
SELECT pg_advisory_xact_lock(hashtextextended('messora.contact_identity:' || app_tenant_id()::text || ':' || @key::text, 0));
