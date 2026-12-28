-- +goose NO TRANSACTION
-- +goose Up
-- Built without blocking writes; an index left half built by an interrupted
-- run goes first. No timeouts: outside a transaction they would stay with the
-- connection.

-- A template's own figures: template messages sent outside campaigns
-- (campaigns are counted from their recipients, so their messages are not in
-- this index and sending them costs nothing more). The name is not a column:
-- under row-level security the planner may not search by a jsonb value.
-- squawk-ignore ban-concurrent-index-creation-in-transaction, require-lock-timeout, require-statement-timeout
DROP INDEX CONCURRENTLY IF EXISTS messages_template_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS messages_template_idx
    ON messages (tenant_id, created_at)
    WHERE campaign_id IS NULL AND template_snapshot IS NOT NULL;
-- A template's timeline.
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS whatsapp_account_events_template_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS whatsapp_account_events_template_idx
    ON whatsapp_account_events (account_id, occurred_at DESC)
    WHERE kind IN ('template_change', 'template_category');

-- +goose Down
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS whatsapp_account_events_template_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS messages_template_idx;
