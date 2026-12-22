-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Modules as extensions: while the AI agents extension is not active (not
-- installed, not entitled, paused or a requirement inactive) an
-- AI-owned conversation goes to a person with its own reason.
-- squawk-ignore ban-drop-constraint
ALTER TABLE conversation_handoffs DROP CONSTRAINT conversation_handoffs_reason_check;
ALTER TABLE conversation_handoffs ADD CONSTRAINT conversation_handoffs_reason_check CHECK (reason IN (
    'customer_request', 'no_answer', 'low_confidence', 'critical_intent', 'unauthorized_action', 'window_closed',
    'ai_error', 'manual', 'ai_budget', 'ai_credits', 'profile_complete', 'automation', 'extension_inactive')) NOT VALID;
-- Every row already passes: validated at once. goose runs the file in one
-- transaction, so the scan runs under the ACCESS EXCLUSIVE lock the DROP
-- and ADD above already hold: writes to the table wait for it. That is
-- fine because the table is small (a few handoffs per company), and the
-- statement_timeout above bounds it.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE conversation_handoffs VALIDATE CONSTRAINT conversation_handoffs_reason_check;

-- +goose Down
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

UPDATE conversation_handoffs SET reason = 'ai_error' WHERE reason = 'extension_inactive';
-- squawk-ignore ban-drop-constraint
ALTER TABLE conversation_handoffs DROP CONSTRAINT conversation_handoffs_reason_check;
ALTER TABLE conversation_handoffs ADD CONSTRAINT conversation_handoffs_reason_check CHECK (reason IN (
    'customer_request', 'no_answer', 'low_confidence', 'critical_intent', 'unauthorized_action', 'window_closed',
    'ai_error', 'manual', 'ai_budget', 'ai_credits', 'profile_complete', 'automation')) NOT VALID;
