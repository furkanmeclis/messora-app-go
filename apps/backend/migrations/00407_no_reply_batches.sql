-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- "No reply needed" for many conversations at once (docs/INBOX.md "Waiting
-- customers"). A batch is one such action: what a member chose together
-- (bulk), or one run of the operator's tidying up (cleanup). marked and
-- restored count its conversations.
CREATE TABLE no_reply_batches (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    kind       text NOT NULL CHECK (kind IN ('bulk', 'cleanup')),
    created_by uuid,
    marked     bigint NOT NULL DEFAULT 0,
    restored   bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    undone_at  timestamptz,
    CONSTRAINT no_reply_batches_tenant_id_id_key UNIQUE (tenant_id, id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX no_reply_batches_kind_idx ON no_reply_batches (tenant_id, kind, id);
ALTER TABLE no_reply_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE no_reply_batches FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON no_reply_batches USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The conversations a batch marked. no_reply_at is the conversation's own at
-- that moment: as long as both are the same, nothing happened since and the
-- batch can be taken back (conversations.no_reply_from says since when they
-- had waited).
CREATE TABLE no_reply_items (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    batch_id        uuid NOT NULL,
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    conversation_id uuid NOT NULL,
    no_reply_at     timestamptz NOT NULL,
    CONSTRAINT no_reply_items_batch_fkey FOREIGN KEY (tenant_id, batch_id) REFERENCES no_reply_batches (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT no_reply_items_conversation_fkey FOREIGN KEY (tenant_id, conversation_id) REFERENCES conversations (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX no_reply_items_batch_idx ON no_reply_items (tenant_id, batch_id, conversation_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX no_reply_items_conversation_idx ON no_reply_items (tenant_id, conversation_id);
ALTER TABLE no_reply_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE no_reply_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON no_reply_items USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Whether all a customer wrote since then is known to be automatic
-- (docs/AUTO_REPLIES.md). Anything else says no: a real or undecided message,
-- one nobody looked at, a reaction, and an answer of ours that failed (the
-- customer then waits since their last message, not since their question).
-- +goose StatementBegin
CREATE FUNCTION wait_is_automatic(contact uuid, phone_number uuid, since timestamptz) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT coalesce(bool_and(m.direction = 'inbound' AND coalesce(k.verdict = 'automatic', false)), false)
    FROM messages m LEFT JOIN auto_reply_checks k ON k.message_id = m.id
    WHERE m.contact_id = contact AND m.phone_number_id = phone_number
      -- One that came late, out of order, is news although it is older;
      -- history imported from the phone is not.
      AND (m.occurred_at >= since OR (m.created_at >= since AND m.source <> 'history'))
      AND (m.direction = 'inbound' OR (m.campaign_id IS NULL AND m.status IN ('failed', 'cancelled')));
$$;
-- +goose StatementEnd

-- What the operator's tidying up may do with a waiting conversation:
-- 'automatic' leaves the waiting list; every other answer says why it stays.
-- NULL: it does not wait.
-- +goose StatementBegin
CREATE FUNCTION wait_cleanup(conversation uuid) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE
        WHEN c.assignee_id IS NOT NULL THEN 'assigned'
        WHEN c.pending_handoff_id IS NOT NULL OR c.owner_type = 'human' OR c.routing_state = 'pending'
            OR EXISTS (SELECT 1 FROM conversation_transfers t WHERE t.tenant_id = c.tenant_id AND t.conversation_id = c.id
                AND t.kind = 'transfer' AND t.created_at >= c.waiting_since) THEN 'handed_over'
        -- A member said that they do need an answer.
        WHEN EXISTS (SELECT 1 FROM conversation_activity a WHERE a.conversation_id = c.id AND a.kind = 'reply_needed'
                AND a.actor_type <> 'system' AND a.created_at >= c.waiting_since) THEN 'reply_needed'
        WHEN NOT wait_is_automatic(c.contact_id, c.phone_number_id, c.waiting_since) THEN 'real'
        ELSE 'automatic' END
    FROM conversations c JOIN phone_numbers pn ON pn.id = c.phone_number_id AND NOT pn.notification_only
    WHERE c.id = conversation AND c.status = 'open' AND c.waiting_since IS NOT NULL;
$$;
-- +goose StatementEnd

-- +goose Down
-- Down migrations intentionally drop what Up created. What was marked stays
-- marked: conversations.no_reply_at and no_reply_from are older than this.
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS wait_cleanup(uuid);
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS wait_is_automatic(uuid, uuid, timestamptz);
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS no_reply_items;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS no_reply_batches;
