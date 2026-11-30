-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Phase 18 P11 — the in-panel AI assistant (docs/ASSISTANT.md,
-- docs/PHASE-18.md §14).
--
-- A member chats with the assistant in threads of their own; the assistant
-- answers with Messora's AI keys (paid with the workspace's AI credits) and
-- works with the MCP server's tools as the member. Write tools wait for the
-- member's approval: the call is stored as pending on the assistant's
-- message and runs only after an explicit approve.

-- A conversation of one member with the assistant.
CREATE TABLE assistant_threads (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title           text NOT NULL DEFAULT '' CHECK (length(title) <= 200),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    last_message_at timestamptz
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX assistant_threads_user_idx ON assistant_threads (tenant_id, user_id, updated_at DESC, id DESC);
ALTER TABLE assistant_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistant_threads FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON assistant_threads USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The turns of a thread.
--   role   user | assistant
--   parts  user: [{"type":"text","text":…}]; assistant: text and tool
--          calls in order, [{"type":"text","text":…} |
--          {"type":"tool","id":…,"name":…,"args":{…},"state":"done|error|pending|denied|cancelled","result":…}]
--   status complete | pending_approval | cancelled | error
-- Token, credit and cost columns sum the assistant's model calls of the
-- turn (each call also has its own ai_usage row, purpose assistant).
CREATE TABLE assistant_messages (
    id             uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id      uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    thread_id      uuid NOT NULL REFERENCES assistant_threads (id) ON DELETE CASCADE,
    role           text NOT NULL CHECK (role IN ('user', 'assistant')),
    parts          jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(parts) = 'array'),
    status         text NOT NULL DEFAULT 'complete' CHECK (status IN ('complete', 'pending_approval', 'cancelled', 'error')),
    error_code     text CHECK (length(error_code) <= 100),
    model          text CHECK (length(model) <= 200),
    steps          bigint NOT NULL DEFAULT 0 CHECK (steps >= 0),
    tool_calls     bigint NOT NULL DEFAULT 0 CHECK (tool_calls >= 0),
    input_tokens   bigint NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
    output_tokens  bigint NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
    -- Millicredits charged (AI credits × 1000).
    credits        bigint NOT NULL DEFAULT 0 CHECK (credits >= 0),
    cost           numeric(12, 6),
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX assistant_messages_thread_idx ON assistant_messages (thread_id, id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX assistant_messages_tenant_created_idx ON assistant_messages (tenant_id, created_at DESC);
ALTER TABLE assistant_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistant_messages FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON assistant_messages USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The platform admin panel's usage summary reads every workspace's
-- assistant turns (no message text is shown there).
GRANT SELECT ON assistant_threads, assistant_messages TO messora_platform;
CREATE POLICY platform_access ON assistant_threads FOR SELECT TO messora_platform USING (true);
CREATE POLICY platform_access ON assistant_messages FOR SELECT TO messora_platform USING (true);

-- Model calls of the assistant are AI usage of their own purpose.
-- squawk-ignore ban-drop-constraint
ALTER TABLE ai_usage DROP CONSTRAINT IF EXISTS ai_usage_purpose_check;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE ai_usage ADD CONSTRAINT ai_usage_purpose_check
    CHECK (purpose IN ('reply', 'suggest', 'classify', 'extract', 'summarize', 'automation', 'test', 'assistant')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE ai_usage VALIDATE CONSTRAINT ai_usage_purpose_check;

-- Changes the assistant's tools make are the member's, through the
-- assistant (audit_logs.via).
-- squawk-ignore ban-drop-constraint
ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_via_check;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_via_check CHECK (via IN ('mcp', 'assistant')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE audit_logs VALIDATE CONSTRAINT audit_logs_via_check;

-- The assistant in the launch plans, like the MCP server (00049): Growth,
-- Pro and Enterprise; Starter not. Its tools are the plan's MCP tool packs.
UPDATE plans SET features = features || '{"ai_assistant": false}'::jsonb WHERE key = 'starter';
UPDATE plans SET features = features || '{"ai_assistant": true}'::jsonb WHERE key IN ('growth', 'pro', 'enterprise');

-- +goose Down
UPDATE plans SET features = features - 'ai_assistant';
-- audit_logs is append-only: entries made through the assistant stay, so
-- the narrower check applies to new rows only.
-- squawk-ignore ban-drop-constraint
ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_via_check;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_via_check CHECK (via IN ('mcp')) NOT VALID;
DELETE FROM ai_usage WHERE purpose = 'assistant';
-- squawk-ignore ban-drop-constraint
ALTER TABLE ai_usage DROP CONSTRAINT IF EXISTS ai_usage_purpose_check;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE ai_usage ADD CONSTRAINT ai_usage_purpose_check
    CHECK (purpose IN ('reply', 'suggest', 'classify', 'extract', 'summarize', 'automation', 'test'));
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS assistant_messages;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS assistant_threads;
