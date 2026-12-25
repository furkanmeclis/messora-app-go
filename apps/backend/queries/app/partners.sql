-- Notification providers (internal/modules/partners, docs/PARTNERS.md).
-- Applications are platform data (the platform role); sub-customers, the
-- credit ledger and the tariff belong to the provider's workspace
-- (row-level security).

-- ── Applications ───────────────────────────────────────────────────────────

-- name: InsertPartnerApplication :one
INSERT INTO partner_applications (reference, company, contact_name, email, phone, website, expected_monthly_messages,
    use_case, locale, consents, attribution, source_page, submitted_ip, submitted_user_agent)
VALUES (@reference, @company, @contact_name, @email, @phone, @website, @expected_monthly_messages,
    @use_case, @locale, @consents, @attribution, @source_page, sqlc.narg(submitted_ip), @submitted_user_agent)
ON CONFLICT (lower(email)) WHERE status = 'pending' DO NOTHING
RETURNING *;

-- name: GetPendingPartnerApplicationByEmail :one
SELECT * FROM partner_applications WHERE lower(email) = lower(@email) AND status = 'pending';

-- name: InsertPartnerApplicationEvent :exec
INSERT INTO partner_application_events (application_id, event, actor_kind, actor_id, actor_name, note)
VALUES (@application_id, @event, @actor_kind, sqlc.narg(actor_id), @actor_name, @note);

-- name: ListPartnerApplicationEvents :many
SELECT * FROM partner_application_events WHERE application_id = @application_id ORDER BY created_at, id;

-- name: ListPartnerApplications :many
SELECT sqlc.embed(a), t.name AS tenant_name, t.slug AS tenant_slug
FROM partner_applications a
LEFT JOIN tenants t ON t.id = a.tenant_id
WHERE (sqlc.narg(status)::text IS NULL OR a.status = sqlc.narg(status)::text)
  AND (sqlc.narg(q)::text IS NULL OR a.company ILIKE '%' || sqlc.narg(q)::text || '%'
       OR a.email ILIKE '%' || sqlc.narg(q)::text || '%' OR a.contact_name ILIKE '%' || sqlc.narg(q)::text || '%'
       OR a.reference ILIKE '%' || sqlc.narg(q)::text || '%')
ORDER BY a.created_at DESC, a.id DESC
LIMIT 500;

-- name: CountPartnerApplicationsByStatus :many
SELECT status, count(*) AS n FROM partner_applications GROUP BY status;

-- name: GetPartnerApplication :one
SELECT sqlc.embed(a), t.name AS tenant_name, t.slug AS tenant_slug
FROM partner_applications a
LEFT JOIN tenants t ON t.id = a.tenant_id
WHERE a.id = @id;

-- name: GetPartnerApplicationForUpdate :one
SELECT * FROM partner_applications WHERE id = @id FOR UPDATE;

-- name: DecidePartnerApplication :one
UPDATE partner_applications SET status = @status, tenant_id = sqlc.narg(tenant_id), workspace_mode = sqlc.narg(workspace_mode),
    plan_key = sqlc.narg(plan_key), decided_by = sqlc.narg(decided_by), decided_at = now(), decision_reason = @decision_reason,
    updated_at = now()
WHERE id = @id AND status = 'pending'
RETURNING *;

-- name: ListOwnedWorkspacesByEmail :many
-- The workspaces the account with this address owns (an approval may
-- enable one of them instead of opening a new one).
SELECT t.id, t.name, t.slug, t.plan_key, t.status
FROM users u
JOIN tenant_memberships m ON m.user_id = u.id AND m.status = 'active'
JOIN roles r ON r.id = m.role_id AND r.key = 'owner'
JOIN tenants t ON t.id = m.tenant_id
WHERE lower(u.email) = lower(@email) AND t.status = 'active'
ORDER BY t.created_at;

-- ── Sub-customers ──────────────────────────────────────────────────────────

-- name: InsertPartnerCustomer :one
INSERT INTO partner_customers (external_id, name, display_name, contact_name, contact_email, contact_phone, status, metadata)
VALUES (@external_id, @name, @display_name, sqlc.narg(contact_name), sqlc.narg(contact_email), sqlc.narg(contact_phone),
    @status, @metadata)
ON CONFLICT (tenant_id, external_id) DO NOTHING
RETURNING *;

-- name: GetPartnerCustomer :one
SELECT * FROM partner_customers WHERE id = @id;

-- name: GetPartnerCustomerByExternalID :one
SELECT * FROM partner_customers WHERE external_id = @external_id;

-- name: LockPartnerCustomer :one
-- Every change of a customer's credits locks the customer first, so the
-- ledger's operations on one customer run one after the other.
SELECT * FROM partner_customers WHERE id = @id FOR UPDATE;

-- name: ListPartnerCustomers :many
SELECT * FROM partner_customers
WHERE (sqlc.narg(status)::text IS NULL OR status = sqlc.narg(status)::text)
  AND (sqlc.narg(q)::text IS NULL OR external_id ILIKE '%' || sqlc.narg(q)::text || '%'
       OR name ILIKE '%' || sqlc.narg(q)::text || '%' OR display_name ILIKE '%' || sqlc.narg(q)::text || '%')
  AND (sqlc.narg(after)::uuid IS NULL OR id < sqlc.narg(after)::uuid)
ORDER BY id DESC
LIMIT @lim;

-- name: UpdatePartnerCustomer :one
UPDATE partner_customers SET name = @name, display_name = @display_name, contact_name = sqlc.narg(contact_name),
    contact_email = sqlc.narg(contact_email), contact_phone = sqlc.narg(contact_phone), status = @status, metadata = @metadata,
    updated_at = now()
WHERE id = @id
RETURNING *;

-- ── Credit ledger ──────────────────────────────────────────────────────────

-- name: InsertPartnerCreditLot :one
INSERT INTO partner_credit_lots (customer_id, source, amount, remaining, expires_at, reason, idempotency_key, actor_type, actor_id)
VALUES (@customer_id, @source, @amount, @amount, @expires_at, @reason, sqlc.narg(idempotency_key), @actor_type, sqlc.narg(actor_id))
RETURNING *;

-- name: GetPartnerCreditLotByKey :one
SELECT * FROM partner_credit_lots WHERE customer_id = @customer_id AND idempotency_key = @idempotency_key;

-- name: LockPartnerCreditLots :many
-- The customer's lots with credits left, soonest expiry first (FEFO).
SELECT * FROM partner_credit_lots
WHERE customer_id = @customer_id AND (remaining > 0 OR reserved > 0)
ORDER BY expires_at, id
FOR UPDATE;

-- name: ListOpenPartnerCreditLots :many
SELECT * FROM partner_credit_lots
WHERE customer_id = @customer_id AND (remaining > 0 OR reserved > 0)
ORDER BY expires_at, id;

-- name: SetPartnerCreditLot :exec
UPDATE partner_credit_lots SET remaining = @remaining, reserved = @reserved,
    expired_at = CASE WHEN @expired::boolean THEN coalesce(expired_at, now()) ELSE expired_at END
WHERE id = @id;

-- name: InsertPartnerCreditEntry :one
INSERT INTO partner_credit_entries (customer_id, lot_id, reservation_id, kind, amount, reason, reference, actor_type, actor_id)
VALUES (@customer_id, @lot_id, sqlc.narg(reservation_id), @kind, @amount, @reason, @reference, @actor_type, sqlc.narg(actor_id))
RETURNING *;

-- name: ListPartnerCreditEntries :many
SELECT * FROM partner_credit_entries
WHERE customer_id = @customer_id AND (sqlc.narg(after)::uuid IS NULL OR id < sqlc.narg(after)::uuid)
ORDER BY id DESC
LIMIT @lim;

-- name: InsertPartnerCreditReservation :one
INSERT INTO partner_credit_reservations (customer_id, amount, reference)
VALUES (@customer_id, @amount, @reference)
RETURNING *;

-- name: GetPartnerCreditReservation :one
SELECT * FROM partner_credit_reservations WHERE id = @id;

-- name: SettlePartnerCreditReservation :one
UPDATE partner_credit_reservations SET status = @status, settled_at = now()
WHERE id = @id AND status = 'reserved'
RETURNING *;

-- name: ListPartnerReservationEntries :many
-- The lots a reservation holds credits from (its reserve entries).
SELECT * FROM partner_credit_entries WHERE reservation_id = @reservation_id AND kind = 'reserve' ORDER BY id;

-- name: ListTenantsWithDuePartnerLots :many
-- The expiry job (platform role): companies with lots past their expiry
-- that still have credits left.
SELECT DISTINCT tenant_id FROM partner_credit_lots WHERE remaining > 0 AND expires_at <= @now LIMIT @lim;

-- name: ListDuePartnerCustomers :many
SELECT DISTINCT customer_id FROM partner_credit_lots WHERE remaining > 0 AND expires_at <= @now LIMIT @lim;

-- ── Template tariff ────────────────────────────────────────────────────────

-- name: UpsertPartnerTemplateCost :one
INSERT INTO partner_template_costs (template_name, language, credits, updated_by)
VALUES (@template_name, @language, @credits, sqlc.narg(updated_by))
ON CONFLICT (tenant_id, template_name, language) DO UPDATE SET credits = EXCLUDED.credits, updated_by = EXCLUDED.updated_by,
    updated_at = now()
RETURNING *;

-- name: ListPartnerTemplateCosts :many
SELECT * FROM partner_template_costs ORDER BY template_name, language;

-- name: GetPartnerTemplateCosts :many
SELECT * FROM partner_template_costs WHERE template_name = @template_name AND language IN ('', @language::text);

-- ── Sending (Phase 20 P2) ──────────────────────────────────────────────────

-- name: SetPartnerCustomerLimits :one
UPDATE partner_customers SET daily_limit = sqlc.narg(daily_limit), credit_low_threshold = sqlc.narg(credit_low_threshold),
    updated_at = now()
WHERE id = @id
RETURNING *;

-- name: SetPartnerCustomerUnlimited :one
UPDATE partner_customers SET unlimited_credits = @unlimited, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: SetPartnerCustomerLowNotified :exec
UPDATE partner_customers SET credit_low_notified = @notified WHERE id = @id;

-- name: GetPartnerSettings :one
SELECT * FROM partner_settings;

-- name: UpsertPartnerSettings :one
INSERT INTO partner_settings (credit_low_threshold, failed_alert_threshold)
VALUES (sqlc.narg(credit_low_threshold), sqlc.narg(failed_alert_threshold))
ON CONFLICT (tenant_id) DO UPDATE SET credit_low_threshold = EXCLUDED.credit_low_threshold,
    failed_alert_threshold = EXCLUDED.failed_alert_threshold, updated_at = now()
RETURNING *;

-- name: CountFailedPartnerSends :one
-- The provider's sends since a time that failed.
SELECT count(*)::bigint FROM partner_messages
WHERE tenant_id = app_tenant_id() AND created_at >= @since AND 'failed' = ANY (events);

-- name: ClaimPartnerFailedAlert :execrows
-- Takes the right to warn about failed sends: one transaction gets it, once
-- until @before has passed.
UPDATE partner_settings SET failed_alerted_at = @now
WHERE failed_alert_threshold IS NOT NULL AND (failed_alerted_at IS NULL OR failed_alerted_at <= @before);

-- name: CountLowPartnerCustomers :one
-- The active customers whose credits are below their threshold.
SELECT count(*)::bigint FROM partner_customers
WHERE credit_low_notified AND NOT unlimited_credits AND status = 'active';

-- name: InsertPartnerMessage :one
INSERT INTO partner_messages (message_id, customer_id, reservation_id, credits, settlement, idempotency_key, request_hash,
    contact_id, phone_number_id, recipient, template_name, language, unlimited)
VALUES (@message_id, @customer_id, sqlc.narg(reservation_id), @credits, @settlement, @idempotency_key, @request_hash,
    @contact_id, @phone_number_id, @recipient, @template_name, @language, @unlimited)
RETURNING *;

-- name: GetPartnerMessage :one
SELECT * FROM partner_messages WHERE message_id = @message_id;

-- name: GetPartnerMessageByKey :one
SELECT * FROM partner_messages WHERE idempotency_key = @idempotency_key;

-- name: SettlePartnerMessage :one
-- Settles a send once: the update locks the row, and a second settlement
-- (a retried webhook) finds it settled and changes nothing.
UPDATE partner_messages SET settlement = @settlement, settled_at = now()
WHERE message_id = @message_id AND settlement = 'reserved'
RETURNING *;

-- name: MarkPartnerMessageEvent :one
-- Records that the provider is told about a state; nothing when it was.
UPDATE partner_messages SET events = array_append(events, @event::text)
WHERE message_id = @message_id AND NOT (@event::text = ANY(events))
RETURNING *;

-- name: CountPartnerSendsSince :one
-- A customer's sends since the start of its day; released ones (failed)
-- do not count.
SELECT count(*)::bigint FROM partner_messages
WHERE customer_id = @customer_id AND created_at >= @since AND settlement <> 'released';

-- name: GetPartnerMessageByWAMID :one
SELECT pm.* FROM partner_messages pm JOIN messages m ON m.id = pm.message_id WHERE m.wamid = @wamid::text;

-- name: LastPartnerMessageTo :one
-- The newest send to a recipient from a number (reply attribution).
SELECT * FROM partner_messages
WHERE contact_id = @contact_id AND phone_number_id = @phone_number_id
ORDER BY created_at DESC, message_id DESC
LIMIT 1;

-- name: RecentPartnerCustomersTo :many
-- The customers that messaged a recipient from a number since a time,
-- the latest first.
SELECT customer_id FROM partner_messages
WHERE contact_id = @contact_id AND phone_number_id = @phone_number_id AND created_at >= @since
GROUP BY customer_id
ORDER BY max(created_at) DESC
LIMIT 50;

-- name: ListPartnerCustomersByID :many
SELECT * FROM partner_customers WHERE id = ANY(@ids::uuid[]);

-- ── Opt-outs ───────────────────────────────────────────────────────────────

-- name: InsertPartnerOptOut :one
INSERT INTO partner_opt_outs (phone_e164, customer_id, source, reason, actor_type, actor_id)
VALUES (@phone_e164, sqlc.narg(customer_id), @source, @reason, @actor_type, sqlc.narg(actor_id))
ON CONFLICT (tenant_id, phone_e164, customer_id) DO NOTHING
RETURNING *;

-- name: GetPartnerOptOut :one
SELECT * FROM partner_opt_outs WHERE phone_e164 = @phone_e164 AND customer_id IS NOT DISTINCT FROM sqlc.narg(customer_id)::uuid;

-- name: PartnerOptedOut :one
-- Whether a recipient opted out of every customer or of this one; also
-- before WhatsApp told their phone (a stop word from a user id).
SELECT (EXISTS (SELECT 1 FROM partner_opt_outs o
    WHERE o.phone_e164 = @phone_e164::text AND (o.customer_id IS NULL OR o.customer_id = @customer_id::uuid))
  OR EXISTS (SELECT 1 FROM partner_contact_opt_outs p JOIN contacts c ON c.id = p.contact_id
    WHERE c.phone_e164 = @phone_e164::text))::boolean;

-- name: InsertPartnerContactOptOut :one
-- A stop word from a contact without a phone: every customer's opt-out.
INSERT INTO partner_contact_opt_outs (contact_id, reason) VALUES (@contact_id, @reason)
ON CONFLICT (tenant_id, contact_id) DO NOTHING
RETURNING *;

-- name: DeletePartnerContactOptOut :execrows
-- The contact opt-out of the one who has the phone now.
DELETE FROM partner_contact_opt_outs p USING contacts c
WHERE c.id = p.contact_id AND c.phone_e164 = @phone_e164::text;

-- name: DeletePartnerOptOut :one
DELETE FROM partner_opt_outs WHERE phone_e164 = @phone_e164 AND customer_id IS NOT DISTINCT FROM sqlc.narg(customer_id)::uuid
RETURNING *;

-- name: ListPartnerOptOuts :many
-- By phone, and by contact for a stop word from someone without one. Once
-- the contact has a phone the two are one opt-out: the phone's, with the
-- contact's WhatsApp ids.
SELECT x.* FROM (
    SELECT o.id, o.phone_e164::text AS phone_e164, o.customer_id, o.source::text AS source, o.reason::text AS reason,
        o.created_at, p.contact_id, coalesce(contact_wa_user_id(p.contact_id), '')::text AS wa_user_id,
        coalesce(contact_wa_username(p.contact_id), '')::text AS wa_username
    FROM partner_opt_outs o
    LEFT JOIN contacts c ON c.phone_e164 = o.phone_e164 AND o.customer_id IS NULL
    LEFT JOIN partner_contact_opt_outs p ON p.contact_id = c.id
    UNION ALL
    SELECT p.id, coalesce(c.phone_e164, '')::text, NULL::uuid, 'keyword'::text, p.reason::text,
        p.created_at, p.contact_id, contact_wa_user_id(p.contact_id)::text, contact_wa_username(p.contact_id)::text
    FROM partner_contact_opt_outs p JOIN contacts c ON c.id = p.contact_id
    WHERE NOT EXISTS (SELECT 1 FROM partner_opt_outs o WHERE o.phone_e164 = c.phone_e164 AND o.customer_id IS NULL)
) x
WHERE (sqlc.narg(phone_e164)::text IS NULL OR x.phone_e164 = sqlc.narg(phone_e164)::text)
  AND (sqlc.narg(customer_id)::uuid IS NULL OR x.customer_id = sqlc.narg(customer_id)::uuid)
  AND (NOT @only_global::bool OR x.customer_id IS NULL)
  AND (sqlc.narg(after)::uuid IS NULL OR x.id < sqlc.narg(after)::uuid)
ORDER BY x.id DESC
LIMIT @lim;

-- ── Company name variable ──────────────────────────────────────────────────

-- name: UpsertPartnerTemplateSetting :one
INSERT INTO partner_template_settings (template_name, company_name_variable, updated_by)
VALUES (@template_name, @company_name_variable, sqlc.narg(updated_by))
ON CONFLICT (tenant_id, template_name) DO UPDATE SET company_name_variable = EXCLUDED.company_name_variable,
    updated_by = EXCLUDED.updated_by, updated_at = now()
RETURNING *;

-- name: DeletePartnerTemplateSetting :exec
DELETE FROM partner_template_settings WHERE template_name = @template_name;

-- name: GetPartnerTemplateSetting :one
SELECT * FROM partner_template_settings WHERE template_name = @template_name;

-- name: ListPartnerTemplateSettings :many
SELECT * FROM partner_template_settings ORDER BY template_name;

-- ── Numbers ────────────────────────────────────────────────────────────────

-- name: SetPhoneNumberNotificationOnly :one
UPDATE phone_numbers SET notification_only = @notification_only, updated_at = now() WHERE id = @id RETURNING *;

-- name: PhoneNumberNotificationOnly :one
SELECT notification_only FROM phone_numbers WHERE id = @id;

-- name: ListNotificationNumbers :many
SELECT * FROM phone_numbers WHERE notification_only ORDER BY is_default DESC, created_at;
