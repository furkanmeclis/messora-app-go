-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The inbox shows who has waited longest for an answer. waiting_since is
-- when the customer's first unanswered message came in; a further message
-- does not reset it, an answer clears it. Whether a conversation waits stays
-- "the last message is the customer's" (last_inbound_at >= last_message_at):
-- rows without waiting_since fall back to last_inbound_at.
ALTER TABLE conversations ADD COLUMN waiting_since timestamptz;

-- The people who answer customers can also take a conversation, hand it to a
-- colleague and close it. They still see only what is theirs or nobody's
-- (conversations.read_all is not given).
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'conversations.assign' FROM roles r WHERE r.key = 'agent'
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions WHERE permission_key = 'conversations.assign'
    AND role_id IN (SELECT id FROM roles WHERE key = 'agent');
-- squawk-ignore ban-drop-column
ALTER TABLE conversations DROP COLUMN IF EXISTS waiting_since;
