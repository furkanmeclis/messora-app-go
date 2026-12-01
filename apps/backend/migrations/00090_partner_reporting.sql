-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Phase 20 P3 (docs/PARTNERS.md "Usage", "Unsettled sends", "Scopes"):
--   * partner.send, a narrow permission (API key scope) for sending only:
--     POST /partner/messages, GET /partner/messages/{id} and
--     GET /partner/templates;
--   * the usage report reads sends and ledger entries by time;
--   * the partners job finds the sends whose outcome stayed unknown for
--     seven days (platform role, read-only), then releases them in each
--     company's own transaction.

INSERT INTO permissions (key, module, description) VALUES
    ('partner.send', 'partner', 'Send notifications for sub-customers and read their status and the templates (nothing else of the Partner API)')
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'partner.send' FROM roles r WHERE r.key IN ('owner', 'admin')
ON CONFLICT DO NOTHING;

-- Usage by time: a provider's sends and its ledger entries in a range.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_messages_tenant_created_idx ON partner_messages (tenant_id, created_at);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_credit_entries_tenant_created_idx ON partner_credit_entries (tenant_id, created_at);
-- The unsettled sends (the seven-day release).
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_messages_reserved_idx ON partner_messages (created_at) WHERE settlement = 'reserved';

-- The partners job and the platform panel's provider report find the
-- companies to look at; every figure is then read in the company's own
-- transaction.
GRANT SELECT ON partner_messages TO messora_platform;
CREATE POLICY platform_read ON partner_messages FOR SELECT TO messora_platform USING (true);

-- +goose Down
DROP POLICY IF EXISTS platform_read ON partner_messages;
REVOKE SELECT ON partner_messages FROM messora_platform;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS partner_messages_reserved_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS partner_credit_entries_tenant_created_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS partner_messages_tenant_created_idx;
DELETE FROM role_permissions WHERE permission_key = 'partner.send';
DELETE FROM permissions WHERE key = 'partner.send';
