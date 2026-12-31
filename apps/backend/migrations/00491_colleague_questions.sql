-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Questions a member has Ora ask a colleague (docs/ASSISTANT.md "Asking a
-- colleague"). Only the two of them see one, and it goes with either. The
-- customer it is about is a reference, never a copy: whether the colleague
-- may see them is decided each time the question is shown.
CREATE TABLE colleague_questions (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    asker_id        uuid NOT NULL,
    colleague_id    uuid NOT NULL,
    -- The chat with Ora the answer comes back to.
    thread_id       uuid NOT NULL REFERENCES assistant_threads (id) ON DELETE CASCADE,
    conversation_id uuid,
    -- The asker's own words.
    question        text NOT NULL CHECK (length(question) BETWEEN 1 AND 1000),
    status          text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'answered', 'unknown', 'withdrawn', 'expired')),
    answer          text NOT NULL DEFAULT '' CHECK (length(answer) <= 4000),
    -- Whom the colleague named instead.
    suggested_id    uuid,
    -- When the colleague is reminded (once), and when it ends unanswered.
    remind_at       timestamptz NOT NULL,
    reminded_at     timestamptz,
    expires_at      timestamptz NOT NULL,
    closed_at       timestamptz,
    -- When the asker saw how it ended.
    seen_at         timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT colleague_questions_two CHECK (asker_id <> colleague_id),
    CONSTRAINT colleague_questions_closed CHECK ((status = 'waiting') = (closed_at IS NULL)),
    CONSTRAINT colleague_questions_answer CHECK ((status = 'answered') = (answer <> '')),
    CONSTRAINT colleague_questions_asker_fkey FOREIGN KEY (tenant_id, asker_id)
        REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE,
    CONSTRAINT colleague_questions_colleague_fkey FOREIGN KEY (tenant_id, colleague_id)
        REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE,
    CONSTRAINT colleague_questions_suggested_fkey FOREIGN KEY (tenant_id, suggested_id)
        REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE SET NULL (suggested_id),
    CONSTRAINT colleague_questions_conversation_fkey FOREIGN KEY (tenant_id, conversation_id)
        REFERENCES conversations (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX colleague_questions_colleague_idx ON colleague_questions (tenant_id, colleague_id, status);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX colleague_questions_asker_idx ON colleague_questions (tenant_id, asker_id, status);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX colleague_questions_thread_idx ON colleague_questions (thread_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX colleague_questions_suggested_idx ON colleague_questions (tenant_id, suggested_id) WHERE suggested_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX colleague_questions_conversation_idx ON colleague_questions (tenant_id, conversation_id) WHERE conversation_id IS NOT NULL;
ALTER TABLE colleague_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE colleague_questions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON colleague_questions USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Members who take no questions through Ora (no row: they do).
CREATE TABLE colleague_question_refusals (
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id    uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, user_id),
    CONSTRAINT colleague_question_refusals_user_fkey FOREIGN KEY (tenant_id, user_id)
        REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);
ALTER TABLE colleague_question_refusals ENABLE ROW LEVEL SECURITY;
ALTER TABLE colleague_question_refusals FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON colleague_question_refusals USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS colleague_question_refusals;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS colleague_questions;
