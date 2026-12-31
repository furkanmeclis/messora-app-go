-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';

-- Every stored row has one of the old purposes; on its own, so the check
-- does not hold the lock of the change before it.
ALTER TABLE ai_usage VALIDATE CONSTRAINT ai_usage_purpose_check;

-- +goose Down
SELECT 1;
