-- +goose NO TRANSACTION
-- +goose Up
-- Uploads go on while the files' new reference is checked and indexed; an
-- index left half built by an interrupted run goes first.
-- squawk-ignore require-lock-timeout, require-statement-timeout
ALTER TABLE support_attachments VALIDATE CONSTRAINT support_attachments_feedback_response_fkey;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS support_attachments_feedback_response_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY IF NOT EXISTS support_attachments_feedback_response_idx
    ON support_attachments (tenant_id, feedback_response_id) WHERE feedback_response_id IS NOT NULL;

-- +goose Down
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS support_attachments_feedback_response_idx;
