-- The feedback engine (docs/SUPPORT.md "Feedback engine"). Workspace queries
-- run as the company and never read a score or a text back (the role may
-- not); Platform* queries run with the platform role across companies.

-- ── The person's setting (global) ───────────────────────────────────────────

-- name: GetFeedbackPreference :one
SELECT * FROM feedback_preferences WHERE user_id = @user_id;

-- name: LockFeedbackPreference :one
-- The person's row, made when missing, held until the transaction ends: two
-- devices never both take one invitation.
INSERT INTO feedback_preferences (user_id) VALUES (@user_id)
ON CONFLICT (user_id) DO UPDATE SET updated_at = feedback_preferences.updated_at
RETURNING *;

-- name: SetFeedbackFrequency :exec
INSERT INTO feedback_preferences (user_id, frequency) VALUES (@user_id, @frequency)
ON CONFLICT (user_id) DO UPDATE SET frequency = excluded.frequency, updated_at = now();

-- name: MarkFeedbackInvited :exec
UPDATE feedback_preferences SET last_invited_at = @now::timestamptz, last_form = @form::text, snoozed_until = NULL,
    listing_asked_at = CASE WHEN @form::text = 'listing' THEN @now::timestamptz ELSE listing_asked_at END, updated_at = now()
WHERE user_id = @user_id;

-- name: SnoozeFeedback :exec
INSERT INTO feedback_preferences (user_id, snoozed_until) VALUES (@user_id, @until::timestamptz)
ON CONFLICT (user_id) DO UPDATE SET snoozed_until = excluded.snoozed_until, updated_at = now();

-- name: MarkFeedbackAnswered :exec
INSERT INTO feedback_preferences (user_id, last_answered_at) VALUES (@user_id, @now::timestamptz)
ON CONFLICT (user_id) DO UPDATE SET last_answered_at = excluded.last_answered_at, snoozed_until = NULL, updated_at = now();

-- ── Usage ───────────────────────────────────────────────────────────────────

-- name: AddModuleUsage :exec
-- @counts is {"module": openings}.
INSERT INTO member_module_usage (user_id, module, day, uses)
SELECT @user_id, u.key, @day::date, u.value::bigint
FROM jsonb_each_text(@counts::jsonb) AS u
ON CONFLICT (tenant_id, user_id, module, day) DO UPDATE SET uses = least(member_module_usage.uses + excluded.uses, 100000);

-- name: ListModuleUsage :many
-- What the member used since a day: days and openings per module.
SELECT module, count(*)::bigint AS days, sum(uses)::bigint AS uses, min(day)::date AS first_day
FROM member_module_usage WHERE user_id = @user_id AND day >= @since::date
GROUP BY module ORDER BY days DESC, uses DESC, module;

-- name: CountUsageDays :one
SELECT count(DISTINCT day)::bigint FROM member_module_usage WHERE user_id = @user_id AND day >= @since::date;

-- name: DeleteOldModuleUsage :execrows
DELETE FROM member_module_usage WHERE day < @before::date;

-- ── Answers ─────────────────────────────────────────────────────────────────

-- name: InsertFeedbackResponse :exec
INSERT INTO feedback_responses (id, submission_id, created_by, kind, module, unused, score, answers, set_version, locale, source, invited)
VALUES (@id, @submission_id, @created_by, @kind, sqlc.narg(module), @unused, sqlc.narg(score), @answers, @set_version, @locale, @source, @invited);

-- name: ListAskedModules :many
-- The modules the member answered about since a time.
SELECT DISTINCT module::text AS module FROM feedback_responses
WHERE created_by = @user_id AND module IS NOT NULL AND created_at >= @since;

-- name: LinkFeedbackResponseAttachments :many
UPDATE support_attachments SET feedback_response_id = @response_id::uuid
WHERE id = ANY(@ids::uuid[]) AND uploaded_by = @uploaded_by AND ticket_id IS NULL AND feedback_id IS NULL AND feedback_response_id IS NULL
RETURNING id;

-- ── Permissions to publish ──────────────────────────────────────────────────

-- name: InsertFeedbackPublication :one
INSERT INTO feedback_publications (kind, response_id, user_id, module, text, display, shown_name, shown_company, show_logo,
    consent_version, consent_text, locale)
VALUES (@kind, sqlc.narg(response_id), @user_id, sqlc.narg(module), @text, @display, @shown_name, @shown_company, @show_logo,
    @consent_version, @consent_text, @locale)
RETURNING *;

-- name: ListFeedbackPublications :many
-- The member's own; with @company, the company's listing whoever gave it.
SELECT * FROM feedback_publications
WHERE user_id = @user_id OR (@company::boolean AND kind = 'listing')
ORDER BY consented_at DESC, id DESC LIMIT 200;

-- name: HasFeedbackListing :one
SELECT EXISTS (SELECT 1 FROM feedback_publications WHERE kind = 'listing' AND withdrawn_at IS NULL);

-- name: WithdrawFeedbackPublication :one
UPDATE feedback_publications SET withdrawn_at = coalesce(withdrawn_at, now())
WHERE id = @id AND (user_id = @user_id OR (@company::boolean AND kind = 'listing'))
RETURNING *;

-- ── Question texts ──────────────────────────────────────────────────────────

-- name: ListLatestFeedbackQuestionSets :many
SELECT DISTINCT ON (key) * FROM feedback_question_sets ORDER BY key, version DESC;

-- name: GetFeedbackQuestionSet :one
SELECT * FROM feedback_question_sets WHERE key = @key AND version = @version;

-- name: InsertFeedbackQuestionSet :one
INSERT INTO feedback_question_sets (key, version, texts, created_by) VALUES (@key, @version, @texts, @created_by)
ON CONFLICT (key, version) DO NOTHING
RETURNING *;

-- ── Platform ────────────────────────────────────────────────────────────────

-- name: PlatformListFeedbackResponses :many
SELECT sqlc.embed(f), t.name AS tenant_name, t.slug AS tenant_slug, u.name AS creator_name, u.email AS creator_email
FROM feedback_responses f
JOIN tenants t ON t.id = f.tenant_id
JOIN users u ON u.id = f.created_by
WHERE (sqlc.narg(id)::uuid IS NULL OR f.id = sqlc.narg(id)::uuid)
  AND (sqlc.narg(kind)::text IS NULL OR f.kind = sqlc.narg(kind)::text)
  AND (sqlc.narg(module)::text IS NULL OR f.module = sqlc.narg(module)::text)
  AND (sqlc.narg(score_min)::smallint IS NULL OR f.score >= sqlc.narg(score_min)::smallint)
  AND (sqlc.narg(score_max)::smallint IS NULL OR f.score <= sqlc.narg(score_max)::smallint)
  AND (sqlc.narg(locale)::text IS NULL OR f.locale = sqlc.narg(locale)::text)
  AND (sqlc.narg(tenant_id)::uuid IS NULL OR f.tenant_id = sqlc.narg(tenant_id)::uuid)
  AND (sqlc.narg(from_at)::timestamptz IS NULL OR f.created_at >= sqlc.narg(from_at)::timestamptz)
  AND (sqlc.narg(to_at)::timestamptz IS NULL OR f.created_at < sqlc.narg(to_at)::timestamptz)
  AND (sqlc.narg(status)::text IS NULL OR f.status = sqlc.narg(status)::text)
  AND (sqlc.narg(tag)::text IS NULL OR sqlc.narg(tag)::text = ANY(f.tags))
ORDER BY f.created_at DESC, f.id DESC
LIMIT @lim;

-- name: PlatformFeedbackStats :many
-- Answers and the 1–10 average per module and week (Monday, Europe/Istanbul).
-- Why somebody does not want to be asked is no answer about a module.
SELECT f.module, date_trunc('week', f.created_at AT TIME ZONE 'Europe/Istanbul')::date AS week,
    count(*)::bigint AS responses, count(f.score)::bigint AS scored, coalesce(sum(f.score), 0)::bigint AS total
FROM feedback_responses f
WHERE (sqlc.narg(kind)::text IS NULL AND f.kind <> 'opt_out' OR f.kind = sqlc.narg(kind)::text)
  AND (sqlc.narg(module)::text IS NULL OR f.module = sqlc.narg(module)::text)
  AND (sqlc.narg(score_min)::smallint IS NULL OR f.score >= sqlc.narg(score_min)::smallint)
  AND (sqlc.narg(score_max)::smallint IS NULL OR f.score <= sqlc.narg(score_max)::smallint)
  AND (sqlc.narg(locale)::text IS NULL OR f.locale = sqlc.narg(locale)::text)
  AND (sqlc.narg(tenant_id)::uuid IS NULL OR f.tenant_id = sqlc.narg(tenant_id)::uuid)
  AND (sqlc.narg(from_at)::timestamptz IS NULL OR f.created_at >= sqlc.narg(from_at)::timestamptz)
  AND (sqlc.narg(to_at)::timestamptz IS NULL OR f.created_at < sqlc.narg(to_at)::timestamptz)
GROUP BY 1, 2 ORDER BY 2, 1;

-- name: PlatformListFeedbackResponseFiles :many
SELECT * FROM support_attachments WHERE feedback_response_id = ANY(@ids::uuid[]) ORDER BY created_at, id;

-- name: PlatformUpdateFeedbackResponse :execrows
UPDATE feedback_responses SET
    tags = coalesce(sqlc.narg(tags)::text[], tags),
    status = coalesce(sqlc.narg(status), status),
    updated_at = now()
WHERE id = @id;

-- name: PlatformListFeedbackPublications :many
SELECT sqlc.embed(p), t.name AS tenant_name, t.slug AS tenant_slug
FROM feedback_publications p JOIN tenants t ON t.id = p.tenant_id
ORDER BY p.consented_at DESC, p.id DESC LIMIT 1000;

-- name: PlatformGetFeedbackPublication :one
SELECT * FROM feedback_publications WHERE id = @id FOR UPDATE;

-- name: PlatformMarkFeedbackPublication :exec
UPDATE feedback_publications SET published_at = sqlc.narg(published_at), removed_at = sqlc.narg(removed_at) WHERE id = @id;

-- name: PlatformListFeedbackTakedowns :many
SELECT * FROM feedback_takedowns ORDER BY created_at DESC, id LIMIT 1000;

-- name: PlatformDeleteFeedbackTakedown :execrows
DELETE FROM feedback_takedowns WHERE id = @id;
