-- +goose NO TRANSACTION
-- +goose Up
-- The clean-up of raw webhooks (whatsapp:webhook_cleanup) walks one
-- workspace's events by age. Built without blocking the webhooks that come
-- in meanwhile; an index left half built by an interrupted run goes first.
-- No timeouts: outside a transaction they would stay with the connection.
-- squawk-ignore ban-concurrent-index-creation-in-transaction, require-lock-timeout, require-statement-timeout
DROP INDEX CONCURRENTLY IF EXISTS webhook_events_tenant_received_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY webhook_events_tenant_received_idx ON webhook_events (tenant_id, received_at, id);

-- +goose Down
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS webhook_events_tenant_received_idx;
