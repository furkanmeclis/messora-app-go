-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The export of one person's data for a data protection request
-- (docs/OPERATIONS.md "One person's data"): built by a background job, kept
-- in the private store until expires_at. The row names nobody: the person is
-- the contact, and once the contact is deleted the file goes too.
CREATE TABLE contact_exports (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    contact_id   uuid,
    status       text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'ready', 'failed', 'expired')),
    -- The language of the readable report.
    locale       text NOT NULL DEFAULT 'en' CHECK (length(locale) BETWEEN 2 AND 10),
    requested_by uuid REFERENCES users (id) ON DELETE SET NULL,
    file_key     text CHECK (length(file_key) <= 300),
    file_size    bigint,
    -- squawk-ignore prefer-bigint-over-int
    download_count integer NOT NULL DEFAULT 0,
    created_at   timestamptz NOT NULL DEFAULT now(),
    started_at   timestamptz,
    finished_at  timestamptz,
    expires_at   timestamptz,
    CONSTRAINT contact_exports_contact_fkey FOREIGN KEY (tenant_id, contact_id)
        REFERENCES contacts (tenant_id, id) ON DELETE SET NULL (contact_id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX contact_exports_tenant_idx ON contact_exports (tenant_id, id DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX contact_exports_contact_idx ON contact_exports (tenant_id, contact_id);
-- One at a time per person.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX contact_exports_one_open ON contact_exports (tenant_id, contact_id) WHERE status IN ('queued', 'running');
-- The scheduler's work: lost jobs and lapsed files.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX contact_exports_open_idx ON contact_exports (status, created_at) WHERE status IN ('queued', 'running', 'ready') OR file_key IS NOT NULL;

ALTER TABLE contact_exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_exports FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contact_exports USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
-- The platform job removes lapsed files of every company.
GRANT SELECT, UPDATE ON contact_exports TO messora_platform;
CREATE POLICY platform_access ON contact_exports TO messora_platform USING (true) WITH CHECK (true);

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS contact_exports;
