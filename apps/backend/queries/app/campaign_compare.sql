-- name: CampaignsByIDs :many
SELECT * FROM campaigns WHERE id = ANY(@ids::uuid[]);

-- name: LabelledCampaigns :many
-- The started campaigns with one of the labels and all of the labels in
-- within, newest first.
SELECT c.id, k.label_id FROM campaign_label_links k JOIN campaigns c ON c.id = k.campaign_id
WHERE k.label_id = ANY(@label_ids::uuid[]) AND c.started_at IS NOT NULL
  AND (sqlc.narg(from_at)::timestamptz IS NULL OR c.started_at >= sqlc.narg(from_at)::timestamptz)
  AND (sqlc.narg(to_at)::timestamptz IS NULL OR c.started_at < sqlc.narg(to_at)::timestamptz)
  AND (SELECT count(*) FROM campaign_label_links w WHERE w.campaign_id = c.id AND w.label_id = ANY(@within::uuid[])) = @within_count::bigint
ORDER BY c.started_at DESC, c.id DESC LIMIT @lim;

-- name: CachedCampaignResults :many
-- Results that are still true: the campaign's counters are what they were.
-- The numbers themselves are compared, not the time of the last change: a
-- transaction that began earlier may commit later, and a check of the
-- counters renews the time without changing a number. A tapped button after a first reply does not touch the counters,
-- so while replies can still come the results are at most an hour old.
SELECT s.campaign_id, s.stats FROM campaign_result_stats s
JOIN campaign_counter_totals k ON k.campaign_id = s.campaign_id
JOIN campaigns c ON c.id = s.campaign_id
WHERE s.campaign_id = ANY(@campaign_ids::uuid[]) AND s.window_hours = @window_hours AND s.source_key = md5((to_jsonb(k) - 'updated_at' - 'reconciled_at')::text)
  AND (s.computed_at > now() - interval '1 hour' OR s.computed_at > coalesce(c.finished_at, now()) + interval '31 days');

-- name: RefreshCampaignResults :many
-- Sums the recipients of the campaigns within window_hours of each start (0:
-- until now) in one pass and keeps the result. Recipients and counters are
-- read in one snapshot, so source_key says exactly what was counted.
-- Delays are counted by the minute up to six hours and by the hour after
-- (minute 360 + n: n hours past the sixth).
WITH c AS (
    SELECT c.id, c.started_at, md5((to_jsonb(k) - 'updated_at' - 'reconciled_at')::text) AS source_key,
        CASE WHEN @window_hours::integer = 0 THEN 'infinity'::timestamptz
             ELSE c.started_at + make_interval(hours => @window_hours::integer) END AS until
    FROM campaigns c JOIN campaign_counter_totals k ON k.campaign_id = c.id
    WHERE c.id = ANY(@campaign_ids::uuid[]) AND c.started_at IS NOT NULL
), r AS MATERIALIZED (
    SELECT r.campaign_id, campaign_recipient_outcome(r.state, r.msg_status) AS outcome,
        (r.state = 'retry' OR coalesce(r.msg_status = 'deferred', false)) AS retrying,
        coalesce(r.sent_at <= c.until, false) AS sent,
        coalesce(r.delivered_at <= c.until, false) AS delivered,
        coalesce(r.read_at <= c.until, false) AS read,
        coalesce(r.replied_at <= c.until, false) AS replied,
        coalesce(r.opted_out_at <= c.until, false) AS opted_out,
        CASE WHEN coalesce(r.replied_at, r.reaction_at) <= c.until THEN r.reaction END AS reaction,
        CASE WHEN r.replied_at <= c.until THEN r.reply_payload END AS payload,
        (r.state <> 'retry' AND r.msg_status = 'failed' AND coalesce(r.failed_at <= c.until, true)) IS TRUE AS failed,
        coalesce(r.error_code, '') || '|' || coalesce(r.failure_class, 'rejected_by_meta') AS failure,
        CASE WHEN r.sent_at <= c.until OR r.sent_at IS NULL THEN r.cost_amount END AS cost,
        coalesce(r.cost_currency, '') AS currency,
        (r.sent_at IS NULL AND r.msg_status IN ('sent', 'delivered', 'read')) IS TRUE AS untimed,
        CASE WHEN r.read_at <= c.until AND r.sent_at IS NOT NULL THEN greatest(0, floor(extract(epoch FROM r.read_at - r.sent_at) / 60))::integer END AS read_min,
        CASE WHEN r.replied_at <= c.until AND r.sent_at IS NOT NULL THEN greatest(0, floor(extract(epoch FROM r.replied_at - r.sent_at) / 60))::integer END AS reply_min,
        CASE WHEN r.replied_at <= c.until THEN greatest(0, floor(extract(epoch FROM r.replied_at - c.started_at) / 3600))::integer END AS reply_hour
    FROM c JOIN campaign_recipients r ON r.campaign_id = c.id
), sums AS (
    SELECT campaign_id, jsonb_build_object(
        'audience', count(*), 'blocked', count(*) FILTER (WHERE outcome = 'blocked'),
        'cancelled', count(*) FILTER (WHERE outcome = 'cancelled'),
        'retrying', count(*) FILTER (WHERE retrying),
        'pending', count(*) FILTER (WHERE outcome = 'pending' AND NOT retrying),
        'unknown', count(*) FILTER (WHERE outcome = 'unknown'),
        'sent', count(*) FILTER (WHERE sent), 'delivered', count(*) FILTER (WHERE delivered), 'read', count(*) FILTER (WHERE read),
        'replied', count(*) FILTER (WHERE replied), 'opted_out', count(*) FILTER (WHERE opted_out),
        'positive', count(*) FILTER (WHERE reaction = 'positive'), 'negative', count(*) FILTER (WHERE reaction = 'negative'),
        'neutral', count(*) FILTER (WHERE reaction = 'neutral'), 'failed', count(*) FILTER (WHERE failed),
        'tapped', count(payload), 'untimed', count(*) FILTER (WHERE untimed)) AS o
    FROM r GROUP BY campaign_id
), parts AS (
    SELECT campaign_id, 'failures' AS part, failure AS key, count(*)::text AS n FROM r WHERE failed GROUP BY 1, 3
    UNION ALL SELECT campaign_id, 'buttons', left(payload, 100), count(*)::text FROM r WHERE payload IS NOT NULL GROUP BY 1, 3
    UNION ALL SELECT campaign_id, 'costs', currency, sum(cost)::text FROM r WHERE cost IS NOT NULL GROUP BY 1, 3
    UNION ALL SELECT campaign_id, 'read_minutes', (CASE WHEN read_min < 360 THEN read_min ELSE least(360 + (read_min - 360) / 60, 1400) END)::text,
        count(*)::text FROM r WHERE read_min IS NOT NULL GROUP BY 1, 3
    UNION ALL SELECT campaign_id, 'reply_minutes', (CASE WHEN reply_min < 360 THEN reply_min ELSE least(360 + (reply_min - 360) / 60, 1400) END)::text,
        count(*)::text FROM r WHERE reply_min IS NOT NULL GROUP BY 1, 3
    UNION ALL SELECT campaign_id, 'reply_hours', least(reply_hour, 999)::text, count(*)::text FROM r WHERE reply_hour IS NOT NULL GROUP BY 1, 3
), objects AS (
    SELECT p.campaign_id, jsonb_object_agg(p.part, p.o) AS o
    FROM (SELECT campaign_id, part, jsonb_object_agg(key, n) AS o FROM parts GROUP BY 1, 2) p GROUP BY 1
)
INSERT INTO campaign_result_stats (campaign_id, window_hours, source_key, stats)
SELECT c.id, @window_hours::integer, c.source_key, coalesce(s.o, '{}'::jsonb) || coalesce(o.o, '{}'::jsonb)
FROM c LEFT JOIN sums s ON s.campaign_id = c.id LEFT JOIN objects o ON o.campaign_id = c.id
ON CONFLICT (tenant_id, campaign_id, window_hours) DO UPDATE
    SET source_key = excluded.source_key, stats = excluded.stats, computed_at = now()
RETURNING campaign_id, stats;

-- name: ComparedPeople :one
-- How many people the columns wrote to, and how many of them got a message
-- from more than one. col is the campaign's column (0, 1 …).
SELECT count(*)::bigint AS people, (count(*) FILTER (WHERE x.first <> x.last))::bigint AS several
FROM (SELECT r.contact_id, min(p.col) AS first, max(p.col) AS last
      FROM (SELECT unnest(@campaign_ids::uuid[]) AS id, unnest(@cols::integer[]) AS col) p
      JOIN campaign_recipients r ON r.campaign_id = p.id
      WHERE r.sent_at IS NOT NULL AND r.contact_id IS NOT NULL
      GROUP BY r.contact_id) x;

-- name: ComparedTemplates :many
-- The campaigns' templates as they are now.
SELECT DISTINCT ON (c.id) c.id AS campaign_id, t.category, t.components
FROM campaigns c JOIN phone_numbers p ON p.id = c.phone_number_id
JOIN message_templates t ON t.account_id = p.account_id AND t.name = c.template_name AND t.language = c.template_language
WHERE c.id = ANY(@campaign_ids::uuid[]) ORDER BY c.id, t.id;

-- name: ComparedNumbers :many
SELECT id, display_phone_number, verified_name FROM phone_numbers WHERE id = ANY(@ids::uuid[]);

-- name: AudienceNames :many
-- Names of the segments, groups and tags campaigns were sent to.
SELECT id, name FROM segments WHERE id = ANY(@ids::uuid[])
UNION ALL SELECT id, name FROM contact_groups WHERE id = ANY(@ids::uuid[])
UNION ALL SELECT id, name FROM tags WHERE id = ANY(@ids::uuid[]);

-- name: InsertComparisonExport :one
INSERT INTO campaign_comparison_exports (format, selection, content, locale, timezone, requested_by)
VALUES (@format, @selection, @content, @locale, @timezone, sqlc.narg(requested_by)) RETURNING *;

-- name: GetComparisonExport :one
SELECT * FROM campaign_comparison_exports WHERE id = @id;

-- name: ListComparisonExports :many
SELECT * FROM campaign_comparison_exports WHERE requested_by = @requested_by ORDER BY id DESC LIMIT 20;

-- name: ClaimComparisonExport :one
UPDATE campaign_comparison_exports SET status = 'running' WHERE id = @id AND status IN ('queued', 'running') RETURNING *;

-- name: FinishComparisonExport :exec
UPDATE campaign_comparison_exports SET status = 'done', file_key = @file_key, filename = @filename, size_bytes = @size_bytes,
    content = NULL, finished_at = now(), expires_at = @expires_at
WHERE id = @id;

-- name: FailComparisonExport :exec
UPDATE campaign_comparison_exports SET status = 'failed', error = @error, content = NULL, finished_at = now() WHERE id = @id;

-- name: ExpiredComparisonExports :many
UPDATE campaign_comparison_exports SET status = 'expired' WHERE status = 'done' AND expires_at < now() RETURNING id, file_key;

-- name: FailStaleComparisonExports :exec
UPDATE campaign_comparison_exports SET status = 'failed', error = @error, content = NULL, finished_at = now()
WHERE status IN ('queued', 'running') AND created_at < now() - interval '30 minutes';
