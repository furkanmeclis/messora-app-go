-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Test messages of campaigns: which messages were sent as a test, for which
-- campaign (none: it was not stored yet) and whose values filled them. The
-- message itself carries no campaign, so a test is never counted in results.
CREATE TABLE campaign_tests (
    message_id        uuid PRIMARY KEY,
    tenant_id         uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    campaign_id       uuid,
    sample_contact_id uuid,
    -- The member or API key that sent it.
    sent_by           uuid NOT NULL,
    created_at        timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (tenant_id, message_id) REFERENCES messages (tenant_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, campaign_id) REFERENCES campaigns (tenant_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, sample_contact_id) REFERENCES contacts (tenant_id, id) ON DELETE SET NULL (sample_contact_id)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX campaign_tests_campaign_idx ON campaign_tests (tenant_id, campaign_id, created_at DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX campaign_tests_sender_idx ON campaign_tests (tenant_id, sent_by, created_at DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX campaign_tests_sample_idx ON campaign_tests (tenant_id, sample_contact_id) WHERE sample_contact_id IS NOT NULL;
ALTER TABLE campaign_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_tests FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON campaign_tests USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS campaign_tests;
