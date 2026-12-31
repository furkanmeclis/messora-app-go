-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- What Ora does by itself is AI usage of its own purpose, so its credits
-- stand on their own line (docs/ASSISTANT.md "Ora's own work").
-- squawk-ignore ban-drop-constraint
ALTER TABLE ai_usage DROP CONSTRAINT IF EXISTS ai_usage_purpose_check;
ALTER TABLE ai_usage ADD CONSTRAINT ai_usage_purpose_check
    CHECK (purpose IN ('reply', 'suggest', 'classify', 'extract', 'summarize', 'automation', 'test', 'assistant', 'route', 'auto_reply', 'routine')) NOT VALID;

-- +goose Down
DELETE FROM ai_usage WHERE purpose = 'routine';
-- squawk-ignore ban-drop-constraint
ALTER TABLE ai_usage DROP CONSTRAINT IF EXISTS ai_usage_purpose_check;
ALTER TABLE ai_usage ADD CONSTRAINT ai_usage_purpose_check
    CHECK (purpose IN ('reply', 'suggest', 'classify', 'extract', 'summarize', 'automation', 'test', 'assistant', 'route', 'auto_reply')) NOT VALID;
