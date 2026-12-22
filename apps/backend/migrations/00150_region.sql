-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '10min';

-- Region of every company and user (docs/superpowers/specs/2026-12-13-
-- tenant-user-region-design.md). tenants.country decides how the company is
-- billed (TR: lira with KDV; any other country: US dollars) and is the
-- region the İYS module reads; users.country is where the person works and
-- picks their language and time zone suggestions and legal texts.
-- country_source says who set the company's region: signup (chosen at
-- sign-up), derived (sign-up without a choice, derived from the locale),
-- owner (Settings › Language and time), admin (platform admin), backfill
-- (this migration, or a row written without a source). derived and
-- backfill are what the platform admin's "needs review" filter shows.
-- The defaults keep rows written without a region valid (they read TR and
-- backfill); the application always sets both.

ALTER TABLE tenants
    ADD COLUMN country text,
    ADD COLUMN country_source text,
    ADD COLUMN country_changed_at timestamptz;
ALTER TABLE users ADD COLUMN country text;

-- The owner role may not be a superuser: the tenant tables read below are
-- opened for the backfill and closed again in the same transaction.
ALTER TABLE billing_profiles NO FORCE ROW LEVEL SECURITY;
ALTER TABLE tenant_memberships NO FORCE ROW LEVEL SECURITY;

UPDATE tenants t SET country = coalesce(
        (SELECT bp.country FROM billing_profiles bp WHERE bp.tenant_id = t.id AND bp.country ~ '^[A-Z]{2}$'),
        'TR'),
    country_source = 'backfill';

-- A person takes the region of the company of their oldest active membership.
UPDATE users u SET country = coalesce(
    (SELECT t.country FROM tenant_memberships m JOIN tenants t ON t.id = m.tenant_id
     WHERE m.user_id = u.id AND m.status = 'active' ORDER BY m.created_at, m.tenant_id LIMIT 1),
    'TR');

ALTER TABLE billing_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE tenant_memberships FORCE ROW LEVEL SECURITY;

ALTER TABLE tenants ALTER COLUMN country SET DEFAULT 'TR';
ALTER TABLE tenants ALTER COLUMN country_source SET DEFAULT 'backfill';
ALTER TABLE users ALTER COLUMN country SET DEFAULT 'TR';

-- Small tables, validated in the same transaction as their backfill.
ALTER TABLE tenants ADD CONSTRAINT tenants_country_check CHECK (country ~ '^[A-Z]{2}$') NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE tenants VALIDATE CONSTRAINT tenants_country_check;
ALTER TABLE tenants ADD CONSTRAINT tenants_country_source_check
    CHECK (country_source IN ('signup', 'derived', 'owner', 'admin', 'backfill')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE tenants VALIDATE CONSTRAINT tenants_country_source_check;
ALTER TABLE tenants ADD CONSTRAINT tenants_country_not_null CHECK (country IS NOT NULL AND country_source IS NOT NULL) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE tenants VALIDATE CONSTRAINT tenants_country_not_null;
-- The validated check above makes these catalogue-only changes.
-- squawk-ignore adding-not-nullable-field
ALTER TABLE tenants ALTER COLUMN country SET NOT NULL;
-- squawk-ignore adding-not-nullable-field
ALTER TABLE tenants ALTER COLUMN country_source SET NOT NULL;
-- squawk-ignore ban-drop-constraint
ALTER TABLE tenants DROP CONSTRAINT tenants_country_not_null;

ALTER TABLE users ADD CONSTRAINT users_country_check CHECK (country ~ '^[A-Z]{2}$') NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE users VALIDATE CONSTRAINT users_country_check;
ALTER TABLE users ADD CONSTRAINT users_country_not_null CHECK (country IS NOT NULL) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE users VALIDATE CONSTRAINT users_country_not_null;
-- squawk-ignore adding-not-nullable-field
ALTER TABLE users ALTER COLUMN country SET NOT NULL;
-- squawk-ignore ban-drop-constraint
ALTER TABLE users DROP CONSTRAINT users_country_not_null;

-- The platform admin filters companies by region; the table is small.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX tenants_country_idx ON tenants (country);

-- +goose Down
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Down drops what Up created: the regions are lost.
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS tenants_country_idx;
-- squawk-ignore ban-drop-column
ALTER TABLE users DROP COLUMN IF EXISTS country;
-- squawk-ignore ban-drop-column
ALTER TABLE tenants DROP COLUMN IF EXISTS country_changed_at;
-- squawk-ignore ban-drop-column
ALTER TABLE tenants DROP COLUMN IF EXISTS country_source;
-- squawk-ignore ban-drop-column
ALTER TABLE tenants DROP COLUMN IF EXISTS country;
