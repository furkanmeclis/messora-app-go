-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The common store model (docs/COMMERCE.md): what store extensions
-- (WooCommerce first) bring in and the AI lookups, the panel and later
-- extensions read. A store belongs to one connection of an extension and
-- goes with it. Amounts are exact decimals with a currency; statuses are
-- normalised with the store's own word beside them. Names, e-mails,
-- addresses and notes of a store's customers are not kept, and there are
-- no carts.
CREATE TABLE stores (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    connection_id uuid NOT NULL UNIQUE,
    extension_key text NOT NULL CHECK (length(extension_key) BETWEEN 1 AND 40),
    name          text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    url           text NOT NULL DEFAULT '' CHECK (length(url) <= 2048),
    -- ISO 4217, '' until the store told it.
    currency      text NOT NULL DEFAULT '' CHECK (currency ~ '^([A-Z]{3})?$'),
    -- The extension's manifest allows the AI to read this store.
    ai_lookups    boolean NOT NULL DEFAULT false,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT stores_tenant_id_id_key UNIQUE (tenant_id, id),
    CONSTRAINT stores_connection_fkey FOREIGN KEY (tenant_id, connection_id)
        REFERENCES extension_connections (tenant_id, id) ON DELETE CASCADE
);

-- A product: price and stock are its own, or for a product with variants
-- the lowest price and whether any variant can be bought. search is the
-- folded text a search reads (names, SKUs, options).
CREATE TABLE store_products (
    id                uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id         uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    store_id          uuid NOT NULL,
    external_id       text NOT NULL CHECK (length(external_id) BETWEEN 1 AND 200),
    name              text NOT NULL CHECK (length(name) BETWEEN 1 AND 300),
    sku               text NOT NULL DEFAULT '' CHECK (length(sku) <= 100),
    -- Shown in the store now (not a draft, not hidden).
    active            boolean NOT NULL DEFAULT true,
    price             numeric(18, 4),
    regular_price     numeric(18, 4),
    currency          text NOT NULL DEFAULT '' CHECK (currency ~ '^([A-Z]{3})?$'),
    stock_status      text NOT NULL DEFAULT 'unknown' CHECK (stock_status IN ('in_stock', 'out_of_stock', 'backorder', 'unknown')),
    -- NULL when the store does not count it.
    stock_quantity    bigint,
    url               text NOT NULL DEFAULT '' CHECK (length(url) <= 2048),
    image_url         text NOT NULL DEFAULT '' CHECK (length(image_url) <= 2048),
    search            text NOT NULL DEFAULT '' CHECK (length(search) <= 4000),
    remote_updated_at timestamptz,
    synced_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT store_products_tenant_id_id_key UNIQUE (tenant_id, id),
    CONSTRAINT store_products_external_key UNIQUE (store_id, external_id),
    CONSTRAINT store_products_store_fkey FOREIGN KEY (tenant_id, store_id) REFERENCES stores (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE store_variants (
    product_id     uuid NOT NULL,
    external_id    text NOT NULL CHECK (length(external_id) BETWEEN 1 AND 200),
    tenant_id      uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    -- squawk-ignore prefer-bigint-over-int
    position       integer NOT NULL DEFAULT 0,
    -- What makes the variant ("Red / L").
    options        text NOT NULL DEFAULT '' CHECK (length(options) <= 300),
    sku            text NOT NULL DEFAULT '' CHECK (length(sku) <= 100),
    price          numeric(18, 4),
    regular_price  numeric(18, 4),
    stock_status   text NOT NULL DEFAULT 'unknown' CHECK (stock_status IN ('in_stock', 'out_of_stock', 'backorder', 'unknown')),
    stock_quantity bigint,
    PRIMARY KEY (product_id, external_id),
    CONSTRAINT store_variants_product_fkey FOREIGN KEY (tenant_id, product_id) REFERENCES store_products (tenant_id, id) ON DELETE CASCADE
);

-- A store's customer and the Messora contact it is: linked by phone number,
-- never by creating a contact. A guest is 'phone:<number>'.
CREATE TABLE store_customers (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    store_id    uuid NOT NULL,
    external_id text NOT NULL CHECK (length(external_id) BETWEEN 1 AND 200),
    phone_e164  text CHECK (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
    contact_id  uuid REFERENCES contacts (id) ON DELETE SET NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT store_customers_tenant_id_id_key UNIQUE (tenant_id, id),
    CONSTRAINT store_customers_external_key UNIQUE (store_id, external_id),
    CONSTRAINT store_customers_store_fkey FOREIGN KEY (tenant_id, store_id) REFERENCES stores (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX store_customers_contact_idx ON store_customers (contact_id) WHERE contact_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX store_customers_phone_idx ON store_customers (tenant_id, phone_e164) WHERE phone_e164 IS NOT NULL;

-- An order. phone_e164 decides whom the AI may tell about it. When its
-- person is erased the row is emptied and erased_at set: it only keeps the
-- next import from bringing the order back.
CREATE TABLE store_orders (
    id                uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id         uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    store_id          uuid NOT NULL,
    external_id       text NOT NULL CHECK (length(external_id) BETWEEN 1 AND 200),
    -- What the customer knows the order by.
    number            text NOT NULL DEFAULT '' CHECK (length(number) <= 100),
    status            text NOT NULL DEFAULT 'other' CHECK (status IN ('awaiting_payment', 'on_hold', 'processing', 'shipped', 'delivered',
        'completed', 'cancelled', 'refunded', 'failed', 'other')),
    original_status   text NOT NULL DEFAULT '' CHECK (length(original_status) <= 100),
    payment_status    text NOT NULL DEFAULT 'unknown' CHECK (payment_status IN ('paid', 'unpaid', 'refunded', 'partly_refunded', 'unknown')),
    payment_method    text NOT NULL DEFAULT 'unknown' CHECK (payment_method IN ('card', 'bank_transfer', 'cash_on_delivery', 'wallet', 'other', 'unknown')),
    -- The store's name of the payment method.
    payment_label     text NOT NULL DEFAULT '' CHECK (length(payment_label) <= 120),
    currency          text NOT NULL DEFAULT '' CHECK (currency ~ '^([A-Z]{3})?$'),
    total             numeric(18, 4),
    shipping_total    numeric(18, 4),
    discount_total    numeric(18, 4),
    phone_e164        text CHECK (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
    customer_id       uuid,
    placed_at         timestamptz NOT NULL,
    remote_updated_at timestamptz,
    synced_at         timestamptz NOT NULL DEFAULT now(),
    erased_at         timestamptz,
    CONSTRAINT store_orders_tenant_id_id_key UNIQUE (tenant_id, id),
    CONSTRAINT store_orders_external_key UNIQUE (store_id, external_id),
    CONSTRAINT store_orders_store_fkey FOREIGN KEY (tenant_id, store_id) REFERENCES stores (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT store_orders_customer_fkey FOREIGN KEY (tenant_id, customer_id)
        REFERENCES store_customers (tenant_id, id) ON DELETE SET NULL (customer_id),
    CONSTRAINT store_orders_erased_check CHECK (erased_at IS NULL OR (phone_e164 IS NULL AND customer_id IS NULL AND number = '' AND total IS NULL))
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX store_orders_phone_idx ON store_orders (tenant_id, phone_e164, placed_at DESC) WHERE phone_e164 IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX store_orders_customer_idx ON store_orders (customer_id, placed_at DESC) WHERE customer_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX store_orders_placed_idx ON store_orders (tenant_id, placed_at);

CREATE TABLE store_order_lines (
    order_id            uuid NOT NULL,
    -- squawk-ignore prefer-bigint-over-int
    position            integer NOT NULL,
    tenant_id           uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    product_external_id text NOT NULL DEFAULT '' CHECK (length(product_external_id) <= 200),
    variant_external_id text NOT NULL DEFAULT '' CHECK (length(variant_external_id) <= 200),
    name                text NOT NULL CHECK (length(name) BETWEEN 1 AND 300),
    options             text NOT NULL DEFAULT '' CHECK (length(options) <= 300),
    sku                 text NOT NULL DEFAULT '' CHECK (length(sku) <= 100),
    quantity            numeric(14, 3) NOT NULL,
    unit_price          numeric(18, 4),
    total               numeric(18, 4),
    PRIMARY KEY (order_id, position),
    CONSTRAINT store_order_lines_order_fkey FOREIGN KEY (tenant_id, order_id) REFERENCES store_orders (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE store_shipments (
    order_id        uuid NOT NULL,
    external_id     text NOT NULL CHECK (length(external_id) BETWEEN 1 AND 200),
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    carrier         text NOT NULL DEFAULT '' CHECK (length(carrier) <= 120),
    tracking_number text NOT NULL DEFAULT '' CHECK (length(tracking_number) <= 120),
    tracking_url    text NOT NULL DEFAULT '' CHECK (length(tracking_url) <= 2048),
    status          text NOT NULL DEFAULT 'unknown' CHECK (status IN ('preparing', 'shipped', 'out_for_delivery', 'delivered', 'returned', 'failed', 'unknown')),
    original_status text NOT NULL DEFAULT '' CHECK (length(original_status) <= 100),
    shipped_at      timestamptz,
    delivered_at    timestamptz,
    PRIMARY KEY (order_id, external_id),
    CONSTRAINT store_shipments_order_fkey FOREIGN KEY (tenant_id, order_id) REFERENCES store_orders (tenant_id, id) ON DELETE CASCADE
);

ALTER TABLE stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE stores FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON stores USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE store_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_products FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON store_products USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE store_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_variants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON store_variants USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE store_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_customers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON store_customers USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE store_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_orders FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON store_orders USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE store_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_order_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON store_order_lines USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE store_shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_shipments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON store_shipments USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE store_shipments;
-- squawk-ignore ban-drop-table
DROP TABLE store_order_lines;
-- squawk-ignore ban-drop-table
DROP TABLE store_orders;
-- squawk-ignore ban-drop-table
DROP TABLE store_customers;
-- squawk-ignore ban-drop-table
DROP TABLE store_variants;
-- squawk-ignore ban-drop-table
DROP TABLE store_products;
-- squawk-ignore ban-drop-table
DROP TABLE stores;
