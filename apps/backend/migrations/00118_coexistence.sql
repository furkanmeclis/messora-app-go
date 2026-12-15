-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Numbers that stay in the WhatsApp Business app and are used through the
-- Cloud API at the same time ("coexistence"; docs/WHATSAPP.md).

-- coexistence: connected that way. is_on_biz_app is what Meta last said,
-- NULL while it does not know (some minutes after signing up).
-- throughput_cap_mps is a limit of the number that Meta's reported
-- throughput does not show: 20 messages per second for coexistence.
ALTER TABLE phone_numbers
    ADD COLUMN coexistence   boolean NOT NULL DEFAULT false,
    ADD COLUMN is_on_biz_app boolean,
    -- squawk-ignore prefer-bigint-over-int
    ADD COLUMN throughput_cap_mps integer;

-- An onboarding of such a number. Meta's popup does not say which number
-- it was: phone_number_id is '' until the exchange step found out.
-- reconnect_account_id is the account the popup was opened for (no foreign
-- key: a hint for that step only). kvkk_confirmed_*: who confirmed, and
-- when, that the company informed its customers and may hand over its
-- contacts and chat history (no foreign key: it stays when the user goes).
--
-- The two syncs (contacts, then history) can be requested once per number:
-- *_attempted_at is written before Meta is asked, *_requested_at and
-- *_request_id after it accepted. An attempt without requested_at failed
-- or its answer was lost. *_elsewhere: Meta says the one request was made,
-- and not by Messora (requested_at is when it said so). sync_until is when
-- Meta stops taking requests; sync_failed_at is when Messora gave up and
-- told the company.
--
-- left_app_confirmed_*: who said, and when, that a number connected with
-- coexistence before is no longer in the WhatsApp Business app, so that an
-- ordinary onboarding may register it (Meta did not know).
ALTER TABLE meta_onboardings
    ADD COLUMN coexistence                boolean NOT NULL DEFAULT false,
    ADD COLUMN reconnect_account_id       uuid,
    ADD COLUMN kvkk_confirmed_at          timestamptz,
    ADD COLUMN kvkk_confirmed_by          uuid,
    ADD COLUMN contacts_sync_attempted_at timestamptz,
    ADD COLUMN contacts_sync_requested_at timestamptz,
    ADD COLUMN contacts_sync_request_id   text,
    ADD COLUMN history_sync_attempted_at  timestamptz,
    ADD COLUMN history_sync_requested_at  timestamptz,
    ADD COLUMN history_sync_request_id    text,
    ADD COLUMN contacts_sync_elsewhere    boolean NOT NULL DEFAULT false,
    ADD COLUMN history_sync_elsewhere     boolean NOT NULL DEFAULT false,
    ADD COLUMN sync_until                 timestamptz,
    ADD COLUMN sync_error                 text,
    ADD COLUMN sync_failed_at             timestamptz,
    ADD COLUMN left_app_confirmed_at      timestamptz,
    ADD COLUMN left_app_confirmed_by      uuid;

-- A few rows per workspace: validated at once.
-- squawk-ignore ban-drop-constraint
ALTER TABLE meta_onboardings DROP CONSTRAINT meta_onboardings_step_check;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE meta_onboardings ADD CONSTRAINT meta_onboardings_step_check
    CHECK (step IN ('exchange', 'claim', 'subscribe', 'register', 'sync_contacts', 'sync_history', 'finish', 'done'));
-- squawk-ignore ban-drop-constraint
ALTER TABLE meta_onboardings DROP CONSTRAINT meta_onboardings_phone_number_id_check;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE meta_onboardings ADD CONSTRAINT meta_onboardings_phone_number_id_check
    CHECK (phone_number_id ~ '^[0-9]{1,32}$' OR (coexistence AND phone_number_id = '' AND step = 'exchange'));
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE meta_onboardings ADD CONSTRAINT meta_onboardings_kvkk_check
    CHECK (NOT coexistence OR kvkk_confirmed_at IS NOT NULL);

-- What Meta sends about such numbers (the app's contacts, its chat history
-- and the messages written in the app), kept as it came until it is
-- imported. The stored webhook (webhook_events) loses it when it is put
-- here, and Meta sends this data once. value_sha256 makes a repeated delivery one row.
CREATE TABLE coexistence_events (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    waba_id         text NOT NULL,
    phone_number_id text NOT NULL, -- Meta's id; '' when the event names none
    field           text NOT NULL CHECK (field IN ('history', 'smb_app_state_sync', 'smb_message_echoes')),
    value           jsonb NOT NULL,
    value_sha256    bytea NOT NULL,
    received_at     timestamptz NOT NULL DEFAULT now(),
    processed_at    timestamptz,
    CONSTRAINT coexistence_events_value_key UNIQUE (tenant_id, waba_id, field, value_sha256)
);
CREATE INDEX coexistence_events_open_idx ON coexistence_events (tenant_id, phone_number_id, id) WHERE processed_at IS NULL;

ALTER TABLE coexistence_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE coexistence_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON coexistence_events USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- Down migrations intentionally drop what Up created. The old schema has
-- neither these onboardings nor their steps: unfinished ones go.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS coexistence_events;
DELETE FROM meta_onboardings WHERE coexistence AND step <> 'done';
-- squawk-ignore ban-drop-constraint
ALTER TABLE meta_onboardings DROP CONSTRAINT IF EXISTS meta_onboardings_kvkk_check;
-- squawk-ignore ban-drop-constraint
ALTER TABLE meta_onboardings DROP CONSTRAINT IF EXISTS meta_onboardings_phone_number_id_check;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE meta_onboardings ADD CONSTRAINT meta_onboardings_phone_number_id_check CHECK (phone_number_id ~ '^[0-9]{1,32}$');
-- squawk-ignore ban-drop-constraint
ALTER TABLE meta_onboardings DROP CONSTRAINT IF EXISTS meta_onboardings_step_check;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE meta_onboardings ADD CONSTRAINT meta_onboardings_step_check
    CHECK (step IN ('exchange', 'claim', 'subscribe', 'register', 'finish', 'done'));
ALTER TABLE meta_onboardings
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS coexistence,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS reconnect_account_id,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS kvkk_confirmed_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS kvkk_confirmed_by,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS contacts_sync_attempted_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS contacts_sync_requested_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS contacts_sync_request_id,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS history_sync_attempted_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS history_sync_requested_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS history_sync_request_id,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS sync_until,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS sync_error,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS sync_failed_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS contacts_sync_elsewhere,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS history_sync_elsewhere,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS left_app_confirmed_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS left_app_confirmed_by;
ALTER TABLE phone_numbers
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS coexistence,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS is_on_biz_app,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS throughput_cap_mps;
