-- +goose NO TRANSACTION
-- +goose Up
-- Built without blocking writes; an index left half built by an interrupted
-- run goes first. No timeouts: outside a transaction they would stay with the
-- connection.

-- The trash list and the job that empties it.
-- squawk-ignore ban-concurrent-index-creation-in-transaction, require-lock-timeout, require-statement-timeout
DROP INDEX CONCURRENTLY IF EXISTS contacts_trash_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS contacts_trash_idx ON contacts (tenant_id, deleted_at DESC, id DESC) WHERE deleted_at IS NOT NULL;
-- Counting contacts asks every row whether it is in the trash: from the index
-- alone.
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS contacts_live_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS contacts_live_idx ON contacts (tenant_id, id DESC) INCLUDE (deleted_at);
-- Who waits: the notifications of every minute, the waiting and overdue lists.
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS conversations_waiting_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS conversations_waiting_idx
    ON conversations (tenant_id, waiting_since, id) WHERE status = 'open' AND waiting_since IS NOT NULL;

-- +goose Down
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS conversations_waiting_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS contacts_live_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS contacts_trash_idx;
