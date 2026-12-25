-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The AI knowledge base (extension ai-knowledge, docs/KNOWLEDGE.md): what a
-- company gives its AI to answer from. A source is a website, a file or a
-- list of questions with answers; its documents are the pages, the file's
-- text or the entries.
CREATE TABLE knowledge_sources (
    id               uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id        uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    kind             text NOT NULL CHECK (kind IN ('website', 'file', 'faq')),
    name             text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    status           text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'reading', 'ready', 'failed')),
    -- Why it failed, or what a ready source could not read (a code; the
    -- panel has the words).
    problem          text CHECK (length(problem) <= 40),
    -- Websites: the address, one page or the whole site, how many pages at
    -- most, and how often it is read again by itself.
    url              text CHECK (length(url) <= 2000),
    scope            text CHECK (scope IN ('page', 'site')),
    page_limit       bigint CHECK (page_limit BETWEEN 1 AND 1000),
    refresh_every    text NOT NULL DEFAULT 'never' CHECK (refresh_every IN ('never', 'daily', 'weekly', 'monthly')),
    next_read_at     timestamptz,
    -- Files: the original, kept in the private store to be read again.
    file_name        text CHECK (length(file_name) <= 240),
    mime_type        text CHECK (length(mime_type) <= 120),
    storage_key      text CHECK (length(storage_key) <= 400),
    size_bytes       bigint NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
    -- The read going on: its ID (a newer read replaces it), whether the
    -- pages are listed yet, and its last sign of life.
    run_id           uuid,
    run_listed       boolean NOT NULL DEFAULT false,
    run_seen_at      timestamptz,
    last_read_at     timestamptz,
    created_by       uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id),
    CHECK (kind <> 'website' OR (url IS NOT NULL AND scope IS NOT NULL AND page_limit IS NOT NULL)),
    CHECK (kind <> 'file' OR (storage_key IS NOT NULL AND mime_type IS NOT NULL AND file_name IS NOT NULL))
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_sources_run_idx ON knowledge_sources (tenant_id, run_seen_at) WHERE run_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_sources_due_idx ON knowledge_sources (tenant_id, next_read_at) WHERE next_read_at IS NOT NULL;
ALTER TABLE knowledge_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_sources FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON knowledge_sources USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

CREATE TABLE knowledge_documents (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    source_id    uuid NOT NULL,
    position     bigint NOT NULL DEFAULT 0,
    -- A page's address (none for a file and for an entry).
    url          text CHECK (length(url) <= 2000),
    -- The page's title, the file's name or the entry's question.
    title        text NOT NULL DEFAULT '' CHECK (length(title) <= 500),
    -- The text that was read, or the entry's answer.
    content      text NOT NULL DEFAULT '',
    text_bytes   bigint GENERATED ALWAYS AS (octet_length(title) + octet_length(content)) STORED,
    content_hash text NOT NULL DEFAULT '',
    status       text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'ready', 'failed')),
    -- Why the last read of it failed; a page may keep the text of an
    -- earlier read (status ready with a problem).
    problem      text CHECK (length(problem) <= 40),
    -- The read that listed it last, and the read that still has to fetch it.
    listed_run   uuid,
    pending_run  uuid,
    read_at      timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id),
    CONSTRAINT knowledge_documents_source_fkey FOREIGN KEY (tenant_id, source_id)
        REFERENCES knowledge_sources (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_documents_source_idx ON knowledge_documents (tenant_id, source_id, position, id);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX knowledge_documents_url_idx ON knowledge_documents (source_id, md5(url)) WHERE url IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX knowledge_documents_pending_idx ON knowledge_documents (source_id, pending_run, position) WHERE pending_run IS NOT NULL;
ALTER TABLE knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON knowledge_documents USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

INSERT INTO permissions (key, module, description) VALUES
    ('knowledge.read', 'knowledge', 'View the AI knowledge base'),
    ('knowledge.manage', 'knowledge', 'Add, change and delete the sources of the AI knowledge base');
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, p.key FROM roles r, (VALUES ('knowledge.read'), ('knowledge.manage')) AS p (key)
WHERE r.key IN ('owner', 'admin', 'manager')
ON CONFLICT DO NOTHING;

-- Plan limits (0 = no limit): how many sources, website pages and bytes of
-- text. A value an admin already set stays.
UPDATE plans SET updated_at = now(), limits = v.limits || plans.limits
FROM (VALUES
    ('starter', '{"knowledge_sources": 5, "knowledge_pages": 50, "knowledge_text_bytes": 2097152}'::jsonb),
    ('growth', '{"knowledge_sources": 20, "knowledge_pages": 300, "knowledge_text_bytes": 5242880}'::jsonb),
    ('pro', '{"knowledge_sources": 50, "knowledge_pages": 1000, "knowledge_text_bytes": 10485760}'::jsonb),
    ('enterprise', '{"knowledge_sources": 100, "knowledge_pages": 3000, "knowledge_text_bytes": 26214400}'::jsonb)
) AS v (key, limits)
WHERE plans.key = v.key;

-- +goose Down
UPDATE plans SET limits = limits - 'knowledge_sources' - 'knowledge_pages' - 'knowledge_text_bytes';
DELETE FROM role_permissions WHERE permission_key IN ('knowledge.read', 'knowledge.manage');
DELETE FROM permissions WHERE key IN ('knowledge.read', 'knowledge.manage');
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS knowledge_documents;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS knowledge_sources;
