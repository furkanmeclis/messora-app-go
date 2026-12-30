-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- What a handoff of an AI profile adds (docs/AI.md "Handoff options"):
-- {"message", "assign_to", "ask_first"}; {} = nothing.
ALTER TABLE ai_profiles ADD COLUMN handoff_options jsonb NOT NULL DEFAULT '{}';
ALTER TABLE ai_profiles ADD CONSTRAINT ai_profiles_handoff_options_check CHECK (jsonb_typeof(handoff_options) = 'object') NOT VALID;

-- The AI's last message was a question back instead of a handoff: it asks
-- once, not twice in a row.
ALTER TABLE conversations ADD COLUMN ai_asked_back boolean NOT NULL DEFAULT false;

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-column
ALTER TABLE conversations DROP COLUMN IF EXISTS ai_asked_back;
-- squawk-ignore ban-drop-column
ALTER TABLE ai_profiles DROP COLUMN IF EXISTS handoff_options;
