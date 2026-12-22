-- +goose NO TRANSACTION
-- +goose Up
-- The department inbox lists a department's conversations by recency, and
-- the routing watchdog finds conversations still being routed. Built
-- without blocking writes; an index left half built by an interrupted run
-- goes first. No timeouts: outside a transaction they would stay with the
-- connection.
-- squawk-ignore ban-concurrent-index-creation-in-transaction, require-lock-timeout, require-statement-timeout
DROP INDEX CONCURRENTLY IF EXISTS conversations_department_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS conversations_department_idx
    ON conversations (tenant_id, department_id, last_message_at DESC, id DESC) WHERE department_id IS NOT NULL;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS conversations_routing_pending_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS conversations_routing_pending_idx
    ON conversations (routing_started_at) WHERE routing_state = 'pending';
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS messages_department_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS messages_department_idx
    ON messages (tenant_id, department_id) WHERE department_id IS NOT NULL;
-- The constraints 00133 added NOT VALID hold for every existing row (the
-- columns were added empty): validating them takes no blocking lock.
ALTER TABLE conversations VALIDATE CONSTRAINT conversations_routing_state_check;
ALTER TABLE conversations VALIDATE CONSTRAINT conversations_routing_reason_check;
ALTER TABLE conversations VALIDATE CONSTRAINT conversations_department_id_fkey;
ALTER TABLE campaigns VALIDATE CONSTRAINT campaigns_reply_window_hours_check;
ALTER TABLE campaigns VALIDATE CONSTRAINT campaigns_reply_department_id_fkey;

-- +goose Down
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS messages_department_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS conversations_routing_pending_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS conversations_department_idx;
