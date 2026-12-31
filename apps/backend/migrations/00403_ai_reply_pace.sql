-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- How fast an AI profile answers (docs/AI.md "Natural reply speed"):
-- {"enabled", "min_seconds", "max_seconds", "by_length", "typing"}; {} = the
-- reply is sent when it is ready.
ALTER TABLE ai_profiles ADD COLUMN reply_pace jsonb NOT NULL DEFAULT '{}';
ALTER TABLE ai_profiles ADD CONSTRAINT ai_profiles_reply_pace_check CHECK (jsonb_typeof(reply_pace) = 'object') NOT VALID;

-- Replies of the AI that wait for their time: one per customer message
-- answered. A row goes with the send, or when the reply is no longer wanted;
-- cited are the knowledge base documents the reply is based on.
CREATE TABLE ai_held_replies (
    message_id      uuid PRIMARY KEY,
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    conversation_id uuid NOT NULL,
    reply           jsonb NOT NULL CHECK (jsonb_typeof(reply) = 'object'),
    cited           uuid[] NOT NULL DEFAULT '{}',
    ai_usage_id     uuid REFERENCES ai_usage (id) ON DELETE SET NULL,
    send_at         timestamptz NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ai_held_replies_message_fkey FOREIGN KEY (tenant_id, message_id)
        REFERENCES messages (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT ai_held_replies_conversation_fkey FOREIGN KEY (tenant_id, conversation_id)
        REFERENCES conversations (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX ai_held_replies_conversation_idx ON ai_held_replies (tenant_id, conversation_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX ai_held_replies_usage_idx ON ai_held_replies (ai_usage_id) WHERE ai_usage_id IS NOT NULL;

ALTER TABLE ai_held_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_held_replies FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON ai_held_replies USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS ai_held_replies;
-- squawk-ignore ban-drop-column
ALTER TABLE ai_profiles DROP COLUMN IF EXISTS reply_pace;
