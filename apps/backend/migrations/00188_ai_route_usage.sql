-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Departments mode routes conversations through the company's AI
-- (departments spec D8): those calls are AI usage of their own purpose,
-- with the department the answer named and how the answer was taken.
-- squawk-ignore ban-drop-constraint
ALTER TABLE ai_usage DROP CONSTRAINT IF EXISTS ai_usage_purpose_check;
ALTER TABLE ai_usage ADD CONSTRAINT ai_usage_purpose_check
    CHECK (purpose IN ('reply', 'suggest', 'classify', 'extract', 'summarize', 'automation', 'test', 'assistant', 'route')) NOT VALID;
-- Every stored row has one of the old purposes.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE ai_usage VALIDATE CONSTRAINT ai_usage_purpose_check;

-- The department of a routing answer (a usage log: no foreign key, the
-- row keeps the id when the department goes).
ALTER TABLE ai_usage ADD COLUMN department_id uuid;
-- matched: placed; unsure: below the threshold or "unsure"; invalid: an
-- answer naming no known department.
ALTER TABLE ai_usage ADD COLUMN route_outcome text;
ALTER TABLE ai_usage ADD CONSTRAINT ai_usage_route_outcome_check
    CHECK (route_outcome IN ('matched', 'unsure', 'invalid')) NOT VALID;
-- A new column: every row is NULL.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE ai_usage VALIDATE CONSTRAINT ai_usage_route_outcome_check;

-- +goose Down
SET LOCAL lock_timeout = '5s';
-- squawk-ignore ban-drop-column
ALTER TABLE ai_usage DROP COLUMN IF EXISTS route_outcome;
-- squawk-ignore ban-drop-column
ALTER TABLE ai_usage DROP COLUMN IF EXISTS department_id;
DELETE FROM ai_usage WHERE purpose = 'route';
-- squawk-ignore ban-drop-constraint
ALTER TABLE ai_usage DROP CONSTRAINT IF EXISTS ai_usage_purpose_check;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE ai_usage ADD CONSTRAINT ai_usage_purpose_check
    CHECK (purpose IN ('reply', 'suggest', 'classify', 'extract', 'summarize', 'automation', 'test', 'assistant')) NOT VALID;
