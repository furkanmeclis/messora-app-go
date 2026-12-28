-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- When a campaign writes again to the people Meta put off (131049)
-- (docs/CAMPAIGN_ANALYTICS.md "Planning the later tries"). The defaults are
-- what every campaign did before: automatic, two more tries, no last date.
-- Constant defaults: no row is rewritten.
--   resend_mode      auto: a day after Meta put the person off
--                    at:   not before resend_at (and never within a day)
--                    off:  not at all, the campaign ends
--   resend_at        the chosen moment; only with "at"
--   resend_attempts  how many more messages a person may get
--   resend_until     the last date: nobody gets a message of the campaign
--                    from then on
ALTER TABLE campaigns ADD COLUMN resend_mode text NOT NULL DEFAULT 'auto';
ALTER TABLE campaigns ADD COLUMN resend_at timestamptz;
-- squawk-ignore prefer-bigint-over-int
ALTER TABLE campaigns ADD COLUMN resend_attempts integer NOT NULL DEFAULT 2;
ALTER TABLE campaigns ADD COLUMN resend_until timestamptz;
-- Every row has the defaults, and new ones are checked from now on.
ALTER TABLE campaigns ADD CONSTRAINT campaigns_resend_plan_check CHECK (
    resend_mode IN ('auto', 'at', 'off') AND resend_attempts IN (1, 2)
    AND (resend_mode = 'at') = (resend_at IS NOT NULL)
    AND (resend_mode <> 'off' OR resend_until IS NULL)) NOT VALID;

-- +goose Down
-- squawk-ignore ban-drop-constraint
ALTER TABLE campaigns DROP CONSTRAINT IF EXISTS campaigns_resend_plan_check;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS resend_until;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS resend_attempts;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS resend_at;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS resend_mode;
