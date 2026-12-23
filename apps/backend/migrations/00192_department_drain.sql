-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- A conversation of a department that closes frees its assignee: the
-- department's automatic assignment drains its pool (departments spec
-- D12). The task goes through the outbox like any other.
-- +goose StatementBegin
CREATE FUNCTION conversation_close_drain() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO outbox_events (tenant_id, topic, payload)
    VALUES (NEW.tenant_id, 'task:departments:drain', jsonb_build_object('department_id', NEW.department_id));
    RETURN NULL;
END;
$$;
-- +goose StatementEnd
CREATE TRIGGER conversations_close_drain AFTER UPDATE OF status ON conversations
    FOR EACH ROW WHEN (NEW.status = 'closed' AND OLD.status IS DISTINCT FROM 'closed' AND NEW.department_id IS NOT NULL
        AND NEW.assignee_id IS NOT NULL)
    EXECUTE FUNCTION conversation_close_drain();

-- +goose Down
DROP TRIGGER IF EXISTS conversations_close_drain ON conversations;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS conversation_close_drain();
