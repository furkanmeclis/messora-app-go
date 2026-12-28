-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- What Meta reports about a template, and who submitted it.
ALTER TABLE message_templates ADD COLUMN submitted_by uuid;
ALTER TABLE message_templates ADD COLUMN submitted_at timestamptz;
-- When the status last changed, by Meta's clock where Meta says so; an
-- older webhook that arrives late never undoes a newer one.
ALTER TABLE message_templates ADD COLUMN status_at timestamptz;
-- When Messora last wrote what a webhook or a member changed: a sync that
-- asked Meta before that leaves the row alone.
ALTER TABLE message_templates ADD COLUMN change_seen_at timestamptz;
-- Meta's title and words for a pause, a disable or a limit.
ALTER TABLE message_templates ADD COLUMN status_title text NOT NULL DEFAULT '';
ALTER TABLE message_templates ADD COLUMN status_detail text NOT NULL DEFAULT '';
ALTER TABLE message_templates ADD COLUMN disable_at timestamptz;
-- Meta's explanation of a rejection and what it recommends.
ALTER TABLE message_templates ADD COLUMN rejection_detail text NOT NULL DEFAULT '';
ALTER TABLE message_templates ADD COLUMN rejection_recommendation text NOT NULL DEFAULT '';
ALTER TABLE message_templates ADD COLUMN sub_category text NOT NULL DEFAULT '';
ALTER TABLE message_templates ADD COLUMN previous_category text NOT NULL DEFAULT '';
-- A category change Meta announced: the category it becomes, and when
-- (NULL: Meta did not say).
ALTER TABLE message_templates ADD COLUMN announced_category text NOT NULL DEFAULT '';
ALTER TABLE message_templates ADD COLUMN announced_category_at timestamptz;
ALTER TABLE message_templates ADD COLUMN quality_reasons text[] NOT NULL DEFAULT '{}';
ALTER TABLE message_templates ADD COLUMN quality_at timestamptz;
ALTER TABLE message_templates ADD COLUMN meta_updated_at timestamptz;
ALTER TABLE message_templates ADD CONSTRAINT message_templates_submitted_by_fkey
    FOREIGN KEY (submitted_by) REFERENCES users (id) ON DELETE SET NULL NOT VALID;

-- The workspace's own tags on templates. They never go to Meta. A tag
-- belongs to a template's name on an account, so every language version has
-- it, and a version Meta deletes and gets again finds it.
CREATE TABLE template_tags (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
    color      text NOT NULL DEFAULT 'gray' CHECK (color ~ '^[a-z]{3,12}$'),
    created_by uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT template_tags_tenant_id_id_key UNIQUE (tenant_id, id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX template_tags_name_key ON template_tags (tenant_id, lower(name));
ALTER TABLE template_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE template_tags FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON template_tags USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

CREATE TABLE template_tag_links (
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    account_id    uuid NOT NULL,
    template_name text NOT NULL CHECK (length(template_name) BETWEEN 1 AND 512),
    tag_id        uuid NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, account_id, template_name, tag_id),
    CONSTRAINT template_tag_links_account_id_fkey FOREIGN KEY (tenant_id, account_id)
        REFERENCES whatsapp_accounts (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT template_tag_links_tag_id_fkey FOREIGN KEY (tenant_id, tag_id)
        REFERENCES template_tags (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX template_tag_links_tag_idx ON template_tag_links (tenant_id, tag_id);
ALTER TABLE template_tag_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE template_tag_links FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON template_tag_links USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Edits of submitted templates: the timeline, and Meta's limits on editing
-- an approved one are counted here. A row is written before Meta is asked
-- ('submitting') and removed again when Meta refuses. Kept when the
-- template goes, so no foreign key to it.
CREATE TABLE template_edits (
    id                  uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id           uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    account_id          uuid NOT NULL,
    template_id         uuid NOT NULL,
    meta_template_id    text NOT NULL,
    template_name       text NOT NULL,
    language            text NOT NULL,
    state               text NOT NULL DEFAULT 'submitting' CHECK (state IN ('submitting', 'submitted')),
    status_before       text NOT NULL,
    category_from       text NOT NULL DEFAULT '',
    category_to         text NOT NULL DEFAULT '',
    changed             text[] NOT NULL DEFAULT '{}',
    previous_components jsonb NOT NULL,
    submitted_by        uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at          timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT template_edits_account_id_fkey FOREIGN KEY (tenant_id, account_id)
        REFERENCES whatsapp_accounts (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX template_edits_template_idx ON template_edits (tenant_id, account_id, template_name, language, created_at DESC);
ALTER TABLE template_edits ENABLE ROW LEVEL SECURITY;
ALTER TABLE template_edits FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON template_edits USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Editing a submitted template waits for approval like creating one.
-- squawk-ignore ban-drop-constraint
ALTER TABLE approval_requests DROP CONSTRAINT approval_requests_action_type_check;
ALTER TABLE approval_requests ADD CONSTRAINT approval_requests_action_type_check
    CHECK (action_type IN ('template.create', 'template.update')) NOT VALID;

-- The timeline also has why the status changed.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION message_template_change_event() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO whatsapp_account_events (tenant_id, account_id, kind, payload, occurred_at)
    VALUES (NEW.tenant_id, NEW.account_id, 'template_change', jsonb_build_object('template', NEW.name, 'language', NEW.language,
            'status_from', OLD.status, 'status_to', NEW.status, 'quality_from', OLD.quality_score, 'quality_to', NEW.quality_score,
            'reason', CASE WHEN NEW.status = 'REJECTED' THEN NEW.rejected_reason ELSE NEW.status_title END), now())
    ON CONFLICT DO NOTHING;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd

-- Category changes, done or announced, are events of their own.
-- +goose StatementBegin
CREATE FUNCTION message_template_category_event() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.category IS DISTINCT FROM NEW.category THEN
        INSERT INTO whatsapp_account_events (tenant_id, account_id, kind, payload, occurred_at)
        VALUES (NEW.tenant_id, NEW.account_id, 'template_category', jsonb_build_object('template', NEW.name, 'language', NEW.language,
                'category_from', OLD.category, 'category_to', NEW.category, 'announced', false), now())
        ON CONFLICT DO NOTHING;
    ELSIF NEW.announced_category <> '' THEN
        INSERT INTO whatsapp_account_events (tenant_id, account_id, kind, payload, occurred_at)
        VALUES (NEW.tenant_id, NEW.account_id, 'template_category', jsonb_build_object('template', NEW.name, 'language', NEW.language,
                'category_from', NEW.category, 'category_to', NEW.announced_category, 'announced', true,
                'effective_at', NEW.announced_category_at), now())
        ON CONFLICT DO NOTHING;
    END IF;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd
CREATE TRIGGER message_templates_category_event AFTER UPDATE OF category, announced_category ON message_templates
    FOR EACH ROW WHEN (OLD.category IS DISTINCT FROM NEW.category OR OLD.announced_category IS DISTINCT FROM NEW.announced_category)
    EXECUTE FUNCTION message_template_category_event();

-- +goose Down
DROP TRIGGER IF EXISTS message_templates_category_event ON message_templates;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS message_template_category_event();
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION message_template_change_event() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO whatsapp_account_events (tenant_id, account_id, kind, payload, occurred_at)
    VALUES (NEW.tenant_id, NEW.account_id, 'template_change', jsonb_build_object('template', NEW.name, 'language', NEW.language,
            'status_from', OLD.status, 'status_to', NEW.status, 'quality_from', OLD.quality_score, 'quality_to', NEW.quality_score), now())
    ON CONFLICT DO NOTHING;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd
DELETE FROM approval_requests WHERE action_type = 'template.update';
-- squawk-ignore ban-drop-constraint
ALTER TABLE approval_requests DROP CONSTRAINT approval_requests_action_type_check;
ALTER TABLE approval_requests ADD CONSTRAINT approval_requests_action_type_check CHECK (action_type IN ('template.create')) NOT VALID;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS template_edits;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS template_tag_links;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS template_tags;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS meta_updated_at;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS quality_at;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS quality_reasons;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS announced_category_at;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS announced_category;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS previous_category;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS sub_category;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS rejection_recommendation;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS rejection_detail;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS disable_at;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS status_detail;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS status_title;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS change_seen_at;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS status_at;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS submitted_at;
-- squawk-ignore ban-drop-column
ALTER TABLE message_templates DROP COLUMN IF EXISTS submitted_by;
