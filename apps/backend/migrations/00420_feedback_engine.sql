-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- The feedback engine (docs/SUPPORT.md "Feedback engine"): short forms per
-- module, in between and about Messora as a whole, how often a person is
-- asked, the permission to publish a text on the website, and how often a
-- member used which module. Quick feedback (feedback_items) stays as it is;
-- its 1–5 faces and the 1–10 scores here are never counted together.
--
-- What a member answered is for Messora only: the application role may write
-- answers but not read them back, so no query of the workspace's panel can
-- show them to the member's company.

-- Edited question texts in the panel's languages. Version 1 of each set is
-- built in (internal/modules/feedback/texts.go); an edit adds a version.
CREATE TABLE feedback_question_sets (
    key        text NOT NULL CHECK (key IN ('module', 'periodic', 'general', 'opt_out', 'publish', 'listing')),
    version    bigint NOT NULL CHECK (version >= 2),
    -- {"tr": {"liked": "…"}, …}
    texts      jsonb NOT NULL CHECK (jsonb_typeof(texts) = 'object'),
    created_by uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (key, version)
);

-- How often a person is asked, everywhere they work: the account's own
-- setting, like its language. No row: monthly, never asked yet.
CREATE TABLE feedback_preferences (
    user_id          uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    frequency        text NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('daily', 'weekly', 'monthly', 'never')),
    last_invited_at  timestamptz,
    last_answered_at timestamptz,
    -- "Later": not before this time.
    snoozed_until    timestamptz,
    -- Whether the company may be named as a customer is asked once.
    listing_asked_at timestamptz,
    -- The form asked for last, so that the next one is another.
    last_form        text CHECK (last_form IN ('module', 'periodic', 'general', 'listing')),
    updated_at       timestamptz NOT NULL DEFAULT now()
);

-- One row per part of a sent form: a module, or Messora as a whole.
CREATE TABLE feedback_responses (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    -- The parts of one form share it.
    submission_id uuid NOT NULL,
    -- The answers are the person's: they go with the account.
    created_by    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind          text NOT NULL CHECK (kind IN ('module', 'periodic', 'general', 'opt_out')),
    module        text CHECK (module ~ '^[a-z][a-z0-9-]{0,59}$'),
    -- The person had not used the module ("Why not?").
    unused        boolean NOT NULL DEFAULT false,
    -- squawk-ignore prefer-bigint-over-smallint
    score         smallint CHECK (score BETWEEN 1 AND 10),
    -- [{"key", "question", "answer"}]: the question as it was asked.
    answers       jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(answers) = 'array'),
    set_version   bigint NOT NULL CHECK (set_version >= 1),
    locale        text NOT NULL CHECK (length(locale) BETWEEN 2 AND 10),
    source        text NOT NULL CHECK (source IN ('web', 'mobile')),
    -- Answered an invitation (false: opened by the person).
    invited       boolean NOT NULL DEFAULT false,
    status        text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed')),
    tags          text[] NOT NULL DEFAULT '{}' CHECK (cardinality(tags) <= 20),
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT feedback_responses_tenant_id_key UNIQUE (tenant_id, id),
    CONSTRAINT feedback_responses_about_check CHECK ((module IS NULL) = (kind IN ('general', 'opt_out')))
);
CREATE INDEX feedback_responses_created_idx ON feedback_responses (created_at DESC);
CREATE INDEX feedback_responses_person_idx ON feedback_responses (created_by, created_at DESC);

-- The permission to publish one text on the website (quote), or to name the
-- company among the customers (listing), exactly as the person saw it.
CREATE TABLE feedback_publications (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    kind            text NOT NULL CHECK (kind IN ('quote', 'listing')),
    response_id     uuid,
    user_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    module          text CHECK (module ~ '^[a-z][a-z0-9-]{0,59}$'),
    text            text NOT NULL CHECK (length(text) <= 5000),
    display         text NOT NULL CHECK (display IN ('name_company', 'company', 'anonymous')),
    -- The names shown with it, as they were when the person agreed.
    shown_name      text NOT NULL DEFAULT '' CHECK (length(shown_name) <= 200),
    shown_company   text NOT NULL DEFAULT '' CHECK (length(shown_company) <= 200),
    show_logo       boolean NOT NULL DEFAULT false,
    -- What the person agreed to: the text's version, wording and language.
    consent_version bigint NOT NULL CHECK (consent_version >= 1),
    consent_text    text NOT NULL CHECK (length(consent_text) BETWEEN 1 AND 1000),
    locale          text NOT NULL CHECK (length(locale) BETWEEN 2 AND 10),
    consented_at    timestamptz NOT NULL DEFAULT now(),
    withdrawn_at    timestamptz,
    published_at    timestamptz,
    removed_at      timestamptz,
    CONSTRAINT feedback_publications_response_fkey FOREIGN KEY (tenant_id, response_id) REFERENCES feedback_responses (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT feedback_publications_about_check CHECK ((kind = 'quote') = (response_id IS NOT NULL)),
    CONSTRAINT feedback_publications_wording_check CHECK (kind = 'listing' OR length(text) > 0),
    CONSTRAINT feedback_publications_off_check CHECK (removed_at IS NULL OR published_at IS NOT NULL)
);
CREATE INDEX feedback_publications_person_idx ON feedback_publications (user_id);
CREATE INDEX feedback_publications_response_idx ON feedback_publications (tenant_id, response_id);
-- A company is on the list once.
CREATE UNIQUE INDEX feedback_publications_listing_key ON feedback_publications (tenant_id) WHERE kind = 'listing' AND withdrawn_at IS NULL;

-- Published texts whose person or company was deleted: they still have to
-- come off the website, and nothing else is left that says so. A row is
-- deleted once an admin took the text down.
CREATE TABLE feedback_takedowns (
    id           uuid PRIMARY KEY,
    kind         text NOT NULL CHECK (kind IN ('quote', 'listing')),
    module       text,
    text         text NOT NULL,
    shown_as     text NOT NULL,
    published_at timestamptz NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now()
);

-- +goose StatementBegin
CREATE FUNCTION feedback_publication_deleted() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
    INSERT INTO public.feedback_takedowns (id, kind, module, text, shown_as, published_at)
    VALUES (OLD.id, OLD.kind, OLD.module, OLD.text, concat_ws(' · ', nullif(OLD.shown_name, ''), nullif(OLD.shown_company, '')), OLD.published_at)
    ON CONFLICT (id) DO NOTHING;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd
CREATE TRIGGER feedback_publication_deleted AFTER DELETE ON feedback_publications
    FOR EACH ROW WHEN (OLD.published_at IS NOT NULL AND OLD.removed_at IS NULL)
    EXECUTE FUNCTION feedback_publication_deleted();

-- How often a member opened a module on a day: a number, nothing about what
-- was seen, searched or written. Kept 90 days (the hourly support:tick).
CREATE TABLE member_module_usage (
    tenant_id uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id   uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    module    text NOT NULL CHECK (module ~ '^[a-z][a-z0-9-]{0,59}$'),
    day       date NOT NULL,
    uses      bigint NOT NULL CHECK (uses > 0),
    PRIMARY KEY (tenant_id, user_id, module, day),
    CONSTRAINT member_module_usage_member_fkey FOREIGN KEY (tenant_id, user_id) REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);

ALTER TABLE feedback_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback_responses FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON feedback_responses USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
CREATE POLICY platform_access ON feedback_responses TO messora_platform USING (true) WITH CHECK (true);
ALTER TABLE feedback_publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback_publications FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON feedback_publications USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
CREATE POLICY platform_access ON feedback_publications TO messora_platform USING (true) WITH CHECK (true);
ALTER TABLE member_module_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_module_usage FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON member_module_usage USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The application role writes answers and sees only that a form was sent
-- (which module was asked about, for the next one); never score or text.
REVOKE ALL ON feedback_responses FROM messora_app;
GRANT INSERT ON feedback_responses TO messora_app;
GRANT SELECT (id, tenant_id, created_by, kind, module, created_at) ON feedback_responses TO messora_app;
REVOKE UPDATE, DELETE ON feedback_publications FROM messora_app;
GRANT UPDATE (withdrawn_at) ON feedback_publications TO messora_app;
REVOKE INSERT, UPDATE, DELETE ON feedback_question_sets FROM messora_app;
REVOKE ALL ON feedback_takedowns FROM messora_app;
GRANT SELECT, UPDATE ON feedback_responses, feedback_publications TO messora_platform;
GRANT SELECT, INSERT ON feedback_question_sets TO messora_platform;
GRANT SELECT, DELETE ON feedback_takedowns TO messora_platform;

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS member_module_usage;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS feedback_publications;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS feedback_publication_deleted();
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS feedback_takedowns;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS feedback_responses;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS feedback_preferences;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS feedback_question_sets;
