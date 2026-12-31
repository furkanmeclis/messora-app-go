-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Work Ora does by itself for one member (docs/ASSISTANT.md "Ora's own
-- work"): the summary of the night, suggestions for the AI profiles and jobs
-- the member described. There is none until a member adds one, so everything
-- is off by default. A routine belongs to its member and goes with them.
CREATE TABLE assistant_routines (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id      uuid NOT NULL,
    kind         text NOT NULL CHECK (kind IN ('summary', 'suggestions', 'task')),
    -- Of a task: its name and what to do, in the member's own words.
    title        text NOT NULL DEFAULT '' CHECK (length(title) <= 120),
    instructions text NOT NULL DEFAULT '' CHECK (length(instructions) <= 2000),
    -- When: the days (bit 0 = Monday), the minute of the day and the time
    -- zone they are meant in. next_run_at is the next such moment.
    days         bigint NOT NULL CHECK (days BETWEEN 1 AND 127),
    at_minute    bigint NOT NULL CHECK (at_minute BETWEEN 0 AND 1439),
    timezone     text NOT NULL CHECK (length(timezone) BETWEEN 1 AND 64),
    next_run_at  timestamptz NOT NULL,
    -- stopped: by Messora, for stop_reason; the member starts it again.
    status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'stopped')),
    stop_reason  text CHECK (stop_reason IN ('no_access', 'failing')),
    -- Failed runs in a row.
    failures     bigint NOT NULL DEFAULT 0 CHECK (failures >= 0),
    -- The chat a task writes into (a new one when the member deleted it).
    thread_id    uuid REFERENCES assistant_threads (id) ON DELETE SET NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id),
    CONSTRAINT assistant_routines_stopped CHECK ((status = 'stopped') = (stop_reason IS NOT NULL)),
    CONSTRAINT assistant_routines_task CHECK ((kind = 'task') = (instructions <> '')),
    CONSTRAINT assistant_routines_user_fkey FOREIGN KEY (tenant_id, user_id)
        REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);
-- One summary and one search for suggestions per member.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX assistant_routines_single_key ON assistant_routines (tenant_id, user_id, kind) WHERE kind <> 'task';
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX assistant_routines_user_idx ON assistant_routines (tenant_id, user_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX assistant_routines_due_idx ON assistant_routines (tenant_id, next_run_at) WHERE status = 'active';
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX assistant_routines_thread_idx ON assistant_routines (thread_id) WHERE thread_id IS NOT NULL;
ALTER TABLE assistant_routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistant_routines FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON assistant_routines USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- What became of each time a routine was due. The key makes a moment run
-- once, whoever asks for it and how often.
CREATE TABLE assistant_routine_runs (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    routine_id  uuid NOT NULL,
    due_at      timestamptz NOT NULL,
    -- nothing: there was nothing to say; missed: Messora was not there in
    -- time; skipped: it could not run then, for the reason in error_code.
    status      text NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'running', 'done', 'nothing', 'missed', 'skipped', 'failed')),
    error_code  text CHECK (length(error_code) <= 100),
    -- Of a task: whether a change waits for the member's approval in the chat.
    waits       boolean NOT NULL DEFAULT false,
    thread_id   uuid REFERENCES assistant_threads (id) ON DELETE SET NULL,
    -- Of a summary: its figures and the comment on them.
    result      jsonb,
    -- Millicredits charged.
    credits     bigint NOT NULL DEFAULT 0 CHECK (credits >= 0),
    started_at  timestamptz,
    finished_at timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT assistant_routine_runs_once UNIQUE (tenant_id, routine_id, due_at),
    CONSTRAINT assistant_routine_runs_finished CHECK ((status IN ('queued', 'running')) = (finished_at IS NULL)),
    CONSTRAINT assistant_routine_runs_routine_fkey FOREIGN KEY (tenant_id, routine_id)
        REFERENCES assistant_routines (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX assistant_routine_runs_open_idx ON assistant_routine_runs (tenant_id, created_at) WHERE finished_at IS NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX assistant_routine_runs_thread_idx ON assistant_routine_runs (thread_id) WHERE thread_id IS NOT NULL;
ALTER TABLE assistant_routine_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistant_routine_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON assistant_routine_runs USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS assistant_routine_runs;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS assistant_routines;
