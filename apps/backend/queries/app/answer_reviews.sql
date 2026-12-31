-- ── Reviews of the team's answers (docs/ANSWER_REVIEWS.md) ─────────────────

-- name: AnswerReviewGate :one
-- What decides whether answers are reviewed, read fresh: the platform's
-- switch, the company's region with its permit, the company's switches.
SELECT t.country,
    (SELECT p.value FROM platform_settings p WHERE p.key = 'answer_reviews') AS platform,
    a.created_at AS permitted_at, s.enabled_at, s.managers_at
FROM tenants t
LEFT JOIN answer_review_permits a ON a.tenant_id = t.id
LEFT JOIN answer_review_settings s ON s.tenant_id = t.id
WHERE t.id = @tenant_id;

-- name: LockAnswerReviewSettings :one
INSERT INTO answer_review_settings (updated_at) VALUES (now())
ON CONFLICT (tenant_id) DO UPDATE SET updated_at = now()
RETURNING *;

-- name: SetAnswerReviewSettings :exec
UPDATE answer_review_settings SET enabled_at = sqlc.narg(enabled_at), managers_at = sqlc.narg(managers_at), updated_at = now();

-- name: ForgetAnswerReviewNotices :exec
DELETE FROM answer_review_notices;

-- name: TellAnswerReviewMembers :many
-- Notes every active member who was not told yet, and names them.
INSERT INTO answer_review_notices (user_id, told_at)
SELECT m.user_id, @at::timestamptz FROM tenant_memberships m JOIN users u ON u.id = m.user_id
WHERE m.status = 'active' AND u.status = 'active'
ON CONFLICT DO NOTHING
RETURNING user_id;

-- name: ListAnswersToReview :many
-- The last message of answers members typed themselves, after they were
-- told, that no review has looked at. A customer or contact the AI is
-- switched off for, and a proposal of the AI sent unchanged, are left out.
SELECT m.id, m.created_by::uuid AS user_id, m.contact_id, m.phone_number_id, c.id AS conversation_id, m.created_at,
    u.locale, greatest(n.told_at, @since::timestamptz)::timestamptz AS since
FROM messages m
JOIN answer_review_notices n ON n.user_id = m.created_by
JOIN tenant_memberships ms ON ms.user_id = m.created_by AND ms.status = 'active'
JOIN users u ON u.id = m.created_by
JOIN conversations c ON c.contact_id = m.contact_id AND c.phone_number_id = m.phone_number_id
JOIN contacts k ON k.id = m.contact_id AND NOT k.ai_disabled
WHERE m.id >= @first_id::uuid AND m.direction = 'outbound' AND m.sent_by = 'user' AND m.source = 'panel' AND m.type = 'text' AND m.body <> ''
  AND m.campaign_id IS NULL AND m.status IN ('sent', 'delivered', 'read')
  AND m.created_at > greatest(n.told_at, @since::timestamptz) AND m.created_at <= @until::timestamptz
  AND NOT EXISTS (SELECT 1 FROM answer_reviews r WHERE r.message_id = m.id)
  AND NOT EXISTS (SELECT 1 FROM conversation_ai_drafts d WHERE d.sent_message_id = m.id AND d.status = 'accepted')
  AND (SELECT x.direction = 'outbound' AND x.created_by = m.created_by FROM messages x
       WHERE x.contact_id = m.contact_id AND x.phone_number_id = m.phone_number_id AND x.id > m.id AND NOT message_is_notice(x.type, x.payload)
       ORDER BY x.id LIMIT 1) IS NOT TRUE
ORDER BY m.id
LIMIT 500;

-- name: AnswerReviewsToday :many
SELECT user_id, count(*)::int AS reviews FROM answer_reviews WHERE created_at > @since::timestamptz GROUP BY user_id;

-- name: ClaimAnswerReview :one
INSERT INTO answer_reviews (conversation_id, message_id, user_id, answered_at, created_at)
VALUES (@conversation_id, @message_id, @user_id, @answered_at, @created_at)
ON CONFLICT DO NOTHING
RETURNING id;

-- name: ReleaseAnswerReview :exec
-- The AI could not be asked: the answer may be looked at again.
DELETE FROM answer_reviews WHERE id = @id AND status = 'pending';

-- name: SkipAnswerReview :exec
UPDATE answer_reviews SET status = 'skipped' WHERE id = @id AND status = 'pending';

-- name: FinishAnswerReview :exec
UPDATE answer_reviews SET status = 'open', topic = @topic, helped = @helped, helped_reason = @helped_reason, tone = @tone, tone_reason = @tone_reason,
    facts = @facts, facts_reason = @facts_reason, facts_sources = @facts_sources::text[], suggestion = @suggestion
WHERE id = @id AND status = 'pending';

-- name: AnswerReviewThread :many
-- The newest messages up to an answer, none from before @since.
SELECT id, direction, type, body, created_by, sent_by, created_at FROM messages
WHERE contact_id = @contact_id AND phone_number_id = @phone_number_id AND id <= @last_id::uuid AND created_at > @since::timestamptz
  AND NOT message_is_notice(type, payload)
ORDER BY id DESC
LIMIT 12;

-- name: ListMyAnswerReviews :many
SELECT sqlc.embed(r), m.body AS answer FROM answer_reviews r
JOIN messages m ON m.id = r.message_id
JOIN conversations c ON c.id = r.conversation_id
WHERE r.user_id = @user_id AND r.status IN ('open', 'objected', 'kept') AND (sqlc.narg(before_id)::uuid IS NULL OR r.id < sqlc.narg(before_id)::uuid)
ORDER BY r.id DESC
LIMIT @lim;

-- name: CountMyAnswerReviews :one
SELECT count(*)::int AS reviews, (count(*) FILTER (WHERE r.seen_at IS NULL))::int AS unseen
FROM answer_reviews r JOIN conversations c ON c.id = r.conversation_id
WHERE r.user_id = @user_id AND r.status IN ('open', 'objected', 'kept');

-- name: SeeAnswerReviews :exec
UPDATE answer_reviews SET seen_at = now()
WHERE user_id = @user_id AND id = ANY(@ids::uuid[]) AND seen_at IS NULL AND status IN ('open', 'objected', 'kept');

-- name: LockAnswerReview :one
SELECT * FROM answer_reviews WHERE id = @id FOR UPDATE;

-- name: GetAnswerReview :one
SELECT sqlc.embed(r), m.body AS answer FROM answer_reviews r
JOIN messages m ON m.id = r.message_id
WHERE r.id = @id;

-- name: ObjectToAnswerReview :exec
UPDATE answer_reviews SET status = 'objected', objection = @objection, objected_at = now(), seen_at = coalesce(seen_at, now()) WHERE id = @id;

-- name: KeepAnswerReview :exec
UPDATE answer_reviews SET status = 'kept', decided_by = @decided_by, decided_at = now(), decision_note = @note WHERE id = @id;

-- name: RemoveAnswerReview :exec
-- An accepted objection: nothing of the review is left but that this answer
-- is not looked at again.
UPDATE answer_reviews SET status = 'removed', decided_by = @decided_by, decided_at = now(), topic = 'other',
    helped = 'unknown', helped_reason = '', tone = 'unknown', tone_reason = '', facts = 'unknown', facts_reason = '', facts_sources = '{}',
    suggestion = '', objection = '', decision_note = ''
WHERE id = @id;

-- name: ListAnswerReviewObjections :many
-- Oldest first; never the caller's own.
SELECT sqlc.embed(r), m.body AS answer FROM answer_reviews r
JOIN messages m ON m.id = r.message_id
JOIN conversations c ON c.id = r.conversation_id
WHERE r.status = 'objected' AND r.user_id <> @viewer::uuid
ORDER BY r.objected_at, r.id
LIMIT 200;

-- name: ListAnswerReviewFindings :many
-- What the topics are made of: reviews their member has read and no
-- objection waits on, of answers written after managers_at. No member.
SELECT r.id, r.conversation_id, r.topic, r.helped, r.helped_reason, r.tone, r.tone_reason, r.facts, r.facts_reason, r.answered_at
FROM answer_reviews r JOIN conversations c ON c.id = r.conversation_id
WHERE r.status IN ('open', 'kept') AND r.seen_at IS NOT NULL AND r.answered_at >= @managers_at::timestamptz AND r.answered_at > @since::timestamptz
  AND (r.helped IN ('partly', 'no') OR r.tone = 'adjust' OR r.facts = 'contradicts')
ORDER BY r.answered_at DESC, r.id DESC
LIMIT 2000;

-- name: DeleteOldAnswerReviews :exec
-- After 90 days; those of somebody who is no member any more, who can
-- neither read nor object; and claims a stopped worker left.
DELETE FROM answer_reviews r
WHERE r.created_at < @before::timestamptz
   OR (r.status = 'pending' AND r.created_at < @lost::timestamptz)
   OR NOT EXISTS (SELECT 1 FROM tenant_memberships m WHERE m.user_id = r.user_id AND m.status = 'active');

-- ── The platform admin (messora_platform) ──────────────────────────────────

-- name: ListAnswerReviewPermits :many
SELECT p.tenant_id, p.reason, p.created_at, t.name AS tenant_name, t.slug AS tenant_slug, t.country
FROM answer_review_permits p JOIN tenants t ON t.id = p.tenant_id
ORDER BY p.created_at DESC
LIMIT 1000;

-- name: PermitAnswerReviews :exec
INSERT INTO answer_review_permits (tenant_id, reason, created_by) VALUES (@tenant_id, @reason, sqlc.narg(created_by))
ON CONFLICT (tenant_id) DO NOTHING;

-- name: EndAnswerReviewPermit :execrows
DELETE FROM answer_review_permits WHERE tenant_id = @tenant_id;
