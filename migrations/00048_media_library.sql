-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The company media library (Phase 18 P9, docs/LIBRARY.md): files stored
-- once in the private object store (t/<tenant>/library/…) and reused by
-- campaigns, templates, the inbox, automations and offers.
CREATE TABLE media_assets (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    -- Who uploaded it; a private asset is visible to this user only.
    owner_id     uuid REFERENCES users (id) ON DELETE SET NULL,
    visibility   text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'team')),
    name         text NOT NULL CHECK (length(name) BETWEEN 1 AND 240),
    kind         text NOT NULL CHECK (kind IN ('image', 'video', 'document', 'audio')),
    mime_type    text NOT NULL CHECK (length(mime_type) BETWEEN 1 AND 200),
    size_bytes   bigint NOT NULL CHECK (size_bytes >= 0),
    -- Pixels of images and videos, milliseconds of audio and video (when
    -- known).
    -- squawk-ignore prefer-bigint-over-int
    width        integer CHECK (width > 0),
    -- squawk-ignore prefer-bigint-over-int
    height       integer CHECK (height > 0),
    duration_ms  bigint CHECK (duration_ms >= 0),
    -- SHA-256 of the bytes (hex): one stored object per content and tenant.
    -- Two rows may share an object (two users' private copies); the
    -- object is removed with its last row.
    checksum     text NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
    storage_key  text NOT NULL,
    -- A small JPEG preview of images (NULL for other kinds).
    thumb_key    text,
    thumb_bytes  bigint NOT NULL DEFAULT 0 CHECK (thumb_bytes >= 0),
    folder       text NOT NULL DEFAULT '' CHECK (length(folder) <= 120),
    tags         text[] NOT NULL DEFAULT '{}',
    use_count    bigint NOT NULL DEFAULT 0 CHECK (use_count >= 0),
    last_used_at timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX media_assets_tenant_idx ON media_assets (tenant_id, id DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX media_assets_checksum_idx ON media_assets (tenant_id, checksum);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX media_assets_tags_idx ON media_assets USING gin (tags);
ALTER TABLE media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_assets FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON media_assets USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Meta media ids of an asset, per sending number: Meta keeps an uploaded
-- file (and its id) for 30 days and ties it to the number that uploaded
-- it. A send reuses the id until a day before it expires.
CREATE TABLE media_asset_meta (
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    asset_id        uuid NOT NULL REFERENCES media_assets (id) ON DELETE CASCADE,
    phone_number_id uuid NOT NULL REFERENCES phone_numbers (id) ON DELETE CASCADE,
    meta_media_id   text NOT NULL CHECK (length(meta_media_id) BETWEEN 1 AND 200),
    uploaded_at     timestamptz NOT NULL DEFAULT now(),
    expires_at      timestamptz NOT NULL,
    PRIMARY KEY (asset_id, phone_number_id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX media_asset_meta_tenant_idx ON media_asset_meta (tenant_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX media_asset_meta_number_idx ON media_asset_meta (phone_number_id);
ALTER TABLE media_asset_meta ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_asset_meta FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON media_asset_meta USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Where an asset is used: what refers to it now (campaigns, automations
-- and offers keep theirs up to date on every save; template samples are
-- recorded once). The library shows them and warns before a delete.
CREATE TABLE media_asset_uses (
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    asset_id   uuid NOT NULL REFERENCES media_assets (id) ON DELETE CASCADE,
    ref_kind   text NOT NULL CHECK (ref_kind IN ('campaign', 'automation', 'offer', 'template')),
    ref_id     uuid NOT NULL,
    label      text NOT NULL DEFAULT '' CHECK (length(label) <= 240),
    used_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (asset_id, ref_kind, ref_id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX media_asset_uses_ref_idx ON media_asset_uses (tenant_id, ref_kind, ref_id);
ALTER TABLE media_asset_uses ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_asset_uses FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON media_asset_uses USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- An offer's image may be a library asset (sent with a fresh Meta id
-- each time instead of a 30-day id typed in by hand).
-- The column is new (every row NULL): the constraint is not validated.
ALTER TABLE offers ADD COLUMN image_asset_id uuid;
-- squawk-ignore adding-foreign-key-constraint
ALTER TABLE offers ADD CONSTRAINT offers_image_asset_id_fkey FOREIGN KEY (image_asset_id) REFERENCES media_assets (id) ON DELETE SET NULL NOT VALID;

-- Search (P5): library files are indexed like the other records; a
-- private file is found by its uploader only (owner filter).
CREATE TRIGGER search_ins AFTER INSERT ON media_assets REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('media_asset', 'id');
CREATE TRIGGER search_upd AFTER UPDATE ON media_assets REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('media_asset', 'id', 'name', 'folder', 'tags', 'visibility', 'owner_id');
CREATE TRIGGER search_del AFTER DELETE ON media_assets REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('media_asset', 'id');

INSERT INTO permissions (key, module, description) VALUES
    ('library.read', 'library', 'View and use the media library'),
    ('library.upload', 'library', 'Upload to the media library and edit one''s own files'),
    ('library.manage', 'library', 'Edit, share and delete every team file of the library');

-- Everybody sees and uploads (inbox attachments, campaign images);
-- owners, admins and managers manage the team's files.
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, p.key FROM roles r JOIN permissions p ON p.key IN ('library.read', 'library.upload')
WHERE r.key IN ('owner', 'admin', 'manager', 'agent')
ON CONFLICT DO NOTHING;
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'library.manage' FROM roles r WHERE r.key IN ('owner', 'admin', 'manager')
ON CONFLICT DO NOTHING;

-- +goose Down
DROP TRIGGER IF EXISTS search_ins ON media_assets;
DROP TRIGGER IF EXISTS search_upd ON media_assets;
DROP TRIGGER IF EXISTS search_del ON media_assets;
DELETE FROM role_permissions WHERE permission_key IN ('library.read', 'library.upload', 'library.manage');
DELETE FROM permissions WHERE key IN ('library.read', 'library.upload', 'library.manage');
DELETE FROM settings WHERE key = 'library';
-- squawk-ignore ban-drop-column
ALTER TABLE offers DROP COLUMN IF EXISTS image_asset_id;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS media_asset_uses;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS media_asset_meta;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS media_assets;
