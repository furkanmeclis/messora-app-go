-- Merging two contacts that are one person, number changes, and the
-- "may be the same person" review items. The re-pointing of every table
-- that refers to a contact is in contacts/merge.go (mergeRepoints).

-- name: LockContactsForMerge :many
-- Both contacts of a merge, locked in id order.
SELECT * FROM contacts WHERE id = ANY(@ids::uuid[]) ORDER BY id FOR UPDATE;

-- name: ContactSnapshot :one
-- A contact's row as JSON (column names), kept in the merge's audit entry.
SELECT to_jsonb(c)::jsonb FROM contacts c WHERE c.id = @id;

-- name: CurrentTenantIs :one
SELECT coalesce(app_tenant_id() = @tenant_id::uuid, false)::boolean;

-- name: ClearContactPhone :exec
-- The phone goes elsewhere (a merge or a number change): the phone trigger
-- removes the contact's phone identity with it.
UPDATE contacts SET phone_e164 = NULL, wa_id = NULL, updated_at = now() WHERE id = @id;

-- name: SetContactPhone :exec
UPDATE contacts SET phone_e164 = sqlc.narg(phone_e164), wa_id = sqlc.narg(wa_id), updated_at = now() WHERE id = @id;

-- name: ClaimPhoneIdentity :exec
-- contacts.phone_e164 is the source of truth: the identity of a contact's
-- phone is its own, even when the trigger left it on another contact (a
-- number that changed hands).
INSERT INTO contact_identities (contact_id, kind, value)
VALUES (@contact_id, 'phone', @value)
ON CONFLICT (tenant_id, kind, value, coalesce(business_portfolio_id, '')) DO UPDATE SET contact_id = EXCLUDED.contact_id;

-- name: FindContactByPhoneIdentity :one
-- The contact a phone was an identity of (an old number after a number
-- change), for a phone no contact has as its phone.
SELECT contact_id FROM contact_identities WHERE kind = 'phone' AND value = @value AND business_portfolio_id IS NULL;

-- name: UpdateMergedContact :exec
UPDATE contacts SET
    name = @name, profile_name = @profile_name, email = sqlc.narg(email),
    var1 = sqlc.narg(var1), var2 = sqlc.narg(var2), var3 = sqlc.narg(var3), var4 = sqlc.narg(var4), var5 = sqlc.narg(var5),
    attributes = @attributes, contact_type = sqlc.narg(contact_type),
    last_inbound_at = sqlc.narg(last_inbound_at), automations_muted_until = sqlc.narg(automations_muted_until),
    opted_out_at = sqlc.narg(opted_out_at), opt_out_reason = sqlc.narg(opt_out_reason),
    marketing_consent = @marketing_consent, marketing_consent_at = sqlc.narg(marketing_consent_at),
    marketing_consent_source = sqlc.narg(marketing_consent_source), marketing_consent_reason = sqlc.narg(marketing_consent_reason),
    service_consent = @service_consent, service_consent_at = sqlc.narg(service_consent_at),
    service_consent_source = sqlc.narg(service_consent_source), service_consent_reason = sqlc.narg(service_consent_reason),
    meta_marketing_stopped_at = sqlc.narg(meta_marketing_stopped_at),
    undeliverable_at = sqlc.narg(undeliverable_at), undeliverable_code = sqlc.narg(undeliverable_code),
    ai_disabled = @ai_disabled, created_by_inbound_at = sqlc.narg(created_by_inbound_at),
    profile_status = sqlc.narg(profile_status), profile_progress = sqlc.narg(profile_progress),
    created_at = @created_at, updated_at = now()
WHERE id = @id;

-- name: ContactConversationsForUpdate :many
SELECT * FROM conversations WHERE contact_id = @contact_id ORDER BY id FOR UPDATE;

-- name: MoveConversationToContact :exec
UPDATE conversations SET contact_id = @contact_id, updated_at = now() WHERE id = @id;

-- name: FoldConversation :exec
-- Two conversations of one person on the same number become keep: open if
-- either is, the assignee of the one active last, the later last message.
UPDATE conversations k SET
    status = CASE WHEN k.status = 'open' OR d.status = 'open' THEN 'open' ELSE 'closed' END,
    closed_at = CASE WHEN k.status = 'open' OR d.status = 'open' THEN NULL ELSE greatest(k.closed_at, d.closed_at) END,
    assignee_id = CASE WHEN d.last_message_at > k.last_message_at THEN d.assignee_id ELSE k.assignee_id END,
    owner_type = CASE WHEN d.last_message_at > k.last_message_at THEN d.owner_type ELSE k.owner_type END,
    last_message_id = CASE WHEN d.last_message_at > k.last_message_at THEN d.last_message_id ELSE k.last_message_id END,
    last_message_at = greatest(k.last_message_at, d.last_message_at),
    last_inbound_at = greatest(k.last_inbound_at, d.last_inbound_at),
    unread_count = k.unread_count + d.unread_count,
    pending_handoff_id = coalesce(k.pending_handoff_id, d.pending_handoff_id),
    created_at = least(k.created_at, d.created_at),
    updated_at = now()
FROM conversations d
WHERE k.id = @keep_id AND d.id = @drop_id;

-- name: DeleteConversation :exec
DELETE FROM conversations WHERE id = @id;

-- ── Review items ────────────────────────────────────────────────────────────

-- name: CreateContactIdentityConflict :exec
-- An open item for the pair, unless one is open already.
INSERT INTO contact_identity_conflicts (contact_a, contact_b, reason)
VALUES (@contact_a, @contact_b, @reason)
ON CONFLICT (tenant_id, least(contact_a, contact_b), greatest(contact_a, contact_b)) WHERE resolved_at IS NULL DO NOTHING;

-- name: RepointContactIdentityConflicts :exec
-- The dropped contact's other open items move to the kept one (an item
-- that would pair keep with itself, or repeat an open pair, goes with the
-- dropped contact).
UPDATE contact_identity_conflicts x SET
    contact_a = CASE WHEN x.contact_a = @drop_id::uuid THEN @keep_id::uuid ELSE x.contact_a END,
    contact_b = CASE WHEN x.contact_b = @drop_id::uuid THEN @keep_id::uuid ELSE x.contact_b END
WHERE x.resolved_at IS NULL
  AND (x.contact_a = @drop_id::uuid OR x.contact_b = @drop_id::uuid)
  AND x.contact_a <> @keep_id::uuid AND x.contact_b <> @keep_id::uuid
  AND NOT EXISTS (
      SELECT 1 FROM contact_identity_conflicts y
      WHERE y.resolved_at IS NULL AND y.id <> x.id
        AND (y.contact_a = @keep_id::uuid OR y.contact_b = @keep_id::uuid)
        AND (y.contact_a IN (x.contact_a, x.contact_b) OR y.contact_b IN (x.contact_a, x.contact_b)));

-- name: GetContactIdentityConflict :one
SELECT * FROM contact_identity_conflicts WHERE id = @id;

-- name: LockOpenContactIdentityConflict :one
SELECT * FROM contact_identity_conflicts WHERE id = @id AND resolved_at IS NULL FOR UPDATE;

-- name: ResolveContactIdentityConflict :exec
UPDATE contact_identity_conflicts SET resolved_at = now(), resolution = @resolution, resolved_by = sqlc.narg(resolved_by)
WHERE id = @id AND resolved_at IS NULL;

-- name: ListOpenContactIdentityConflicts :many
SELECT x.id, x.reason, x.created_at,
       a.id AS a_id, a.name AS a_name, a.profile_name AS a_profile_name, coalesce(a.phone_e164, '')::text AS a_phone, a.created_at AS a_created_at,
       b.id AS b_id, b.name AS b_name, b.profile_name AS b_profile_name, coalesce(b.phone_e164, '')::text AS b_phone, b.created_at AS b_created_at
FROM contact_identity_conflicts x
JOIN contacts a ON a.id = x.contact_a
JOIN contacts b ON b.id = x.contact_b
WHERE x.resolved_at IS NULL
ORDER BY x.created_at DESC, x.id DESC
LIMIT @lim;
