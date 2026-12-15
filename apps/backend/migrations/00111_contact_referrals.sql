-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Click-to-WhatsApp ad data: one row per inbound message that carried a
-- Meta `referral` (the ad or post the customer tapped). Every ad message
-- is kept, not just the first, so the contact shows its whole ad history.
-- A webhook retry of the same message never adds a second row (message_id
-- is unique); the message may later be purged, which keeps the row.
CREATE TABLE contact_referrals (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    contact_id    uuid NOT NULL REFERENCES contacts (id) ON DELETE CASCADE,
    message_id    uuid REFERENCES messages (id) ON DELETE SET NULL,
    source_type   text NOT NULL DEFAULT '',
    source_id     text NOT NULL DEFAULT '',
    source_url    text NOT NULL DEFAULT '',
    headline      text NOT NULL DEFAULT '',
    body          text NOT NULL DEFAULT '',
    media_type    text NOT NULL DEFAULT '',
    image_url     text NOT NULL DEFAULT '',
    video_url     text NOT NULL DEFAULT '',
    thumbnail_url text NOT NULL DEFAULT '',
    ctwa_clid     text NOT NULL DEFAULT '',
    welcome_text  text NOT NULL DEFAULT '',
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX contact_referrals_message_key ON contact_referrals (message_id) WHERE message_id IS NOT NULL;
CREATE INDEX contact_referrals_contact_idx ON contact_referrals (tenant_id, contact_id, created_at DESC);
CREATE INDEX contact_referrals_source_idx ON contact_referrals (tenant_id, source_id, contact_id);
ALTER TABLE contact_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_referrals FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contact_referrals USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS contact_referrals;
