-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The permanent purge of a company or an account (privacy module): the
-- platform admin asks for a check or a purge, the worker runs it on the
-- system pool and the admin panel polls the row. A platform table on
-- purpose: target_id is no foreign key (the target is gone afterwards),
-- and the report of a purge holds counts only.
CREATE TABLE purge_runs (
    id               uuid PRIMARY KEY DEFAULT uuidv7(),
    kind             text NOT NULL CHECK (kind IN ('company', 'account')),
    -- false: a check (dry run) that changes nothing.
    execute          boolean NOT NULL DEFAULT false,
    include_accounts boolean NOT NULL DEFAULT false,
    target_id        uuid NOT NULL,
    status           text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'refused', 'failed')),
    report           jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(report) = 'object'),
    error            text NOT NULL DEFAULT '' CHECK (length(error) <= 1000),
    requested_by     uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    started_at       timestamptz,
    finished_at      timestamptz
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX purge_runs_open_idx ON purge_runs (status, created_at) WHERE status IN ('queued', 'running');
-- One purge of a target at a time.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX purge_runs_one_open ON purge_runs (target_id) WHERE execute AND status IN ('queued', 'running');

-- Only the platform role asks; only the worker's system role runs.
REVOKE ALL ON purge_runs FROM messora_app;
GRANT SELECT, INSERT ON purge_runs TO messora_platform;

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS purge_runs;
