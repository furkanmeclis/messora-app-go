-- name: InsertOutboxEvent :one
-- The database clock is the only clock: delays are relative to now() so
-- skew between application hosts and PostgreSQL cannot hide events.
-- tenant_id is the writer's tenant; row-level security rejects any other.
INSERT INTO outbox_events (tenant_id, topic, payload, available_at)
VALUES (sqlc.narg(tenant_id)::uuid, @topic, @payload, now() + make_interval(secs => @delay_seconds::double precision))
RETURNING id;

-- name: ClaimOutboxBatch :many
-- Rows stay locked until the surrounding transaction ends, so concurrent
-- relays never publish the same event twice in parallel. tasks true claims
-- queue tasks only, false everything else, null both.
--
-- line names the events that must go out one after the other: those of a
-- channel, and of all campaign channels together, since the apps hear about
-- a campaign on two of them and show the last thing they heard. A realtime
-- event that failed holds back the later ones of its line until it is tried
-- again, but not for ever: one Centrifugo never takes (after five tries,
-- about half a minute) lets the others pass.
WITH waiting AS MATERIALIZED (
    SELECT w.tenant_id, CASE WHEN w.topic LIKE 'rt:campaign:%' THEN 'rt:campaign:' ELSE w.topic END AS line, min(w.id) AS id
    FROM outbox_events w
    WHERE w.published_at IS NULL AND w.available_at > now() AND w.attempts BETWEEN 1 AND 5
      AND w.topic NOT LIKE 'task:%' AND sqlc.narg(tasks)::boolean IS DISTINCT FROM true
    GROUP BY 1, 2
)
SELECT o.id, o.tenant_id, o.topic, o.payload, o.attempts,
    (CASE WHEN o.topic LIKE 'rt:campaign:%' THEN 'rt:campaign:' ELSE o.topic END)::text AS line
FROM outbox_events o
WHERE o.published_at IS NULL
  AND o.available_at <= now()
  AND (sqlc.narg(tasks)::boolean IS NULL OR (o.topic LIKE 'task:%') = sqlc.narg(tasks)::boolean)
  AND NOT EXISTS (
    SELECT 1 FROM waiting w
    WHERE w.tenant_id IS NOT DISTINCT FROM o.tenant_id AND w.id < o.id
      AND w.line = CASE WHEN o.topic LIKE 'rt:campaign:%' THEN 'rt:campaign:' ELSE o.topic END)
ORDER BY o.id
LIMIT @batch_size
FOR UPDATE OF o SKIP LOCKED;

-- name: MarkOutboxPublished :exec
UPDATE outbox_events
SET published_at = now(), attempts = attempts + 1, last_error = NULL
WHERE id = ANY(@ids::bigint[]);

-- name: MarkOutboxFailed :exec
UPDATE outbox_events
SET attempts = attempts + 1,
    last_error = @last_error,
    available_at = now() + make_interval(secs => @retry_in_seconds::double precision)
WHERE id = @id;

-- name: DeletePublishedOutboxBefore :execrows
DELETE FROM outbox_events
WHERE id IN (
    SELECT o.id FROM outbox_events o
    WHERE o.published_at < @cutoff
    ORDER BY o.id
    LIMIT @batch_size
);

-- name: CountUnpublishedOutbox :one
SELECT count(*) FROM outbox_events WHERE published_at IS NULL;
