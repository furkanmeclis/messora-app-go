-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- A sub-customer with unlimited credits (docs/PARTNERS.md "Unlimited
-- credits"): its sends reserve nothing and its balance stays as it is. A
-- send keeps its cost and settles like any other (reserved, then consumed
-- or released), without a reservation in the ledger; unlimited marks it,
-- so a later change of the customer does not change what the send was.
ALTER TABLE partner_customers ADD COLUMN unlimited_credits boolean NOT NULL DEFAULT false;
ALTER TABLE partner_messages ADD COLUMN unlimited boolean NOT NULL DEFAULT false;
-- squawk-ignore ban-drop-constraint
ALTER TABLE partner_messages DROP CONSTRAINT partner_messages_reservation;
ALTER TABLE partner_messages ADD CONSTRAINT partner_messages_reservation
    CHECK ((reservation_id IS NULL) = (settlement = 'free' OR unlimited)) NOT VALID;

-- +goose Down
-- Down migrations intentionally drop what Up created. The unlimited sends
-- become free ones: without the column they have no reservation to show.
UPDATE partner_messages SET settlement = 'free' WHERE unlimited;
-- squawk-ignore ban-drop-constraint
ALTER TABLE partner_messages DROP CONSTRAINT partner_messages_reservation;
-- squawk-ignore ban-drop-column
ALTER TABLE partner_messages DROP COLUMN IF EXISTS unlimited;
ALTER TABLE partner_messages ADD CONSTRAINT partner_messages_reservation
    CHECK ((settlement = 'free') = (reservation_id IS NULL)) NOT VALID;
-- squawk-ignore ban-drop-column
ALTER TABLE partner_customers DROP COLUMN IF EXISTS unlimited_credits;
