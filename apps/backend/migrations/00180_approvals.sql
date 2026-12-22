-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The company's approval mechanism (core, departments spec D18/D28): an
-- action a member may not take on their own (template.create first) is
-- recorded as an approval request; an owner or admin approves or rejects
-- it, and approving runs the action as the requester. Admins may set
-- "always allow" per person or per role (approval_policies).
CREATE TABLE approval_requests (
    id             uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id      uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    action_type    text NOT NULL CHECK (action_type IN ('template.create')),
    requester_id   uuid REFERENCES users (id) ON DELETE SET NULL,
    -- The requester's company role when asking (reports, policy hints).
    requester_role text NOT NULL DEFAULT '' CHECK (length(requester_role) <= 40),
    -- What the action needs to run (the request body of the action).
    payload        jsonb NOT NULL,
    summary        text NOT NULL DEFAULT '' CHECK (length(summary) <= 500),
    status         text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'failed')),
    decided_by     uuid REFERENCES users (id) ON DELETE SET NULL,
    decided_at     timestamptz,
    reason         text CHECK (length(reason) <= 1000),
    -- The action's outcome: its result on approval, {"error": …} on failure.
    result         jsonb,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX approval_requests_status_idx ON approval_requests (tenant_id, status, created_at DESC, id DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX approval_requests_requester_idx ON approval_requests (tenant_id, requester_id, created_at DESC, id DESC);
ALTER TABLE approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON approval_requests USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- "Always allow": the action needs no approval for this person or role.
CREATE TABLE approval_policies (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    action_type  text NOT NULL CHECK (action_type IN ('template.create')),
    subject_type text NOT NULL CHECK (subject_type IN ('user', 'role')),
    user_id      uuid REFERENCES users (id) ON DELETE CASCADE,
    role_key     text CHECK (role_key ~ '^[a-z][a-z0-9_]{1,39}$'),
    created_by   uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT approval_policies_one_subject CHECK (
        (subject_type = 'user' AND user_id IS NOT NULL AND role_key IS NULL)
        OR (subject_type = 'role' AND role_key IS NOT NULL AND user_id IS NULL))
);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX approval_policies_user_key ON approval_policies (tenant_id, action_type, user_id) WHERE user_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX approval_policies_role_key ON approval_policies (tenant_id, action_type, role_key) WHERE role_key IS NOT NULL;
ALTER TABLE approval_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_policies FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON approval_policies USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

INSERT INTO permissions (key, module, description) VALUES
    ('templates.create', 'templates', 'Create templates; non-admins need approval'),
    ('approvals.manage', 'approvals', 'Decide approval requests and set always-allow');

INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, p.key FROM roles r, (VALUES ('templates.create'), ('approvals.manage')) AS p (key)
WHERE r.key IN ('owner', 'admin')
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'templates.create' FROM roles r WHERE r.key = 'manager'
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions WHERE permission_key IN ('templates.create', 'approvals.manage');
DELETE FROM permissions WHERE key IN ('templates.create', 'approvals.manage');
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS approval_policies;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS approval_requests;
