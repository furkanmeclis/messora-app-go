-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Reviews of the team's answers (docs/ANSWER_REVIEWS.md). Off on the
-- platform and in every company until somebody switches them on. No table
-- holds a score, a rank or anything about a person's mood or character.

-- The company's switches; no row: off. An answer is reviewed only when it
-- was written after enabled_at, and shown to managers after managers_at.
CREATE TABLE answer_review_settings (
    tenant_id   uuid PRIMARY KEY DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    enabled_at  timestamptz,
    managers_at timestamptz,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT answer_review_settings_managers CHECK (managers_at IS NULL OR enabled_at IS NOT NULL)
);
ALTER TABLE answer_review_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE answer_review_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON answer_review_settings USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- Companies in Europe the platform admin allows to switch them on. A
-- list written by messora_platform only; the company reads its own row.
CREATE TABLE answer_review_permits (
    tenant_id  uuid PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
    reason     text NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
    created_by uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE INSERT, UPDATE, DELETE ON answer_review_permits FROM messora_app;
GRANT SELECT ON answer_review_permits TO messora_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON answer_review_permits TO messora_platform;
GRANT SELECT ON answer_review_settings TO messora_platform;
ALTER TABLE answer_review_permits ENABLE ROW LEVEL SECURITY;
ALTER TABLE answer_review_permits FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON answer_review_permits USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
CREATE POLICY platform_access ON answer_review_permits TO messora_platform USING (true) WITH CHECK (true);

-- Who was told what is reviewed, why and for how long it is kept. Answers
-- somebody wrote before they were told are never reviewed.
CREATE TABLE answer_review_notices (
    tenant_id uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id   uuid NOT NULL,
    told_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, user_id),
    CONSTRAINT answer_review_notices_user_fkey FOREIGN KEY (tenant_id, user_id)
        REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);
ALTER TABLE answer_review_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE answer_review_notices FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON answer_review_notices USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

CREATE TABLE answer_reviews (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    conversation_id uuid NOT NULL,
    -- The answer: its last message. One review each, ever.
    message_id      uuid NOT NULL,
    user_id         uuid NOT NULL,
    answered_at     timestamptz NOT NULL,
    -- pending: the AI reads it; skipped: nothing to say; open; objected:
    -- waits for a person; kept: the objection was refused; removed: it was
    -- accepted. Pending, skipped and removed ones hold no words.
    status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'skipped', 'open', 'objected', 'kept', 'removed')),
    topic           text NOT NULL DEFAULT 'other' CHECK (topic IN (
        'price', 'product', 'stock', 'delivery', 'order', 'return', 'payment', 'appointment', 'hours', 'support', 'other')),
    helped          text NOT NULL DEFAULT 'unknown' CHECK (helped IN ('yes', 'partly', 'no', 'unknown')),
    helped_reason   text NOT NULL DEFAULT '' CHECK (length(helped_reason) <= 600),
    tone            text NOT NULL DEFAULT 'unknown' CHECK (tone IN ('fits', 'adjust', 'unknown')),
    tone_reason     text NOT NULL DEFAULT '' CHECK (length(tone_reason) <= 600),
    facts           text NOT NULL DEFAULT 'unknown' CHECK (facts IN ('agrees', 'contradicts', 'unknown')),
    facts_reason    text NOT NULL DEFAULT '' CHECK (length(facts_reason) <= 600),
    -- The titles of the knowledge base's contents it was compared with.
    facts_sources   text[] NOT NULL DEFAULT '{}',
    suggestion      text NOT NULL DEFAULT '' CHECK (length(suggestion) <= 600),
    -- When the member read it; managers see nothing before.
    seen_at         timestamptz,
    objection       text NOT NULL DEFAULT '' CHECK (length(objection) <= 1000),
    objected_at     timestamptz,
    decided_by      uuid REFERENCES users (id) ON DELETE SET NULL,
    decided_at      timestamptz,
    decision_note   text NOT NULL DEFAULT '' CHECK (length(decision_note) <= 1000),
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT answer_reviews_sourced CHECK (facts = 'unknown' OR cardinality(facts_sources) > 0),
    CONSTRAINT answer_reviews_wordless CHECK (status IN ('open', 'objected', 'kept')
        OR (helped_reason = '' AND tone_reason = '' AND facts_reason = '' AND suggestion = '' AND objection = '' AND decision_note = '')),
    CONSTRAINT answer_reviews_objected CHECK (status NOT IN ('objected', 'kept') OR (objection <> '' AND objected_at IS NOT NULL)),
    CONSTRAINT answer_reviews_message_key UNIQUE (tenant_id, message_id),
    CONSTRAINT answer_reviews_conversation_fkey FOREIGN KEY (tenant_id, conversation_id)
        REFERENCES conversations (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT answer_reviews_message_fkey FOREIGN KEY (tenant_id, message_id)
        REFERENCES messages (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT answer_reviews_user_fkey FOREIGN KEY (tenant_id, user_id)
        REFERENCES tenant_memberships (tenant_id, user_id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX answer_reviews_user_idx ON answer_reviews (tenant_id, user_id, id DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX answer_reviews_conversation_idx ON answer_reviews (tenant_id, conversation_id);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX answer_reviews_created_idx ON answer_reviews (tenant_id, created_at);
ALTER TABLE answer_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE answer_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON answer_reviews USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

INSERT INTO permissions (key, module, description) VALUES
    ('answer_reviews.decide', 'answer_reviews', 'See the topics of the answer reviews and decide objections');
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, 'answer_reviews.decide' FROM roles r WHERE r.key IN ('owner', 'admin', 'manager')
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM role_permissions WHERE permission_key = 'answer_reviews.decide';
DELETE FROM permissions WHERE key = 'answer_reviews.decide';
DELETE FROM platform_settings WHERE key = 'answer_reviews';
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS answer_reviews;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS answer_review_notices;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS answer_review_permits;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS answer_review_settings;
