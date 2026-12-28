-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Support tickets announce their changes in realtime (docs/SUPPORT.md). What
-- the support team does runs with the platform role, so it writes the event
-- into the outbox in the same transaction: support events only, and only for
-- the company the transaction is scoped to (none for an e-mail ticket).
GRANT INSERT (tenant_id, topic, payload, available_at), SELECT (id, tenant_id, topic) ON outbox_events TO messora_platform;
CREATE POLICY platform_support_insert ON outbox_events FOR INSERT TO messora_platform
    WITH CHECK (topic IN ('rt:support:tickets', 'platform-rt:support:tickets') AND (tenant_id IS NULL OR tenant_id = app_tenant_id()));
-- INSERT ... RETURNING id reads the new row back.
CREATE POLICY platform_support_read ON outbox_events FOR SELECT TO messora_platform
    USING (topic IN ('rt:support:tickets', 'platform-rt:support:tickets'));

-- +goose Down
DROP POLICY IF EXISTS platform_support_read ON outbox_events;
DROP POLICY IF EXISTS platform_support_insert ON outbox_events;
REVOKE INSERT (tenant_id, topic, payload, available_at), SELECT (id, tenant_id, topic) ON outbox_events FROM messora_platform;
