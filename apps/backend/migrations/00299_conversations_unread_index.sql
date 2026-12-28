-- +goose NO TRANSACTION
-- +goose Up
-- The panel's menu counts the open conversations with unread messages on
-- every page and after every burst of answers. Only those rows are in the
-- index, so the count never reads the rest of the inbox. Built without
-- blocking writes; an index left half built by an interrupted run goes
-- first.
-- squawk-ignore ban-concurrent-index-creation-in-transaction, require-lock-timeout, require-statement-timeout
DROP INDEX CONCURRENTLY IF EXISTS conversations_unread_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS conversations_unread_idx
    ON conversations (tenant_id) WHERE status = 'open' AND unread_count > 0;

-- +goose Down
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS conversations_unread_idx;
