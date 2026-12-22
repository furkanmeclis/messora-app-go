-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Modules as extensions (docs/superpowers/specs/2026-12-13-modules-as-extensions-design.md):
-- the plan × extension matrix, a company's rights to an extension beyond
-- its plan, and built-in extensions (code in the main app) in the registry.
-- From this release the gates of the moved features read the matrix, the
-- rights and the installations. The plans' features stay as they are:
-- frozen for the moved features. The matrix below is seeded from them.

-- Built-in extensions (runtime: builtin) are published like the others.
-- squawk-ignore ban-drop-constraint
ALTER TABLE extension_versions DROP CONSTRAINT extension_versions_runtime_check;
ALTER TABLE extension_versions ADD CONSTRAINT extension_versions_runtime_check
    CHECK (runtime IN ('service', 'none', 'builtin')) NOT VALID;
-- A few dozen rows: validated at once.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE extension_versions VALIDATE CONSTRAINT extension_versions_runtime_check;

-- The matrix: what each plan offers of an extension. included: part of the
-- plan; purchasable: sold on top of it; hidden: not offered. An extension
-- without a row gets its manifest's default (plans.included, plans.visible,
-- a free price), so new plans and extensions need no rows.
CREATE TABLE extension_plan_rules (
    plan_key      text NOT NULL REFERENCES plans (key) ON UPDATE CASCADE ON DELETE CASCADE,
    extension_key text NOT NULL CHECK (extension_key ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
    state         text NOT NULL CHECK (state IN ('included', 'purchasable', 'hidden')),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    updated_by    uuid REFERENCES users (id) ON DELETE SET NULL,
    PRIMARY KEY (plan_key, extension_key)
);

-- A company's right to use an extension outside its plan: bought, a
-- trial, given by the platform admin, a discount code or referral benefit,
-- or the grace period of an ended subscription. Valid from starts_at to
-- ends_at (NULL: permanent). One trial per company and extension, ever.
CREATE TABLE tenant_extension_rights (
    id                   uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id            uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    extension_key        text NOT NULL CHECK (extension_key ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
    source               text NOT NULL CHECK (source IN ('purchase', 'trial', 'admin', 'promo', 'referral', 'grace')),
    starts_at            timestamptz NOT NULL,
    ends_at              timestamptz,
    -- A subscription cancelled by the company runs until ends_at.
    cancel_at_period_end boolean NOT NULL DEFAULT false,
    model                text CHECK (model IN ('one_time', 'subscription')),
    proforma_id          uuid,
    -- A discount on the extension's line ({"percent": n} or
    -- {"amount_cents": n}); {} for none.
    discount             jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(discount) = 'object'),
    note                 text NOT NULL DEFAULT '' CHECK (length(note) <= 500),
    created_by           uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT tenant_extension_rights_window CHECK (ends_at IS NULL OR ends_at > starts_at)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX tenant_extension_rights_tenant_idx ON tenant_extension_rights (tenant_id, extension_key, ends_at);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX tenant_extension_rights_one_trial ON tenant_extension_rights (tenant_id, extension_key) WHERE source = 'trial';

ALTER TABLE tenant_extension_rights ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_extension_rights FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tenant_extension_rights USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The matrix is a platform table: companies read it (the Market, the
-- entitlements), the platform admin writes it. Rights are written by the
-- platform role only (billing, codes, the admin panel), which also reads
-- every company's rights (admin views); the application role reads the
-- context company's.
REVOKE INSERT, UPDATE, DELETE ON extension_plan_rules FROM messora_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON extension_plan_rules TO messora_platform;
REVOKE INSERT, UPDATE, DELETE ON tenant_extension_rights FROM messora_app;
GRANT SELECT, INSERT, UPDATE ON tenant_extension_rights TO messora_platform;
CREATE POLICY platform_read ON tenant_extension_rights FOR SELECT TO messora_platform USING (true);

-- The matrix from today's plans: each moved feature becomes its extension
-- (14 per plan),
-- included where the plan has the feature, purchasable elsewhere. An
-- extension that requires mcp (the packs, the assistant) is never better
-- than mcp's cell: without mcp_server a pack's feature was never usable
-- (the MCP endpoint and the assistant were refused), so it is purchasable.
-- MCP's always-included packs (insights, market, support) have no row:
-- they come with the mcp extension.
INSERT INTO extension_plan_rules (plan_key, extension_key, state)
SELECT p.key, m.extension_key,
       CASE WHEN p.features->>m.feature = 'true'
                 AND (m.requires_feature IS NULL OR p.features->>m.requires_feature = 'true')
            THEN 'included' ELSE 'purchasable' END
FROM plans p
CROSS JOIN (VALUES
    ('public_api', 'public-api', NULL),
    ('webhooks', 'webhooks', NULL),
    ('ai_agents', 'ai-agents', NULL),
    ('mcp_server', 'mcp', NULL),
    ('ai_assistant', 'ai-assistant', 'mcp_server'),
    ('mcp_contacts', 'mcp-contacts', 'mcp_server'),
    ('mcp_inbox', 'mcp-inbox', 'mcp_server'),
    ('mcp_messaging', 'mcp-messaging', 'mcp_server'),
    ('mcp_templates', 'mcp-templates', 'mcp_server'),
    ('mcp_campaigns', 'mcp-campaigns', 'mcp_server'),
    ('mcp_automations', 'mcp-automations', 'mcp_server'),
    ('mcp_webhooks', 'mcp-webhooks', 'mcp_server'),
    ('mcp_library', 'mcp-library', 'mcp_server'),
    ('mcp_ai_profiles', 'mcp-ai-profiles', 'mcp_server')
) AS m (feature, extension_key, requires_feature)
ON CONFLICT DO NOTHING;

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS tenant_extension_rights;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_plan_rules;
-- The old check, not validated: built-in versions published meanwhile stay
-- (installations may point at them), new ones are refused.
-- squawk-ignore ban-drop-constraint
ALTER TABLE extension_versions DROP CONSTRAINT extension_versions_runtime_check;
ALTER TABLE extension_versions ADD CONSTRAINT extension_versions_runtime_check
    CHECK (runtime IN ('service', 'none')) NOT VALID;
