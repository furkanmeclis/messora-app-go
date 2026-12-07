-- The stored Search Console and Analytics figures of the platform admin
-- panel's Google section (migration 00097, docs/GOOGLE.md "Stored figures").

-- name: EnsureGoogleSyncState :exec
INSERT INTO google_sync_state (source, property) VALUES (@source, @property) ON CONFLICT (source, property) DO NOTHING;

-- name: GetGoogleSyncState :one
SELECT * FROM google_sync_state WHERE source = @source AND property = @property;

-- name: RequestGoogleSync :exec
UPDATE google_sync_state SET requested_at = coalesce(requested_at, @now::timestamptz) WHERE source = @source AND property = @property;

-- name: ClaimGoogleSync :one
-- The run that is due: asked for by the admin, by the clock or by a backfill
-- that goes on, and not running already (a run started before @stale was
-- lost).
UPDATE google_sync_state SET started_at = @now::timestamptz
WHERE source = @source AND property = @property
  AND (requested_at IS NOT NULL OR next_run_at <= @now::timestamptz OR more)
  AND (started_at IS NULL OR started_at < @stale::timestamptz)
RETURNING *;

-- name: SaveGoogleSyncProgress :exec
-- What a part of a run stored; written after each part, so the next run
-- goes on from there.
UPDATE google_sync_state
SET oldest_day = sqlc.narg(oldest_day), newest_day = sqlc.narg(newest_day), backfill_to = sqlc.narg(backfill_to),
    backfill_done = @backfill_done, incomplete_from = sqlc.narg(incomplete_from), time_zone = @time_zone,
    key_events = @key_events::text[], thresholded = @thresholded, rows_stored = rows_stored + @rows::bigint
WHERE source = @source AND property = @property;

-- name: FinishGoogleSync :exec
-- A request made while the run was going on stays for the next one.
UPDATE google_sync_state
SET finished_at = @now::timestamptz, next_run_at = @next_run_at, more = @more, last_error = @last_error,
    last_success_at = CASE WHEN @succeeded::boolean THEN @now::timestamptz ELSE last_success_at END,
    requested_at = CASE WHEN requested_at <= started_at THEN NULL ELSE requested_at END, started_at = NULL
WHERE source = @source AND property = @property;

-- name: TakeGoogleSyncCalls :one
-- Counts @calls calls of @day while the day's use stays within @max_used
-- (no row otherwise).
UPDATE google_sync_state
SET calls_used = CASE WHEN calls_day = @day::date THEN calls_used + @calls::bigint ELSE @calls::bigint END, calls_day = @day::date
WHERE source = @source AND property = @property AND (calls_day <> @day::date OR calls_used + @calls::bigint <= @max_used::bigint)
RETURNING calls_used;

-- name: UpsertGoogleSearchRows :exec
INSERT INTO google_search_daily (site, grain, day, query, page, country, device, clicks, impressions, position_sum, synced_at)
-- Set-returning functions side by side in the select list run in step.
SELECT @site, @grain, unnest(@days::date[]), unnest(@queries::text[]), unnest(@pages::text[]), unnest(@countries::text[]),
       unnest(@devices::text[]), unnest(@clicks::bigint[]), unnest(@impressions::bigint[]), unnest(@position_sums::float8[]),
       @synced_at::timestamptz
ON CONFLICT (site, grain, day, query, page, country, device)
DO UPDATE SET clicks = excluded.clicks, impressions = excluded.impressions, position_sum = excluded.position_sum, synced_at = excluded.synced_at;

-- name: DeleteStaleGoogleSearchRows :execrows
-- The rows of re-fetched days that Google no longer reports.
DELETE FROM google_search_daily
WHERE site = @site AND grain = @grain AND day BETWEEN @from_day::date AND @to_day::date AND synced_at < @synced_at::timestamptz;

-- name: UpsertGoogleAnalyticsRows :exec
INSERT INTO google_analytics_daily (property, report, day, name, users, new_users, sessions, engaged_sessions, views, event_count,
                                    key_events, session_seconds, synced_at)
SELECT @property, @report, unnest(@days::date[]), unnest(@names::text[]), unnest(@users::bigint[]), unnest(@new_users::bigint[]),
       unnest(@sessions::bigint[]), unnest(@engaged_sessions::bigint[]), unnest(@views::bigint[]), unnest(@event_counts::bigint[]),
       unnest(@key_events::float8[]), unnest(@session_seconds::float8[]), @synced_at::timestamptz
ON CONFLICT (property, report, day, name)
DO UPDATE SET users = excluded.users, new_users = excluded.new_users, sessions = excluded.sessions,
              engaged_sessions = excluded.engaged_sessions, views = excluded.views, event_count = excluded.event_count,
              key_events = excluded.key_events, session_seconds = excluded.session_seconds, synced_at = excluded.synced_at;

-- name: DeleteStaleGoogleAnalyticsRows :execrows
DELETE FROM google_analytics_daily
WHERE property = @property AND report = @report AND day BETWEEN @from_day::date AND @to_day::date AND synced_at < @synced_at::timestamptz;

-- name: SumGoogleSearch :many
-- A grain's figures in a range, summed by day or by its dimension (@by: day,
-- query, page, country, device; anything else: one row of totals).
SELECT (CASE @by::text WHEN 'day' THEN to_char(day, 'YYYY-MM-DD') WHEN 'query' THEN query WHEN 'page' THEN page
                       WHEN 'country' THEN country WHEN 'device' THEN device ELSE '' END)::text AS key,
       sum(clicks)::bigint AS clicks, sum(impressions)::bigint AS impressions, sum(position_sum)::float8 AS position_sum
FROM google_search_daily
WHERE site = @site AND grain = @grain AND day BETWEEN @from_day::date AND @to_day::date
GROUP BY 1
ORDER BY 2 DESC, 3 DESC, 1
LIMIT @lim;

-- name: SumGoogleSearchForQuery :many
-- One query's figures (grains query, query_page, query_country,
-- query_device), summed like SumGoogleSearch.
SELECT (CASE @by::text WHEN 'day' THEN to_char(day, 'YYYY-MM-DD') WHEN 'page' THEN page
                       WHEN 'country' THEN country WHEN 'device' THEN device ELSE '' END)::text AS key,
       sum(clicks)::bigint AS clicks, sum(impressions)::bigint AS impressions, sum(position_sum)::float8 AS position_sum
FROM google_search_daily
WHERE site = @site AND grain = @grain AND query = @query AND day BETWEEN @from_day::date AND @to_day::date
GROUP BY 1
ORDER BY 2 DESC, 3 DESC, 1
LIMIT @lim;

-- name: SumGoogleSearchForPage :many
-- One page's figures (grains page, query_page, page_country, page_device).
SELECT (CASE @by::text WHEN 'day' THEN to_char(day, 'YYYY-MM-DD') WHEN 'query' THEN query
                       WHEN 'country' THEN country WHEN 'device' THEN device ELSE '' END)::text AS key,
       sum(clicks)::bigint AS clicks, sum(impressions)::bigint AS impressions, sum(position_sum)::float8 AS position_sum
FROM google_search_daily
WHERE site = @site AND grain = @grain AND page = @page AND day BETWEEN @from_day::date AND @to_day::date
GROUP BY 1
ORDER BY 2 DESC, 3 DESC, 1
LIMIT @lim;

-- name: SumGoogleAnalytics :many
-- A report's figures in a range, summed by day (@by_day) or by its
-- dimension's value, the most sessions, views or events first.
SELECT (CASE WHEN @by_day::boolean THEN to_char(day, 'YYYY-MM-DD') ELSE name END)::text AS key,
       sum(users)::bigint AS users, sum(new_users)::bigint AS new_users, sum(sessions)::bigint AS sessions,
       sum(engaged_sessions)::bigint AS engaged_sessions, sum(views)::bigint AS views, sum(event_count)::bigint AS event_count,
       sum(key_events)::float8 AS key_events, sum(session_seconds)::float8 AS session_seconds
FROM google_analytics_daily
WHERE property = @property AND report = @report AND day BETWEEN @from_day::date AND @to_day::date
GROUP BY 1
ORDER BY 4 DESC, 6 DESC, 7 DESC, 1
LIMIT @lim;
