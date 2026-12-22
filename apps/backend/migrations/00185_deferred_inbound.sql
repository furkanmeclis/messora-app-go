-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Customer messages whose automations and AI turn wait for routing
-- (departments spec D5, messaging.RoutingHook): the routing decision, the
-- reply cap or the deadline resumes them once (ResumeInbound takes and
-- deletes the rows, so a second resume finds nothing).
CREATE TABLE deferred_inbound_messages (
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    message_id      uuid NOT NULL,
    conversation_id uuid NOT NULL,
    -- The sender wrote for the first time (the new_contact trigger).
    new_contact     boolean NOT NULL DEFAULT false,
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, message_id),
    CONSTRAINT deferred_inbound_messages_conversation_id_fkey FOREIGN KEY (tenant_id, conversation_id)
        REFERENCES conversations (tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX deferred_inbound_messages_conversation_idx ON deferred_inbound_messages (tenant_id, conversation_id, message_id);
ALTER TABLE deferred_inbound_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE deferred_inbound_messages FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON deferred_inbound_messages USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS deferred_inbound_messages;
