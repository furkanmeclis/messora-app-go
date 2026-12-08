-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The Messora Market's tables (docs/EXTENSIONS.md §8): the published
-- registry and its admin settings (platform), and per workspace the
-- installations, the items an installation created and the privacy
-- declarations accepted. All are new and empty.

-- One row per published version of an extension folder (extensions/<key>/).
-- The messora-extensions service writes it at start; a version never
-- changes after that (same key and version with another content_hash is
-- refused). state is the platform admin's choice: draft (hidden), live
-- (in the market), disabled (hidden, no new installs).
CREATE TABLE extension_versions (
    key              text NOT NULL CHECK (key ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
    version          text NOT NULL CHECK (version ~ '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$'),
    kind             text NOT NULL CHECK (kind IN ('integration', 'content', 'addon', 'service')),
    runtime          text NOT NULL CHECK (runtime IN ('service', 'none')),
    categories       text[] NOT NULL DEFAULT '{}',
    -- sha256 of every file of the folder (path and content).
    content_hash     text NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
    -- extension.yaml, privacy.yaml and content.yaml as JSON.
    manifest         jsonb NOT NULL CHECK (jsonb_typeof(manifest) = 'object'),
    privacy          jsonb NOT NULL CHECK (jsonb_typeof(privacy) = 'object'),
    privacy_version  bigint NOT NULL CHECK (privacy_version >= 1),
    content          jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(content) = 'object'),
    -- {"<lang>": {"<key>": "<text>"}} and {"<lang>": "<markdown>"}.
    locales          jsonb NOT NULL CHECK (jsonb_typeof(locales) = 'object'),
    guides           jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(guides) = 'object'),
    -- The market card's icon (SVG source, shown as an image).
    icon             text NOT NULL DEFAULT '' CHECK (octet_length(icon) <= 32768),
    state            text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'live', 'disabled')),
    published_at     timestamptz NOT NULL DEFAULT now(),
    state_changed_at timestamptz,
    state_changed_by uuid REFERENCES users (id) ON DELETE SET NULL,
    PRIMARY KEY (key, version)
);

-- The platform admin's settings per extension: featured on the market,
-- rollout to every workspace or to listed workspaces only.
CREATE TABLE extension_settings (
    key           text PRIMARY KEY CHECK (key ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
    featured      boolean NOT NULL DEFAULT false,
    rollout       text NOT NULL DEFAULT 'all' CHECK (rollout IN ('all', 'workspaces')),
    workspace_ids uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality(workspace_ids) <= 1000),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    updated_by    uuid REFERENCES users (id) ON DELETE SET NULL
);

-- An extension installed in a workspace (one installation per extension).
-- language is the language its content was created in.
CREATE TABLE extension_installations (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    extension_key text NOT NULL,
    version       text NOT NULL,
    status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'disabled')),
    language      text NOT NULL CHECK (language IN ('tr', 'en', 'de', 'fr', 'it', 'es')),
    settings      jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(settings) = 'object'),
    installed_by  uuid REFERENCES users (id) ON DELETE SET NULL,
    installed_at  timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT extension_installations_version_fkey FOREIGN KEY (extension_key, version)
        REFERENCES extension_versions (key, version) ON DELETE RESTRICT,
    CONSTRAINT extension_installations_key UNIQUE (tenant_id, extension_key),
    CONSTRAINT extension_installations_tenant_id_id_key UNIQUE (tenant_id, id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX extension_installations_version_idx ON extension_installations (extension_key, version);

-- The rows an installation added: kind and id, the pack's own item key, and
-- a fingerprint of the row as created (uninstalling removes only items that
-- are unchanged and unused since). created is false for an item that
-- already existed under the same name and was used instead (never removed).
CREATE TABLE extension_installed_items (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    installation_id uuid NOT NULL,
    kind            text NOT NULL CHECK (kind IN ('tag', 'group', 'segment', 'template_draft', 'automation')),
    item_key        text NOT NULL CHECK (item_key ~ '^[a-z][a-z0-9_]{1,39}$'),
    item_id         uuid NOT NULL,
    name            text NOT NULL CHECK (length(name) BETWEEN 1 AND 512),
    created         boolean NOT NULL,
    fingerprint     text NOT NULL DEFAULT '' CHECK (length(fingerprint) <= 200),
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT extension_installed_items_installation_fkey FOREIGN KEY (tenant_id, installation_id)
        REFERENCES extension_installations (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT extension_installed_items_key UNIQUE (tenant_id, installation_id, kind, item_key)
);

-- Privacy declarations accepted before installing (like cookie consent):
-- which declaration (version and the hash of the text shown), who, when,
-- from where. Kept after the extension is removed.
CREATE TABLE extension_consents (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    extension_key   text NOT NULL CHECK (extension_key ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
    version         text NOT NULL CHECK (length(version) BETWEEN 5 AND 64),
    privacy_version bigint NOT NULL CHECK (privacy_version >= 1),
    language        text NOT NULL CHECK (language IN ('tr', 'en', 'de', 'fr', 'it', 'es')),
    text_hash       text NOT NULL CHECK (text_hash ~ '^[0-9a-f]{64}$'),
    user_id         uuid REFERENCES users (id) ON DELETE SET NULL,
    ip              inet,
    user_agent      text NOT NULL DEFAULT '' CHECK (length(user_agent) <= 500),
    accepted_at     timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX extension_consents_tenant_idx ON extension_consents (tenant_id, extension_key, accepted_at DESC);

ALTER TABLE extension_installations ENABLE ROW LEVEL SECURITY;
ALTER TABLE extension_installations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON extension_installations USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE extension_installed_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE extension_installed_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON extension_installed_items USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE extension_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE extension_consents FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON extension_consents USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The registry and its settings are platform tables: workspaces read them
-- (the market), only the platform role writes them (the messora-extensions
-- service publishing, the admin panel). The admin panel counts the
-- installations of every workspace.
REVOKE INSERT, UPDATE, DELETE ON extension_versions, extension_settings FROM messora_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON extension_versions, extension_settings TO messora_platform;
GRANT SELECT ON extension_installations TO messora_platform;
CREATE POLICY platform_read ON extension_installations FOR SELECT TO messora_platform USING (true);

-- Installing and removing extensions: owners and admins.
INSERT INTO permissions (key, module, description) VALUES
    ('extensions.manage', 'extensions', 'Browse the market, install and remove extensions')
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'extensions.manage' FROM roles r WHERE r.key IN ('owner', 'admin')
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions WHERE permission_key = 'extensions.manage';
DELETE FROM permissions WHERE key = 'extensions.manage';
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_consents;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_installed_items;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_installations;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_settings;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS extension_versions;
