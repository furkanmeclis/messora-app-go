-- What Ora remembers of a member, and the greeting (docs/ASSISTANT.md). Every
-- query names the member, so nobody else reads any of it.

-- name: GetAssistantMemberSettings :one
SELECT * FROM assistant_member_settings WHERE user_id = @user_id;

-- name: SetAssistantMemberSettings :one
INSERT INTO assistant_member_settings (user_id, memory, greeting) VALUES (@user_id, @memory, @greeting)
ON CONFLICT (tenant_id, user_id) DO UPDATE SET memory = excluded.memory, greeting = excluded.greeting, updated_at = now()
RETURNING *;

-- name: ListAssistantMemories :many
SELECT * FROM assistant_memories WHERE user_id = @user_id ORDER BY id;

-- name: InsertAssistantMemory :one
INSERT INTO assistant_memories (user_id, text) VALUES (@user_id, @text) RETURNING *;

-- name: UpdateAssistantMemory :one
UPDATE assistant_memories SET text = @text, updated_at = now() WHERE id = @id AND user_id = @user_id RETURNING *;

-- name: DeleteAssistantMemory :execrows
DELETE FROM assistant_memories WHERE id = @id AND user_id = @user_id;

-- name: DeleteAssistantMemories :exec
DELETE FROM assistant_memories WHERE user_id = @user_id;

-- name: NamesContact :one
-- Whether a text (folded, its words between single spaces) holds the full
-- name of a contact: two words or more.
SELECT EXISTS (SELECT 1 FROM contacts c CROSS JOIN LATERAL (VALUES (c.name), (c.profile_name)) n (name)
    WHERE btrim(n.name) LIKE '% %' AND length(btrim(n.name)) >= 5
      AND position(' ' || btrim(regexp_replace(fold_text(n.name), '[^[:alnum:]]+', ' ', 'g')) || ' ' IN @words::text) > 0)::bool;

-- name: GreetingItems :many
-- What is open for the member and was not named on this day of theirs:
-- questions of colleagues, changes that wait for their approval, and files
-- that became ready while they did not wait in the chat.
SELECT i.kind::text AS kind, i.id::uuid AS id, i.thread_id::uuid AS thread_id FROM (
    SELECT 'question' AS kind, q.id, '00000000-0000-0000-0000-000000000000'::uuid AS thread_id, q.created_at AS at
    FROM colleague_questions q WHERE q.colleague_id = @user_id AND q.status = 'waiting'
    UNION ALL
    SELECT 'approval', m.id, m.thread_id, m.updated_at
    FROM assistant_messages m JOIN assistant_threads t ON t.id = m.thread_id
    WHERE t.user_id = @user_id AND m.status = 'pending_approval' AND m.created_at > now() - interval '7 days'
    UNION ALL
    SELECT 'file', f.id, f.thread_id, f.updated_at
    FROM assistant_files f WHERE f.user_id = @user_id AND f.kind = 'export' AND f.status = 'ready' AND f.notify AND f.thread_id IS NOT NULL
      AND f.expires_at > now() AND f.updated_at > now() - interval '24 hours'
) i
WHERE NOT EXISTS (SELECT 1 FROM assistant_greeted g WHERE g.user_id = @user_id AND g.item_id = i.id AND g.told_on = @today::date)
ORDER BY i.at DESC LIMIT 100;

-- name: InsertGreeted :execrows
INSERT INTO assistant_greeted (user_id, item_id, told_on) SELECT @user_id, unnest(@items::uuid[]), @today::date ON CONFLICT DO NOTHING;

-- name: DeleteOldGreeted :exec
DELETE FROM assistant_greeted WHERE user_id = @user_id AND told_on < @before::date;

-- name: OpenItems :many
-- What is open for the member now, for the start of a chat: the same kinds as
-- GreetingItems, whether they were named or not. name is who asks, the chat's
-- title or the file's name.
SELECT i.kind::text AS kind, i.id::uuid AS id, i.thread_id::uuid AS thread_id, i.name::text AS name, i.parts::jsonb AS parts FROM (
    SELECT 'question' AS kind, q.id, '00000000-0000-0000-0000-000000000000'::uuid AS thread_id, u.name, '[]'::jsonb AS parts, q.created_at AS at
    FROM colleague_questions q JOIN users u ON u.id = q.asker_id WHERE q.colleague_id = @user_id AND q.status = 'waiting'
    UNION ALL
    SELECT 'approval', m.id, m.thread_id, t.title, m.parts, m.updated_at
    FROM assistant_messages m JOIN assistant_threads t ON t.id = m.thread_id
    WHERE t.user_id = @user_id AND m.status = 'pending_approval' AND m.created_at > now() - interval '7 days'
    UNION ALL
    SELECT 'file', f.id, f.thread_id, f.name, '[]'::jsonb, f.updated_at
    FROM assistant_files f WHERE f.user_id = @user_id AND f.kind = 'export' AND f.status = 'ready' AND f.notify AND f.thread_id IS NOT NULL
      AND f.expires_at > now() AND f.updated_at > now() - interval '24 hours'
) i
ORDER BY i.at DESC LIMIT 100;

-- name: WaitingAssistantThreads :many
-- Of these chats of the member, those whose last turn waits for them: a change
-- to approve or a question of Ora to answer.
SELECT t.id FROM assistant_threads t
JOIN LATERAL (SELECT m.status, m.parts FROM assistant_messages m WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) last ON true
WHERE t.user_id = @user_id AND t.id = ANY (@ids::uuid[])
  AND (last.status = 'pending_approval' OR last.parts @> '[{"view": {"question": {"state": "open"}}}]'::jsonb);
