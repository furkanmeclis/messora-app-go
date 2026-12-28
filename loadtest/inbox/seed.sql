-- An inbox like the one of a workspace in the middle of a campaign, with
-- invented data: 600 conversations of 20 messages, 40 approved templates and
-- 30 quick replies, in the first workspace of a throw-away stack
-- (measure.mjs runs it; running it again starts the data over).
BEGIN;
DELETE FROM contacts WHERE phone_e164 LIKE '+90500100%';
DELETE FROM quick_replies WHERE shortcut LIKE 'load%';
INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
SELECT 'Load test', '990000000001', '\x00', 'disabled'
WHERE NOT EXISTS (SELECT 1 FROM whatsapp_accounts WHERE waba_id = '990000000001');
INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
SELECT id, '990000000002', '+1 555 0199', 'Load Shop' FROM whatsapp_accounts
WHERE waba_id = '990000000001' AND NOT EXISTS (SELECT 1 FROM phone_numbers WHERE phone_number_id = '990000000002');
DELETE FROM message_templates WHERE name LIKE 'load_%';
INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components)
SELECT a.id, 'load-' || i, 'load_offer_' || i, 'en', 'MARKETING', 'APPROVED',
       jsonb_build_array(jsonb_build_object('type', 'BODY', 'text', repeat('An invented offer with some text. ', 12)))
FROM whatsapp_accounts a, generate_series(1, 40) i WHERE a.waba_id = '990000000001';
INSERT INTO quick_replies (shortcut, title, body)
SELECT 'load' || i, 'Quick reply ' || i, repeat('An answer the team often gives. ', 8) FROM generate_series(1, 30) i;
INSERT INTO contacts (phone_e164, profile_name)
SELECT '+90500100' || lpad(i::text, 4, '0'), 'Customer ' || lpad(i::text, 4, '0') FROM generate_series(1, 600) i;
INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source, occurred_at, created_at)
SELECT n.id, c.id, CASE WHEN g % 2 = 0 THEN 'inbound' ELSE 'outbound' END, 'wamid.load-' || c.phone_e164 || '-' || g, 'text',
       CASE WHEN g % 2 = 0 THEN 'Question ' ELSE 'Answer ' END || g || ': ' || repeat('some words of a chat ', 1 + g % 6),
       CASE WHEN g % 2 = 0 THEN 'received' ELSE 'delivered' END, CASE WHEN g % 2 = 0 THEN 'webhook' ELSE 'phone' END,
       now() - interval '2 hours' + g * interval '1 minute', now() - interval '2 hours' + g * interval '1 minute'
FROM contacts c, phone_numbers n, generate_series(1, 20) g
WHERE c.phone_e164 LIKE '+90500100%' AND n.phone_number_id = '990000000002' ORDER BY g;
INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, last_inbound_at, waiting_since, unread_count)
SELECT DISTINCT ON (m.contact_id) m.contact_id, m.phone_number_id, m.id, m.occurred_at - right(c.phone_e164, 4)::int * interval '1 second',
       m.occurred_at, m.occurred_at, 1
FROM messages m JOIN contacts c ON c.id = m.contact_id WHERE c.phone_e164 LIKE '+90500100%' ORDER BY m.contact_id, m.occurred_at DESC;
COMMIT;
ANALYZE messages, conversations, contacts;
