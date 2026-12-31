-- "No reply needed" for many conversations at once (docs/INBOX.md "Waiting
-- customers"). Each change locks the conversations in a statement of its
-- own: what it checks afterwards is what a message that was just arriving
-- left behind.

-- name: AutomaticWaitIDs :many
-- Open conversations whose customer waits because of automatic messages only
-- (of ids, when given).
SELECT c.id FROM conversations c
WHERE c.status = 'open' AND c.waiting_since IS NOT NULL
  AND (sqlc.narg(ids)::uuid[] IS NULL OR c.id = ANY (sqlc.narg(ids)::uuid[]))
  AND wait_is_automatic(c.contact_id, c.phone_number_id, c.waiting_since);

-- name: TryLockConversations :many
-- LockConversation for several: those that nobody else holds. Waiting for one
-- with others locked is how deadlocks come about.
SELECT * FROM conversations WHERE id = ANY (@ids::uuid[]) FOR UPDATE SKIP LOCKED;

-- name: InsertNoReplyBatch :one
INSERT INTO no_reply_batches (kind, created_by) VALUES (@kind, sqlc.narg(created_by)) RETURNING *;

-- name: SetNoReplyNeededMany :many
-- SetNoReplyNeeded for locked conversations: those that still wait and whose
-- customer wrote nothing after as_of; one handed over that nobody has taken
-- only with handed_over.
UPDATE conversations c SET no_reply_at = now(), no_reply_from = c.waiting_since, waiting_since = NULL, updated_at = now()
WHERE c.id = ANY (@ids::uuid[]) AND c.status = 'open' AND c.waiting_since IS NOT NULL
  AND (@handed_over::bool OR c.pending_handoff_id IS NULL)
  AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.contact_id = c.contact_id AND m.phone_number_id = c.phone_number_id
      AND m.direction = 'inbound' AND m.created_at > @as_of::timestamptz)
RETURNING c.*;

-- name: CleanUpWaits :many
-- SetNoReplyNeeded for the locked conversations wait_cleanup lets go.
UPDATE conversations c SET no_reply_at = now(), no_reply_from = c.waiting_since, waiting_since = NULL, updated_at = now()
WHERE c.id = ANY (@ids::uuid[]) AND wait_cleanup(c.id) = 'automatic'
RETURNING c.*;

-- name: AddNoReplyItems :exec
-- Notes what a batch just marked.
WITH items AS (
    INSERT INTO no_reply_items (batch_id, conversation_id, no_reply_at)
    SELECT @batch_id, c.id, c.no_reply_at FROM conversations c WHERE c.id = ANY (@ids::uuid[]) AND c.no_reply_at IS NOT NULL
)
UPDATE no_reply_batches b SET marked = b.marked + cardinality(@ids::uuid[]) WHERE b.id = @batch_id;

-- name: GetNoReplyBatch :one
SELECT * FROM no_reply_batches WHERE id = @id;

-- name: OpenCleanups :many
-- Runs of the tidying up that were not taken back, newest first.
SELECT * FROM no_reply_batches WHERE kind = 'cleanup' AND undone_at IS NULL ORDER BY id DESC;

-- name: NoReplyBatchConversations :many
-- What a batch marked and nothing changed since: no message, no answer, not
-- taken back by hand, not closed. A merge of contacts may leave a
-- conversation in it twice.
SELECT DISTINCT i.conversation_id FROM no_reply_items i JOIN conversations c ON c.id = i.conversation_id
WHERE i.batch_id = @batch_id AND c.no_reply_at = i.no_reply_at AND c.status = 'open'
ORDER BY i.conversation_id;

-- name: RestoreNoReplyBatch :many
-- ClearNoReplyNeeded for the locked ones of these conversations a batch
-- marked: they wait again, since when they did.
UPDATE conversations c SET waiting_since = coalesce(c.no_reply_from, c.last_inbound_at), no_reply_at = NULL, no_reply_from = NULL, updated_at = now()
FROM no_reply_items i
WHERE i.batch_id = @batch_id AND i.conversation_id = c.id AND c.id = ANY (@ids::uuid[])
  AND c.no_reply_at = i.no_reply_at AND c.status = 'open'
RETURNING c.*;

-- name: AddNoReplyRestored :exec
UPDATE no_reply_batches SET restored = restored + @restored WHERE id = @id;

-- name: NoReplyBatchUndone :exec
UPDATE no_reply_batches SET undone_at = coalesce(undone_at, now()) WHERE id = @id;

-- name: CleanUpWaitIDs :many
-- Conversations CleanUpWaits would let go now, a page after the id before.
SELECT id FROM conversations WHERE status = 'open' AND waiting_since IS NOT NULL AND id > @after AND wait_cleanup(id) = 'automatic'
ORDER BY id LIMIT @lim;

-- name: CountCleanup :many
-- What tidying up would do with the waiting conversations (wait_cleanup).
SELECT w.outcome::text AS outcome, count(*)::bigint AS n
FROM (SELECT wait_cleanup(c.id) AS outcome FROM conversations c WHERE c.status = 'open' AND c.waiting_since IS NOT NULL) w
WHERE w.outcome IS NOT NULL
GROUP BY w.outcome;
