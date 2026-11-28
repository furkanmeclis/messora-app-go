-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Phase 17 WP10 — the shared app host (docs/PHASE-17.md §5.14).
--
-- app.<base> names no tenant: the tenant of a session or API key presented
-- there is looked up first, by the token's hash, as the platform role, and
-- the credential is then authenticated under that tenant's row-level
-- security exactly as at the tenant's own address. user_sessions has the
-- platform role's policy since WP2; api_keys gets a read-only one (the
-- platform role already has SELECT on it, migration 00031).
CREATE POLICY platform_lookup ON api_keys FOR SELECT TO messora_platform USING (true);

-- custom.<base> is the CNAME target of custom domains (WP7), so no
-- workspace may take it as its sub-domain. Keep in sync with
-- tenant.ReservedSlugs and frontend/src/lib/auth/slug.ts (tests compare
-- all three).
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION tenant_reserved_slugs() RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT ARRAY['www', 'admin', 'api', 'app', 'hooks', 'dokploy', 'cdn', 'mail', 'docs', 'status',
                 'help', 'support', 'custom']::text[]
$$;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION tenant_reserved_slugs() RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT ARRAY['www', 'admin', 'api', 'app', 'hooks', 'dokploy', 'cdn', 'mail', 'docs', 'status',
                 'help', 'support']::text[]
$$;
-- +goose StatementEnd
DROP POLICY IF EXISTS platform_lookup ON api_keys;
