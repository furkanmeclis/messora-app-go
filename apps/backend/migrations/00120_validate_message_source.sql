-- +goose Up
-- The scan of a large table, apart from 00119: in a transaction of its own
-- it holds only a lock that reads and writes pass.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30min';
ALTER TABLE messages VALIDATE CONSTRAINT messages_source_check;
ALTER TABLE messages VALIDATE CONSTRAINT messages_sent_by_check;
ALTER TABLE consent_events VALIDATE CONSTRAINT consent_events_source_check;

-- +goose Down
SELECT 1;
