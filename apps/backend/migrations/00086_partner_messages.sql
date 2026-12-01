-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- A send of the Partner API (docs/PARTNERS.md "Sending"): the message it
-- queued, the sub-customer it is for, the credits it reserved and how the
-- reservation was settled. settlement moves once, from reserved to
-- consumed (Meta sent it) or released (it failed); a send that cost
-- nothing is free. The Idempotency-Key is unique per provider for good.

-- A Partner API send is a message of its own source.
-- squawk-ignore ban-drop-constraint
ALTER TABLE messages DROP CONSTRAINT messages_source_check;
ALTER TABLE messages ADD CONSTRAINT messages_source_check
    CHECK (source IN ('api', 'panel', 'webhook', 'campaign', 'automation', 'ai', 'partner')) NOT VALID;

CREATE TABLE partner_messages (
    message_id      uuid PRIMARY KEY REFERENCES messages (id) ON DELETE CASCADE,
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    customer_id     uuid NOT NULL,
    reservation_id  uuid,
    credits         bigint NOT NULL CHECK (credits >= 0),
    settlement      text NOT NULL CHECK (settlement IN ('reserved', 'consumed', 'released', 'free')),
    idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 8 AND 200),
    -- SHA-256 of the request, to tell a retry from a different request
    -- with the same key.
    request_hash    bytea NOT NULL,
    contact_id      uuid NOT NULL,
    phone_number_id uuid NOT NULL,
    recipient       text NOT NULL,
    template_name   text NOT NULL,
    language        text NOT NULL,
    -- The states the provider was told about (each event once).
    events          text[] NOT NULL DEFAULT '{}',
    created_at      timestamptz NOT NULL DEFAULT now(),
    settled_at      timestamptz,
    CONSTRAINT partner_messages_customer_fkey FOREIGN KEY (tenant_id, customer_id) REFERENCES partner_customers (tenant_id, id),
    CONSTRAINT partner_messages_reservation_fkey FOREIGN KEY (tenant_id, reservation_id)
        REFERENCES partner_credit_reservations (tenant_id, id),
    CONSTRAINT partner_messages_reservation CHECK ((settlement = 'free') = (reservation_id IS NULL)),
    CONSTRAINT partner_messages_idempotency_key UNIQUE (tenant_id, idempotency_key)
);
-- The daily limit: a customer's sends since the start of the day.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_messages_customer_idx ON partner_messages (customer_id, created_at);
-- Reply attribution: who messaged a recipient from a number, newest first.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_messages_recipient_idx ON partner_messages (contact_id, phone_number_id, created_at DESC);

ALTER TABLE partner_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_messages FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON partner_messages USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
-- A send's record lives as long as its message.
REVOKE DELETE ON partner_messages FROM messora_app;

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS partner_messages;
UPDATE messages SET source = 'api' WHERE source = 'partner';
-- squawk-ignore ban-drop-constraint
ALTER TABLE messages DROP CONSTRAINT messages_source_check;
ALTER TABLE messages ADD CONSTRAINT messages_source_check
    CHECK (source IN ('api', 'panel', 'webhook', 'campaign', 'automation', 'ai')) NOT VALID;
