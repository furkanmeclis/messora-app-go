-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Reusable sets of a company's own limits (docs/ENTITLEMENTS.md "Limit
-- templates"): the platform admin fills the custom limits of a company from
-- one. A template is copied, never linked: changing it changes no company.
CREATE TABLE plan_limit_templates (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
    overrides  jsonb NOT NULL CHECK (jsonb_typeof(overrides) = 'object'),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX plan_limit_templates_name_idx ON plan_limit_templates (lower(name));
REVOKE ALL ON plan_limit_templates FROM messora_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON plan_limit_templates TO messora_platform;

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS plan_limit_templates;
