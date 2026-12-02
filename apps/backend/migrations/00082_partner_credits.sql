-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- The credit ledger of a provider's sub-customers (docs/PARTNERS.md
-- "Credit ledger").
--
-- Every grant is a lot with a required expiry. A lot's amount is split
-- into remaining (available to spend), reserved (held by open
-- reservations) and what was consumed, expired or taken away; the
-- entries are the append-only history of every change, one entry per lot
-- touched. A reservation (a send in flight) holds credits from the lots
-- that expire first (FEFO) until it is consumed or released.

CREATE TABLE partner_credit_lots (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    customer_id     uuid NOT NULL,
    -- grant: POST …/credits; adjust: a positive correction.
    source          text NOT NULL CHECK (source IN ('grant', 'adjust')),
    amount          bigint NOT NULL CHECK (amount > 0),
    remaining       bigint NOT NULL CHECK (remaining >= 0),
    reserved        bigint NOT NULL DEFAULT 0 CHECK (reserved >= 0),
    expires_at      timestamptz NOT NULL,
    -- When the expiry job wrote the remainder off.
    expired_at      timestamptz,
    reason          text NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
    idempotency_key text CHECK (length(idempotency_key) BETWEEN 8 AND 200),
    actor_type      text NOT NULL CHECK (actor_type IN ('user', 'api_key', 'system')),
    actor_id        uuid,
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT partner_credit_lots_tenant_id_key UNIQUE (tenant_id, id),
    CONSTRAINT partner_credit_lots_customer_fkey FOREIGN KEY (tenant_id, customer_id) REFERENCES partner_customers (tenant_id, id),
    CONSTRAINT partner_credit_lots_balance CHECK (remaining + reserved <= amount)
);
-- A grant's Idempotency-Key is unique per sub-customer for good (the API's
-- own replay window is 24 hours).
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX partner_credit_lots_idempotency ON partner_credit_lots (tenant_id, customer_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;
-- Spending order and the balance: the customer's open lots, soonest expiry
-- first.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_credit_lots_fefo ON partner_credit_lots (customer_id, expires_at, id) WHERE remaining > 0 OR reserved > 0;
-- The expiry job: lots past their expiry with credits left.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_credit_lots_due ON partner_credit_lots (expires_at) WHERE remaining > 0;

CREATE TABLE partner_credit_reservations (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    customer_id uuid NOT NULL,
    amount      bigint NOT NULL CHECK (amount > 0),
    status      text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'consumed', 'released')),
    -- What the credits are held for (e.g. the message), the caller's.
    reference   text NOT NULL DEFAULT '' CHECK (length(reference) <= 200),
    created_at  timestamptz NOT NULL DEFAULT now(),
    settled_at  timestamptz,
    CONSTRAINT partner_credit_reservations_tenant_id_key UNIQUE (tenant_id, id),
    CONSTRAINT partner_credit_reservations_customer_fkey FOREIGN KEY (tenant_id, customer_id) REFERENCES partner_customers (tenant_id, id),
    CONSTRAINT partner_credit_reservations_settled CHECK ((status = 'reserved') = (settled_at IS NULL))
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_credit_reservations_open_idx ON partner_credit_reservations (customer_id, created_at) WHERE status = 'reserved';

CREATE TABLE partner_credit_entries (
    id             uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id      uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    customer_id    uuid NOT NULL,
    lot_id         uuid NOT NULL,
    reservation_id uuid,
    kind           text NOT NULL CHECK (kind IN ('grant', 'reserve', 'consume', 'release', 'expire', 'adjust')),
    -- Credits, positive; an adjustment is signed (its effect on the
    -- available balance).
    amount         bigint NOT NULL CHECK (amount <> 0 AND (kind = 'adjust' OR amount > 0)),
    reason         text NOT NULL DEFAULT '' CHECK (length(reason) <= 500),
    reference      text NOT NULL DEFAULT '' CHECK (length(reference) <= 200),
    actor_type     text NOT NULL CHECK (actor_type IN ('user', 'api_key', 'system')),
    actor_id       uuid,
    created_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT partner_credit_entries_customer_fkey FOREIGN KEY (tenant_id, customer_id) REFERENCES partner_customers (tenant_id, id),
    CONSTRAINT partner_credit_entries_lot_fkey FOREIGN KEY (tenant_id, lot_id) REFERENCES partner_credit_lots (tenant_id, id),
    CONSTRAINT partner_credit_entries_reservation_fkey FOREIGN KEY (tenant_id, reservation_id)
        REFERENCES partner_credit_reservations (tenant_id, id),
    CONSTRAINT partner_credit_entries_reservation CHECK ((kind IN ('reserve', 'consume', 'release')) = (reservation_id IS NOT NULL))
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_credit_entries_customer_idx ON partner_credit_entries (customer_id, id DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_credit_entries_reservation_idx ON partner_credit_entries (reservation_id) WHERE reservation_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX partner_credit_entries_lot_idx ON partner_credit_entries (lot_id);

ALTER TABLE partner_credit_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_credit_lots FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON partner_credit_lots USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE partner_credit_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_credit_reservations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON partner_credit_reservations USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE partner_credit_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_credit_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON partner_credit_entries USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- ── Privileges ─────────────────────────────────────────────────────────────
-- The entries are append-only; lots and reservations change but are never
-- deleted by a workspace.
REVOKE UPDATE, DELETE ON partner_credit_entries FROM messora_app;
REVOKE DELETE ON partner_credit_lots, partner_credit_reservations FROM messora_app;
-- The expiry job finds the companies with lots past their expiry as the
-- platform role, then writes them off in each company's own transaction.
GRANT SELECT ON partner_credit_lots TO messora_platform;
CREATE POLICY platform_read ON partner_credit_lots FOR SELECT TO messora_platform USING (true);

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS partner_credit_entries;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS partner_credit_reservations;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS partner_credit_lots;
