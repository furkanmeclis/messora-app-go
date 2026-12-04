-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Support answers in the panel's six languages (docs/SUPPORT.md): the
-- language of an e-mail ticket's sender and of a canned response. The new
-- lists only add values, so the stored rows need no check.
-- squawk-ignore ban-drop-constraint
ALTER TABLE support_tickets DROP CONSTRAINT support_tickets_requester_locale_check;
ALTER TABLE support_tickets ADD CONSTRAINT support_tickets_requester_locale_check
    CHECK (requester_locale IN ('tr', 'en', 'de', 'fr', 'it', 'es')) NOT VALID;
-- squawk-ignore ban-drop-constraint
ALTER TABLE support_canned_responses DROP CONSTRAINT support_canned_responses_locale_check;
ALTER TABLE support_canned_responses ADD CONSTRAINT support_canned_responses_locale_check
    CHECK (locale IN ('tr', 'en', 'de', 'fr', 'it', 'es', 'any')) NOT VALID;

-- +goose Down
UPDATE support_tickets SET requester_locale = 'en' WHERE requester_locale IN ('de', 'fr', 'it', 'es');
UPDATE support_canned_responses SET locale = 'any' WHERE locale IN ('de', 'fr', 'it', 'es');
-- squawk-ignore ban-drop-constraint
ALTER TABLE support_tickets DROP CONSTRAINT support_tickets_requester_locale_check;
ALTER TABLE support_tickets ADD CONSTRAINT support_tickets_requester_locale_check
    CHECK (requester_locale IN ('tr', 'en')) NOT VALID;
-- squawk-ignore ban-drop-constraint
ALTER TABLE support_canned_responses DROP CONSTRAINT support_canned_responses_locale_check;
ALTER TABLE support_canned_responses ADD CONSTRAINT support_canned_responses_locale_check
    CHECK (locale IN ('tr', 'en', 'any')) NOT VALID;
