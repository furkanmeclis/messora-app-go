-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Notification providers (docs/PHASE-20.md, docs/PARTNERS.md): a software
-- company that sends WhatsApp notifications to its own customers through
-- Messora. Provider workspaces are opened only through an application
-- that a platform admin approves.
--
-- Applications are platform data: they come from the public website before
-- any workspace exists. tenant_id names the provider workspace once the
-- application is approved (a new one, or one the applicant already owned).
-- Only the platform role reads and writes them.

CREATE TABLE partner_applications (
    id                        uuid PRIMARY KEY DEFAULT uuidv7(),
    -- The reference the applicant sees (e-mails, the website's answer).
    reference                 text NOT NULL UNIQUE CHECK (reference ~ '^PA-[A-Z0-9]{8}$'),
    status                    text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    company                   text NOT NULL CHECK (length(company) BETWEEN 1 AND 160),
    contact_name              text NOT NULL CHECK (length(contact_name) BETWEEN 1 AND 120),
    email                     text NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
    phone                     text NOT NULL CHECK (length(phone) BETWEEN 1 AND 40),
    website                   text NOT NULL DEFAULT '' CHECK (length(website) <= 200),
    expected_monthly_messages text NOT NULL
                              CHECK (expected_monthly_messages IN ('lt_10k', '10k_50k', '50k_250k', '250k_1m', 'gt_1m')),
    use_case                  text NOT NULL CHECK (length(use_case) BETWEEN 1 AND 4000),
    locale                    text NOT NULL DEFAULT 'tr' CHECK (locale IN ('tr', 'en')),
    -- The consents accepted on the form: [{"key", "text"}], with when and
    -- from where (submitted_*).
    consents                  jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(consents) = 'array'),
    -- How the visitor reached the website (first and last touch).
    attribution               jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(attribution) = 'object'),
    source_page               text NOT NULL DEFAULT '' CHECK (length(source_page) <= 200),
    submitted_ip              inet,
    submitted_user_agent      text NOT NULL DEFAULT '' CHECK (length(submitted_user_agent) <= 500),
    -- The decision: the provider workspace (new or existing), its plan and
    -- the platform admin who decided.
    tenant_id                 uuid REFERENCES tenants (id) ON DELETE SET NULL,
    workspace_mode            text CHECK (workspace_mode IN ('new', 'existing')),
    plan_key                  text CHECK (length(plan_key) <= 40),
    decided_by                uuid REFERENCES users (id) ON DELETE SET NULL,
    decided_at                timestamptz,
    decision_reason           text NOT NULL DEFAULT '' CHECK (length(decision_reason) <= 2000),
    created_at                timestamptz NOT NULL DEFAULT now(),
    updated_at                timestamptz NOT NULL DEFAULT now()
);
-- One open application per address.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX partner_applications_one_pending ON partner_applications (lower(email)) WHERE status = 'pending';
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_applications_status_idx ON partner_applications (status, created_at DESC);

-- The timeline of an application (the admin panel's audit log of it).
CREATE TABLE partner_application_events (
    id             uuid PRIMARY KEY DEFAULT uuidv7(),
    application_id uuid NOT NULL REFERENCES partner_applications (id) ON DELETE CASCADE,
    event          text NOT NULL CHECK (event ~ '^[a-z_]{1,40}$'),
    actor_kind     text NOT NULL CHECK (actor_kind IN ('applicant', 'admin', 'system')),
    actor_id       uuid REFERENCES users (id) ON DELETE SET NULL,
    actor_name     text NOT NULL DEFAULT '' CHECK (length(actor_name) <= 200),
    note           text NOT NULL DEFAULT '' CHECK (length(note) <= 2000),
    created_at     timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_application_events_application_idx ON partner_application_events (application_id, created_at);

-- ── Privileges ─────────────────────────────────────────────────────────────
-- Platform data: the public form and the admin panel write it as the
-- platform role; a workspace never sees it.
REVOKE ALL ON partner_applications, partner_application_events FROM messora_app;
GRANT SELECT, INSERT, UPDATE ON partner_applications, partner_application_events TO messora_platform;

-- The Partner API: partner.read views sub-customers, credits and the
-- template tariff; partner.manage changes them. Both are also API key
-- scopes. Owners and admins get them; the plan's partner feature decides
-- whether the operations answer at all.
INSERT INTO permissions (key, module, description) VALUES
    ('partner.read', 'partner', 'View the provider''s sub-customers, their credits and the template credit tariff'),
    ('partner.manage', 'partner', 'Create and change sub-customers, grant and adjust credits and set the template credit tariff')
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, p.key FROM roles r CROSS JOIN (VALUES ('partner.read'), ('partner.manage')) AS p (key)
WHERE r.key IN ('owner', 'admin')
ON CONFLICT DO NOTHING;

-- The partner feature is off in every existing plan: providers get a plan
-- that includes it when their application is approved.
UPDATE plans SET features = features || '{"partner": false}'::jsonb;

-- +goose Down
-- Down migrations intentionally drop what Up created.
UPDATE plans SET features = features - 'partner';
DELETE FROM role_permissions WHERE permission_key IN ('partner.read', 'partner.manage');
DELETE FROM permissions WHERE key IN ('partner.read', 'partner.manage');
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS partner_application_events;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS partner_applications;
