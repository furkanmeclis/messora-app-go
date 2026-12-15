-- The ways WhatsApp names a contact (phone, BSUID, parent BSUID, username).
-- Phone identities follow contacts.phone_e164 through triggers; the others
-- are recorded here. business_portfolio_id is set for BSUIDs only.

-- name: FindContactByIdentity :one
SELECT contact_id FROM contact_identities
WHERE kind = @kind AND value = @value AND coalesce(business_portfolio_id, '') = coalesce(sqlc.narg(business_portfolio_id)::text, '');

-- name: AddContactIdentity :one
-- Records an identity of a contact. It returns the contact that owns the
-- identity: the given one, or another contact that already has it (the
-- caller decides whether that is a merge). seen: the person uses it now, so
-- it becomes the one shown and sent to; nothing is written when it is that
-- one already.
WITH ins AS (
    INSERT INTO contact_identities (contact_id, kind, value, business_portfolio_id)
    VALUES (@contact_id, @kind, @value, sqlc.narg(business_portfolio_id))
    ON CONFLICT (tenant_id, kind, value, coalesce(business_portfolio_id, '')) DO NOTHING
    RETURNING contact_id
), seen AS (
    UPDATE contact_identities ci SET last_seen_at = clock_timestamp()
    WHERE @seen::bool AND ci.contact_id = @contact_id AND ci.kind = @kind AND ci.value = @value
      AND coalesce(ci.business_portfolio_id, '') = coalesce(sqlc.narg(business_portfolio_id)::text, '')
      AND ci.id <> (SELECT n.id FROM contact_identities n
          WHERE n.contact_id = ci.contact_id AND n.kind = ci.kind AND coalesce(n.business_portfolio_id, '') = coalesce(ci.business_portfolio_id, '')
          ORDER BY coalesce(n.last_seen_at, n.created_at) DESC, n.id DESC LIMIT 1)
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
-- Fails (42501) when no tenant is set rather than locking nothing.
SELECT contact_identity_lock(@key::text);

-- name: ContactWhatsAppIDs :many
-- The user id and username shown for contacts ('' when there is none).
SELECT c.id, contact_wa_user_id(c.id)::text AS wa_user_id, contact_wa_username(c.id)::text AS wa_username
FROM contacts c WHERE c.id = ANY (@ids::uuid[]);

-- name: ContactSendUserID :one
-- The user id a number of the account can send to, '' when the contact has
-- none of the account's business portfolio.
SELECT coalesce(contact_send_user_id(@contact_id::uuid, a.business_portfolio_id), '')::text
FROM whatsapp_accounts a WHERE a.id = @account_id;
