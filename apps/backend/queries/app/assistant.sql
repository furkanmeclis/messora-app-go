-- The in-panel AI assistant (docs/ASSISTANT.md). Threads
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

-- name: EditAssistantThread :one
-- Name, icon and colour; what is null stays. A released chat (@release) takes
-- Ora's icon and colour again. Only a new name counts as a use of the chat.
UPDATE assistant_threads SET
    title = coalesce(sqlc.narg(title), title),
    icon = CASE WHEN @release::boolean THEN NULL ELSE coalesce(sqlc.narg(icon), icon) END,
    color = CASE WHEN @release::boolean THEN NULL ELSE coalesce(sqlc.narg(color), color) END,
    updated_at = CASE WHEN sqlc.narg(title)::text IS NULL THEN updated_at ELSE now() END
WHERE id = @id AND user_id = @user_id
RETURNING *;

-- name: ClaimAssistantLook :one
-- Marks that Ora suggests for the chat now: false when it already did, or does
-- at this moment in another request.
WITH claimed AS (
    UPDATE assistant_threads SET look_at = now()
    WHERE id = @id AND user_id = @user_id AND look IS NULL
      AND (look_at IS NULL OR look_at < now() - interval '1 minute')
    RETURNING 1
)
SELECT EXISTS (SELECT 1 FROM claimed);

-- name: SetAssistantLook :one
UPDATE assistant_threads SET look = @look, look_at = now() WHERE id = @id AND user_id = @user_id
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

-- ── Files ──────────────────────────────────────────────────────────────────

-- name: InsertAssistantFile :one
INSERT INTO assistant_files (id, user_id, thread_id, kind, status, name, mime_type, size_bytes, storage_key, permission, expires_at)
VALUES (@id, @user_id, sqlc.narg(thread_id), @kind, @status, @name, @mime_type, @size_bytes, sqlc.narg(storage_key), sqlc.narg(permission), sqlc.narg(expires_at))
RETURNING id, user_id, thread_id, kind, status, problem, name, mime_type, size_bytes, storage_key, permission, row_count, partial, expires_at, created_at;

-- name: GetAssistantFile :one
-- One of the member's own files.
SELECT id, user_id, thread_id, kind, status, problem, name, mime_type, size_bytes, storage_key, permission, row_count, partial, expires_at, created_at
FROM assistant_files WHERE id = @id AND user_id = @user_id;

-- name: ListAssistantFilesOf :many
SELECT id, user_id, thread_id, kind, status, problem, name, mime_type, size_bytes, storage_key, permission, row_count, partial, expires_at, created_at
FROM assistant_files WHERE user_id = @user_id AND id = ANY (@ids::uuid[]);

-- name: CountAssistantFilesInWork :one
-- What the member still waits for.
SELECT count(*) FROM assistant_files
WHERE user_id = @user_id AND kind = @kind AND status IN ('reading', 'preparing') AND created_at > now() - interval '15 minutes';

-- name: CountUnsentAssistantFiles :one
SELECT count(*) FROM assistant_files WHERE user_id = @user_id AND kind = 'upload' AND thread_id IS NULL;

-- name: SendAssistantFiles :execrows
-- The files of a message belong to its chat from now on.
UPDATE assistant_files SET thread_id = @thread_id, expires_at = NULL, updated_at = now()
WHERE user_id = @user_id AND kind = 'upload' AND status IN ('ready', 'failed') AND thread_id IS NULL AND id = ANY (@ids::uuid[]);

-- name: AssistantFileContent :one
SELECT content, status, name, mime_type, storage_key, problem FROM assistant_files
WHERE id = @id AND thread_id = @thread_id AND kind = 'upload';

-- name: AssistantFileToRead :one
SELECT id, name, mime_type, storage_key FROM assistant_files WHERE id = @id AND kind = 'upload' AND status = 'reading';

-- name: FinishReadingAssistantFile :execrows
UPDATE assistant_files SET status = @status, problem = sqlc.narg(problem), content = sqlc.narg(content)::jsonb, mime_type = @mime_type,
    storage_key = @storage_key, size_bytes = @size_bytes, updated_at = now()
WHERE id = @id AND status = 'reading';

-- name: WaitForAssistantFile :execrows
-- The member stops waiting in the chat: they are told when it is ready.
UPDATE assistant_files SET notify = true, updated_at = now() WHERE id = @id AND status = 'preparing';

-- name: FinishAssistantExport :one
UPDATE assistant_files SET status = @status, problem = sqlc.narg(problem), storage_key = sqlc.narg(storage_key), size_bytes = @size_bytes,
    row_count = sqlc.narg(row_count), partial = @partial, expires_at = sqlc.narg(expires_at), updated_at = now()
WHERE id = @id AND status = 'preparing'
RETURNING user_id, thread_id, name, notify;

-- name: StaleAssistantFiles :many
-- Work that was lost with its process.
SELECT id, kind FROM assistant_files WHERE status IN ('reading', 'preparing') AND created_at < now() - interval '20 minutes' ORDER BY id LIMIT 100;

-- name: FailAssistantUpload :exec
UPDATE assistant_files SET status = 'failed', problem = @problem, updated_at = now() WHERE id = @id AND status = 'reading';

-- name: AssistantFilesToDelete :many
-- Files whose chat or member is gone, and uploads nobody sent.
SELECT id, storage_key FROM assistant_files
WHERE user_id IS NULL OR (thread_id IS NULL AND (kind = 'export' OR expires_at IS NULL OR expires_at < now()))
ORDER BY id LIMIT 200;

-- name: DeleteAssistantFile :exec
DELETE FROM assistant_files WHERE id = @id;

-- name: DeleteUnsentAssistantFile :one
DELETE FROM assistant_files WHERE id = @id AND user_id = @user_id AND kind = 'upload' AND thread_id IS NULL RETURNING storage_key;

-- name: AssistantExportsToExpire :many
SELECT id, storage_key FROM assistant_files
WHERE kind = 'export' AND status = 'ready' AND thread_id IS NOT NULL AND expires_at < now() ORDER BY id LIMIT 200;

-- name: ExpireAssistantExport :exec
UPDATE assistant_files SET status = 'expired', storage_key = NULL, size_bytes = 0, updated_at = now() WHERE id = @id;
