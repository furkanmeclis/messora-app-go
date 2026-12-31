-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Files of the assistant (docs/ASSISTANT.md "Files"): what a member gave it
-- to read (upload) and what it prepared for them (export). A file is the
-- member's own. Its object goes with the row: a row whose chat is gone
-- (thread_id set to NULL) is swept, object first.
--   upload  reading → ready | failed; content is what was read of it
--           (extract.Document; NULL for a picture)
--   export  preparing → ready | failed → expired
CREATE TABLE assistant_files (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id     uuid REFERENCES users (id) ON DELETE SET NULL,
    -- NULL until an upload is sent with a message, and once the chat is gone.
    thread_id   uuid REFERENCES assistant_threads (id) ON DELETE SET NULL,
    kind        text NOT NULL CHECK (kind IN ('upload', 'export')),
    status      text NOT NULL CHECK (status IN ('reading', 'preparing', 'ready', 'failed', 'expired')),
    -- Why it failed, or what limits it (a code).
    problem     text CHECK (length(problem) <= 100),
    name        text NOT NULL CHECK (length(name) BETWEEN 1 AND 240),
    mime_type   text NOT NULL CHECK (length(mime_type) <= 200),
    size_bytes  bigint NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
    storage_key text,
    content     jsonb CHECK (jsonb_typeof(content) = 'object'),
    -- What the member needs to download an export (a permission).
    permission  text CHECK (length(permission) <= 100),
    -- An export's rows, and whether there were more than it holds.
    row_count   bigint CHECK (row_count >= 0),
    partial     boolean NOT NULL DEFAULT false,
    -- The member no longer waits in the chat: tell them when it is ready.
    notify      boolean NOT NULL DEFAULT false,
    -- An upload nobody sent, and an export's download.
    expires_at  timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX assistant_files_user_idx ON assistant_files (tenant_id, user_id, id DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX assistant_files_thread_idx ON assistant_files (thread_id) WHERE thread_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX assistant_files_owner_idx ON assistant_files (user_id) WHERE user_id IS NOT NULL;

ALTER TABLE assistant_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistant_files FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON assistant_files USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS assistant_files;
