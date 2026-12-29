-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';

-- Every stored row has one of the purposes from before 00350. In a
-- migration of its own, so that ai_usage stays writable meanwhile.
ALTER TABLE ai_usage VALIDATE CONSTRAINT ai_usage_purpose_check;

-- +goose Down
SELECT 1;
