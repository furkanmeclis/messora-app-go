-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Previews of links in chat messages (docs/WHATSAPP.md, "Link previews"):
-- the title, description and picture of a page, fetched once by the worker
-- and shown on every message with that link. The address itself is not
-- stored, only its SHA-256: messages already hold it, and a link may carry
-- personal parameters. A page without a usable preview keeps a row too
-- (status none), so it is not fetched for every message.
CREATE TABLE link_previews (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    url_hash     text NOT NULL CHECK (url_hash ~ '^[0-9a-f]{64}$'),
    status       text NOT NULL CHECK (status IN ('ready', 'none')),
    title        text NOT NULL DEFAULT '' CHECK (length(title) <= 300),
    description  text NOT NULL DEFAULT '' CHECK (length(description) <= 600),
    site_name    text NOT NULL DEFAULT '' CHECK (length(site_name) <= 120),
    -- The page's picture, scaled down and stored by us (private object
    -- store, t/<tenant>/previews/…); NULL without one.
    image_key    text,
    image_width  bigint NOT NULL DEFAULT 0 CHECK (image_width >= 0),
    image_height bigint NOT NULL DEFAULT 0 CHECK (image_height >= 0),
    fetched_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, url_hash)
);
ALTER TABLE link_previews ENABLE ROW LEVEL SECURITY;
ALTER TABLE link_previews FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON link_previews USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS link_previews;
