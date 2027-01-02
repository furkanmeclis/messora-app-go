-- +goose NO TRANSACTION
-- +goose Up
-- The inbox's tabs say how many open conversations they hold: all, the
-- member's own and nobody's (CountInboxTab). Only open conversations are in
-- the index, by who has them; last_inbound_at tells those the customer wrote
-- in from threads a campaign started. Built without blocking writes; an
-- index left half built by an interrupted run goes first.
-- squawk-ignore ban-concurrent-index-creation-in-transaction, require-lock-timeout, require-statement-timeout
DROP INDEX CONCURRENTLY IF EXISTS conversations_open_assignee_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS conversations_open_assignee_idx
    ON conversations (tenant_id, assignee_id, last_inbound_at) WHERE status = 'open';

-- +goose Down
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS conversations_open_assignee_idx;
