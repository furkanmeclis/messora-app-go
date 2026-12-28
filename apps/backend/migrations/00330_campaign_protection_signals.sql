-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Campaign protection tells Meta's signals apart (docs/CAMPAIGN_ANALYTICS.md
-- "Spam protection"). The recipient row mirrors its current message only, so
-- a person whose first message was put off (131049) and who got a later one
-- would vanish from the campaign's numbers: when each signal was first seen
-- is kept with the recipient.
--   deferred_at       131049: Meta put the message off
--   marketing_off_at  131050: the person had turned marketing off before
--   spam_limited_at   131048: Meta limited the number's sending
ALTER TABLE campaign_recipients ADD COLUMN deferred_at timestamptz;
ALTER TABLE campaign_recipients ADD COLUMN marketing_off_at timestamptz;
ALTER TABLE campaign_recipients ADD COLUMN spam_limited_at timestamptz;

-- Set on the row that is being written anyway: no further row is locked.
-- +goose StatementBegin
CREATE FUNCTION campaign_recipient_signals() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    CASE NEW.error_code
        WHEN '131049' THEN NEW.deferred_at := coalesce(NEW.deferred_at, NEW.failed_at, now());
        WHEN '131050' THEN NEW.marketing_off_at := coalesce(NEW.marketing_off_at, NEW.failed_at, now());
        WHEN '131048' THEN NEW.spam_limited_at := coalesce(NEW.spam_limited_at, NEW.failed_at, now());
    END CASE;
    RETURN NEW;
END;
$$;
-- +goose StatementEnd
CREATE TRIGGER campaign_recipients_signals BEFORE UPDATE OF error_code ON campaign_recipients
    FOR EACH ROW WHEN (NEW.error_code IN ('131048', '131049', '131050') AND NEW.error_code IS DISTINCT FROM OLD.error_code)
    EXECUTE FUNCTION campaign_recipient_signals();

-- +goose Down
DROP TRIGGER IF EXISTS campaign_recipients_signals ON campaign_recipients;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS campaign_recipient_signals();
-- squawk-ignore ban-drop-column
ALTER TABLE campaign_recipients DROP COLUMN IF EXISTS spam_limited_at;
-- squawk-ignore ban-drop-column
ALTER TABLE campaign_recipients DROP COLUMN IF EXISTS marketing_off_at;
-- squawk-ignore ban-drop-column
ALTER TABLE campaign_recipients DROP COLUMN IF EXISTS deferred_at;
