-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Automations that start only from a template button of a campaign
-- (template_button_automations).
-- squawk-ignore ban-drop-constraint
ALTER TABLE automations DROP CONSTRAINT automations_trigger_type_check;
ALTER TABLE automations ADD CONSTRAINT automations_trigger_type_check CHECK (trigger_type IN (
    'message_received', 'new_contact', 'tag_added', 'message_status', 'conversation_closed', 'subscription_request',
    'window_closing', 'no_reply', 'campaign_reply', 'reaction', 'ai_escalation', 'extension_event', 'template_button')) NOT VALID;

-- +goose Down
-- squawk-ignore ban-drop-constraint
ALTER TABLE automations DROP CONSTRAINT automations_trigger_type_check;
DELETE FROM automations WHERE trigger_type = 'template_button';
ALTER TABLE automations ADD CONSTRAINT automations_trigger_type_check CHECK (trigger_type IN (
    'message_received', 'new_contact', 'tag_added', 'message_status', 'conversation_closed', 'subscription_request',
    'window_closing', 'no_reply', 'campaign_reply', 'reaction', 'ai_escalation', 'extension_event')) NOT VALID;
