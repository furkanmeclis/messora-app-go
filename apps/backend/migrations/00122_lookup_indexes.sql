-- +goose NO TRANSACTION
-- +goose Up
-- The automation that wrote a message, looked up before every automatic
-- answer is sent; and whether a workspace has contacts that do not count
-- towards its plan, asked when a campaign starts (none without an import:
-- the index is empty then). Built without blocking writes; an index left
-- half built by an interrupted run goes first. No timeouts: outside a
-- transaction they would stay with the connection.
-- squawk-ignore ban-concurrent-index-creation-in-transaction, require-lock-timeout, require-statement-timeout
DROP INDEX CONCURRENTLY IF EXISTS automation_sends_message_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY automation_sends_message_idx ON automation_sends (message_id);
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS contacts_uncounted_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY contacts_uncounted_idx ON contacts (tenant_id) WHERE NOT counted;

-- +goose Down
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS contacts_uncounted_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS automation_sends_message_idx;
