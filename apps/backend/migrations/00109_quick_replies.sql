-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Team quick replies: saved answers the whole workspace types with "/" in
-- the inbox composer, on the panel and in the mobile app. The shortcut is
-- unique per workspace regardless of case. Bodies may hold {{contact.name}}
-- and {{agent.name}}, which the client fills in before sending.
CREATE TABLE quick_replies (
    id             uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id      uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    shortcut       text NOT NULL CHECK (length(shortcut) BETWEEN 1 AND 32),
    title          text NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    body           text NOT NULL CHECK (length(body) BETWEEN 1 AND 4096),
    -- A media library file sent with the reply.
    media_asset_id uuid REFERENCES media_assets (id) ON DELETE SET NULL,
    created_by     uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX quick_replies_shortcut_key ON quick_replies (tenant_id, lower(shortcut));
ALTER TABLE quick_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE quick_replies FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON quick_replies USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

INSERT INTO permissions (key, module, description) VALUES
    ('quick_replies.read', 'quick_replies', 'View and use the team''s quick replies'),
    ('quick_replies.manage', 'quick_replies', 'Create, edit and delete the team''s quick replies');

-- Every role reads and uses them; owners, admins and managers write.
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'quick_replies.read' FROM roles r WHERE r.key IN ('owner', 'admin', 'manager', 'agent')
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'quick_replies.manage' FROM roles r WHERE r.key IN ('owner', 'admin', 'manager')
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions WHERE permission_key IN ('quick_replies.read', 'quick_replies.manage');
DELETE FROM permissions WHERE key IN ('quick_replies.read', 'quick_replies.manage');
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS quick_replies;
