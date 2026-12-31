-- ── Questions to a colleague (docs/ASSISTANT.md "Asking a colleague") ──────
-- Every query names the member: nobody but the two of them reads one.

-- name: ListColleagues :many
-- The workspace's other active members, with what tells two of the same name
-- apart.
SELECT u.id, u.name, r.key AS role, r.name AS role_name, current_member_status(u.id)::text AS status, ms.back_at,
    NOT EXISTS (SELECT 1 FROM colleague_question_refusals f WHERE f.user_id = u.id) AS takes_questions,
    (SELECT coalesce(array_agg(d.name ORDER BY lower(d.name)), '{}') FROM department_members dm JOIN departments d ON d.id = dm.department_id
        WHERE dm.user_id = u.id AND d.status = 'active')::text[] AS departments
FROM users u
JOIN tenant_memberships m ON m.user_id = u.id AND m.status = 'active'
JOIN roles r ON r.id = m.role_id
LEFT JOIN member_status ms ON ms.user_id = u.id
WHERE u.status = 'active' AND u.id <> @member::uuid AND (sqlc.narg(one)::uuid IS NULL OR u.id = sqlc.narg(one)::uuid)
ORDER BY lower(u.name), u.id
LIMIT 1000;

-- name: InsertColleagueQuestion :one
INSERT INTO colleague_questions (asker_id, colleague_id, thread_id, conversation_id, question, remind_at, expires_at, created_at)
VALUES (@asker_id, @colleague_id, @thread_id, sqlc.narg(conversation_id), @question, @remind_at, @expires_at, @created_at)
RETURNING *;

-- name: SameColleagueQuestion :one
-- The same question that still waits (a repeated call).
SELECT * FROM colleague_questions
WHERE asker_id = @asker_id AND colleague_id = @colleague_id AND thread_id = @thread_id AND question = @question AND status = 'waiting'
LIMIT 1;

-- name: CountWaitingColleagueQuestions :one
SELECT count(*) FROM colleague_questions WHERE asker_id = @asker_id AND status = 'waiting';

-- name: ListColleagueQuestions :many
-- Without a thread: what waits for the member, and their own that wait or
-- whose end they have not seen. With one: all of their own in that chat.
SELECT sqlc.embed(q), a.name AS asker_name, c.name AS colleague_name, coalesce(s.name, '')::text AS suggested_name
FROM colleague_questions q
JOIN users a ON a.id = q.asker_id
JOIN users c ON c.id = q.colleague_id
LEFT JOIN users s ON s.id = q.suggested_id
WHERE CASE WHEN sqlc.narg(thread_id)::uuid IS NULL
        THEN (q.colleague_id = @member::uuid AND q.status = 'waiting')
          OR (q.asker_id = @member::uuid AND (q.status = 'waiting' OR (q.status <> 'withdrawn' AND q.seen_at IS NULL)))
        ELSE q.asker_id = @member::uuid AND q.thread_id = sqlc.narg(thread_id)::uuid END
ORDER BY q.created_at, q.id
LIMIT 200;

-- name: GetColleagueQuestion :one
SELECT sqlc.embed(q), a.name AS asker_name, c.name AS colleague_name, coalesce(s.name, '')::text AS suggested_name
FROM colleague_questions q
JOIN users a ON a.id = q.asker_id
JOIN users c ON c.id = q.colleague_id
LEFT JOIN users s ON s.id = q.suggested_id
WHERE q.id = @id AND @member::uuid IN (q.asker_id, q.colleague_id);

-- name: LockColleagueQuestion :one
SELECT * FROM colleague_questions WHERE id = @id FOR UPDATE;

-- name: CloseColleagueQuestion :one
UPDATE colleague_questions SET status = @status, answer = @answer, suggested_id = sqlc.narg(suggested_id), closed_at = @at
WHERE id = @id
RETURNING *;

-- name: RemindColleagueQuestion :exec
UPDATE colleague_questions SET reminded_at = @at WHERE id = @id;

-- name: SeeColleagueQuestions :execrows
-- The asker read how the questions of a chat ended.
UPDATE colleague_questions SET seen_at = now()
WHERE asker_id = @member AND thread_id = @thread_id AND status <> 'waiting' AND seen_at IS NULL;

-- name: WaitingColleagueQuestionsOfThread :many
SELECT * FROM colleague_questions WHERE thread_id = @thread_id AND status = 'waiting' FOR UPDATE;

-- name: ListDueColleagueQuestions :many
SELECT id FROM colleague_questions
WHERE status = 'waiting' AND (expires_at <= @now::timestamptz OR (reminded_at IS NULL AND remind_at <= @now::timestamptz))
ORDER BY expires_at, id LIMIT 200;

-- name: DeleteOldColleagueQuestions :exec
DELETE FROM colleague_questions WHERE status <> 'waiting' AND created_at < now() - interval '180 days';

-- name: RefusesColleagueQuestions :one
SELECT EXISTS (SELECT 1 FROM colleague_question_refusals WHERE user_id = @member)::bool;

-- name: RefuseColleagueQuestions :exec
INSERT INTO colleague_question_refusals (user_id) VALUES (@member) ON CONFLICT DO NOTHING;

-- name: AcceptColleagueQuestions :exec
DELETE FROM colleague_question_refusals WHERE user_id = @member;
