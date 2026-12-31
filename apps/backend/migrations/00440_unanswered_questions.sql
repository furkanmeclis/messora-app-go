-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Unanswered questions as a list a team works through (docs/KNOWLEDGE.md
-- §11): wordings a person joined, lines closed and opened again, answers
-- that wait for approval, and who wrote and approved each answer.

-- One line of the list. It holds no text: the words are in the questions of
-- the conversations, and the line goes with the last of them.
CREATE TABLE knowledge_topics (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    -- "Not needed": off the open list until a person opens it again.
    closed_at  timestamptz,
    closed_by  uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id)
);

-- The table is small: at most 180 days of questions the AI could not answer.
ALTER TABLE knowledge_questions ADD COLUMN topic_id uuid;
-- The AI profile that could not answer it.
-- squawk-ignore adding-foreign-key-constraint
ALTER TABLE knowledge_questions ADD COLUMN profile_id uuid REFERENCES ai_profiles (id) ON DELETE SET NULL;

-- A question joins the line of the same words, or starts one. Two first
-- questions with the same words at once wait for each other.
-- +goose StatementBegin
CREATE FUNCTION knowledge_question_topic() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.topic_id IS NULL THEN
        PERFORM pg_advisory_xact_lock(hashtextextended('knowledge_topic:' || NEW.tenant_id::text || ':' || NEW.norm, 0));
        SELECT q.topic_id INTO NEW.topic_id FROM knowledge_questions q
        WHERE q.tenant_id = NEW.tenant_id AND q.norm = NEW.norm AND q.topic_id IS NOT NULL LIMIT 1;
        IF NEW.topic_id IS NULL THEN
            INSERT INTO knowledge_topics (tenant_id) VALUES (NEW.tenant_id) RETURNING id INTO NEW.topic_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
-- +goose StatementEnd

-- A line goes with its last question, and what waits on it goes too.
-- +goose StatementBegin
CREATE FUNCTION knowledge_topic_cleanup() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1 FROM knowledge_topics WHERE id = OLD.topic_id FOR UPDATE;
    DELETE FROM knowledge_topics t WHERE t.id = OLD.topic_id
        AND NOT EXISTS (SELECT 1 FROM knowledge_questions q WHERE q.tenant_id = OLD.tenant_id AND q.topic_id = OLD.topic_id);
    RETURN NULL;
END;
$$;
-- +goose StatementEnd

-- norm is now the question itself without case and end marks: the words cut
-- to five letters took "3 taksit" and "6 taksit" for one question. The same
-- rule is sameWords in internal/modules/knowledge/questions.go. One workspace
-- at a time, named in every statement: row level security binds the owner
-- role, but not a superuser.
-- +goose StatementBegin
DO $$
DECLARE
    t uuid;
    words text;
    line uuid;
BEGIN
    FOR t IN SELECT id FROM tenants LOOP
        PERFORM set_config('app.tenant_id', t::text, true);
        UPDATE knowledge_questions SET norm = coalesce(nullif(rtrim(lower(translate(question, 'IıİŞĞÜÖÇ', 'iiişğüöç')), '?!.… '), ''), norm)
        WHERE tenant_id = t;
        FOR words IN SELECT DISTINCT norm FROM knowledge_questions WHERE tenant_id = t LOOP
            INSERT INTO knowledge_topics (tenant_id) VALUES (t) RETURNING id INTO line;
            UPDATE knowledge_questions SET topic_id = line WHERE tenant_id = t AND norm = words;
        END LOOP;
    END LOOP;
    PERFORM set_config('app.tenant_id', '', true);
END;
$$;
-- +goose StatementEnd

-- squawk-ignore adding-not-nullable-field
ALTER TABLE knowledge_questions ALTER COLUMN topic_id SET NOT NULL;
-- squawk-ignore adding-foreign-key-constraint,constraint-missing-not-valid
ALTER TABLE knowledge_questions ADD CONSTRAINT knowledge_questions_topic_fkey FOREIGN KEY (tenant_id, topic_id)
    REFERENCES knowledge_topics (tenant_id, id) ON DELETE CASCADE;
-- Only now: the check of the existing rows above runs as the owner, whom
-- forced row level security would show no line of any workspace.
ALTER TABLE knowledge_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_topics FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON knowledge_topics USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_questions_topic_idx ON knowledge_questions (tenant_id, topic_id);
CREATE TRIGGER knowledge_questions_topic BEFORE INSERT ON knowledge_questions
    FOR EACH ROW EXECUTE FUNCTION knowledge_question_topic();
CREATE TRIGGER knowledge_questions_gone AFTER DELETE ON knowledge_questions
    FOR EACH ROW EXECUTE FUNCTION knowledge_topic_cleanup();
CREATE TRIGGER knowledge_questions_moved AFTER UPDATE OF topic_id ON knowledge_questions
    FOR EACH ROW WHEN (OLD.topic_id IS DISTINCT FROM NEW.topic_id) EXECUTE FUNCTION knowledge_topic_cleanup();

-- Two lines a person said are different questions: not suggested again.
CREATE TABLE knowledge_topics_apart (
    first_id   uuid NOT NULL,
    second_id  uuid NOT NULL,
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (first_id, second_id),
    CHECK (first_id < second_id),
    CONSTRAINT knowledge_topics_apart_first_fkey FOREIGN KEY (tenant_id, first_id)
        REFERENCES knowledge_topics (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT knowledge_topics_apart_second_fkey FOREIGN KEY (tenant_id, second_id)
        REFERENCES knowledge_topics (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_topics_apart_first_idx ON knowledge_topics_apart (tenant_id, first_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_topics_apart_second_idx ON knowledge_topics_apart (tenant_id, second_id);
ALTER TABLE knowledge_topics_apart ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_topics_apart FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON knowledge_topics_apart USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The team's answers. While one waits (or was refused) it belongs to its
-- line and goes with it, because its words come from the customer's. Once
-- published the words are the knowledge base's entry, and this row keeps
-- only who, when and in how many conversations it had been asked.
CREATE TABLE knowledge_answers (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    status      text NOT NULL CHECK (status IN ('pending', 'published', 'rejected')),
    topic_id    uuid,
    document_id uuid,
    question    text NOT NULL DEFAULT '' CHECK (length(question) <= 500),
    answer      text NOT NULL DEFAULT '' CHECK (length(answer) <= 8000),
    via         text NOT NULL CHECK (via IN ('panel', 'mobile', 'assistant', 'api')),
    asked       bigint NOT NULL DEFAULT 0 CHECK (asked >= 0),
    written_by  uuid REFERENCES users (id) ON DELETE SET NULL,
    written_at  timestamptz NOT NULL DEFAULT now(),
    decided_by  uuid REFERENCES users (id) ON DELETE SET NULL,
    decided_at  timestamptz,
    reason      text NOT NULL DEFAULT '' CHECK (length(reason) <= 1000),
    CONSTRAINT knowledge_answers_place CHECK (CASE WHEN status = 'published'
        THEN document_id IS NOT NULL AND topic_id IS NULL AND question = '' AND answer = ''
        ELSE document_id IS NULL AND topic_id IS NOT NULL END),
    CONSTRAINT knowledge_answers_topic_fkey FOREIGN KEY (tenant_id, topic_id)
        REFERENCES knowledge_topics (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT knowledge_answers_document_fkey FOREIGN KEY (tenant_id, document_id)
        REFERENCES knowledge_documents (tenant_id, id) ON DELETE CASCADE
);
-- One answer waits per line.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX knowledge_answers_waiting_key ON knowledge_answers (tenant_id, topic_id) WHERE status = 'pending';
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_answers_topic_idx ON knowledge_answers (tenant_id, topic_id);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX knowledge_answers_document_key ON knowledge_answers (tenant_id, document_id);
ALTER TABLE knowledge_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_answers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON knowledge_answers USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

INSERT INTO permissions (key, module, description) VALUES
    ('knowledge.answer', 'knowledge', 'Answer questions the AI could not; without knowledge.manage the answer needs approval');
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'knowledge.answer' FROM roles r WHERE r.key IN ('owner', 'admin', 'manager', 'agent')
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions WHERE permission_key = 'knowledge.answer';
DELETE FROM permissions WHERE key = 'knowledge.answer';
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS knowledge_answers;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS knowledge_topics_apart;
DROP TRIGGER IF EXISTS knowledge_questions_moved ON knowledge_questions;
DROP TRIGGER IF EXISTS knowledge_questions_gone ON knowledge_questions;
DROP TRIGGER IF EXISTS knowledge_questions_topic ON knowledge_questions;
-- squawk-ignore ban-drop-column
ALTER TABLE knowledge_questions DROP COLUMN IF EXISTS profile_id;
-- squawk-ignore ban-drop-column
ALTER TABLE knowledge_questions DROP COLUMN IF EXISTS topic_id;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS knowledge_topic_cleanup();
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS knowledge_question_topic();
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS knowledge_topics;
