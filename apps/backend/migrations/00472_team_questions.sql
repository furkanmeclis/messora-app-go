-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Questions the AI asks the team instead of handing a customer over at once
-- (docs/AI.md "Ask the team"). At most one is open per conversation. Every
-- time limit is a column, so nothing is lost when a process restarts:
-- expires_at never moves; a claim lasts until claim_until, and release_at
-- opens the question to everybody again when nobody reacts.
CREATE TABLE team_questions (
    id                uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id         uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    conversation_id   uuid NOT NULL,
    -- The customer's message the question is about (the newest one).
    message_id        uuid NOT NULL,
    phone_number_id   uuid NOT NULL,
    profile_id        uuid REFERENCES ai_profiles (id) ON DELETE SET NULL,
    status            text NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'claimed', 'answered', 'handed_over', 'taken_over', 'cancelled')),
    reason            text NOT NULL CHECK (reason IN ('no_answer', 'low_confidence')),
    -- The customer's question in one neutral sentence, and what it is about.
    question          text NOT NULL DEFAULT '' CHECK (length(question) <= 500),
    intent            text NOT NULL DEFAULT '' CHECK (length(intent) <= 100),
    -- What the AI would say, only with the documents it rests on.
    suggestion        text NOT NULL DEFAULT '' CHECK (length(suggestion) <= 4096),
    suggestion_sources uuid[] NOT NULL DEFAULT '{}',
    -- The same question in the knowledge base's list (gone once an answer was
    -- added), and whether a colleague added or proposed an answer there.
    knowledge_question_id uuid,
    answer_saved      boolean NOT NULL DEFAULT false,
    claimed_by        uuid REFERENCES users (id) ON DELETE SET NULL,
    claim_until       timestamptz,
    release_at        timestamptz,
    extended          boolean NOT NULL DEFAULT false,
    expires_at        timestamptz NOT NULL,
    answered_by       uuid REFERENCES users (id) ON DELETE SET NULL,
    answer_message_id uuid,
    closed_at         timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT team_questions_sourced CHECK (suggestion = '' OR cardinality(suggestion_sources) > 0),
    CONSTRAINT team_questions_closed CHECK ((status IN ('open', 'claimed')) = (closed_at IS NULL)),
    CONSTRAINT team_questions_conversation_fkey FOREIGN KEY (tenant_id, conversation_id)
        REFERENCES conversations (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT team_questions_message_fkey FOREIGN KEY (tenant_id, message_id)
        REFERENCES messages (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX team_questions_waiting_key ON team_questions (tenant_id, conversation_id) WHERE status IN ('open', 'claimed');
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX team_questions_conversation_idx ON team_questions (tenant_id, conversation_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX team_questions_message_idx ON team_questions (tenant_id, message_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX team_questions_created_idx ON team_questions (tenant_id, created_at);
ALTER TABLE team_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_questions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON team_questions USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Asked, answered and closed questions are in the conversation's timeline.
-- squawk-ignore ban-drop-constraint
ALTER TABLE conversation_activity DROP CONSTRAINT conversation_activity_kind_check;
ALTER TABLE conversation_activity ADD CONSTRAINT conversation_activity_kind_check CHECK (kind IN (
    'handed_to_ai', 'handed_to_human', 'ai_mode_changed', 'assignee_changed', 'closed', 'reopened',
    'note_added', 'ai_action', 'ai_reply_sent', 'ai_draft_created', 'ai_draft_decided', 'ai_error',
    'escalation', 'handoff_accepted', 'automation_started', 'automation_completed', 'automation_failed',
    'message_sent', 'message_failed', 'contact_ai_disabled', 'contact_ai_enabled', 'profile_completed',
    'transferred', 'ai_profile_changed', 'automation_refused', 'ai_lookup', 'no_reply_needed', 'reply_needed', 'team_question')) NOT VALID;

-- +goose Down
-- Down migrations intentionally drop what Up created.
DELETE FROM conversation_activity WHERE kind = 'team_question';
-- squawk-ignore ban-drop-constraint
ALTER TABLE conversation_activity DROP CONSTRAINT conversation_activity_kind_check;
ALTER TABLE conversation_activity ADD CONSTRAINT conversation_activity_kind_check CHECK (kind IN (
    'handed_to_ai', 'handed_to_human', 'ai_mode_changed', 'assignee_changed', 'closed', 'reopened',
    'note_added', 'ai_action', 'ai_reply_sent', 'ai_draft_created', 'ai_draft_decided', 'ai_error',
    'escalation', 'handoff_accepted', 'automation_started', 'automation_completed', 'automation_failed',
    'message_sent', 'message_failed', 'contact_ai_disabled', 'contact_ai_enabled', 'profile_completed',
    'transferred', 'ai_profile_changed', 'automation_refused', 'ai_lookup', 'no_reply_needed', 'reply_needed')) NOT VALID;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS team_questions;
