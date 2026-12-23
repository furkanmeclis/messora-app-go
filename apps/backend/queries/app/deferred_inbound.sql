-- Customer messages waiting for routing (migration 00185).

-- name: DeferInboundMessage :exec
INSERT INTO deferred_inbound_messages (message_id, conversation_id, new_contact)
VALUES (@message_id, @conversation_id, @new_contact)
ON CONFLICT DO NOTHING;

-- name: TakeDeferredInbound :many
-- The conversation's waiting messages, oldest first, removed as they are
-- taken (a second call in another transaction waits and finds none).
DELETE FROM deferred_inbound_messages
WHERE conversation_id = @conversation_id
RETURNING message_id, new_contact;
