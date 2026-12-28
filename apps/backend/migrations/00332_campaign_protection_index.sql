-- +goose NO TRANSACTION
-- +goose Up
-- Built without blocking writes; an index left half built by an interrupted
-- run goes first.
-- The latest attempts of a campaign with their signals, from the index alone
-- (campaign protection, sending health, earlier campaigns). It takes the
-- place of campaign_recipients_attempted_idx, so writes keep as many indexes.
-- squawk-ignore ban-concurrent-index-creation-in-transaction, require-lock-timeout, require-statement-timeout
DROP INDEX CONCURRENTLY IF EXISTS campaign_recipients_signals_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY campaign_recipients_signals_idx ON campaign_recipients (campaign_id, attempted_at DESC)
    INCLUDE (deferred_at, marketing_off_at, spam_limited_at, opted_out_at) WHERE attempted_at IS NOT NULL;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS campaign_recipients_attempted_idx;

-- +goose Down
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS campaign_recipients_attempted_idx ON campaign_recipients (campaign_id, attempted_at DESC) WHERE attempted_at IS NOT NULL;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS campaign_recipients_signals_idx;
