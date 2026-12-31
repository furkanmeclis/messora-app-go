-- ── Questions the AI asks the team (docs/AI.md "Ask the team") ─────────────
-- Whoever changes one locks its conversation first, then the question.

-- name: InsertTeamQuestion :one
INSERT INTO team_questions (conversation_id, message_id, phone_number_id, profile_id, reason, question, intent, suggestion,
    suggestion_sources, knowledge_question_id, expires_at, created_at)
VALUES (@conversation_id, @message_id, @phone_number_id, sqlc.narg(profile_id), @reason, @question, @intent, @suggestion,
    @suggestion_sources, sqlc.narg(knowledge_question_id), @expires_at, @created_at)
RETURNING *;

-- name: GetTeamQuestion :one
SELECT * FROM team_questions WHERE id = @id;

-- name: LockWaitingTeamQuestion :one
-- The question that waits in a conversation, if any.
SELECT * FROM team_questions WHERE conversation_id = @conversation_id AND status IN ('open', 'claimed') FOR UPDATE;

-- name: FollowUpTeamQuestion :one
-- The customer wrote on and the AI still does not know: the same question
-- goes on, with the time it has left. A proposal that was shown stays unless
-- there is a new one.
UPDATE team_questions SET message_id = @message_id,
    question = CASE WHEN @question::text <> '' THEN @question::text ELSE question END,
    knowledge_question_id = coalesce(sqlc.narg(knowledge_question_id)::uuid, knowledge_question_id),
    suggestion = CASE WHEN @suggestion::text <> '' THEN @suggestion::text ELSE suggestion END,
    suggestion_sources = CASE WHEN @suggestion::text <> '' THEN @suggestion_sources::uuid[] ELSE suggestion_sources END
WHERE id = @id
RETURNING *;

-- name: ClaimTeamQuestion :one
UPDATE team_questions SET status = 'claimed', claimed_by = @claimed_by, claim_until = @claim_until, release_at = @release_at, extended = @extended
WHERE id = @id
RETURNING *;

-- name: ReleaseTeamQuestion :one
UPDATE team_questions SET status = 'open', claimed_by = NULL, claim_until = NULL, release_at = NULL, extended = false
WHERE id = @id
RETURNING *;

-- name: CloseTeamQuestion :one
UPDATE team_questions SET status = @status, closed_at = @at, answered_by = sqlc.narg(answered_by),
    answer_message_id = sqlc.narg(answer_message_id)
WHERE id = @id
RETURNING *;

-- name: ListWaitingTeamQuestions :many
-- Those that wait, the one with the least time left first; the caller checks
-- who may see each (conversations.Viewer).
SELECT sqlc.embed(t), sqlc.embed(c), coalesce(u.name, '')::text AS claimed_by_name, coalesce(p.name, '')::text AS profile_name
FROM team_questions t
JOIN conversations c ON c.id = t.conversation_id
LEFT JOIN users u ON u.id = t.claimed_by
LEFT JOIN ai_profiles p ON p.id = t.profile_id
WHERE t.status IN ('open', 'claimed') AND t.expires_at > @now::timestamptz AND c.status = 'open'
ORDER BY t.expires_at, t.id
LIMIT 200;

-- name: GetTeamQuestionRow :one
SELECT sqlc.embed(t), sqlc.embed(c), coalesce(u.name, '')::text AS claimed_by_name, coalesce(p.name, '')::text AS profile_name,
    coalesce(a.name, '')::text AS answered_by_name
FROM team_questions t
JOIN conversations c ON c.id = t.conversation_id
LEFT JOIN users u ON u.id = t.claimed_by
LEFT JOIN users a ON a.id = t.answered_by
LEFT JOIN ai_profiles p ON p.id = t.profile_id
WHERE t.id = @id;

-- name: ListTeamQuestionSources :many
-- The documents a proposal rests on that still exist.
SELECT d.id, d.title, coalesce(d.url, '')::text AS url, s.name AS source_name
FROM knowledge_documents d JOIN knowledge_sources s ON s.id = d.source_id
WHERE d.id = ANY (@ids::uuid[])
ORDER BY d.title, d.id;

-- name: ListDueTeamQuestions :many
-- Whose time is up: the claim's, or the question's.
SELECT id FROM team_questions
WHERE status IN ('open', 'claimed') AND (expires_at <= @now::timestamptz OR (status = 'claimed' AND release_at <= @now::timestamptz))
ORDER BY expires_at, id LIMIT 200;

-- name: DeleteOldTeamQuestions :exec
DELETE FROM team_questions WHERE status NOT IN ('open', 'claimed') AND created_at < now() - interval '180 days';

-- name: TeamQuestionTotals :one
-- member NULL: everybody's; else what the member answered.
SELECT count(*) FILTER (WHERE sqlc.narg(member)::uuid IS NULL)::bigint AS asked,
    count(*) FILTER (WHERE status = 'answered')::bigint AS answered,
    count(*) FILTER (WHERE status = 'handed_over')::bigint AS expired,
    count(*) FILTER (WHERE status = 'taken_over')::bigint AS taken_over,
    count(*) FILTER (WHERE answer_saved)::bigint AS saved,
    coalesce(avg(extract(epoch FROM closed_at - created_at)) FILTER (WHERE status = 'answered'), 0)::float8 AS answer_seconds
FROM team_questions
WHERE created_at >= @since::timestamptz AND (sqlc.narg(member)::uuid IS NULL OR answered_by = sqlc.narg(member)::uuid);

-- name: TeamQuestionTopics :many
SELECT intent, count(*)::bigint AS asked FROM team_questions
WHERE created_at >= @since::timestamptz AND intent <> ''
GROUP BY intent ORDER BY count(*) DESC, intent LIMIT 10;

-- name: TeamQuestionHours :many
SELECT extract(hour FROM created_at AT TIME ZONE @timezone::text)::int AS hour, count(*)::bigint AS asked FROM team_questions
WHERE created_at >= @since::timestamptz
GROUP BY 1 ORDER BY 1;

-- name: LastMessageIfTeamAsked :one
-- The last message of a conversation in which the AI's question waits.
SELECT (SELECT m.id FROM messages m WHERE m.contact_id = c.contact_id AND m.phone_number_id = c.phone_number_id ORDER BY m.id DESC LIMIT 1)::uuid
FROM team_questions t JOIN conversations c ON c.id = t.conversation_id
WHERE t.conversation_id = @conversation_id AND t.status IN ('open', 'claimed');

-- name: CancelFoldedTeamQuestion :exec
-- Two conversations become one: the question of the kept one goes on.
UPDATE team_questions t SET status = 'cancelled', closed_at = now()
WHERE t.conversation_id = @dropped AND t.status IN ('open', 'claimed')
  AND EXISTS (SELECT 1 FROM team_questions k WHERE k.conversation_id = @kept AND k.status IN ('open', 'claimed'));

-- name: KnowledgeQuestionExists :one
SELECT EXISTS (SELECT 1 FROM knowledge_questions WHERE id = @id);

-- name: MarkTeamAnswersSaved :exec
-- An answer to a line of the knowledge base's list was written: the questions
-- to the team about it count as added.
UPDATE team_questions SET answer_saved = true
WHERE NOT answer_saved AND knowledge_question_id IN (SELECT q.id FROM knowledge_questions q WHERE q.topic_id = @topic_id);

-- name: ListSameQuestions :many
-- Other customers who asked the same (one line of the knowledge base's list),
-- who may be written to now and whom no person answered since, without those
-- another member is looking into. words is what they wrote themselves then.
-- The caller checks who may see each.
SELECT sqlc.embed(c), w.body::text AS words, l.id::uuid AS last_message_id, q.asked_at
FROM knowledge_questions me
JOIN knowledge_questions q ON q.topic_id = me.topic_id AND q.conversation_id <> me.conversation_id
JOIN conversations c ON c.id = q.conversation_id
JOIN phone_numbers pn ON pn.id = c.phone_number_id AND NOT pn.notification_only
JOIN LATERAL (SELECT m.body FROM messages m WHERE m.contact_id = c.contact_id AND m.phone_number_id = c.phone_number_id AND m.direction = 'inbound'
    AND m.type NOT IN ('reaction', 'unsupported', 'system') AND m.created_at <= q.asked_at ORDER BY m.id DESC LIMIT 1) w ON true
JOIN LATERAL (SELECT m.id FROM messages m WHERE m.contact_id = c.contact_id AND m.phone_number_id = c.phone_number_id AND m.direction = 'inbound'
    AND m.type NOT IN ('reaction', 'unsupported', 'system') ORDER BY m.id DESC LIMIT 1) l ON true
WHERE me.id = @knowledge_question_id AND c.status = 'open' AND c.last_inbound_at > @window_floor::timestamptz
  AND (sqlc.narg(conversation_id)::uuid IS NULL OR c.id = sqlc.narg(conversation_id)::uuid)
  AND NOT EXISTS (SELECT 1 FROM messages a WHERE a.contact_id = c.contact_id AND a.phone_number_id = c.phone_number_id AND a.direction = 'outbound'
      AND a.source IN ('panel', 'phone', 'api') AND a.created_at > q.asked_at)
  AND NOT EXISTS (SELECT 1 FROM team_questions t WHERE t.conversation_id = c.id AND t.status = 'claimed'
      AND t.claimed_by <> @member::uuid AND t.release_at > @now::timestamptz)
ORDER BY q.asked_at DESC, c.id
LIMIT 200;
