-- name: GetClassifier :one
SELECT * FROM department_classifier;

-- name: UpsertClassifier :one
INSERT INTO department_classifier (url, mode, timeout_ms, wait_seconds, send_phone, contact_fields)
VALUES (@url, @mode, @timeout_ms, @wait_seconds, @send_phone, @contact_fields::text[])
ON CONFLICT (tenant_id) DO UPDATE SET url = excluded.url, mode = excluded.mode, timeout_ms = excluded.timeout_ms,
    wait_seconds = excluded.wait_seconds, send_phone = excluded.send_phone, contact_fields = excluded.contact_fields, updated_at = now()
RETURNING *;

-- name: SetClassifierSecret :one
-- A new secret; the current one stays valid until @prev_expires_at.
INSERT INTO department_classifier (secret_sealed, secret_last4)
VALUES (@secret_sealed, @secret_last4)
ON CONFLICT (tenant_id) DO UPDATE SET prev_secret_sealed = department_classifier.secret_sealed,
    prev_secret_expires_at = CASE WHEN department_classifier.secret_sealed IS NULL THEN NULL ELSE @prev_expires_at::timestamptz END,
    secret_sealed = excluded.secret_sealed, secret_last4 = excluded.secret_last4, updated_at = now()
RETURNING *;

-- name: ClassifierFailed :one
-- One more consecutive failure; the fifth opens the breaker until
-- @open_until (opened reports it, the count starts again).
UPDATE department_classifier SET
    breaker_failures   = CASE WHEN breaker_failures + 1 >= @threshold::bigint THEN 0 ELSE breaker_failures + 1 END,
    breaker_open_until = CASE WHEN breaker_failures + 1 >= @threshold::bigint THEN @open_until::timestamptz ELSE breaker_open_until END
RETURNING coalesce(breaker_open_until = @open_until::timestamptz, false)::bool AS opened;

-- name: ClassifierSucceeded :exec
UPDATE department_classifier SET breaker_failures = 0, breaker_open_until = NULL
WHERE breaker_failures <> 0 OR breaker_open_until IS NOT NULL;

-- name: InsertClassifierCall :exec
INSERT INTO department_classifier_calls (conversation_id, mode, test, latency_ms, outcome, http_status, department_id)
VALUES (sqlc.narg(conversation_id), @mode, @test, @latency_ms, @outcome, sqlc.narg(http_status), sqlc.narg(department_id));

-- name: ListClassifierCalls :many
SELECT * FROM department_classifier_calls
WHERE (sqlc.narg(before)::uuid IS NULL OR id < sqlc.narg(before)::uuid)
ORDER BY id DESC
LIMIT sqlc.arg(lim)::int;

-- name: DeleteOldClassifierCalls :execrows
DELETE FROM department_classifier_calls WHERE created_at < now() - interval '30 days';

-- name: ContactPreviousDepartments :many
-- The departments the contact's other conversations were in, latest first.
SELECT d.id, d.code, d.name, coalesce(c.routed_at, c.created_at)::timestamptz AS from_at, c.closed_at AS to_at
FROM conversations c JOIN departments d ON d.id = c.department_id
WHERE c.contact_id = @contact_id AND c.id <> @conversation_id
ORDER BY coalesce(c.routed_at, c.created_at) DESC
LIMIT 10;
