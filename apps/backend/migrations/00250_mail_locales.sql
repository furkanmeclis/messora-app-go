-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Customer e-mails exist in the panel's six languages (docs/EMAIL.md): the
-- language stored for the mail about a data request, an account deletion
-- and a provider application. The new lists only add values, so the stored
-- rows need no check.
-- squawk-ignore ban-drop-constraint
ALTER TABLE data_requests DROP CONSTRAINT data_requests_requester_locale_check;
ALTER TABLE data_requests ADD CONSTRAINT data_requests_requester_locale_check
    CHECK (requester_locale IN ('tr', 'en', 'de', 'fr', 'it', 'es')) NOT VALID;
-- squawk-ignore ban-drop-constraint
ALTER TABLE account_deletions DROP CONSTRAINT account_deletions_locale_check;
ALTER TABLE account_deletions ADD CONSTRAINT account_deletions_locale_check
    CHECK (locale IN ('tr', 'en', 'de', 'fr', 'it', 'es')) NOT VALID;
-- squawk-ignore ban-drop-constraint
ALTER TABLE partner_applications DROP CONSTRAINT partner_applications_locale_check;
ALTER TABLE partner_applications ADD CONSTRAINT partner_applications_locale_check
    CHECK (locale IN ('tr', 'en', 'de', 'fr', 'it', 'es')) NOT VALID;

-- +goose Down
UPDATE data_requests SET requester_locale = 'en' WHERE requester_locale IN ('de', 'fr', 'it', 'es');
UPDATE account_deletions SET locale = 'en' WHERE locale IN ('de', 'fr', 'it', 'es');
UPDATE partner_applications SET locale = 'en' WHERE locale IN ('de', 'fr', 'it', 'es');
-- squawk-ignore ban-drop-constraint
ALTER TABLE data_requests DROP CONSTRAINT data_requests_requester_locale_check;
ALTER TABLE data_requests ADD CONSTRAINT data_requests_requester_locale_check
    CHECK (requester_locale IN ('tr', 'en')) NOT VALID;
-- squawk-ignore ban-drop-constraint
ALTER TABLE account_deletions DROP CONSTRAINT account_deletions_locale_check;
ALTER TABLE account_deletions ADD CONSTRAINT account_deletions_locale_check
    CHECK (locale IN ('tr', 'en')) NOT VALID;
-- squawk-ignore ban-drop-constraint
ALTER TABLE partner_applications DROP CONSTRAINT partner_applications_locale_check;
ALTER TABLE partner_applications ADD CONSTRAINT partner_applications_locale_check
    CHECK (locale IN ('tr', 'en')) NOT VALID;
