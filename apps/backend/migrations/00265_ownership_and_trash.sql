-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Deleted contacts stay in the trash for 30 days (docs/INBOX.md "Contacts in
-- the trash"). deleted_at marks the contact, trashed_at its conversations and
-- tickets.
ALTER TABLE contacts ADD COLUMN deleted_at timestamptz, ADD COLUMN deleted_by uuid;
ALTER TABLE tickets ADD COLUMN trashed_at timestamptz;
-- no_reply_at: a member said that the customer needs no answer; no_reply_from
-- keeps since when they had waited, to take it back. The next message of the
-- customer clears both. wait_alerted_for and pool_alerted_for: the
-- waiting_since the team was notified about ("has waited X minutes", "nobody
-- has taken it"), so one wait notifies once.
ALTER TABLE conversations
    ADD COLUMN trashed_at       timestamptz,
    ADD COLUMN no_reply_at      timestamptz,
    ADD COLUMN no_reply_from    timestamptz,
    ADD COLUMN wait_alerted_for timestamptz,
    ADD COLUMN pool_alerted_for timestamptz;
-- Whoever waits already is not announced all at once.
UPDATE conversations SET wait_alerted_for = waiting_since, pool_alerted_for = waiting_since WHERE waiting_since IS NOT NULL;

-- Both ways of "no reply needed" are in the conversation's timeline.
-- squawk-ignore ban-drop-constraint
ALTER TABLE conversation_activity DROP CONSTRAINT conversation_activity_kind_check;
ALTER TABLE conversation_activity ADD CONSTRAINT conversation_activity_kind_check CHECK (kind IN (
    'handed_to_ai', 'handed_to_human', 'ai_mode_changed', 'assignee_changed', 'closed', 'reopened',
    'note_added', 'ai_action', 'ai_reply_sent', 'ai_draft_created', 'ai_draft_decided', 'ai_error',
    'escalation', 'handoff_accepted', 'automation_started', 'automation_completed', 'automation_failed',
    'message_sent', 'message_failed', 'contact_ai_disabled', 'contact_ai_enabled', 'profile_completed',
    'transferred', 'ai_profile_changed', 'automation_refused', 'ai_lookup', 'no_reply_needed', 'reply_needed')) NOT VALID;

-- What is in the trash is invisible to every query of the application, in
-- every module, unless its transaction turned app.trash on (contacts/trash.go):
-- the trash list, a restore, the final deletion, and looking up who wrote.
CREATE POLICY trash ON contacts AS RESTRICTIVE
    USING (deleted_at IS NULL OR current_setting('app.trash', true) = 'on') WITH CHECK (true);
CREATE POLICY trash ON conversations AS RESTRICTIVE
    USING (trashed_at IS NULL OR current_setting('app.trash', true) = 'on') WITH CHECK (true);
CREATE POLICY trash ON tickets AS RESTRICTIVE
    USING (trashed_at IS NULL OR current_setting('app.trash', true) = 'on') WITH CHECK (true);

-- The contacts in the trash, for counts of tables that only name a contact
-- (tags, groups).
-- +goose StatementBegin
CREATE FUNCTION trashed_contacts() RETURNS SETOF uuid LANGUAGE sql STABLE ROWS 100 SET app.trash = 'on' AS $$
    SELECT id FROM contacts WHERE deleted_at IS NOT NULL;
$$;
-- +goose StatementEnd

-- A conversation that starts while its contact is in the trash (an import of
-- the phone's older chats) belongs there, too.
-- +goose StatementBegin
CREATE FUNCTION conversation_of_trashed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    SELECT c.deleted_at INTO NEW.trashed_at FROM contacts c WHERE c.tenant_id = NEW.tenant_id AND c.id = NEW.contact_id;
    RETURN NEW;
END $$;
-- +goose StatementEnd
CREATE TRIGGER conversation_of_trashed BEFORE INSERT ON conversations
    FOR EACH ROW WHEN (current_setting('app.trash', true) = 'on') EXECUTE FUNCTION conversation_of_trashed();

-- A restored contact counts towards the period's contacts again.
CREATE TRIGGER contacts_quota_track_restored
    AFTER UPDATE OF deleted_at ON contacts
    FOR EACH ROW WHEN (NEW.deleted_at IS NULL AND OLD.deleted_at IS NOT NULL) EXECUTE FUNCTION contact_quota_track();

-- Search forgets what goes to the trash and finds it again after a restore.
DROP TRIGGER IF EXISTS search_upd ON contacts;
CREATE TRIGGER search_upd AFTER UPDATE ON contacts REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('contact', 'id', 'name', 'profile_name', 'phone_e164', 'email', 'attributes', 'var1', 'var2', 'var3', 'var4', 'var5', 'deleted_at');
DROP TRIGGER IF EXISTS search_upd ON conversations;
CREATE TRIGGER search_upd AFTER UPDATE ON conversations REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation', 'id', 'status', 'assignee_id', 'last_message_id', 'contact_id', 'department_id', 'routing_state', 'trashed_at');
DROP TRIGGER IF EXISTS search_acl ON conversations;
CREATE TRIGGER search_acl AFTER UPDATE ON conversations REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation_acl', 'id', 'assignee_id', 'department_id', 'routing_state', 'trashed_at');

-- Whether a customer who waits since waiting has waited too long: with a
-- response target of the department (sla: departments-sla is active) when that
-- target is missed, otherwise since before late_before (the company's time).
-- +goose StatementBegin
CREATE FUNCTION conversation_overdue(conversation uuid, waiting timestamptz, late_before timestamptz, sla boolean) RETURNS boolean
LANGUAGE sql STABLE AS $$
    SELECT coalesce((SELECT bool_or(k.state = 'breached') FROM sla_clocks k
        WHERE sla AND k.subject_kind = 'conversation' AND k.subject_id = conversation
          AND k.kind IN ('first_response', 'next_response') AND k.met_at IS NULL
          AND k.state IN ('running', 'paused', 'breached')), waiting <= late_before);
$$;
-- +goose StatementEnd

-- +goose Down
-- Down migrations intentionally drop what Up created. The old schema has no
-- trash: what is in it goes for good, nobody comes back.
SET LOCAL app.trash = 'on';
DELETE FROM contacts WHERE deleted_at IS NOT NULL;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS conversation_overdue(uuid, timestamptz, timestamptz, boolean);
DROP TRIGGER IF EXISTS search_acl ON conversations;
CREATE TRIGGER search_acl AFTER UPDATE ON conversations REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation_acl', 'id', 'assignee_id', 'department_id', 'routing_state');
DROP TRIGGER IF EXISTS search_upd ON conversations;
CREATE TRIGGER search_upd AFTER UPDATE ON conversations REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation', 'id', 'status', 'assignee_id', 'last_message_id', 'contact_id', 'department_id', 'routing_state');
DROP TRIGGER IF EXISTS search_upd ON contacts;
CREATE TRIGGER search_upd AFTER UPDATE ON contacts REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('contact', 'id', 'name', 'profile_name', 'phone_e164', 'email', 'attributes', 'var1', 'var2', 'var3', 'var4', 'var5');
DROP TRIGGER IF EXISTS contacts_quota_track_restored ON contacts;
DROP TRIGGER IF EXISTS conversation_of_trashed ON conversations;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS conversation_of_trashed();
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS trashed_contacts();
DROP POLICY IF EXISTS trash ON tickets;
DELETE FROM conversation_activity WHERE kind IN ('no_reply_needed', 'reply_needed');
-- squawk-ignore ban-drop-constraint
ALTER TABLE conversation_activity DROP CONSTRAINT conversation_activity_kind_check;
ALTER TABLE conversation_activity ADD CONSTRAINT conversation_activity_kind_check CHECK (kind IN (
    'handed_to_ai', 'handed_to_human', 'ai_mode_changed', 'assignee_changed', 'closed', 'reopened',
    'note_added', 'ai_action', 'ai_reply_sent', 'ai_draft_created', 'ai_draft_decided', 'ai_error',
    'escalation', 'handoff_accepted', 'automation_started', 'automation_completed', 'automation_failed',
    'message_sent', 'message_failed', 'contact_ai_disabled', 'contact_ai_enabled', 'profile_completed',
    'transferred', 'ai_profile_changed', 'automation_refused', 'ai_lookup')) NOT VALID;
DROP POLICY IF EXISTS trash ON conversations;
DROP POLICY IF EXISTS trash ON contacts;
ALTER TABLE conversations
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS trashed_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS no_reply_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS no_reply_from,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS wait_alerted_for,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS pool_alerted_for;
-- squawk-ignore ban-drop-column
ALTER TABLE tickets DROP COLUMN IF EXISTS trashed_at;
ALTER TABLE contacts
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS deleted_at,
    -- squawk-ignore ban-drop-column
    DROP COLUMN IF EXISTS deleted_by;
