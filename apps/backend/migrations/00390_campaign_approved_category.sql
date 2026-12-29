-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The template category (and cost) a campaign is sent for
-- (docs/CAMPAIGN_ANALYTICS.md "The template's category"). Meta may move a
-- template to a dearer category at any time; a campaign then stops until
-- somebody approves the new one. Columns without a default: no row is
-- rewritten. NULL on campaigns from before: they take the template's
-- category when they start or send next.
--   approved_category     MARKETING, UTILITY … as the person saw it; for a
--                         draft the category it was made for
--   approved_cost_micros  the estimate (millionths) in approved_currency
--                         approved with it
--   category_approved_at  when it was started, scheduled or resumed for it
--   billed_category       a dearer category Meta charged messages of this
--                         campaign for, while the template still said another
--   category_checked_at   when Meta was last asked for the category
--   category_unread_since since when Meta could not be asked
--   category_change       why it is paused: both categories and what is left
ALTER TABLE campaigns ADD COLUMN approved_category text;
ALTER TABLE campaigns ADD COLUMN approved_cost_micros bigint;
ALTER TABLE campaigns ADD COLUMN approved_currency text;
ALTER TABLE campaigns ADD COLUMN category_approved_at timestamptz;
ALTER TABLE campaigns ADD COLUMN billed_category text;
ALTER TABLE campaigns ADD COLUMN category_checked_at timestamptz;
ALTER TABLE campaigns ADD COLUMN category_unread_since timestamptz;
ALTER TABLE campaigns ADD COLUMN category_change jsonb;

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS category_change;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS category_unread_since;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS category_checked_at;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS billed_category;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS category_approved_at;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS approved_currency;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS approved_cost_micros;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS approved_category;
