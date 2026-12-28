-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Automatic greeting and away messages of customers (docs/AUTO_REPLIES.md).
-- One row per customer message that was looked at: what was decided, why,
-- and which consequences of a normal message were not carried out.
CREATE TABLE auto_reply_checks (
    message_id           uuid PRIMARY KEY,
    tenant_id            uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    contact_id           uuid NOT NULL,
    phone_number_id      uuid NOT NULL,
    verdict              text NOT NULL CHECK (verdict IN ('automatic', 'real', 'undecided')),
    decided_by           text NOT NULL CHECK (decided_by IN ('signals', 'ai', 'agent', 'same_text')),
    signals              text[] NOT NULL DEFAULT '{}',
    -- The phrase of the company's list that was found, and how long after
    -- the delivery of our message the reply came.
    phrase               text,
    delay_seconds        bigint,
    -- Our message the reply was measured against: a delivery state of it
    -- that comes later looks at the reply again.
    reference_message_id uuid,
    awaiting             boolean NOT NULL DEFAULT false,
    -- held: what is in skipped waits for the decision, at most until due_at.
    held                 boolean NOT NULL DEFAULT false,
    due_at               timestamptz,
    skipped              text[] NOT NULL DEFAULT '{}'
        CHECK (skipped <@ ARRAY['unread', 'notifications', 'campaign', 'automation']::text[]),
    -- The sender's first message: their automations' "new contact".
    new_contact          boolean NOT NULL DEFAULT false,
    -- The campaign the reply would have counted for.
    campaign_id          uuid,
    recipient_id         uuid,
    tag_id               uuid,
    ai_state             text NOT NULL DEFAULT 'none'
        CHECK (ai_state IN ('none', 'queued', 'asked', 'automatic', 'real', 'unsure', 'failed', 'limited')),
    ai_usage_id          uuid,
    text_hash            text NOT NULL,
    corrected_by         uuid,
    corrected_at         timestamptz,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (tenant_id, message_id) REFERENCES messages (tenant_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, contact_id) REFERENCES contacts (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX auto_reply_checks_contact_idx ON auto_reply_checks (tenant_id, contact_id, message_id DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX auto_reply_checks_reference_idx ON auto_reply_checks (tenant_id, reference_message_id) WHERE reference_message_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX auto_reply_checks_held_idx ON auto_reply_checks (tenant_id, due_at) WHERE held;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX auto_reply_checks_campaign_idx ON auto_reply_checks (tenant_id, campaign_id) WHERE campaign_id IS NOT NULL;
ALTER TABLE auto_reply_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE auto_reply_checks FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON auto_reply_checks USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- What a team member said about a text of a contact; it decides for the
-- same text of the same contact from then on.
CREATE TABLE auto_reply_corrections (
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    contact_id uuid NOT NULL,
    text_hash  text NOT NULL,
    automatic  boolean NOT NULL,
    created_by uuid,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, contact_id, text_hash),
    FOREIGN KEY (tenant_id, contact_id) REFERENCES contacts (tenant_id, id) ON DELETE CASCADE
);
ALTER TABLE auto_reply_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE auto_reply_corrections FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON auto_reply_corrections USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Tags a contact has only because of an automatic reply. The row goes with
-- the tag, and when somebody gives the contact the tag themselves.
CREATE TABLE auto_reply_tags (
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    contact_id uuid NOT NULL,
    tag_id     uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (contact_id, tag_id),
    FOREIGN KEY (contact_id, tag_id) REFERENCES contact_tags (contact_id, tag_id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX auto_reply_tags_tenant_idx ON auto_reply_tags (tenant_id);
ALTER TABLE auto_reply_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE auto_reply_tags FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON auto_reply_tags USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- How many messages the AI was asked about in a month (the company's cap).
CREATE TABLE auto_reply_ai_months (
    tenant_id uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    month     date NOT NULL,
    used      bigint NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, month)
);
ALTER TABLE auto_reply_ai_months ENABLE ROW LEVEL SECURITY;
ALTER TABLE auto_reply_ai_months FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON auto_reply_ai_months USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The AI's reading of a message is AI usage of its own purpose.
-- squawk-ignore ban-drop-constraint
ALTER TABLE ai_usage DROP CONSTRAINT IF EXISTS ai_usage_purpose_check;
ALTER TABLE ai_usage ADD CONSTRAINT ai_usage_purpose_check
    CHECK (purpose IN ('reply', 'suggest', 'classify', 'extract', 'summarize', 'automation', 'test', 'assistant', 'route', 'auto_reply')) NOT VALID;
-- Every stored row has one of the old purposes.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE ai_usage VALIDATE CONSTRAINT ai_usage_purpose_check;

-- +goose Down
SET LOCAL lock_timeout = '5s';
DELETE FROM ai_usage WHERE purpose = 'auto_reply';
-- squawk-ignore ban-drop-constraint
ALTER TABLE ai_usage DROP CONSTRAINT IF EXISTS ai_usage_purpose_check;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE ai_usage ADD CONSTRAINT ai_usage_purpose_check
    CHECK (purpose IN ('reply', 'suggest', 'classify', 'extract', 'summarize', 'automation', 'test', 'assistant', 'route')) NOT VALID;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS auto_reply_ai_months;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS auto_reply_tags;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS auto_reply_corrections;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS auto_reply_checks;
DELETE FROM settings WHERE key = 'auto_replies' OR key LIKE 'auto\_replies.%';
