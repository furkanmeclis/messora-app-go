-- The Google section of the platform admin panel (migration 00092,
-- docs/GOOGLE.md): the stored index status of the website's pages.

-- name: EnsureGoogleIndexState :exec
INSERT INTO google_index_state (site) VALUES (@site) ON CONFLICT (site) DO NOTHING;

-- name: GetGoogleIndexState :one
SELECT * FROM google_index_state WHERE site = @site;

-- name: RequestGoogleIndexRun :exec
UPDATE google_index_state SET requested_at = coalesce(requested_at, @now::timestamptz) WHERE site = @site;

-- name: ClaimGoogleIndexRun :one
-- The run that is due: asked for by the admin or by the clock, and not
-- running already (a run started before @stale was lost).
UPDATE google_index_state SET started_at = @now::timestamptz
WHERE site = @site AND (requested_at IS NOT NULL OR next_run_at <= @now::timestamptz)
  AND (started_at IS NULL OR started_at < @stale::timestamptz)
RETURNING *;

-- name: FinishGoogleIndexRun :exec
-- A request made while the run was going on stays for the next one, and so
-- does the run's own when pages are left (@more).
UPDATE google_index_state
SET finished_at = @now::timestamptz, next_run_at = @next_run_at, last_error = @last_error,
    requested_at = CASE WHEN requested_at <= started_at AND NOT @more::boolean THEN NULL ELSE requested_at END, started_at = NULL
WHERE site = @site;

-- name: TakeGoogleInspection :one
-- Counts one inspection of @day while the day's use is below @max (no row
-- otherwise).
UPDATE google_index_state
SET quota_used = CASE WHEN quota_day = @day::date THEN quota_used + 1 ELSE 1 END, quota_day = @day::date
WHERE site = @site AND (quota_day <> @day::date OR quota_used < @max_used::bigint)
RETURNING quota_used;

-- name: UpsertGooglePages :exec
INSERT INTO google_url_inspections (site, url, seen_at)
SELECT @site, u, @now::timestamptz FROM unnest(@urls::text[]) AS u
ON CONFLICT (site, url) DO UPDATE SET seen_at = excluded.seen_at;

-- name: DeleteUnlistedGooglePages :execrows
DELETE FROM google_url_inspections WHERE site = @site AND seen_at < @before;

-- name: ListGooglePages :many
SELECT * FROM google_url_inspections WHERE site = @site ORDER BY url;

-- name: GetGooglePage :one
SELECT * FROM google_url_inspections WHERE site = @site AND url = @url;

-- name: ListGooglePagesDue :many
SELECT url FROM google_url_inspections
WHERE site = @site AND (tried_at IS NULL OR tried_at < @before::timestamptz)
ORDER BY tried_at NULLS FIRST, url LIMIT @lim;

-- name: SaveGoogleInspection :one
UPDATE google_url_inspections
SET tried_at = @now::timestamptz, inspected_at = @now::timestamptz, error = '', verdict = @verdict, coverage = @coverage, robots = @robots,
    indexing = @indexing, fetch_state = @fetch_state, google_canonical = @google_canonical, user_canonical = @user_canonical,
    link = @link, last_crawled_at = sqlc.narg(last_crawled_at)
WHERE site = @site AND url = @url
RETURNING *;

-- name: SaveGoogleInspectionError :exec
UPDATE google_url_inspections SET tried_at = @now::timestamptz, error = @error WHERE site = @site AND url = @url;
