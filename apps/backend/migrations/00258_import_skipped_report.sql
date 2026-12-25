-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The rows an import skipped (already stored, or repeated in the file) and
-- why, as a file beside the error report. Null: none, or an older import.
ALTER TABLE contact_imports ADD COLUMN IF NOT EXISTS skipped_report_key text;

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE contact_imports DROP COLUMN IF EXISTS skipped_report_key;
