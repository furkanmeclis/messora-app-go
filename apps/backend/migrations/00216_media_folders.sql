-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Folders of the media library, created on their own (they may be empty).
-- A file still names its folder in media_assets.folder; a folder that only
-- files name (an upload from the mobile app) has no row here. The path uses
-- "/" between the names: "Kampanyalar/Yaz".
CREATE TABLE media_folders (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    path       text NOT NULL CHECK (length(path) BETWEEN 1 AND 120),
    created_by uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, path)
);
ALTER TABLE media_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_folders FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON media_folders USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS media_folders;
