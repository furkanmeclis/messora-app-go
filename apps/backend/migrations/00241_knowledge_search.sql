-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The search of the AI knowledge base (docs/KNOWLEDGE.md §9, §10).

-- Which version of the search words the document's passages were built
-- with; 0 = not yet (a background task builds them).
ALTER TABLE knowledge_documents ADD COLUMN words_version bigint NOT NULL DEFAULT 0;

-- A few paragraphs of a document with their search words. The words keep
-- repetitions: their number counts in the ranking.
CREATE TABLE knowledge_passages (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    source_id   uuid NOT NULL,
    document_id uuid NOT NULL,
    position    bigint NOT NULL,
    heading     text NOT NULL DEFAULT '' CHECK (length(heading) <= 200),
    content     text NOT NULL,
    words       text[] NOT NULL,
    word_count  bigint GENERATED ALWAYS AS (cardinality(words)) STORED,
    CONSTRAINT knowledge_passages_document_fkey FOREIGN KEY (tenant_id, document_id)
        REFERENCES knowledge_documents (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT knowledge_passages_source_fkey FOREIGN KEY (tenant_id, source_id)
        REFERENCES knowledge_sources (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_passages_source_idx ON knowledge_passages (tenant_id, source_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_passages_document_idx ON knowledge_passages (tenant_id, document_id);
ALTER TABLE knowledge_passages ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_passages FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON knowledge_passages USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The sources an AI profile answers from. A profile without a row uses all
-- of them; a deleted source simply no longer matches.
CREATE TABLE knowledge_profiles (
    profile_id uuid PRIMARY KEY REFERENCES ai_profiles (id) ON DELETE CASCADE,
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    source_ids uuid[] NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_profiles_tenant_idx ON knowledge_profiles (tenant_id);
ALTER TABLE knowledge_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON knowledge_profiles USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Which documents an AI answer used, for the people in the inbox. An
-- answer is known by its AI request (messages.ai_usage_id).
CREATE TABLE knowledge_citations (
    ai_usage_id     uuid NOT NULL REFERENCES ai_usage (id) ON DELETE CASCADE,
    document_id     uuid NOT NULL,
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    conversation_id uuid NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (ai_usage_id, document_id),
    CONSTRAINT knowledge_citations_document_fkey FOREIGN KEY (tenant_id, document_id)
        REFERENCES knowledge_documents (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_citations_conversation_idx ON knowledge_citations (conversation_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_citations_document_idx ON knowledge_citations (tenant_id, document_id);
ALTER TABLE knowledge_citations ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_citations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON knowledge_citations USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- What customers asked and the AI could not answer: one row for each
-- conversation and question (without names, numbers and addresses). They
-- are listed by norm, the question's search words, and go with the
-- conversation.
CREATE TABLE knowledge_questions (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    conversation_id uuid NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
    question        text NOT NULL CHECK (length(question) BETWEEN 1 AND 500),
    norm            text NOT NULL CHECK (length(norm) <= 3000),
    asked_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT knowledge_questions_once UNIQUE (conversation_id, norm)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_questions_norm_idx ON knowledge_questions (tenant_id, norm);
ALTER TABLE knowledge_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_questions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON knowledge_questions USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS knowledge_questions;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS knowledge_citations;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS knowledge_profiles;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS knowledge_passages;
-- squawk-ignore ban-drop-column
ALTER TABLE knowledge_documents DROP COLUMN IF EXISTS words_version;
