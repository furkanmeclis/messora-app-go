-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The library file behind a template's media header (slot 0) and its
-- carousel cards (slot 1…): chosen already wherever the template is sent.
-- Like tags it belongs to the template's name and language, so syncs leave
-- it alone.
CREATE TABLE template_files (
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    account_id    uuid NOT NULL,
    template_name text NOT NULL CHECK (length(template_name) BETWEEN 1 AND 512),
    language      text NOT NULL CHECK (length(language) BETWEEN 2 AND 15),
    -- squawk-ignore prefer-bigint-over-smallint
    slot          smallint NOT NULL CHECK (slot BETWEEN 0 AND 20),
    -- NULL: none is known ('none'), or the file was deleted from the library.
    asset_id      uuid REFERENCES media_assets (id) ON DELETE SET NULL,
    -- sample: used as the template's example here; campaign: from the last
    -- campaign with the template; meta: copied from Meta.
    source        text NOT NULL CHECK (source IN ('sample', 'campaign', 'meta', 'none')),
    -- Where Meta serves the example, without the part that expires.
    meta_path     text NOT NULL DEFAULT '',
    checked_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, account_id, template_name, language, slot),
    CONSTRAINT template_files_account_id_fkey FOREIGN KEY (tenant_id, account_id)
        REFERENCES whatsapp_accounts (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX template_files_asset_idx ON template_files (asset_id) WHERE asset_id IS NOT NULL;
ALTER TABLE template_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE template_files FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON template_files USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Which library file an uploaded example is: Meta answers an upload with a
-- handle, and the template is submitted with that handle only.
CREATE TABLE template_sample_files (
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    handle_hash text NOT NULL CHECK (handle_hash ~ '^[0-9a-f]{64}$'),
    asset_id    uuid NOT NULL REFERENCES media_assets (id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, handle_hash)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX template_sample_files_asset_idx ON template_sample_files (asset_id);
ALTER TABLE template_sample_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE template_sample_files FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON template_sample_files USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- When a template was last sent outside campaigns, as of the account's
-- template_use_counted_at; lists add what was sent since.
ALTER TABLE message_templates ADD COLUMN last_used_at timestamptz;
ALTER TABLE whatsapp_accounts ADD COLUMN template_use_counted_at timestamptz;

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE whatsapp_accounts DROP COLUMN IF EXISTS template_use_counted_at;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS last_used_at;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS template_sample_files;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS template_files;
