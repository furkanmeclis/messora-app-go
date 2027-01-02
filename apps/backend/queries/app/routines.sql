-- What Ora does by itself (docs/ASSISTANT.md). A routine belongs to its
-- member and every query for a member names them; the tick and the runs work
-- for the workspace.

-- name: ListRoutines :many
SELECT * FROM assistant_routines WHERE user_id = @user_id ORDER BY created_at, id;

-- name: GetRoutine :one
SELECT * FROM assistant_routines WHERE id = @id AND user_id = @user_id;

-- name: LockRoutineMember :exec
-- Two new routines of a member wait for each other (their number is limited).
SELECT pg_advisory_xact_lock(hashtextextended('assistant_routines:' || @member::text, 0));

-- name: CountRoutines :one
SELECT count(*) FROM assistant_routines WHERE user_id = @user_id;

-- name: InsertRoutine :one
INSERT INTO assistant_routines (user_id, kind, title, instructions, days, at_minute, timezone, next_run_at)
VALUES (@user_id, @kind, @title, @instructions, @days, @at_minute, @timezone, @next_run_at)
RETURNING *;

-- name: UpdateRoutine :one
-- Starting it again forgets why it was stopped.
UPDATE assistant_routines SET title = @title, instructions = @instructions, days = @days, at_minute = @at_minute, timezone = @timezone,
    next_run_at = @next_run_at, status = @status,
    stop_reason = CASE WHEN @status::text = 'stopped' THEN stop_reason END,
    failures = CASE WHEN @status::text = 'stopped' THEN failures ELSE 0 END, updated_at = now()
WHERE id = @id AND user_id = @user_id
RETURNING *;

-- name: DeleteRoutine :execrows
DELETE FROM assistant_routines WHERE id = @id AND user_id = @user_id;

-- name: LockDueRoutines :many
SELECT * FROM assistant_routines WHERE status = 'active' AND next_run_at <= @now::timestamptz
ORDER BY next_run_at, id LIMIT 200 FOR UPDATE SKIP LOCKED;

-- name: MoveRoutine :exec
UPDATE assistant_routines SET next_run_at = @next_run_at WHERE id = @id;

-- name: LockRoutine :one
SELECT * FROM assistant_routines WHERE id = @id FOR UPDATE;

-- name: StopRoutine :exec
UPDATE assistant_routines SET status = 'stopped', stop_reason = @reason::text, updated_at = now() WHERE id = @id;

-- name: SetRoutineFailures :exec
UPDATE assistant_routines SET failures = @failures WHERE id = @id;

-- name: SetRoutineThread :exec
UPDATE assistant_routines SET thread_id = @thread_id WHERE id = @id;

-- name: InsertRoutineRun :many
-- No row: this moment has its run already.
INSERT INTO assistant_routine_runs (routine_id, due_at, status, finished_at)
VALUES (@routine_id, @due_at, @status, CASE WHEN @status::text = 'queued' THEN NULL ELSE now() END)
ON CONFLICT ON CONSTRAINT assistant_routine_runs_once DO NOTHING
RETURNING *;

-- name: StartRoutineRun :many
-- Whoever gets the row does the work; a repeated task gets none.
UPDATE assistant_routine_runs SET status = 'running', started_at = now() WHERE id = @id AND status = 'queued' RETURNING *;

-- name: SetRoutineRunThread :exec
UPDATE assistant_routine_runs SET thread_id = @thread_id WHERE id = @id;

-- name: FinishRoutineRun :execrows
UPDATE assistant_routine_runs SET status = @status, error_code = sqlc.narg(error_code), waits = @waits, result = sqlc.narg(result), credits = @credits,
    finished_at = now()
WHERE id = @id AND status IN ('queued', 'running');

-- name: LostRoutineRuns :many
-- Runs whose process ended, or whose task never came.
SELECT * FROM assistant_routine_runs WHERE finished_at IS NULL AND created_at < @before::timestamptz ORDER BY created_at LIMIT 100;

-- name: HasOpenRoutineRun :one
SELECT EXISTS (SELECT 1 FROM assistant_routine_runs WHERE routine_id = @routine_id AND finished_at IS NULL);

-- name: ListRoutineRuns :many
SELECT * FROM assistant_routine_runs WHERE routine_id = @routine_id ORDER BY due_at DESC, id DESC LIMIT @lim;

-- name: LastRoutineRuns :many
SELECT DISTINCT ON (r.routine_id) r.* FROM assistant_routine_runs r
JOIN assistant_routines j ON j.id = r.routine_id
WHERE j.user_id = @user_id ORDER BY r.routine_id, r.due_at DESC, r.id DESC;

-- name: GetRoutineRun :one
SELECT sqlc.embed(r), sqlc.embed(j) FROM assistant_routine_runs r JOIN assistant_routines j ON j.id = r.routine_id
WHERE r.id = @id AND j.user_id = @user_id;

-- name: RoutineSummariesBefore :many
-- The summaries of a routine before a moment, newest first.
SELECT result FROM assistant_routine_runs
WHERE routine_id = @routine_id AND due_at < @due_at AND status = 'done' AND result IS NOT NULL ORDER BY due_at DESC LIMIT @lim;

-- name: AnswerableQuestions :many
-- Which of these questions still need an answer: their line is open and no
-- answer waits for approval.
SELECT k.id FROM knowledge_questions k JOIN knowledge_topics t ON t.id = k.topic_id
WHERE k.id = ANY (@ids::uuid[]) AND t.closed_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM knowledge_answers a WHERE a.topic_id = t.id AND a.status = 'pending');

-- name: DeleteOldRoutineRuns :exec
DELETE FROM assistant_routine_runs WHERE finished_at < now() - interval '90 days';

-- name: RoutineRunCredits :one
-- What runs of a kind cost here lately, on average (0 runs: not known).
SELECT count(*)::bigint AS runs, coalesce(avg(r.credits), 0)::float8 AS credits
FROM assistant_routine_runs r JOIN assistant_routines j ON j.id = r.routine_id
WHERE j.kind = @kind AND r.credits > 0 AND r.created_at > now() - interval '60 days';

-- name: RoutineRunsInThread :one
-- Whether Ora writes in this chat by itself now.
SELECT EXISTS (SELECT 1 FROM assistant_routine_runs
    WHERE thread_id = @thread_id::uuid AND status = 'running' AND started_at > now() - interval '10 minutes');

-- The summary's figures.

-- name: SummaryAIReplies :one
-- What the AI answered in [from_at, to_at). Message ids are UUIDv7: from_id
-- keeps it on the primary key.
SELECT count(*)::bigint AS replies, count(DISTINCT (m.contact_id, m.phone_number_id))::bigint AS conversations
FROM messages m
WHERE m.id >= @from_id::uuid AND m.created_at >= @from_at::timestamptz AND m.created_at < @to_at::timestamptz
  AND m.direction = 'outbound' AND m.source = 'ai' AND m.status <> 'failed';

-- name: SummaryWaiting :one
-- Customers who wait for an answer now, as the inbox's list of them.
SELECT count(*)::bigint AS waiting, coalesce(min(c.waiting_since), 'epoch')::timestamptz AS longest_since
FROM conversations c JOIN contacts ct ON ct.id = c.contact_id JOIN phone_numbers pn ON pn.id = c.phone_number_id
WHERE c.status = 'open' AND c.waiting_since IS NOT NULL AND NOT pn.notification_only;

-- name: SummaryUnanswered :many
-- What the AI could not answer in the period, by line, most asked first; all
-- is how many lines there are.
SELECT (array_agg(k.id ORDER BY k.asked_at DESC, k.id DESC))[1]::uuid AS id,
    (array_agg(k.question ORDER BY k.asked_at DESC, k.id DESC))[1]::text AS question,
    count(DISTINCT k.conversation_id)::bigint AS asked, (count(*) OVER ())::bigint AS lines
FROM knowledge_questions k JOIN knowledge_topics t ON t.id = k.topic_id JOIN conversations c ON c.id = k.conversation_id
WHERE k.asked_at >= @from_at::timestamptz AND k.asked_at < @to_at::timestamptz AND t.closed_at IS NULL
GROUP BY k.topic_id ORDER BY count(DISTINCT k.conversation_id) DESC, max(k.asked_at) DESC LIMIT 5;

-- name: SummaryTeamSilent :one
-- Questions of the AI to the team that nobody answered in time.
SELECT count(*)::bigint FROM team_questions
WHERE status = 'handed_over' AND created_at >= @from_at::timestamptz AND created_at < @to_at::timestamptz;
