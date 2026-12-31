-- Suggestions for the AI profiles (docs/ASSISTANT.md).

-- name: SuggestionTopics :many
-- Lines two or more conversations asked a profile and it could not answer:
-- open, without an answer of the team that waits, not proposed yet.
SELECT k.topic_id, (array_agg(k.question ORDER BY k.asked_at DESC, k.id DESC))[1]::text AS question,
    count(DISTINCT k.conversation_id)::bigint AS asked
FROM knowledge_questions k JOIN knowledge_topics t ON t.id = k.topic_id JOIN conversations c ON c.id = k.conversation_id
WHERE k.profile_id = @profile_id::uuid AND k.asked_at >= @since::timestamptz AND t.closed_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM knowledge_answers a WHERE a.topic_id = t.id AND a.status = 'pending')
  AND NOT EXISTS (SELECT 1 FROM ai_profile_suggestions s WHERE s.topic_id = t.id AND s.profile_id = @profile_id::uuid)
GROUP BY k.topic_id HAVING count(DISTINCT k.conversation_id) >= 2
ORDER BY count(DISTINCT k.conversation_id) DESC, max(k.asked_at) DESC LIMIT 5;

-- name: SuggestionReplies :many
-- What the team wrote after a line's questions, within a day, newest first.
SELECT r.body::text AS body FROM knowledge_questions k
JOIN conversations c ON c.id = k.conversation_id
CROSS JOIN LATERAL (SELECT m.id, m.body FROM messages m
    WHERE m.contact_id = c.contact_id AND m.phone_number_id = c.phone_number_id AND m.direction = 'outbound' AND m.sent_by = 'user'
      AND m.type = 'text' AND coalesce(m.body, '') <> '' AND m.created_at > k.asked_at AND m.created_at < k.asked_at + interval '1 day'
    ORDER BY m.id LIMIT 3) r
WHERE k.topic_id = @topic_id AND k.profile_id = @profile_id::uuid
ORDER BY k.asked_at DESC, r.id LIMIT 12;

-- name: InsertProfileSuggestion :execrows
INSERT INTO ai_profile_suggestions (profile_id, topic_id, addition) VALUES (@profile_id, @topic_id, @addition) ON CONFLICT DO NOTHING;

-- name: ListProfileSuggestions :many
-- With the line's latest wording and how many conversations asked.
SELECT sqlc.embed(s), p.name AS profile_name, p.system_prompt, coalesce(u.name, '')::text AS decided_by_name, q.question::text AS question, q.asked::bigint AS asked
FROM ai_profile_suggestions s JOIN ai_profiles p ON p.id = s.profile_id
LEFT JOIN users u ON u.id = s.decided_by
CROSS JOIN LATERAL (SELECT coalesce((array_agg(k.question ORDER BY k.asked_at DESC, k.id DESC))[1], '') AS question, count(DISTINCT k.conversation_id) AS asked
    FROM knowledge_questions k JOIN conversations c ON c.id = k.conversation_id WHERE k.topic_id = s.topic_id AND k.profile_id = s.profile_id) q
WHERE (sqlc.narg(id)::uuid IS NULL OR s.id = sqlc.narg(id)::uuid) AND (sqlc.narg(profile_id)::uuid IS NULL OR s.profile_id = sqlc.narg(profile_id)::uuid)
ORDER BY (s.status = 'open') DESC, coalesce(s.decided_at, s.created_at) DESC, s.id DESC LIMIT 100;

-- name: SuggestionSources :many
-- The conversations a suggestion rests on.
SELECT DISTINCT ON (k.conversation_id) k.conversation_id, k.question, k.asked_at FROM knowledge_questions k
JOIN conversations c ON c.id = k.conversation_id
WHERE k.topic_id = @topic_id AND k.profile_id = @profile_id::uuid
ORDER BY k.conversation_id, k.asked_at DESC LIMIT 20;

-- name: LockProfileSuggestion :one
SELECT * FROM ai_profile_suggestions WHERE id = @id FOR UPDATE;

-- name: LockAIProfile :one
SELECT * FROM ai_profiles WHERE id = @id FOR UPDATE;

-- name: SetAIProfilePrompt :exec
UPDATE ai_profiles SET system_prompt = @system_prompt, updated_at = now() WHERE id = @id;

-- name: DecideProfileSuggestion :exec
UPDATE ai_profile_suggestions SET status = @status, decided_by = sqlc.narg(decided_by), decided_at = now(),
    previous_text = coalesce(sqlc.narg(previous_text), previous_text), applied_text = coalesce(sqlc.narg(applied_text), applied_text)
WHERE id = @id;

-- name: CountOpenProfileSuggestions :one
SELECT count(*) FROM ai_profile_suggestions WHERE status = 'open';
