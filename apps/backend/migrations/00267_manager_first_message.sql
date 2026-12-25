-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Managers may write to a contact first (a template or a message from the
-- contact's page); agents still only answer.
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'messages.send' FROM roles r WHERE r.key = 'manager'
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions WHERE permission_key = 'messages.send'
    AND role_id IN (SELECT id FROM roles WHERE key = 'manager');
