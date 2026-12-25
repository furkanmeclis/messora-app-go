-- The common store model (migration 00231, docs/COMMERCE.md). The lookups
-- read stores whose extension is installed, active and allows the AI.

-- name: UpsertStore :one
INSERT INTO stores (connection_id, extension_key, name, url, currency, ai_lookups)
VALUES (@connection_id, @extension_key, @name, @url, @currency, @ai_lookups)
ON CONFLICT (connection_id) DO UPDATE SET name = excluded.name, url = excluded.url,
    currency = CASE WHEN excluded.currency = '' THEN stores.currency ELSE excluded.currency END,
    ai_lookups = excluded.ai_lookups, updated_at = now()
RETURNING *;

-- name: HasLookupStores :one
-- The workspace has a store the AI may read.
SELECT EXISTS (SELECT 1 FROM stores s JOIN extension_connections c ON c.id = s.connection_id
    JOIN extension_installations i ON i.id = c.installation_id
    WHERE s.ai_lookups AND i.status = 'active' AND c.status IN ('active', 'failing')) AS found;

-- name: UpsertStoreProduct :one
-- No row when the stored version is newer (webhooks arrive in any order).
INSERT INTO store_products (store_id, external_id, name, sku, active, price, regular_price, currency, stock_status, stock_quantity,
                            url, image_url, search, remote_updated_at)
VALUES (@store_id, @external_id, @name, @sku, @active, (sqlc.narg(price)::text)::numeric, (sqlc.narg(regular_price)::text)::numeric, @currency,
        @stock_status, sqlc.narg(stock_quantity), @url, @image_url, @search, sqlc.narg(remote_updated_at))
ON CONFLICT (store_id, external_id) DO UPDATE SET name = excluded.name, sku = excluded.sku, active = excluded.active, price = excluded.price,
    regular_price = excluded.regular_price, currency = excluded.currency, stock_status = excluded.stock_status,
    stock_quantity = excluded.stock_quantity, url = excluded.url, image_url = excluded.image_url, search = excluded.search,
    remote_updated_at = excluded.remote_updated_at, synced_at = now()
WHERE store_products.remote_updated_at IS NULL OR excluded.remote_updated_at IS NULL
   OR excluded.remote_updated_at >= store_products.remote_updated_at
RETURNING id;

-- name: DeleteStoreVariants :exec
DELETE FROM store_variants WHERE product_id = @product_id;

-- name: InsertStoreVariant :exec
INSERT INTO store_variants (product_id, external_id, position, options, sku, price, regular_price, stock_status, stock_quantity)
VALUES (@product_id, @external_id, @position, @options, @sku, (sqlc.narg(price)::text)::numeric, (sqlc.narg(regular_price)::text)::numeric,
        @stock_status, sqlc.narg(stock_quantity));

-- name: DeleteStoreProduct :execrows
DELETE FROM store_products WHERE store_id = @store_id AND external_id = @external_id;

-- name: UpsertStoreCustomer :one
-- The customer stays the person of their first phone number: an order sent
-- to somebody else's number does not hand their other orders to them.
INSERT INTO store_customers (store_id, external_id, phone_e164, contact_id)
VALUES (@store_id, @external_id, sqlc.narg(phone_e164), (SELECT c.id FROM contacts c WHERE c.phone_e164 = sqlc.narg(phone_e164)::text))
ON CONFLICT (store_id, external_id) DO UPDATE SET phone_e164 = COALESCE(store_customers.phone_e164, excluded.phone_e164),
    contact_id = COALESCE(store_customers.contact_id,
        (SELECT c.id FROM contacts c WHERE c.phone_e164 = COALESCE(store_customers.phone_e164, excluded.phone_e164))),
    updated_at = now()
RETURNING id;

-- name: UpsertStoreOrder :one
-- No row when the stored version is newer or its person was erased.
INSERT INTO store_orders (store_id, external_id, number, status, original_status, payment_status, payment_method, payment_label, currency,
                          total, shipping_total, discount_total, phone_e164, placed_at, remote_updated_at)
VALUES (@store_id, @external_id, @number, @status, @original_status, @payment_status, @payment_method, @payment_label, @currency,
        (sqlc.narg(total)::text)::numeric, (sqlc.narg(shipping_total)::text)::numeric, (sqlc.narg(discount_total)::text)::numeric,
        sqlc.narg(phone_e164), @placed_at, sqlc.narg(remote_updated_at))
ON CONFLICT (store_id, external_id) DO UPDATE SET number = excluded.number, status = excluded.status, original_status = excluded.original_status,
    payment_status = excluded.payment_status, payment_method = excluded.payment_method, payment_label = excluded.payment_label,
    currency = excluded.currency, total = excluded.total, shipping_total = excluded.shipping_total, discount_total = excluded.discount_total,
    phone_e164 = excluded.phone_e164, placed_at = excluded.placed_at, remote_updated_at = excluded.remote_updated_at, synced_at = now()
WHERE store_orders.erased_at IS NULL
  AND (store_orders.remote_updated_at IS NULL OR excluded.remote_updated_at IS NULL
       OR excluded.remote_updated_at >= store_orders.remote_updated_at)
RETURNING id;

-- name: SetStoreOrderCustomer :exec
UPDATE store_orders SET customer_id = sqlc.narg(customer_id) WHERE id = @id;

-- name: DeleteStoreOrderLines :exec
DELETE FROM store_order_lines WHERE order_id = @order_id;

-- name: InsertStoreOrderLine :exec
INSERT INTO store_order_lines (order_id, position, product_external_id, variant_external_id, name, options, sku, quantity, unit_price, total)
VALUES (@order_id, @position, @product_external_id, @variant_external_id, @name, @options, @sku, (@quantity::text)::numeric,
        (sqlc.narg(unit_price)::text)::numeric, (sqlc.narg(total)::text)::numeric);

-- name: DeleteStoreShipments :exec
DELETE FROM store_shipments WHERE order_id = @order_id;

-- name: InsertStoreShipment :exec
INSERT INTO store_shipments (order_id, external_id, carrier, tracking_number, tracking_url, status, original_status, shipped_at, delivered_at)
VALUES (@order_id, @external_id, @carrier, @tracking_number, @tracking_url, @status, @original_status, sqlc.narg(shipped_at), sqlc.narg(delivered_at));

-- name: DeleteStoreOrder :execrows
DELETE FROM store_orders WHERE store_id = @store_id AND external_id = @external_id AND erased_at IS NULL;

-- name: LookupOrdersByPhone :many
-- Missing amounts are ''. The AI's orders of a phone number: this comparison decides whose orders
-- are given (docs/COMMERCE.md §4). number narrows to one order.
SELECT o.id, o.number, o.status, o.original_status, o.payment_status, o.payment_method, o.payment_label, o.currency,
       COALESCE(trim_scale(o.total)::text, '')::text AS total, COALESCE(trim_scale(o.shipping_total)::text, '')::text AS shipping_total, COALESCE(trim_scale(o.discount_total)::text, '')::text AS discount_total,
       o.placed_at, o.synced_at, s.name AS store_name,
       (SELECT count(*) FROM store_order_lines l WHERE l.order_id = o.id)::bigint AS line_count
FROM store_orders o
JOIN stores s ON s.id = o.store_id
JOIN extension_connections c ON c.id = s.connection_id
JOIN extension_installations i ON i.id = c.installation_id
WHERE o.tenant_id = app_tenant_id() AND o.phone_e164 = @phone::text AND o.erased_at IS NULL
  AND s.ai_lookups AND i.status = 'active' AND c.status IN ('active', 'failing')
  AND (sqlc.narg(number)::text IS NULL OR lower(o.number) = lower(sqlc.narg(number)::text))
ORDER BY o.placed_at DESC, o.id DESC
LIMIT @max_rows;

-- name: ListStoreOrderLines :many
SELECT name, options, sku, trim_scale(quantity)::text AS quantity, COALESCE(trim_scale(unit_price)::text, '')::text AS unit_price, COALESCE(trim_scale(total)::text, '')::text AS total
FROM store_order_lines WHERE order_id = @order_id ORDER BY position LIMIT @max_rows;

-- name: ListStoreShipments :many
SELECT * FROM store_shipments WHERE order_id = @order_id ORDER BY shipped_at NULLS LAST, external_id LIMIT 20;

-- name: SearchStoreProducts :many
-- Products whose folded text has every word (unused ones are empty).
SELECT p.id, p.name, p.sku, COALESCE(trim_scale(p.price)::text, '')::text AS price, COALESCE(trim_scale(p.regular_price)::text, '')::text AS regular_price, p.currency, p.stock_status,
       p.stock_quantity, p.url, p.synced_at, s.name AS store_name,
       (SELECT count(*) FROM store_variants v WHERE v.product_id = p.id)::bigint AS variant_count
FROM store_products p
JOIN stores s ON s.id = p.store_id
JOIN extension_connections c ON c.id = s.connection_id
JOIN extension_installations i ON i.id = c.installation_id
WHERE p.active AND s.ai_lookups AND i.status = 'active' AND c.status IN ('active', 'failing')
  AND strpos(p.search, @w1::text) > 0 AND strpos(p.search, @w2::text) > 0 AND strpos(p.search, @w3::text) > 0
  AND strpos(p.search, @w4::text) > 0 AND strpos(p.search, @w5::text) > 0
ORDER BY (p.stock_status = 'out_of_stock'), length(p.name), p.id
LIMIT @max_rows;

-- name: SimilarStoreProducts :many
-- The products closest to a query no product has every word of (another
-- word ending, a typing mistake).
SELECT p.id, p.name, p.sku, COALESCE(trim_scale(p.price)::text, '')::text AS price, COALESCE(trim_scale(p.regular_price)::text, '')::text AS regular_price, p.currency, p.stock_status,
       p.stock_quantity, p.url, p.synced_at, s.name AS store_name,
       (SELECT count(*) FROM store_variants v WHERE v.product_id = p.id)::bigint AS variant_count
FROM store_products p
JOIN stores s ON s.id = p.store_id
JOIN extension_connections c ON c.id = s.connection_id
JOIN extension_installations i ON i.id = c.installation_id
WHERE p.active AND s.ai_lookups AND i.status = 'active' AND c.status IN ('active', 'failing')
  AND word_similarity(@query::text, p.search) >= 0.45
ORDER BY word_similarity(@query::text, p.search) DESC, (p.stock_status = 'out_of_stock'), p.id
LIMIT @max_rows;

-- name: LookupStoreProduct :one
SELECT p.id, p.name, p.sku, COALESCE(trim_scale(p.price)::text, '')::text AS price, COALESCE(trim_scale(p.regular_price)::text, '')::text AS regular_price, p.currency, p.stock_status,
       p.stock_quantity, p.url, p.synced_at, s.name AS store_name
FROM store_products p
JOIN stores s ON s.id = p.store_id
JOIN extension_connections c ON c.id = s.connection_id
JOIN extension_installations i ON i.id = c.installation_id
WHERE p.id = @id AND p.active AND s.ai_lookups AND i.status = 'active' AND c.status IN ('active', 'failing');

-- name: ListStoreVariants :many
SELECT external_id, options, sku, COALESCE(trim_scale(price)::text, '')::text AS price, COALESCE(trim_scale(regular_price)::text, '')::text AS regular_price, stock_status, stock_quantity
FROM store_variants WHERE product_id = @product_id ORDER BY position, external_id LIMIT @max_rows;

-- name: EraseStoreOrdersOfContacts :many
-- First step of erasing contacts: their orders are emptied (by their
-- numbers and by the store customers linked to them).
UPDATE store_orders o SET number = '', status = 'other', original_status = '', payment_status = 'unknown', payment_method = 'unknown',
    payment_label = '', currency = '', total = NULL, shipping_total = NULL, discount_total = NULL, phone_e164 = NULL, customer_id = NULL,
    erased_at = now()
WHERE o.erased_at IS NULL
  AND (o.phone_e164 IN (SELECT c.phone_e164 FROM contacts c WHERE c.id = ANY(@contact_ids::uuid[]) AND c.phone_e164 IS NOT NULL)
    OR o.customer_id IN (SELECT k.id FROM store_customers k WHERE k.contact_id = ANY(@contact_ids::uuid[])))
RETURNING o.id;

-- name: DeleteErasedOrderLines :exec
DELETE FROM store_order_lines WHERE order_id = ANY(@order_ids::uuid[]);

-- name: DeleteErasedShipments :exec
DELETE FROM store_shipments WHERE order_id = ANY(@order_ids::uuid[]);

-- name: DeleteStoreCustomersOfContacts :exec
DELETE FROM store_customers k
WHERE k.contact_id = ANY(@contact_ids::uuid[])
   OR k.phone_e164 IN (SELECT c.phone_e164 FROM contacts c WHERE c.id = ANY(@contact_ids::uuid[]) AND c.phone_e164 IS NOT NULL);

-- name: TouchStoreProduct :exec
-- The store still has the product (its stored version is the newer one).
UPDATE store_products SET synced_at = now() WHERE store_id = @store_id AND external_id = @external_id;

-- name: DeleteUnseenStoreProducts :execrows
-- After a full run: the products the store no longer has.
DELETE FROM store_products WHERE store_id = @store_id AND synced_at < @before;

-- name: DeleteOldStoreOrders :execrows
-- Orders are kept for two years.
DELETE FROM store_orders WHERE tenant_id = app_tenant_id() AND placed_at < now() - interval '2 years';

-- name: GetStoreByConnection :one
SELECT * FROM stores WHERE connection_id = @connection_id;

-- name: EnsureStoreSync :exec
INSERT INTO store_syncs (store_id, resource) VALUES (@store_id, @resource) ON CONFLICT DO NOTHING;

-- name: LockStore :one
-- Claims of one store run one after the other.
SELECT id FROM stores WHERE id = @id FOR UPDATE;

-- name: ClaimStoreSync :one
-- The next resource of a store to read a page of: none while another
-- worker has one, or before its time. A run under way goes first, then
-- orders.
UPDATE store_syncs SET locked_until = now() + interval '3 minutes'
WHERE store_syncs.store_id = @store_id
  AND store_syncs.resource = (SELECT x.resource FROM store_syncs x WHERE x.store_id = @store_id AND x.next_run_at <= now()
        ORDER BY (x.run_started_at IS NULL), x.resource LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM store_syncs y WHERE y.store_id = @store_id AND y.locked_until > now())
  AND EXISTS (SELECT 1 FROM stores s JOIN extension_connections c ON c.id = s.connection_id
        JOIN extension_installations i ON i.id = c.installation_id
        WHERE s.id = @store_id AND c.status = 'active' AND i.status = 'active')
RETURNING *;

-- name: SaveStoreSync :exec
-- After a page (or a failure): the lock is given back.
UPDATE store_syncs SET mode = @mode, run_started_at = sqlc.narg(run_started_at)::timestamptz, changes_since = sqlc.narg(changes_since), cursor = @cursor,
    items = @items, skipped = @skipped, synced_to = sqlc.narg(synced_to), last_full_at = sqlc.narg(last_full_at),
    last_success_at = sqlc.narg(last_success_at), failures = @failures::int, error_code = @error_code, error_message = @error_message,
    full_requested = store_syncs.full_requested AND NOT @full_started::boolean, locked_until = NULL,
    -- A full run asked for while this one ran follows at once.
    next_run_at = CASE WHEN store_syncs.full_requested AND NOT @full_started::boolean AND sqlc.narg(run_started_at)::timestamptz IS NULL AND @failures::int = 0
        THEN now() ELSE now() + make_interval(secs => @wait_seconds::float8) END
WHERE store_id = @store_id AND resource = @resource;

-- name: PaceStoreSyncs :exec
-- The store's other resource waits too: both share one rate limit.
UPDATE store_syncs SET next_run_at = greatest(next_run_at, now() + make_interval(secs => @wait_seconds::float8)) WHERE store_id = @store_id;

-- name: ListDueStoreSyncs :many
-- Connections with something to read whose task is missing or due (the
-- extensions service's tick).
SELECT DISTINCT s.connection_id FROM store_syncs y
JOIN stores s ON s.id = y.store_id
JOIN extension_connections c ON c.id = s.connection_id
JOIN extension_installations i ON i.id = c.installation_id
WHERE y.next_run_at <= now() AND (y.locked_until IS NULL OR y.locked_until < now()) AND c.status = 'active' AND i.status = 'active'
LIMIT 200;

-- name: StoreCatchUpSoon :exec
-- A webhook could not be used: the next catch-up brings what it was about.
UPDATE store_syncs SET next_run_at = least(next_run_at, now() + interval '1 minute') WHERE store_id = @store_id AND failures = 0;

-- name: LookupOrderRef :one
-- A customer's stored order, for reading it again.
SELECT o.store_id, o.external_id, o.synced_at FROM store_orders o
JOIN stores s ON s.id = o.store_id
WHERE o.tenant_id = app_tenant_id() AND o.phone_e164 = @phone::text AND o.erased_at IS NULL AND s.ai_lookups AND lower(o.number) = lower(@number::text)
ORDER BY o.placed_at DESC, o.id DESC LIMIT 1;

-- name: ListLiveStores :many
-- Stores an order can be read from now.
SELECT s.* FROM stores s
JOIN extension_connections c ON c.id = s.connection_id
JOIN extension_installations i ON i.id = c.installation_id
WHERE s.ai_lookups AND c.status = 'active' AND i.status = 'active'
ORDER BY s.created_at, s.id LIMIT 3;

-- name: RequestStoreLookup :one
-- No row when the same order was asked for within the last minute, or when
-- the store has answered many lookups in it.
INSERT INTO store_lookups (store_id, external_id, number)
SELECT @store_id, @external_id, @number
WHERE NOT EXISTS (SELECT 1 FROM store_lookups l WHERE l.store_id = @store_id AND l.external_id = @external_id AND l.number = @number
    AND l.requested_at > now() - interval '1 minute')
  AND (SELECT count(*) FROM store_lookups l WHERE l.store_id = @store_id AND l.requested_at > now() - interval '1 minute') < 30
RETURNING id;

-- name: GetStoreLookup :one
SELECT l.*, s.connection_id FROM store_lookups l JOIN stores s ON s.id = l.store_id WHERE l.id = @id;

-- name: FinishStoreLookup :exec
UPDATE store_lookups SET status = @status, finished_at = now() WHERE id = @id AND status = 'pending';

-- name: CountPendingStoreLookups :one
SELECT count(*) FROM store_lookups WHERE id = ANY(@ids::uuid[]) AND status = 'pending';

-- name: DeleteOldStoreLookups :execrows
DELETE FROM store_lookups WHERE tenant_id = app_tenant_id() AND requested_at < now() - interval '1 day';

-- name: ListStoresForPanel :many
-- The connected stores with what is stored of them; id narrows to one.
SELECT sqlc.embed(s), c.status AS connection_status, c.error_code AS connection_error, i.status AS installation_status,
       (SELECT count(*) FROM store_products p WHERE p.store_id = s.id AND p.active)::bigint AS products,
       (SELECT count(*) FROM store_orders o WHERE o.store_id = s.id AND o.erased_at IS NULL)::bigint AS orders
FROM stores s
JOIN extension_connections c ON c.id = s.connection_id
JOIN extension_installations i ON i.id = c.installation_id
WHERE c.status <> 'removing' AND (sqlc.narg(id)::uuid IS NULL OR s.id = sqlc.narg(id)::uuid)
ORDER BY s.created_at, s.id;

-- name: ListStoreSyncs :many
SELECT * FROM store_syncs WHERE store_id = ANY(@store_ids::uuid[]) ORDER BY store_id, resource;

-- name: RequestStoreSync :execrows
-- Reads the whole store again, at once. A full run that is under way goes
-- on, so asking twice does not start over.
UPDATE store_syncs SET full_requested = full_requested OR NOT (mode = 'full' AND run_started_at IS NOT NULL),
    next_run_at = CASE WHEN run_started_at IS NOT NULL AND failures = 0 THEN next_run_at ELSE now() END
WHERE store_id = @store_id;

-- name: ListContactOrders :many
-- A contact's latest orders for the team: those of their number and those
-- of the store customers linked to them.
WITH mine AS (
    SELECT o.id FROM store_orders o JOIN contacts k ON k.phone_e164 = o.phone_e164
    WHERE k.id = @contact_id AND o.tenant_id = app_tenant_id() AND o.erased_at IS NULL
    UNION
    SELECT o.id FROM store_orders o JOIN store_customers u ON u.id = o.customer_id
    WHERE u.contact_id = @contact_id AND o.erased_at IS NULL
)
SELECT o.id, o.store_id, s.name AS store_name, o.number, o.status, o.original_status, o.payment_status, o.payment_method, o.payment_label, o.currency,
       COALESCE(trim_scale(o.total)::text, '')::text AS total, COALESCE(trim_scale(o.shipping_total)::text, '')::text AS shipping_total,
       COALESCE(trim_scale(o.discount_total)::text, '')::text AS discount_total, o.placed_at, o.synced_at
FROM mine JOIN store_orders o ON o.id = mine.id JOIN stores s ON s.id = o.store_id
ORDER BY o.placed_at DESC, o.id DESC LIMIT @max_rows;

-- name: ListLinesOfOrders :many
SELECT order_id, name, options, sku, trim_scale(quantity)::text AS quantity, COALESCE(trim_scale(unit_price)::text, '')::text AS unit_price,
       COALESCE(trim_scale(total)::text, '')::text AS total
FROM store_order_lines WHERE order_id = ANY(@order_ids::uuid[]) ORDER BY order_id, position;

-- name: ListShipmentsOfOrders :many
SELECT * FROM store_shipments WHERE order_id = ANY(@order_ids::uuid[]) ORDER BY order_id, shipped_at NULLS LAST, external_id;

-- name: HasStores :one
SELECT EXISTS (SELECT 1 FROM stores s JOIN extension_connections c ON c.id = s.connection_id WHERE c.status <> 'removing') AS found;
