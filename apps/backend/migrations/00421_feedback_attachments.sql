-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Screenshots of a feedback form, next to those of tickets and quick
-- feedback. When the answer goes (the account's deletion), the file counts
-- as an upload that was never sent and the hourly job removes it.
ALTER TABLE support_attachments ADD COLUMN feedback_response_id uuid;
ALTER TABLE support_attachments ADD CONSTRAINT support_attachments_feedback_response_fkey FOREIGN KEY (tenant_id, feedback_response_id)
    REFERENCES feedback_responses (tenant_id, id) ON DELETE SET NULL (feedback_response_id) NOT VALID;

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-column
ALTER TABLE support_attachments DROP COLUMN IF EXISTS feedback_response_id;
