-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The AI reads pictures, PDFs and sheets a customer sends (docs/AI.md
-- "Customers' files"). Off on every profile until somebody turns it on.
ALTER TABLE ai_profiles ADD COLUMN read_files boolean NOT NULL DEFAULT false;

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-column
ALTER TABLE ai_profiles DROP COLUMN IF EXISTS read_files;
