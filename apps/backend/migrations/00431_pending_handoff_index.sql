-- +goose NO TRANSACTION
-- +goose Up
-- Conversations that wait for somebody to take them over: few of many. Built
-- without blocking writes; an index left half built by an interrupted run
-- goes first.
-- squawk-ignore ban-concurrent-index-creation-in-transaction, require-lock-timeout, require-statement-timeout
DROP INDEX CONCURRENTLY IF EXISTS conversations_pending_handoff_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS conversations_pending_handoff_idx
    ON conversations (tenant_id, id) WHERE status = 'open' AND pending_handoff_id IS NOT NULL;

-- +goose Down
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS conversations_pending_handoff_idx;
