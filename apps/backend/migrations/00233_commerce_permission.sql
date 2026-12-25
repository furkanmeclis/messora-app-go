-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Who may see the connected stores and the orders beside a conversation
-- (docs/COMMERCE.md §5). Everybody who answers customers needs it.
INSERT INTO permissions (key, module, description) VALUES
    ('commerce.read', 'commerce', 'View connected stores and customers'' orders');
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'commerce.read' FROM roles r
WHERE r.key IN ('owner', 'admin', 'manager', 'agent')
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions WHERE permission_key = 'commerce.read';
DELETE FROM permissions WHERE key = 'commerce.read';
