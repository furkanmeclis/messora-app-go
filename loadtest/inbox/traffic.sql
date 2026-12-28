-- One customer's automatic reply, as the webhook processor stores and
-- announces it: the message, its thread and both events on the thread's
-- three channels. measure.mjs repeats the last statement.
CREATE FUNCTION pg_temp.reply() RETURNS void LANGUAGE sql AS $$
WITH pick AS (
    SELECT v.id, v.contact_id, v.phone_number_id FROM conversations v JOIN contacts c ON c.id = v.contact_id
    WHERE c.phone_e164 = '+90500100' || lpad((1 + floor(random() * 600))::int::text, 4, '0')
), m AS (
    INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source)
    SELECT phone_number_id, contact_id, 'inbound', 'wamid.load-' || gen_random_uuid(), 'text',
           'Thank you for your message. We will get back to you soon.', 'received', 'webhook' FROM pick
    RETURNING *
), v AS (
    UPDATE conversations v SET last_message_id = m.id, last_message_at = m.occurred_at, last_inbound_at = m.occurred_at,
        waiting_since = coalesce(v.waiting_since, m.occurred_at), unread_count = v.unread_count + 1, updated_at = now()
    FROM m WHERE v.contact_id = m.contact_id AND v.phone_number_id = m.phone_number_id
    RETURNING v.*
), e AS (
    SELECT v.id, jsonb_build_object('type', 'message.created', 'v', 1, 'id', gen_random_uuid(), 'ts', now(), 'message_id', m.id,
        'contact_id', m.contact_id, 'phone_number_id', m.phone_number_id, 'direction', 'inbound', 'message_type', 'text',
        'status', 'received', 'at', now(), 'conversation_id', v.id) AS payload FROM m, v
    UNION ALL
    SELECT v.id, jsonb_build_object('type', 'conversation.updated', 'v', 1, 'id', gen_random_uuid(), 'ts', now(),
        'conversation_id', v.id, 'contact_id', v.contact_id, 'phone_number_id', v.phone_number_id, 'status', v.status,
        'assignee_id', v.assignee_id, 'unread_count', v.unread_count, 'last_message_at', v.last_message_at, 'at', now(),
        'owner_type', v.owner_type, 'ai_mode', v.ai_mode, 'ai_status', v.ai_status, 'pending_handoff', false,
        'department_id', NULL, 'routing_state', 'none') FROM v
)
INSERT INTO outbox_events (topic, payload)
SELECT 'rt:' || ch, e.payload FROM e, LATERAL unnest(ARRAY['inbox:all', 'inbox:unassigned', 'conversation:' || e.id]) ch;
$$;
SELECT pg_temp.reply()
