-- Test messages of campaigns (campaigns/tests.go).

-- name: InsertCampaignTest :one
INSERT INTO campaign_tests (message_id, campaign_id, sample_contact_id, sent_by)
VALUES (@message_id, sqlc.narg(campaign_id), sqlc.narg(sample_contact_id), @sent_by)
RETURNING *;

-- name: LockCampaignTests :exec
-- One test of a sender at a time, so the hourly limit holds.
SELECT pg_advisory_xact_lock(hashtextextended('campaign_test:' || sqlc.arg(sent_by)::uuid::text, 0));

-- name: CountCampaignTestsSince :one
SELECT count(*) FROM campaign_tests WHERE sent_by = @sent_by AND created_at > @since;

-- name: ListCampaignTests :many
-- A campaign's tests, or a sender's own without a campaign; newest first.
SELECT t.message_id, t.campaign_id, t.created_at, m.status, m.error_code, m.error_title,
    coalesce(c.phone_e164, '')::text AS phone, coalesce(nullif(x.name, ''), x.profile_name, '')::text AS sample_name
FROM campaign_tests t
JOIN messages m ON m.id = t.message_id
JOIN contacts c ON c.id = m.contact_id
LEFT JOIN contacts x ON x.id = t.sample_contact_id
WHERE CASE WHEN sqlc.narg(campaign_id)::uuid IS NULL THEN t.sent_by = @sent_by ELSE t.campaign_id = sqlc.narg(campaign_id)::uuid END
ORDER BY t.created_at DESC, t.message_id DESC LIMIT 20;

-- name: ListCampaignTestsAmong :many
-- Which of these messages are tests (the conversation's history marks them).
SELECT message_id FROM campaign_tests WHERE message_id = ANY(@message_ids::uuid[]);

-- name: LastCampaignTestNumber :one
-- The number a sender's last test went to.
SELECT coalesce(c.phone_e164, '')::text AS phone
FROM campaign_tests t JOIN messages m ON m.id = t.message_id JOIN contacts c ON c.id = m.contact_id
WHERE t.sent_by = @sent_by ORDER BY t.created_at DESC, t.message_id DESC LIMIT 1;
