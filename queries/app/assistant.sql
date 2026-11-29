-- The in-panel AI assistant (Phase 18 P11, docs/ASSISTANT.md). Threads
-- belong to one member of a tenant (row-level security); every query names
-- the member, so nobody reads another member's threads.

-- name: InsertAssistantThread :one
INSERT INTO assistant_threads (user_id, title) VALUES (@user_id, @title)
RETURNING *;

-- name: GetAssistantThread :one
SELECT * FROM assistant_threads WHERE id = @id AND user_id = @user_id;

-- name: ListAssistantThreads :many
-- The member's threads, most recently used first (keyset on updated_at, id).
SELECT * FROM assistant_threads
WHERE user_id = @user_id
  AND (sqlc.narg(before_at)::timestamptz IS NULL
       OR (updated_at, id) < (sqlc.narg(before_at)::timestamptz, sqlc.narg(before_id)::uuid))
ORDER BY updated_at DESC, id DESC
LIMIT @page_size;

-- name: RenameAssistantThread :one
UPDATE assistant_threads SET title = @title, updated_at = now()
WHERE id = @id AND user_id = @user_id
RETURNING *;

-- name: TitleAssistantThread :exec
-- The first message names an untitled thread.
UPDATE assistant_threads SET title = @title WHERE id = @id AND title = '';

-- name: TouchAssistantThread :exec
UPDATE assistant_threads SET updated_at = now(), last_message_at = now() WHERE id = @id;

-- name: DeleteAssistantThread :execrows
DELETE FROM assistant_threads WHERE id = @id AND user_id = @user_id;

-- name: CountAssistantThreads :one
SELECT count(*) FROM assistant_threads WHERE user_id = @user_id;

-- name: DeleteOldestAssistantThreads :exec
-- Keeps a member's newest @keep threads.
DELETE FROM assistant_threads d
WHERE d.user_id = @owner_id
  AND d.id NOT IN (SELECT t.id FROM assistant_threads t WHERE t.user_id = @owner_id ORDER BY t.updated_at DESC, t.id DESC LIMIT @keep);

-- name: InsertAssistantMessage :one
INSERT INTO assistant_messages (thread_id, role, parts, status, error_code, model, steps, tool_calls,
                                input_tokens, output_tokens, credits, cost)
VALUES (@thread_id, @role, @parts, @status, sqlc.narg(error_code), sqlc.narg(model), @steps, @tool_calls,
        @input_tokens, @output_tokens, @credits, (sqlc.narg(cost)::text)::numeric(12, 6))
RETURNING id, created_at;

-- name: UpdateAssistantMessage :exec
UPDATE assistant_messages
SET parts = @parts, status = @status, error_code = sqlc.narg(error_code), model = sqlc.narg(model), steps = @steps,
    tool_calls = @tool_calls, input_tokens = @input_tokens, output_tokens = @output_tokens, credits = @credits,
    cost = (sqlc.narg(cost)::text)::numeric(12, 6), updated_at = now()
WHERE id = @id;

-- name: ListAssistantMessages :many
-- A thread's turns in order (the newest @page_size).
SELECT * FROM (
    SELECT * FROM assistant_messages WHERE thread_id = @thread_id ORDER BY id DESC LIMIT @page_size
) m ORDER BY id;

-- name: GetAssistantMessage :one
SELECT * FROM assistant_messages WHERE id = @id AND thread_id = @thread_id;

-- name: LockAssistantMessage :one
SELECT * FROM assistant_messages WHERE id = @id AND thread_id = @thread_id FOR UPDATE;

-- name: LastAssistantMessage :one
SELECT * FROM assistant_messages WHERE thread_id = @thread_id ORDER BY id DESC LIMIT 1;

-- name: AssistantUsageSince :one
-- The member's assistant turns since @since (rate and the usage card).
SELECT count(*)::bigint AS turns, coalesce(sum(m.credits), 0)::bigint AS credits
FROM assistant_messages m JOIN assistant_threads t ON t.id = m.thread_id
WHERE m.role = 'assistant' AND m.created_at >= @since AND (sqlc.narg(user_id)::uuid IS NULL OR t.user_id = sqlc.narg(user_id)::uuid);

-- name: PlatformAssistantUsage :many
-- Every workspace's assistant use since @since (platform admin panel).
SELECT m.tenant_id, tn.name AS tenant_name, tn.slug AS tenant_slug,
       count(DISTINCT t.user_id)::bigint AS members,
       count(DISTINCT m.thread_id)::bigint AS threads,
       count(*)::bigint AS turns,
       coalesce(sum(m.tool_calls), 0)::bigint AS tool_calls,
       coalesce(sum(m.input_tokens), 0)::bigint AS input_tokens,
       coalesce(sum(m.output_tokens), 0)::bigint AS output_tokens,
       coalesce(sum(m.credits), 0)::bigint AS credits,
       coalesce(sum(m.cost), 0)::text AS cost,
       count(*) FILTER (WHERE m.status = 'error')::bigint AS errors,
       max(m.created_at)::timestamptz AS last_used_at
FROM assistant_messages m
JOIN assistant_threads t ON t.id = m.thread_id
JOIN tenants tn ON tn.id = m.tenant_id
WHERE m.role = 'assistant' AND m.created_at >= @since
GROUP BY m.tenant_id, tn.name, tn.slug
ORDER BY credits DESC, turns DESC
LIMIT 1000;
