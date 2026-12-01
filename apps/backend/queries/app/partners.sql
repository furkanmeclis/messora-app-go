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
