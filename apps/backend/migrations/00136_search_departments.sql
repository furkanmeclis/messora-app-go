-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Search follows the inbox's department rule (departments spec D26): a
-- conversation's department, its routing state and its read-only grants
-- decide who finds it and its messages, so a change of any of them
-- re-queues the conversation (and, as conversation_acl, its messages). A
-- revoked grant is matched by conversation (several grants of one
-- conversation at most queue it once more than needed).
DROP TRIGGER IF EXISTS search_upd ON conversations;
CREATE TRIGGER search_upd AFTER UPDATE ON conversations REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation', 'id', 'status', 'assignee_id', 'last_message_id', 'contact_id', 'department_id', 'routing_state');
DROP TRIGGER IF EXISTS search_acl ON conversations;
CREATE TRIGGER search_acl AFTER UPDATE ON conversations REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation_acl', 'id', 'assignee_id', 'department_id', 'routing_state');

CREATE TRIGGER search_ins AFTER INSERT ON conversation_access_grants REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation', 'conversation_id');
CREATE TRIGGER search_acl_ins AFTER INSERT ON conversation_access_grants REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation_acl', 'conversation_id');
CREATE TRIGGER search_upd AFTER UPDATE ON conversation_access_grants REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation', 'conversation_id', 'revoked_at');
CREATE TRIGGER search_acl_upd AFTER UPDATE ON conversation_access_grants REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation_acl', 'conversation_id', 'revoked_at');

-- +goose Down
DROP TRIGGER IF EXISTS search_acl_upd ON conversation_access_grants;
DROP TRIGGER IF EXISTS search_upd ON conversation_access_grants;
DROP TRIGGER IF EXISTS search_acl_ins ON conversation_access_grants;
DROP TRIGGER IF EXISTS search_ins ON conversation_access_grants;
DROP TRIGGER IF EXISTS search_acl ON conversations;
CREATE TRIGGER search_acl AFTER UPDATE ON conversations REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation_acl', 'id', 'assignee_id');
DROP TRIGGER IF EXISTS search_upd ON conversations;
CREATE TRIGGER search_upd AFTER UPDATE ON conversations REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('conversation', 'id', 'status', 'assignee_id', 'last_message_id', 'contact_id');
