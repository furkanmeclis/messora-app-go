-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Texts Ora proposes to add to an AI profile's instructions
-- (docs/ASSISTANT.md "Suggestions for the AI profiles"). Nothing changes until
-- a person applies one. The conversations it rests on are those of its line of
-- unanswered questions: read from there each time, never copied, and the
-- suggestion goes with the line.
CREATE TABLE ai_profile_suggestions (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    profile_id    uuid NOT NULL REFERENCES ai_profiles (id) ON DELETE CASCADE,
    topic_id      uuid NOT NULL,
    addition      text NOT NULL CHECK (length(addition) BETWEEN 1 AND 1000),
    status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'applied', 'dismissed', 'undone')),
    -- The instructions before and after, once applied: to undo it.
    previous_text text,
    applied_text  text,
    decided_by    uuid REFERENCES users (id) ON DELETE SET NULL,
    decided_at    timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ai_profile_suggestions_decided CHECK ((status = 'open') = (decided_at IS NULL)),
    CONSTRAINT ai_profile_suggestions_applied CHECK ((status IN ('applied', 'undone')) = (applied_text IS NOT NULL AND previous_text IS NOT NULL)),
    CONSTRAINT ai_profile_suggestions_topic_fkey FOREIGN KEY (tenant_id, topic_id)
        REFERENCES knowledge_topics (tenant_id, id) ON DELETE CASCADE
);
-- A line is proposed once per profile, also after a person said no.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX ai_profile_suggestions_topic_key ON ai_profile_suggestions (tenant_id, topic_id, profile_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX ai_profile_suggestions_profile_idx ON ai_profile_suggestions (profile_id);
ALTER TABLE ai_profile_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_profile_suggestions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON ai_profile_suggestions USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS ai_profile_suggestions;
