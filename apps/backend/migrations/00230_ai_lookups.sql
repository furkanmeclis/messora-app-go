-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The AI looks things up while it answers (docs/AI.md "Lookups").

-- Which groups of lookup tools a profile may use (e.g. ["store"]).
ALTER TABLE ai_profiles ADD COLUMN lookups jsonb NOT NULL DEFAULT '[]'
    CONSTRAINT ai_profiles_lookups_check CHECK (jsonb_typeof(lookups) = 'array');

-- A turn that looks things up makes several requests; round tells them
-- apart (0 = the first), so the hourly limit counts turns.
-- squawk-ignore prefer-bigint-over-smallint
ALTER TABLE ai_usage ADD COLUMN round smallint NOT NULL DEFAULT 0;

-- Each lookup is an item of the conversation's timeline: the tool, how it
-- ended and how much it found, never the data.
-- squawk-ignore ban-drop-constraint
ALTER TABLE conversation_activity DROP CONSTRAINT conversation_activity_kind_check;
ALTER TABLE conversation_activity ADD CONSTRAINT conversation_activity_kind_check CHECK (kind IN (
    'handed_to_ai', 'handed_to_human', 'ai_mode_changed', 'assignee_changed', 'closed', 'reopened',
    'note_added', 'ai_action', 'ai_reply_sent', 'ai_draft_created', 'ai_draft_decided', 'ai_error',
    'escalation', 'handoff_accepted', 'automation_started', 'automation_completed', 'automation_failed',
    'message_sent', 'message_failed', 'contact_ai_disabled', 'contact_ai_enabled', 'profile_completed',
    'transferred', 'ai_profile_changed', 'automation_refused', 'ai_lookup')) NOT VALID;

-- +goose Down
DELETE FROM conversation_activity WHERE kind = 'ai_lookup';
-- squawk-ignore ban-drop-constraint
ALTER TABLE conversation_activity DROP CONSTRAINT conversation_activity_kind_check;
ALTER TABLE conversation_activity ADD CONSTRAINT conversation_activity_kind_check CHECK (kind IN (
    'handed_to_ai', 'handed_to_human', 'ai_mode_changed', 'assignee_changed', 'closed', 'reopened',
    'note_added', 'ai_action', 'ai_reply_sent', 'ai_draft_created', 'ai_draft_decided', 'ai_error',
    'escalation', 'handoff_accepted', 'automation_started', 'automation_completed', 'automation_failed',
    'message_sent', 'message_failed', 'contact_ai_disabled', 'contact_ai_enabled', 'profile_completed',
    'transferred', 'ai_profile_changed', 'automation_refused')) NOT VALID;
-- squawk-ignore ban-drop-column
ALTER TABLE ai_usage DROP COLUMN round;
-- squawk-ignore ban-drop-column
ALTER TABLE ai_profiles DROP COLUMN lookups;
