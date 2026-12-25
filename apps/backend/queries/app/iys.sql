-- İYS (docs/IYS.md): the company's settings, the status cache, the opt-out
-- reports and the evidence export.

-- name: GetIysSettings :one
-- The tenant is named: the platform admin reads it as the platform role,
-- which sees every company.
SELECT * FROM iys_settings WHERE tenant_id = app_tenant_id();

-- name: UpsertIysSettings :one
-- Every non-secret field; credentials have their own queries. A provider
-- change resets verified_at (the service passes reset_verified).
INSERT INTO iys_settings (provider, iys_code, brand_code, sender_kind, trade_name, mersis,
    sole_trader_name, recipient_type, report_mode, notify_user_ids, updated_by)
VALUES (@provider, sqlc.narg(iys_code), sqlc.narg(brand_code), @sender_kind, sqlc.narg(trade_name),
    sqlc.narg(mersis), sqlc.narg(sole_trader_name), @recipient_type, @report_mode,
    @notify_user_ids::uuid[], sqlc.narg(updated_by))
ON CONFLICT (tenant_id) DO UPDATE SET
    provider         = EXCLUDED.provider,
    iys_code         = EXCLUDED.iys_code,
    brand_code       = EXCLUDED.brand_code,
    sender_kind      = EXCLUDED.sender_kind,
    trade_name       = EXCLUDED.trade_name,
    mersis           = EXCLUDED.mersis,
    sole_trader_name = EXCLUDED.sole_trader_name,
    recipient_type   = EXCLUDED.recipient_type,
    report_mode      = EXCLUDED.report_mode,
    notify_user_ids  = EXCLUDED.notify_user_ids,
    updated_by       = EXCLUDED.updated_by,
    verified_at      = CASE WHEN @reset_verified::boolean THEN NULL ELSE iys_settings.verified_at END,
    updated_at       = now()
RETURNING *;

-- name: SetIysSoleTraderID :exec
UPDATE iys_settings SET sole_trader_id_enc = sqlc.narg(sole_trader_id_enc), updated_at = now();

-- name: SetIysCredentials :exec
UPDATE iys_settings SET credentials_enc = @credentials_enc, credentials_hint = sqlc.narg(credentials_hint),
    verified_at = NULL, updated_at = now();

-- name: ClearIysCredentials :exec
UPDATE iys_settings SET credentials_enc = NULL, credentials_hint = NULL, verified_at = NULL, updated_at = now();

-- name: SetIysWebhookToken :exec
UPDATE iys_settings SET webhook_token_enc = @webhook_token_enc, updated_at = now();

-- name: MarkIysVerified :exec
UPDATE iys_settings SET verified_at = sqlc.narg(verified_at), updated_at = now();

-- name: GetIysStatuses :many
SELECT * FROM iys_statuses WHERE phone_e164 = ANY(@phones::text[]);

-- name: UpsertIysStatus :exec
INSERT INTO iys_statuses (phone_e164, message_status, call_status, source, checked_at)
VALUES (@phone_e164, @message_status, sqlc.narg(call_status), @source, @checked_at)
ON CONFLICT (tenant_id, phone_e164) DO UPDATE SET
    message_status = EXCLUDED.message_status,
    call_status    = coalesce(EXCLUDED.call_status, iys_statuses.call_status),
    source         = EXCLUDED.source,
    checked_at     = EXCLUDED.checked_at;

-- name: InsertIysReport :one
INSERT INTO iys_reports (contact_id, phone_e164, status, recipient_type, consent_at, source, due_at, state)
VALUES (sqlc.narg(contact_id), @phone_e164, @status, @recipient_type, @consent_at, @source, @due_at, @state)
ON CONFLICT (tenant_id, phone_e164, status, consent_at) DO NOTHING
RETURNING *;

-- name: ListIysReports :many
-- Newest first; keyset on id (uuidv7).
SELECT * FROM iys_reports
WHERE (sqlc.narg(state)::text IS NULL OR state = sqlc.narg(state)::text)
  AND (sqlc.narg(before)::uuid IS NULL OR id < sqlc.narg(before)::uuid)
ORDER BY id DESC
LIMIT @lim;

-- name: GetIysReportForUpdate :one
SELECT * FROM iys_reports WHERE id = @id FOR UPDATE;

-- name: DecideIysReport :one
UPDATE iys_reports SET state = @state, decided_by = sqlc.narg(decided_by), decided_at = now(),
    cancel_reason = sqlc.narg(cancel_reason), next_try_at = NULL, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: SetIysReportResult :exec
UPDATE iys_reports SET
    state        = @state,
    attempts     = attempts + @add_attempt::bigint,
    last_error   = sqlc.narg(last_error),
    provider_ref = coalesce(sqlc.narg(provider_ref), provider_ref),
    next_try_at  = sqlc.narg(next_try_at),
    sent_at      = CASE WHEN @state = 'sent' THEN now() ELSE sent_at END,
    updated_at   = now()
WHERE id = @id;

-- name: ListDueIysReports :many
-- Queued reports whose next try is due.
SELECT * FROM iys_reports
WHERE state = 'queued' AND (next_try_at IS NULL OR next_try_at <= @now)
ORDER BY due_at, id
LIMIT @lim
FOR UPDATE SKIP LOCKED;

-- name: ListIysReportsDueSoon :many
-- Reports waiting for approval that are due before a moment and were not
-- escalated yet.
SELECT * FROM iys_reports
WHERE state = 'awaiting_approval' AND due_at <= @due_before AND due_notified_at IS NULL
ORDER BY due_at, id
LIMIT 500;

-- name: MarkIysReportDueNotified :exec
UPDATE iys_reports SET due_notified_at = now() WHERE id = ANY(@ids::uuid[]);

-- name: MarkIysReportFailureNotified :exec
UPDATE iys_reports SET failure_notified_at = now() WHERE id = @id;

-- name: CountIysReportsByState :many
SELECT state, count(*)::bigint AS n FROM iys_reports GROUP BY state;

-- name: ListMarketingTemplates :many
-- The workspace's marketing templates (every account), for the İYS checks.
SELECT * FROM message_templates WHERE category = 'MARKETING' AND status IN ('APPROVED', 'PENDING')
ORDER BY name, language, id LIMIT 1000;

-- name: HasTurkishContacts :one
SELECT EXISTS (SELECT 1 FROM contacts WHERE phone_e164 LIKE '+90%');

-- name: LatestMarketingConsentEvent :one
SELECT * FROM consent_events
WHERE contact_id = @contact_id AND (category IS NULL OR category = 'marketing')
ORDER BY created_at DESC, id DESC
LIMIT 1;

-- name: ListIysEvidence :many
-- One row per +90 contact whose marketing consent, İYS report or İYS
-- status changed in the window; keyset on the contact id.
SELECT c.id, c.phone_e164, c.name, c.marketing_consent, c.marketing_consent_source,
       c.marketing_consent_at, c.marketing_consent_reason,
       s.message_status AS iys_status, s.checked_at AS iys_checked_at,
       coalesce(r.status, '')::text AS report_status, coalesce(r.state, '')::text AS report_state, r.sent_at AS report_sent_at,
       r.provider_ref AS report_ref
FROM contacts c
LEFT JOIN iys_statuses s ON s.phone_e164 = c.phone_e164
LEFT JOIN LATERAL (
    SELECT * FROM iys_reports ir WHERE ir.contact_id = c.id ORDER BY ir.created_at DESC LIMIT 1
) r ON true
WHERE c.phone_e164 LIKE '+90%'
  AND (sqlc.narg(after)::uuid IS NULL OR c.id > sqlc.narg(after)::uuid)
  AND (
      (c.marketing_consent_at >= @from_at AND c.marketing_consent_at < @to_at)
      OR (r.created_at >= @from_at AND r.created_at < @to_at)
      OR (s.checked_at >= @from_at AND s.checked_at < @to_at)
      OR EXISTS (SELECT 1 FROM consent_events e WHERE e.contact_id = c.id
                 AND e.created_at >= @from_at AND e.created_at < @to_at)
  )
ORDER BY c.id
LIMIT @lim;

-- name: CountActiveMembersIn :one
SELECT count(*)::bigint FROM tenant_memberships WHERE user_id = ANY(@ids::uuid[]) AND status = 'active';
