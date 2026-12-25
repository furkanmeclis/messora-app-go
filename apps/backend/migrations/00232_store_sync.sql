-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The import and catch-up of a store (docs/COMMERCE.md §2), one row per
-- store and resource. A run reads everything ('full') or what changed since
-- changes_since ('changes'), page by page; the cursor is stored after every
-- page, so a run goes on where it stopped. run_started_at is set while a
-- run is under way. locked_until keeps two workers off one store.
CREATE TABLE store_syncs (
    store_id        uuid NOT NULL,
    resource        text NOT NULL CHECK (resource IN ('products', 'orders')),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    mode            text NOT NULL DEFAULT 'full' CHECK (mode IN ('full', 'changes')),
    run_started_at  timestamptz,
    changes_since   timestamptz,
    cursor          text NOT NULL DEFAULT '' CHECK (length(cursor) <= 2000),
    -- Items read and refused (unusable data) in the current or last run.
    items           bigint NOT NULL DEFAULT 0 CHECK (items >= 0),
    skipped         bigint NOT NULL DEFAULT 0 CHECK (skipped >= 0),
    next_run_at     timestamptz NOT NULL DEFAULT now(),
    locked_until    timestamptz,
    full_requested  boolean NOT NULL DEFAULT true,
    -- Everything the store changed before it is stored here.
    synced_to       timestamptz,
    last_full_at    timestamptz,
    last_success_at timestamptz,
    -- squawk-ignore prefer-bigint-over-int
    failures        integer NOT NULL DEFAULT 0 CHECK (failures >= 0),
    error_code      text NOT NULL DEFAULT '' CHECK (length(error_code) <= 64),
    error_message   text NOT NULL DEFAULT '' CHECK (length(error_message) <= 500),
    PRIMARY KEY (store_id, resource),
    CONSTRAINT store_syncs_store_fkey FOREIGN KEY (tenant_id, store_id) REFERENCES stores (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX store_syncs_due_idx ON store_syncs (tenant_id, next_run_at);

-- One order to read from the store now, asked by the AI's lookup and
-- answered by the extensions service; deleted after a day.
CREATE TABLE store_lookups (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    store_id     uuid NOT NULL,
    -- The store's id of a known order, else '' and the number asked for.
    external_id  text NOT NULL DEFAULT '' CHECK (length(external_id) <= 200),
    number       text NOT NULL DEFAULT '' CHECK (length(number) <= 100),
    status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'not_found', 'failed')),
    requested_at timestamptz NOT NULL DEFAULT now(),
    finished_at  timestamptz,
    CONSTRAINT store_lookups_store_fkey FOREIGN KEY (tenant_id, store_id) REFERENCES stores (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX store_lookups_recent_idx ON store_lookups (store_id, requested_at);

ALTER TABLE store_syncs ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_syncs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON store_syncs USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE store_lookups ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_lookups FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON store_lookups USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE store_lookups;
-- squawk-ignore ban-drop-table
DROP TABLE store_syncs;
