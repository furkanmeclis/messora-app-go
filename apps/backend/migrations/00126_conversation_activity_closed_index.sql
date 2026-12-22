-- +goose NO TRANSACTION
-- +goose Up
-- The home's figures count one workspace's closed conversations over the
-- last 14 days (OpsPulseClosed). Without this index that read walked every
-- workspace's activity rows of the period and RLS dropped the others after
-- reading them. Built without blocking writes; an index left half built by
-- an interrupted run goes first. No timeouts: outside a transaction they
-- would stay with the connection.
-- squawk-ignore ban-concurrent-index-creation-in-transaction, require-lock-timeout, require-statement-timeout
DROP INDEX CONCURRENTLY IF EXISTS conversation_activity_closed_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS conversation_activity_closed_idx
    ON conversation_activity (tenant_id, created_at) WHERE kind = 'closed';

-- +goose Down
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS conversation_activity_closed_idx;
