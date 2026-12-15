-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';

-- A WhatsApp account whose connection ended (docs/WHATSAPP.md,
-- "Disconnected"): the company removed Messora in WhatsApp, or Meta no
-- longer takes the token. Sending waits until it is connected again.

-- First, the one step that reads a whole table (SHARE lock: reads go on):
-- the messages that wait for the reconnect are found by number. Held
-- messages are few, and the index holds nothing else.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX messages_held_idx ON messages (tenant_id, phone_number_id) WHERE status = 'held';

-- disconnect_reason and disconnected_at say why and since when while the
-- status is disconnected, and are meaningless otherwise. reconnected_at is
-- the last reconnect, so a webhook or a refused send from before it does
-- not disconnect again. token_error_at is the first refusal of the token
-- that counts: a second one within 24 hours disconnects, a send that works
-- clears it. Before it does, Meta is asked about the token itself;
-- token_probe_at is when that was last asked, so many refused sends ask
-- once. last_error_code is Meta's code behind status error, NULL when
-- the problem is not one of Meta's.
ALTER TABLE whatsapp_accounts
    ADD COLUMN disconnect_reason text,
    ADD COLUMN disconnected_at   timestamptz,
    ADD COLUMN reconnected_at    timestamptz,
    ADD COLUMN token_error_at    timestamptz,
    ADD COLUMN token_probe_at    timestamptz,
    ADD COLUMN last_error_code   bigint;

-- A handful of rows per workspace: validated at once.
-- squawk-ignore ban-drop-constraint
ALTER TABLE whatsapp_accounts DROP CONSTRAINT whatsapp_accounts_status_check;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE whatsapp_accounts ADD CONSTRAINT whatsapp_accounts_status_check
    CHECK (status IN ('active', 'error', 'disabled', 'disconnected'));
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE whatsapp_accounts ADD CONSTRAINT whatsapp_accounts_disconnect_reason_check
    CHECK (disconnect_reason IN ('partner_removed', 'app_uninstalled', 'offboarded', 'token_lost'));

-- +goose Down
-- Down migrations intentionally drop what Up created. The old schema has
-- no disconnected accounts: they become flagged ones.
UPDATE whatsapp_accounts SET status = 'error' WHERE status = 'disconnected';
-- squawk-ignore ban-drop-constraint
ALTER TABLE whatsapp_accounts DROP CONSTRAINT IF EXISTS whatsapp_accounts_status_check;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE whatsapp_accounts ADD CONSTRAINT whatsapp_accounts_status_check
    CHECK (status IN ('active', 'error', 'disabled'));
-- squawk-ignore ban-drop-constraint
ALTER TABLE whatsapp_accounts DROP CONSTRAINT IF EXISTS whatsapp_accounts_disconnect_reason_check;
-- squawk-ignore ban-drop-column
ALTER TABLE whatsapp_accounts DROP COLUMN IF EXISTS disconnect_reason;
-- squawk-ignore ban-drop-column
ALTER TABLE whatsapp_accounts DROP COLUMN IF EXISTS disconnected_at;
-- squawk-ignore ban-drop-column
ALTER TABLE whatsapp_accounts DROP COLUMN IF EXISTS reconnected_at;
-- squawk-ignore ban-drop-column
ALTER TABLE whatsapp_accounts DROP COLUMN IF EXISTS token_error_at;
-- squawk-ignore ban-drop-column
ALTER TABLE whatsapp_accounts DROP COLUMN IF EXISTS token_probe_at;
-- squawk-ignore ban-drop-column
ALTER TABLE whatsapp_accounts DROP COLUMN IF EXISTS last_error_code;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS messages_held_idx;
