-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Phase 18 P4 — the setup wizard's sector step and its suggestions
-- (docs/PHASE-18.md §6).
--
-- tenants.industry: the sector the owner chose (the website's solution
-- pages plus "other"); NULL until chosen. The tenant registry stays a
-- platform table: a company reads its own row, the settings handler writes
-- the column through a platform transaction scoped to that company.
ALTER TABLE tenants ADD COLUMN industry text
    CHECK (industry IN ('ecommerce', 'retail', 'health', 'education', 'travel', 'realestate', 'services', 'other'));

-- Template drafts: a template the company has not submitted to Meta yet
-- (the sector guide's examples, opened in the template builder). Submitting
-- the template removes its draft.
CREATE TABLE template_drafts (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    name        text NOT NULL CHECK (name ~ '^[a-z0-9_]+$' AND length(name) <= 512),
    language    text NOT NULL CHECK (length(language) BETWEEN 2 AND 15),
    category    text NOT NULL CHECK (category IN ('MARKETING', 'UTILITY', 'AUTHENTICATION')),
    components  jsonb NOT NULL CHECK (jsonb_typeof(components) = 'array'),
    -- Where it came from: "sector:<industry>" for the guide, "" by hand.
    source      text NOT NULL DEFAULT '' CHECK (length(source) <= 64),
    created_by  uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX template_drafts_tenant_idx ON template_drafts (tenant_id, created_at DESC);

ALTER TABLE template_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE template_drafts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON template_drafts USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS template_drafts;
-- squawk-ignore ban-drop-column
ALTER TABLE tenants DROP COLUMN IF EXISTS industry;
