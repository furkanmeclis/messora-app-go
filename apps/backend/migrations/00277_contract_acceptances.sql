-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- The contract texts buyers accepted, stored once per content (sha256 of
-- the version, the language, the title and the text with the seller's
-- details). A row is never changed: it shows later what was accepted.
CREATE TABLE contract_texts (
    sha256     text PRIMARY KEY CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    document   text NOT NULL CHECK (document IN ('distance_sales', 'pre_information')),
    language   text NOT NULL CHECK (length(language) = 2),
    version    text NOT NULL CHECK (length(version) BETWEEN 1 AND 20),
    updated_on date NOT NULL,
    title      text NOT NULL CHECK (length(title) BETWEEN 1 AND 300),
    body       text NOT NULL CHECK (length(body) BETWEEN 1 AND 200000),
    created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON contract_texts FROM messora_app;
GRANT SELECT, INSERT ON contract_texts TO messora_platform;

-- Who accepted which texts for which order. The names are copies: the
-- record outlives the account.
CREATE TABLE contract_acceptances (
    id                     uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id              uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    user_id                uuid REFERENCES users (id) ON DELETE SET NULL,
    user_name              text NOT NULL CHECK (length(user_name) <= 200),
    user_email             text NOT NULL CHECK (length(user_email) <= 254),
    accepted_at            timestamptz NOT NULL DEFAULT now(),
    -- What was ordered: a plan, an AI credit pack, an extension, or the
    -- card payment of a proforma that was issued without an order.
    order_kind             text NOT NULL CHECK (order_kind IN ('plan', 'ai_credits', 'extension', 'card_payment')),
    -- NULL when the order made no proforma of its own (a change scheduled
    -- for the next renewal, an extension that waits for the first plan).
    proforma_id            uuid,
    -- The order summary the buyer saw: effect, lines, amounts and buyer.
    order_summary          jsonb NOT NULL CHECK (jsonb_typeof(order_summary) = 'object'),
    distance_sales_sha256  text NOT NULL REFERENCES contract_texts (sha256),
    pre_information_sha256 text NOT NULL REFERENCES contract_texts (sha256),
    -- The separate consent to start the service within the withdrawal period.
    immediate_start        boolean NOT NULL,
    -- When the copy of the texts was e-mailed.
    mailed_at              timestamptz,
    CONSTRAINT contract_acceptances_proforma_fkey FOREIGN KEY (tenant_id, proforma_id)
        REFERENCES proformas (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX contract_acceptances_tenant_idx ON contract_acceptances (tenant_id, id DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX contract_acceptances_proforma_idx ON contract_acceptances (tenant_id, proforma_id) WHERE proforma_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX contract_acceptances_user_idx ON contract_acceptances (user_id);

ALTER TABLE contract_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE contract_acceptances FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contract_acceptances USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
CREATE POLICY platform_access ON contract_acceptances TO messora_platform USING (true) WITH CHECK (true);
-- Billing runs with the platform role: it adds records and only ever sets
-- mailed_at afterwards.
REVOKE INSERT, UPDATE, DELETE ON contract_acceptances FROM messora_app;
GRANT SELECT, INSERT, UPDATE (mailed_at) ON contract_acceptances TO messora_platform;

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS contract_acceptances;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS contract_texts;
