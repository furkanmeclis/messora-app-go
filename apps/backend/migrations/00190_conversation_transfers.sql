-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Timeline items of Departments mode: a transfer between departments and
-- the AI profile the new department brought (departments spec D9, D10).
-- squawk-ignore ban-drop-constraint
ALTER TABLE conversation_activity DROP CONSTRAINT conversation_activity_kind_check;
ALTER TABLE conversation_activity ADD CONSTRAINT conversation_activity_kind_check CHECK (kind IN (
    'handed_to_ai', 'handed_to_human', 'ai_mode_changed', 'assignee_changed', 'closed', 'reopened',
    'note_added', 'ai_action', 'ai_reply_sent', 'ai_draft_created', 'ai_draft_decided', 'ai_error',
    'escalation', 'handoff_accepted', 'automation_started', 'automation_completed', 'automation_failed',
    'message_sent', 'message_failed', 'contact_ai_disabled', 'contact_ai_enabled', 'profile_completed',
    'transferred', 'ai_profile_changed')) NOT VALID;

-- The old department's read-only access ends when the conversation closes,
-- whichever path closes it (a person, an automation, the API).
-- +goose StatementBegin
CREATE FUNCTION conversation_grants_close() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE conversation_access_grants SET revoked_at = now()
    WHERE tenant_id = NEW.tenant_id AND conversation_id = NEW.id AND department_id IS NOT NULL AND revoked_at IS NULL;
    RETURN NEW;
END;
$$;
-- +goose StatementEnd
CREATE TRIGGER conversations_grants_close AFTER UPDATE OF status ON conversations
    FOR EACH ROW WHEN (NEW.status = 'closed' AND OLD.status IS DISTINCT FROM 'closed')
    EXECUTE FUNCTION conversation_grants_close();

-- +goose Down
DROP TRIGGER IF EXISTS conversations_grants_close ON conversations;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS conversation_grants_close();
-- squawk-ignore ban-drop-constraint
ALTER TABLE conversation_activity DROP CONSTRAINT conversation_activity_kind_check;
ALTER TABLE conversation_activity ADD CONSTRAINT conversation_activity_kind_check CHECK (kind IN (
    'handed_to_ai', 'handed_to_human', 'ai_mode_changed', 'assignee_changed', 'closed', 'reopened',
    'note_added', 'ai_action', 'ai_reply_sent', 'ai_draft_created', 'ai_draft_decided', 'ai_error',
    'escalation', 'handoff_accepted', 'automation_started', 'automation_completed', 'automation_failed',
    'message_sent', 'message_failed', 'contact_ai_disabled', 'contact_ai_enabled', 'profile_completed')) NOT VALID;
