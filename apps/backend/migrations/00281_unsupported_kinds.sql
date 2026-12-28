-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';
-- What WhatsApp says about a message it does not pass on (docs/WHATSAPP.md
-- "Messages WhatsApp does not pass on"): its kind, in Meta's words, and
-- whether it is only an event (a message was deleted, edited or pinned)
-- that nobody has to answer. The same rules as in Go (whatsapp.Unsupported).
-- +goose StatementBegin
CREATE FUNCTION message_unsupported_kind(type text, payload jsonb) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT CASE WHEN type = 'unsupported' THEN left(coalesce(
        nullif(nullif(payload #>> '{unsupported,type}', ''), 'unknown'),
        nullif(payload #>> '{unsupported,raw_type}', ''),
        nullif(payload #>> '{unsupported,type}', '')), 64) END
$$;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE FUNCTION message_is_notice(type text, payload jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT type = 'unsupported'
        AND coalesce(message_unsupported_kind(type, payload) IN ('revoke', 'edit', 'pin', 'keep_in_chat', 'poll_update'), false)
$$;
-- +goose StatementEnd

-- The owner role may not be a superuser: the tables are opened for the
-- backfill and closed again in the same transaction.
ALTER TABLE messages NO FORCE ROW LEVEL SECURITY;
ALTER TABLE webhook_events NO FORCE ROW LEVEL SECURITY;
ALTER TABLE conversations NO FORCE ROW LEVEL SECURITY;

-- Messages stored without their kind, as far as the raw event is kept.
UPDATE messages m SET payload = m.payload || jsonb_build_object('unsupported', e.kind)
FROM (SELECT DISTINCT ON (w.tenant_id, x ->> 'id') w.tenant_id, x ->> 'id' AS wamid, x -> 'unsupported' AS kind
    FROM webhook_events w
    CROSS JOIN LATERAL jsonb_path_query(w.body, '$.entry[*].changes[*].value.messages[*] ? (@.type == "unsupported")') x
    WHERE jsonb_typeof(x -> 'unsupported') = 'object') e
WHERE m.tenant_id = e.tenant_id AND m.wamid = e.wamid AND m.type = 'unsupported' AND m.payload -> 'unsupported' IS NULL;

-- A thread whose newest entry is only an event goes back to the message
-- before it, and what came since is not unread.
UPDATE conversations c SET last_message_id = p.id, last_message_at = p.at, unread_count = greatest(0, c.unread_count - p.notices)
FROM (SELECT v.id AS conversation_id, b.id, CASE WHEN b.direction = 'inbound' THEN b.occurred_at ELSE b.created_at END AS at,
        (SELECT count(*) FROM messages n WHERE n.tenant_id = v.tenant_id AND n.contact_id = v.contact_id
            AND n.phone_number_id = v.phone_number_id AND n.direction = 'inbound' AND n.id > b.id)::int AS notices
    FROM conversations v
    JOIN messages l ON l.tenant_id = v.tenant_id AND l.id = v.last_message_id AND message_is_notice(l.type, l.payload)
    CROSS JOIN LATERAL (SELECT m.id, m.direction, m.occurred_at, m.created_at FROM messages m
        WHERE m.tenant_id = v.tenant_id AND m.contact_id = v.contact_id AND m.phone_number_id = v.phone_number_id
          AND m.campaign_id IS NULL AND NOT message_is_notice(m.type, m.payload)
        ORDER BY m.id DESC LIMIT 1) b) p
WHERE c.id = p.conversation_id;

ALTER TABLE conversations FORCE ROW LEVEL SECURITY;
ALTER TABLE webhook_events FORCE ROW LEVEL SECURITY;
ALTER TABLE messages FORCE ROW LEVEL SECURITY;

-- +goose Down
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS message_is_notice(text, jsonb);
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS message_unsupported_kind(text, jsonb);
