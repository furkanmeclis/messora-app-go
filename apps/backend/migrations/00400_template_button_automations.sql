-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Which automation a template's quick reply button starts when a campaign
-- with that template is answered (docs/AUTOMATIONS.md "Template buttons").
-- An assignment alone starts nothing: a campaign keeps a copy when somebody
-- starts it and says yes. A button is known by its text: that is what Meta
-- reports for a tap, and an edited button is another one.
CREATE TABLE template_button_automations (
    tenant_id         uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    account_id        uuid NOT NULL,
    template_name     text NOT NULL CHECK (length(template_name) BETWEEN 1 AND 512),
    template_language text NOT NULL CHECK (length(template_language) BETWEEN 1 AND 20),
    button_text       text NOT NULL CHECK (length(button_text) BETWEEN 1 AND 200),
    -- NULL: the automation was deleted; its name stays to say which.
    automation_id     uuid,
    automation_name   text NOT NULL,
    updated_at        timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, account_id, template_name, template_language, button_text),
    CONSTRAINT template_button_automations_account_id_fkey FOREIGN KEY (tenant_id, account_id)
        REFERENCES whatsapp_accounts (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT template_button_automations_automation_id_fkey FOREIGN KEY (tenant_id, automation_id)
        REFERENCES automations (tenant_id, id) ON DELETE SET NULL (automation_id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX template_button_automations_automation_idx ON template_button_automations (tenant_id, automation_id);
ALTER TABLE template_button_automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE template_button_automations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON template_button_automations USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Columns without a default: no row is rewritten.
--   button_automations      the quick reply buttons and their automations as
--                           they were when the campaign was started or
--                           scheduled: [{"text", "automation_id", "automation_name"}]
--   run_button_automations  the answer to "run them for this campaign?"
--                           (NULL: not asked, which counts as no)
ALTER TABLE campaigns ADD COLUMN button_automations jsonb;
ALTER TABLE campaigns ADD COLUMN run_button_automations boolean;

-- The first tap of each person on each button of a campaign message: it
-- counts once and starts its automation once.
CREATE TABLE campaign_button_presses (
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    campaign_id   uuid NOT NULL REFERENCES campaigns (id) ON DELETE CASCADE,
    recipient_id  uuid NOT NULL REFERENCES campaign_recipients (id) ON DELETE CASCADE,
    button_text   text NOT NULL,
    -- The customer's message; no reference: messages are erased apart.
    message_id    uuid NOT NULL,
    -- The automation run it started (no reference: runs are deleted with
    -- their automation, the count stays).
    run_id        uuid,
    pressed_at    timestamptz NOT NULL,
    PRIMARY KEY (recipient_id, button_text)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX campaign_button_presses_campaign_idx ON campaign_button_presses (campaign_id, button_text);
ALTER TABLE campaign_button_presses ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_button_presses FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON campaign_button_presses USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS campaign_button_presses;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS run_button_automations;
-- squawk-ignore ban-drop-column
ALTER TABLE campaigns DROP COLUMN IF EXISTS button_automations;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS template_button_automations;
