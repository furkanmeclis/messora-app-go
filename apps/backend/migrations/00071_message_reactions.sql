-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';

-- Reactions on the message they react to (docs/WHATSAPP.md, "Reactions").
--
-- A reaction is still stored as a message of type reaction, inbound from
-- the webhook and outbound from POST /messages or a conversation reply.
-- Its target is the WhatsApp message id in the stored payload
-- (payload.reaction.message_id, for both directions: Meta's webhook object
-- and the Graph API request share the shape), so every existing reaction
-- already names its target and nothing is backfilled. The inbox reads a
-- page of messages and looks up the reactions to those wamids; this
-- partial expression index serves that lookup and the check that hides
-- reactions whose target is in the thread. It is led by tenant_id, like
-- messages_wamid_key, so the tenant_isolation policy's filter uses it.
-- Building it reads the table once; reaction rows are a small part of it.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX messages_reaction_target_idx ON messages (tenant_id, (payload -> 'reaction' ->> 'message_id'), occurred_at DESC)
    WHERE type = 'reaction';

-- +goose Down
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS messages_reaction_target_idx;
