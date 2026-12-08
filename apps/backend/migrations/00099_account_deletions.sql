-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Self-service account deletion (docs/ACCOUNT_DELETION.md): a person deletes
-- their own account from the panel or the mobile app.
--
-- A request waits for its grace period (scheduled_for); signing in again
-- before then cancels it. Then the worker erases the account (the users row
-- goes; every reference to it is deleted or set to NULL by its foreign
-- key). The row stays as the record of what was asked and done, with the
-- person's e-mail address, name and request address cleared once the
-- erasure is complete: only the account's former ID remains.
--
-- The account is global (one person, every workspace), so the table has no
-- tenant and no row-level security, like users. The API reads and writes it
-- with the platform role (the request crosses the person's workspaces),
-- the erasure runs on the system pool.

CREATE TABLE account_deletions (
    id                   uuid PRIMARY KEY DEFAULT uuidv7(),
    -- No foreign key: the record outlives the account.
    user_id              uuid NOT NULL,
    status               text NOT NULL DEFAULT 'scheduled'
                         CHECK (status IN ('scheduled', 'running', 'cancelled', 'completed', 'failed')),
    -- The person at the time of the request (the e-mails reach them until
    -- the erasure); cleared when it completes.
    email                text CHECK (length(email) BETWEEN 3 AND 254),
    name                 text NOT NULL DEFAULT '' CHECK (length(name) <= 200),
    locale               text NOT NULL DEFAULT 'en' CHECK (locale IN ('tr', 'en')),
    -- Why the person leaves (optional, free text) and where they asked.
    reason               text NOT NULL DEFAULT '' CHECK (length(reason) <= 1000),
    client               text NOT NULL DEFAULT 'web' CHECK (client IN ('web', 'mobile')),
    requested_ip         inet,
    requested_user_agent text NOT NULL DEFAULT '' CHECK (length(requested_user_agent) <= 500),
    -- What happens to each workspace of the person:
    -- [{"tenant_id", "name", "role", "action": "leave" | "transfer" | "delete",
    --   "new_owner_id"?, "data_request_id"?}].
    workspaces           jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(workspaces) = 'array'),
    requested_at         timestamptz NOT NULL DEFAULT now(),
    -- The end of the grace period: the erasure may run from then on.
    scheduled_for        timestamptz NOT NULL,
    cancelled_at         timestamptz,
    -- signed_in (the person signed in again), user (cancelled in the app
    -- before the sign-out) or admin.
    cancelled_by         text CHECK (cancelled_by IN ('signed_in', 'user', 'admin')),
    started_at           timestamptz,
    completed_at         timestamptz,
    -- squawk-ignore prefer-bigint-over-int
    attempts             integer NOT NULL DEFAULT 0,
    error                text NOT NULL DEFAULT '' CHECK (length(error) <= 1000),
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now()
);
-- One open deletion per account.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX account_deletions_one_open ON account_deletions (user_id) WHERE status IN ('scheduled', 'running');
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX account_deletions_user_idx ON account_deletions (user_id, created_at DESC);
-- The worker's work: due deletions.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX account_deletions_status_idx ON account_deletions (status, scheduled_for);

-- A workspace the person deletes with their account: its company deletion
-- request is cancelled with the account deletion.
ALTER TABLE data_requests ADD COLUMN account_deletion_id uuid;

-- The record is never deleted.
REVOKE DELETE ON account_deletions FROM messora_app;
GRANT SELECT, INSERT, UPDATE ON account_deletions TO messora_platform;

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-column
ALTER TABLE data_requests DROP COLUMN IF EXISTS account_deletion_id;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS account_deletions;
