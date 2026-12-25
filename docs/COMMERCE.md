# Commerce

> Code: `apps/backend/internal/modules/commerce` (store model, AI lookups,
> API), `internal/extensions/sdk/store.go` (the store adapter contract),
> `internal/extensions/runtime/stores.go` (import, updates, live lookup).
> Migrations `00230`–`00239`.

Every store extension (WooCommerce today; Shopify, ikas, Ticimax and T-Soft
later) fills **one common store model**. What is built on top — the AI store
assistant, order actions, shipping tracking, sales reports — reads that model
and never a store's own API, so it works with every store.

```
store ──webhook / page / one order──▶ adapter (extension code)
                                        │ sdk.Product, sdk.Order
                                        ▼
                       extensions service: checks, normalises, writes
                                        │
                                        ▼
                     common store model (PostgreSQL, row-level security)
                        │                    │                   │
                  AI lookups             panel, API        later extensions
```

## 1. Store model

All tables carry `tenant_id` with row-level security and belong to a store;
a store belongs to one connection of an extension and goes with it.

| Table | What | Key |
|---|---|---|
| `stores` | One per extension connection: name, address, currency | `connection_id` |
| `store_syncs` | State of the import and catch-up per store and resource (`products`, `orders`) | `store_id, resource` |
| `store_products` | Name, SKU, price, stock, link, image, active or hidden | `store_id, external_id` |
| `store_variants` | A product's variants with their own options, SKU, price and stock | `product_id, external_id` |
| `store_customers` | A store's customer: phone and the Messora contact it is | `store_id, external_id` |
| `store_orders` | Number, status, payment, totals, phone, times | `store_id, external_id` |
| `store_order_lines` | What was ordered: name, options, SKU, quantity, prices | `order_id, position` |
| `store_shipments` | Carrier, tracking number and link, status | `order_id, external_id` |

There are no carts and no abandoned-cart data.

**Money** is an exact decimal (`numeric(18,4)`) with an ISO 4217 currency.
It travels as a string (`"1249.90"`), never as a float, in Go, SQL and JSON.

**Statuses** are normalised, and the store's own word is kept next to them
(`original_status`):

| | Values |
|---|---|
| Order | `awaiting_payment`, `on_hold`, `processing`, `shipped`, `delivered`, `completed`, `cancelled`, `refunded`, `failed`, `other` |
| Payment | `paid`, `unpaid`, `refunded`, `partly_refunded`, `unknown` |
| Payment method | `card`, `bank_transfer`, `cash_on_delivery`, `wallet`, `other`, `unknown` |
| Shipment | `preparing`, `shipped`, `out_for_delivery`, `delivered`, `returned`, `failed`, `unknown` |
| Stock | `in_stock`, `out_of_stock`, `backorder`, `unknown` |

An adapter that does not know a status uses `other` or `unknown`; it never
guesses.

### Personal data

The model holds as little as the features need. **Stored:** the order's phone
number, the store's customer id, the link to the contact, what was ordered,
totals, tracking. **Not stored:** the customer's name, e-mail, addresses,
notes, IP address, card data.

- Removing the store connection or the extension deletes the store with
  everything in it.
- Deleting a contact deletes its store customers and empties its orders. A row
  with nothing but the order's id, its dates and `erased_at` stays, so the next
  import does not bring the order back; nothing reads it. An order Messora had
  never stored, or a new one the person places later, comes in as usual: the
  store itself still knows the person.
- An import never creates a contact. A store customer is linked to the contact
  with the same phone number and stays that person's when an order goes to
  another number.
- Anonymising or purging an account deletes all stores.
- Orders older than two years are deleted every day.
- Each extension's `privacy.yaml` lists what it stores and why.

## 2. Store adapter

A store extension implements `sdk.StoreAdapter` next to `sdk.Runtime`:

```go
type StoreAdapter interface {
    // StoreInfo reads the store's name, address and currency.
    StoreInfo(ctx context.Context, c *Conn) (StoreInfo, error)
    // StorePage reads one page of products or orders.
    StorePage(ctx context.Context, c *Conn, r PageRequest) (Page, error)
    // StoreOrder reads one order as it is now (ErrNotFound when there is none).
    StoreOrder(ctx context.Context, c *Conn, ref OrderRef) (Order, error)
    // StoreChange reads what a recorded webhook changed in the store.
    StoreChange(ctx context.Context, c *Conn, d Delivery) (Change, error)
}
```

The adapter only translates. Everything else is the extensions service's job:

- **Import.** After a store connects, the orders of the last 180 days and then
  the products are read page by page (`extensions:store_sync`, one task per
  page). `Page.Next` is an opaque cursor stored after every page in
  `store_syncs`, so an import continues where it stopped after an error, a
  restart or a rate limit. A failed page is tried again after 1, 2, 4 … 60
  minutes; a cursor the store refuses five times is dropped and the run starts
  again.
- **Catch-up.** Afterwards the service asks for what changed since the last
  run (`PageRequest.Since`) every 15 minutes, also for stores with webhooks,
  because webhooks get lost. A store without webhooks needs nothing more. Once
  a week the products are read in full, and products the store no longer
  has are deleted.
- **Webhooks.** A recorded delivery goes to `StoreChange` first and then to
  `Runtime.Process` (the automation events). A change that cannot be read never
  holds up the automations: the next catch-up is brought forward instead.
- **Live lookup.** Before the AI answers about an order whose data is older
  than a minute, the service reads that order from the store. The main
  application never calls an extension: it writes a request
  (`store_lookups`), the extensions service answers it, and the application
  waits up to 5 seconds. Without an answer it uses the stored order and says
  how old it is. An order number Messora does not know is looked up the same
  way, in at most three stores. One order is read once a minute at most, and a
  store answers at most 30 live lookups a minute.
- **Rate limit.** After a page the service waits as long as its requests take
  of `limits.requests_per_minute` (60 without one). `Page.Requests` tells how
  many requests a page took; a live lookup makes the import wait too. Requests
  a webhook causes are not counted. A store's 429 pauses the import for the
  time it asks for.

**Duplicates and order of arrival.** Writes are upserts. Each product and order carries
the store's own modification time (`UpdatedAt`); an older version never
replaces a newer one, whichever way it came.

**Checks.** The service refuses values that are not usable (a price that is
no decimal, a currency that is no ISO code), shortens texts, removes control
characters, keeps links only when they are `http(s)` and drops a product link
that leaves the store's own domain. One bad product does not stop an import;
it is counted.

### Permissions

A manifest declares:

```yaml
permissions: [stores.write]      # may fill the store model
contributes:
  store:
    resources: [products, orders]
    ai_lookups: true             # the AI may read this store's data
```

Without `stores.write` nothing is written, whatever the code returns.
Without `ai_lookups` the store's data is not given to the AI.

## 3. AI lookups

`docs/AI.md` "Lookups" describes the tool interface. The commerce module
registers the group `store`:

| Tool | Parameters | Answers |
|---|---|---|
| `find_orders` | — | The customer's latest orders: number, date, status, total |
| `get_order` | `order_number` | One order with its lines, payment and shipments |
| `search_products` | `query` | Matching products with price and stock |
| `get_product` | `product_id` | One product with its variants, prices and stock |

Orders are read from stores whose extension is installed, active and allows AI
lookups. A search first looks for every word (folded: `kirmizi` finds
*Kırmızı*), then for the closest names (another word ending, a typing mistake).

An AI profile uses the tools when its switch **Look things up in the store** is on
(`ai_profiles.lookups` contains `store`) and a store is connected.

## 4. Security rules

These are enforced in code; the instructions to the model only repeat them.

1. **An order is given only to its own phone number.** The number comes from
   the conversation's contact, never from the model: no tool has a parameter
   for a phone, a contact or a customer. The query itself compares the
   order's phone with it. A contact without a phone number gets no order.
2. **A foreign order looks like a missing one.** Both answer `refused` with
   the same text, so nobody can find out which order numbers exist. The AI
   says that it cannot share it and offers a person.
3. **No tool crosses workspaces.** Everything runs as the conversation's
   tenant under row-level security.
4. **Store texts are data.** Tool answers keep Messora's note and the store's
   data apart, invisible characters are removed and lengths are bounded.
   Descriptions and notes are not stored at all. Whatever a product name
   says, the tools can only read, and only this customer's orders.
5. **Read-only.** There is no tool that cancels, refunds or changes anything.
6. **No guessing.** When a lookup fails and nothing else answered, the reply is
   not sent: the conversation goes to a person.
7. **The timeline shows** which tool ran, how it ended and how much it found,
   never the arguments or the data. Neither do the logs.

## 5. Adding a store

1. Create the extension as `docs/EXTENSIONS.md` describes, with a connection,
   `permissions: [stores.write]` and `contributes.store`.
2. Implement `sdk.Runtime` and `sdk.StoreAdapter` in
   `internal/extensions/<key>` and add it to `extensionRuntimes()`. A store
   without webhooks returns an empty `Change`.
3. Map the statuses in one table and test it with the store's real words.
4. Describe the stored data in `privacy.yaml` (copy WooCommerce's store
   entries) in all six languages.
5. Run the adapter through `storetest.Run` (`internal/extensions/sdk/storetest`)
   with a fake of the store: paging, a list that changes while it is read,
   changes since, one order by id and by number, a missing order, the rate
   limit. `storetest.Shop` is an example that is nothing like WooCommerce:
   words as ids, amounts in cents, a token as cursor and no webhooks.

Nothing in the model, the AI tools or the panel needs a change.

### WooCommerce

| | |
|---|---|
| Lists | Ordered by id. WooCommerce has no "after this id", so the cursor is the offset and the last id: a page starts at the last item seen and steps back when items were deleted meanwhile. |
| Fields | `_fields` asks only for what the model holds; names, addresses and notes are not sent. |
| Variations | One request per variable product (up to 200 variations); at most 20 such products a page. |
| Webhooks | `product.created`, `product.updated`, `product.deleted` and `order.deleted` besides the order and customer ones. A variation's change reads its product. |
| Statuses | WooCommerce's own and `shipped` and `delivered` of shipping plugins; a plugin's other statuses are `other`. |
| Shipments | From the shipment tracking plugins' order data (`_wc_shipment_tracking_items`). |
| Limits | The catch-up needs WooCommerce 5.8 (`modified_after`). A stock change that has no new modification time comes by webhook or with the weekly run. |

## 6. Panel and API

| | |
|---|---|
| `GET /stores`, `GET /stores/{id}` | The stores with the state of each import and the counts (`commerce.read`). |
| `POST /stores/{id}/sync` | Reads everything again (`extensions.manage`). A full run under way goes on; one asked for during a catch-up follows it at once. |
| `GET /conversations/{id}/orders` | The customer's latest 20 orders, for people who may read the conversation (`commerce.read`). `connected` is false without a store. |

`commerce.read` (migration `00233`) belongs to every role that answers
customers. The orders beside a conversation go by the conversation's
visibility, so a department sees only its own customers' orders. The team
also sees the orders of a store customer linked to the contact; the AI's
tools go by the phone number of the order alone.

The panel has the store page (`/stores/{id}`, linked from the extension's
connection), the **Orders** tab in the inbox and the switch in the AI profile
(`AISettings.lookup_groups` lists the groups a profile can turn on). They know
no extension by name: a new store appears by itself.
