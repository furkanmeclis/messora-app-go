-- +goose NO TRANSACTION
-- +goose Up
-- Every list of campaigns counts these recipients: only they are in the
-- index. Built without blocking writes; an index left half built by an
-- interrupted run goes first.
-- squawk-ignore ban-concurrent-index-creation-in-transaction, require-lock-timeout, require-statement-timeout
DROP INDEX CONCURRENTLY IF EXISTS campaign_recipients_erased_auto_reply_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS campaign_recipients_erased_auto_reply_idx
    ON campaign_recipients (campaign_id) WHERE erased_auto_reply;

-- +goose Down
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS campaign_recipients_erased_auto_reply_idx;
