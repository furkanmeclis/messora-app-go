-- Merging two contacts that are one person, number changes, and the
-- "may be the same person" review items. The re-pointing of every table
-- that refers to a contact is in contacts/merge.go (mergeRepoints).

-- name: LockContactsForMerge :many
-- Both contacts of a merge, locked in id order.
SELECT * FROM contacts WHERE id = ANY(@ids::uuid[]) ORDER BY id FOR UPDATE;

-- name: ContactSnapshot :one
-- A contact's row as JSON (column names), kept in contact_merge_snapshots.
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
    name = @name, profile_name = @profile_name, address_book_name = @address_book_name, address_book_at = sqlc.narg(address_book_at),
    counted = @counted, import_id = sqlc.narg(import_id), email = sqlc.narg(email),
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

-- name: ConversationSnapshot :one
-- A conversation's row as JSON (column names), kept in contact_merge_snapshots.
SELECT to_jsonb(c)::jsonb FROM conversations c WHERE c.id = @id;

-- name: RecordContactMergeMove :exec
-- Which rows of a table a merge moved off from_id (the dropped contact or
-- a folded conversation).
INSERT INTO contact_merge_moves (merge_id, from_id, table_name, row_ids) VALUES (@merge_id, @from_id, @table_name, @row_ids::uuid[]);

-- name: RecordContactMergeSnapshot :exec
-- The personal values a merge or number change replaced, kept with the
-- surviving contact (never in the audit log).
INSERT INTO contact_merge_snapshots (contact_id, kind, merge_id, data) VALUES (@contact_id, @kind, sqlc.narg(merge_id), @data);

-- name: FoldConversation :exec
-- Two conversations of one person on the same number become keep: open if
-- either is, the assignee, owner and pending handoff of the one active
-- last, the later last message.
UPDATE conversations k SET
    status = CASE WHEN k.status = 'open' OR d.status = 'open' THEN 'open' ELSE 'closed' END,
    closed_at = CASE WHEN k.status = 'open' OR d.status = 'open' THEN NULL ELSE greatest(k.closed_at, d.closed_at) END,
    assignee_id = CASE WHEN d.last_message_at > k.last_message_at THEN d.assignee_id ELSE k.assignee_id END,
    owner_type = CASE WHEN d.last_message_at > k.last_message_at THEN d.owner_type ELSE k.owner_type END,
    last_message_id = CASE WHEN d.last_message_at > k.last_message_at THEN d.last_message_id ELSE k.last_message_id END,
    last_message_at = greatest(k.last_message_at, d.last_message_at),
    last_inbound_at = greatest(k.last_inbound_at, d.last_inbound_at),
    waiting_since = CASE WHEN d.last_message_at > k.last_message_at THEN d.waiting_since ELSE k.waiting_since END,
    no_reply_at = CASE WHEN d.last_message_at > k.last_message_at THEN d.no_reply_at ELSE k.no_reply_at END,
    no_reply_from = CASE WHEN d.last_message_at > k.last_message_at THEN d.no_reply_from ELSE k.no_reply_from END,
    unread_count = k.unread_count + d.unread_count,
    pending_handoff_id = CASE WHEN d.last_message_at > k.last_message_at THEN d.pending_handoff_id ELSE k.pending_handoff_id END,
    -- Who wrote in either silenced the automatic replies.
    automatic_replies_paused_at = coalesce(k.automatic_replies_paused_at, d.automatic_replies_paused_at),
    created_at = least(k.created_at, d.created_at),
    updated_at = now()
FROM conversations d
WHERE k.id = @keep_id AND d.id = @drop_id;

-- name: DeleteConversation :exec
DELETE FROM conversations WHERE id = @id;

-- ── Review items ────────────────────────────────────────────────────────────

-- name: CreateContactIdentityConflict :exec
-- An open item for the pair, unless one is open already or a member said
-- they are different people.
INSERT INTO contact_identity_conflicts (contact_a, contact_b, reason)
SELECT @contact_a::uuid, @contact_b::uuid, @reason::text
WHERE NOT EXISTS (
    SELECT 1 FROM contact_identity_conflicts x
    WHERE x.resolved_at IS NOT NULL
      AND (x.contact_a, x.contact_b) IN ((@contact_a::uuid, @contact_b::uuid), (@contact_b::uuid, @contact_a::uuid)))
ON CONFLICT (tenant_id, least(contact_a, contact_b), greatest(contact_a, contact_b)) WHERE resolved_at IS NULL DO NOTHING;

-- name: ContactsContradict :one
-- Whether two contacts cannot be merged on a payload's word: both have a
-- phone, the pair has a review item (open, or dismissed as different
-- people), or they have different user ids of one kind in one business
-- portfolio. explained_ids are ids of b whose difference the payload
-- itself explains (user_changed_user_id).
SELECT (
    (SELECT count(*) FROM contacts c WHERE c.id IN (@contact_a::uuid, @contact_b::uuid) AND c.phone_e164 IS NOT NULL) = 2
    OR EXISTS (
        SELECT 1 FROM contact_identity_conflicts x
        WHERE (x.contact_a, x.contact_b) IN ((@contact_a::uuid, @contact_b::uuid), (@contact_b::uuid, @contact_a::uuid)))
    OR EXISTS (
        SELECT 1 FROM contact_identities i
        JOIN contact_identities j ON j.kind = i.kind AND j.business_portfolio_id = i.business_portfolio_id AND j.value <> i.value
        WHERE i.contact_id = @contact_a::uuid AND j.contact_id = @contact_b::uuid
          AND i.kind IN ('bsuid', 'parent_bsuid') AND j.value <> ALL (@explained_ids::text[]))
)::boolean;

-- name: ContactHasOtherUserID :one
-- Whether the contact is known in the portfolio by a user id other than
-- the given ones ('' = the payload named none of that kind).
SELECT EXISTS (
    SELECT 1 FROM contact_identities i
    WHERE i.contact_id = @contact_id AND i.business_portfolio_id = @business_portfolio_id::text
      AND ((i.kind = 'bsuid' AND @bsuid::text <> '' AND i.value <> @bsuid::text)
        OR (i.kind = 'parent_bsuid' AND @parent_bsuid::text <> '' AND i.value <> @parent_bsuid::text)));

-- name: ContactHasOpenNumberChange :one
SELECT EXISTS (SELECT 1 FROM contact_identity_conflicts x
    WHERE x.resolved_at IS NULL AND x.reason = 'number_change' AND (x.contact_a = @contact_id::uuid OR x.contact_b = @contact_id::uuid));

-- name: SkipRepeatedCampaignRecipients :many
-- After a merge a contact can be in one campaign twice: a row still to be
-- sent is skipped when another one was or will be sent to them (first the
-- sent, then the one waiting for a resend, then the older one).
UPDATE campaign_recipients r SET state = 'skipped', skip_reason = 'contact_merged', next_attempt_at = NULL, updated_at = now()
WHERE r.contact_id = @contact_id::uuid AND r.state IN ('pending', 'retry')
  AND EXISTS (
      SELECT 1 FROM campaign_recipients o
      WHERE o.campaign_id = r.campaign_id AND o.contact_id = r.contact_id AND o.id <> r.id
        AND ((o.state = 'queued' AND coalesce(o.msg_status, 'pending') NOT IN ('failed', 'skipped', 'cancelled'))
          OR (o.state = 'retry' AND r.state = 'pending')
          OR (o.state = r.state AND o.id < r.id)))
RETURNING r.id;

-- name: RecipientRepeated :one
-- Whether a recipient about to be queued is in the campaign twice (its
-- contact was merged) and the other row's message was or will be sent, or
-- the other row waits for a resend and this one was never tried. Found
-- through the contact's messages, which are indexed.
SELECT EXISTS (
    SELECT 1 FROM messages m
    JOIN campaign_recipients o ON o.message_id = m.id AND o.campaign_id = m.campaign_id
    WHERE m.contact_id = @contact_id AND m.campaign_id = @campaign_id AND o.id <> @id
      AND ((o.state = 'queued' AND coalesce(o.msg_status, 'pending') NOT IN ('failed', 'skipped', 'cancelled'))
        OR (o.state = 'retry' AND @state::text = 'pending')));

-- name: CampaignMessageContact :one
SELECT contact_id FROM messages WHERE id = @id AND campaign_id IS NOT NULL;

-- name: CampaignMessageRepeated :one
-- Whether a queued campaign message must give way to another one of the
-- same campaign to the same contact (they were merged after both were
-- queued): one already handed to Meta, else the one of the older recipient
-- row. Called with the contact's lock held (messaging.claim), so two
-- workers cannot each give way to the other.
SELECT EXISTS (
    SELECT 1 FROM messages m
    JOIN campaign_recipients r ON r.message_id = m.id AND r.campaign_id = m.campaign_id
    JOIN messages om ON om.contact_id = m.contact_id AND om.campaign_id = m.campaign_id AND om.id <> m.id
    JOIN campaign_recipients o ON o.message_id = om.id AND o.campaign_id = om.campaign_id
    WHERE m.id = @id AND (m.status = 'pending' OR (m.status = 'deferred' AND m.next_attempt_at <= now()))
      AND r.state = 'queued' AND o.state = 'queued'
      AND (om.status IN ('sending', 'unknown', 'sent', 'delivered', 'read')
        OR (om.status IN ('pending', 'held', 'deferred') AND o.id < r.id)));

-- name: CancelRepeatedCampaignMessage :exec
UPDATE messages SET status = 'cancelled', failure_class = 'cancelled', next_attempt_at = NULL, updated_at = now()
WHERE id = @id AND status IN ('pending', 'deferred', 'held');

-- name: SkipRepeatedMessageRecipient :exec
UPDATE campaign_recipients SET state = 'skipped', skip_reason = 'contact_merged', next_attempt_at = NULL, updated_at = now()
WHERE message_id = @message_id AND state = 'queued';

-- name: MoveUsernameIdentity :exec
-- Usernames can be given up and taken by someone else: it belongs to the
-- person who writes with it now.
UPDATE contact_identities SET contact_id = @contact_id, last_seen_at = clock_timestamp() WHERE kind = 'username' AND value = @value;

-- name: RepointContactIdentityConflicts :exec
-- The dropped contact's other items move to the kept one, answered ones
-- too. One that would pair keep with itself goes with the dropped contact,
-- as does an open one whose exact pair (keep, other) is open already.
UPDATE contact_identity_conflicts x SET
    contact_a = CASE WHEN x.contact_a = @drop_id::uuid THEN @keep_id::uuid ELSE x.contact_a END,
    contact_b = CASE WHEN x.contact_b = @drop_id::uuid THEN @keep_id::uuid ELSE x.contact_b END
WHERE (x.contact_a = @drop_id::uuid OR x.contact_b = @drop_id::uuid)
  AND x.contact_a <> @keep_id::uuid AND x.contact_b <> @keep_id::uuid
  AND (x.resolved_at IS NOT NULL OR NOT EXISTS (
      SELECT 1 FROM contact_identity_conflicts y
      WHERE y.resolved_at IS NULL
        AND ((y.contact_a = @keep_id::uuid AND y.contact_b = CASE WHEN x.contact_a = @drop_id::uuid THEN x.contact_b ELSE x.contact_a END)
          OR (y.contact_b = @keep_id::uuid AND y.contact_a = CASE WHEN x.contact_a = @drop_id::uuid THEN x.contact_b ELSE x.contact_a END))));

-- name: GetContactIdentityConflict :one
SELECT * FROM contact_identity_conflicts WHERE id = @id;

-- name: LockOpenContactIdentityConflict :one
SELECT * FROM contact_identity_conflicts WHERE id = @id AND resolved_at IS NULL FOR UPDATE;

-- name: ResolveContactIdentityConflict :exec
UPDATE contact_identity_conflicts SET resolved_at = now(), resolution = @resolution, resolved_by = sqlc.narg(resolved_by)
WHERE id = @id AND resolved_at IS NULL;

-- name: ListOpenContactIdentityConflicts :many
SELECT x.id, x.reason, x.created_at,
       a.id AS a_id, a.name AS a_name, a.profile_name AS a_profile_name, coalesce(a.phone_e164, '')::text AS a_phone, contact_wa_user_id(a.id)::text AS a_wa_user_id, contact_wa_username(a.id)::text AS a_wa_username, a.created_at AS a_created_at,
       b.id AS b_id, b.name AS b_name, b.profile_name AS b_profile_name, coalesce(b.phone_e164, '')::text AS b_phone, contact_wa_user_id(b.id)::text AS b_wa_user_id, contact_wa_username(b.id)::text AS b_wa_username, b.created_at AS b_created_at
FROM contact_identity_conflicts x
JOIN contacts a ON a.id = x.contact_a
JOIN contacts b ON b.id = x.contact_b
WHERE x.resolved_at IS NULL
ORDER BY x.created_at DESC, x.id DESC
LIMIT @lim;
