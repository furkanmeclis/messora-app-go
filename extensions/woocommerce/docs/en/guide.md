# WooCommerce extension

Connect your WooCommerce stores to Messora. Orders and customers from the store start your WhatsApp automations, and automation steps can write back to the order.

## Before you start

- The store must be reachable from the internet at an **https** address, with WooCommerce's REST API enabled (the default) and **pretty permalinks** (Settings → Permalinks: anything but "Plain").
- You need an administrator account in WordPress (or a shop manager who may create REST API keys).
- A security plugin or firewall must let Messora reach `/wp-json/wc/v3/` and let your store send webhooks to `https://extensions.messora.tech`.

## Connect a store

1. **Market → WooCommerce → Install**, accept the data declaration.
2. **Connect**, enter the store address and **Continue to approval**.
3. Your store asks you to sign in and shows *Messora would like to connect to your store* with **Read/Write** access. Click **Approve**.
4. You come back to Messora; the connection turns **Connected** within a few seconds. Messora creates its webhooks in your store (WooCommerce → Settings → Advanced → Webhooks, named "Messora …").

Several stores? Click **Connect** again for each one. Every automation can use one store or all of them.

### Entering keys by hand

If the approval page does not work (some hosts block it), create a key yourself: **WooCommerce → Settings → Advanced → REST API → Add key**, user an administrator, permission **Read/Write**. In Messora choose **Enter keys manually instead** and paste the consumer key (`ck_…`) and secret (`cs_…`).

## Automations

### Triggers

| Trigger | When |
|---|---|
| **Order created** | A new order is placed. |
| **Order status changed** | An order moves to another status. Pick one (Processing, Completed, Cancelled …) or any. *Shipped* and *Delivered* exist only if a plugin adds these statuses. |
| **Payment still pending** | One hour after an order was placed it is still *Pending payment* or *On hold* (for example an unfinished bank transfer). Checked once per order. |
| **Customer created** | A customer account is created. |

Only orders and customers with a **phone number** reach automations: the billing phone becomes the contact's WhatsApp number (with the billing country's calling code when it has none). An existing contact with that number is reused.

Use the order's details in messages and template variables: `{{event:order_number}}`, `{{event:total}}`, `{{event:currency}}`, `{{event:items}}`, `{{event:status}}`, `{{event:payment_url}}`, `{{event:first_name}}`, `{{event:store_name}}` and more (the editor lists them). `{{event:tracking_number}}` and `{{event:tracking_url}}` are filled when a shipment tracking plugin stores them on the order. In conditions use `event.data.<name>`, for example `event.data.payment_method`.

### Steps

| Step | Does |
|---|---|
| **Add order note** | Adds a note to the order that started the run. As a *note to the customer*, WooCommerce e-mails it to them. |
| **Update order status** | Sets the order's status. |

The step's result is logged by Messora; the run does not wait for it.

## Products and orders

After a store is connected, Messora reads its products and the orders of the last 180 days. This runs in the background, page by page and within 60 requests a minute, so a large catalogue can take an hour or longer. Afterwards webhooks bring every change at once, and Messora checks every 15 minutes for changes a webhook missed. Once a week it reads all products again and removes the ones your store no longer has.

Of an order Messora keeps the number, status, products, totals, payment method, tracking and the phone number, for two years at most. It does not keep names, addresses or notes with the order.

Changes between two checks need WooCommerce 5.8 or newer; with an older version every check reads the whole list.

**Store page** on the connection shows how this goes: the last update, how many products and orders are stored, and any error. **Sync again** there reads everything again. In the inbox, the **Orders** tab beside a conversation shows that customer's orders.

### Answers from the AI

Turn on **Lookups → Online store** in the AI profile. The AI can then answer questions such as "Where is my order?" or "Is this in stock in size M?":

- An order is given only when its phone number is the one the customer writes from. For any other order the AI says that it cannot share it and offers a person of your team.
- The AI only reads. It cannot cancel, change or refund an order.
- When your store does not answer, the AI does not guess: it uses the order as Messora last read it or hands the conversation over.
- Hidden and unpublished products are not offered.

## Ready-made messages

Installing adds four WhatsApp template **drafts** and four automations that use them. The automations start **disabled**:

| Automation | Starts on | Sends |
|---|---|---|
| Order confirmation | a new order | `woo_order_confirmation`, then adds a note to the order |
| Order shipped | status "Shipped" | `woo_order_shipped` with the tracking number |
| Order delivered | status "Delivered" | `woo_order_delivered` |
| Payment reminder | an order still unpaid an hour later | `woo_payment_reminder` with the payment link |

Messora sends nothing to Meta when you install. Review each draft in **Templates**, change it if you like and submit it; Meta approves it before it can be sent. Once a template is approved, open its automation and switch it on.

"Shipped" and "Delivered" are not WooCommerce's own statuses. A shipping or order status plugin adds them. If your store uses other statuses, choose them in the automation's trigger. The shipped message fills the tracking number from the Shipment Tracking plugin; without one it says the number follows shortly.

Each automation runs for every connected store. To use one for a single store, choose the store in its trigger. Removing the extension deletes the drafts you have not changed and the automations you have not changed, switched on or run; the others stay.

## Health and problems

Messora checks every store every five minutes. The connection shows **Problem** with the reason when the keys stop working (revoked or the user lost rights), the store cannot be reached, or the store answers with errors. **Check** retries at once and recreates missing webhooks. WooCommerce disables a webhook after many failed deliveries; a check recreates it.

## Removing

Removing a connection (or the extension) deletes Messora's webhooks from the store and the stored keys. **WooCommerce does not let an app revoke its own key**: delete it in **WooCommerce → Settings → Advanced → REST API** (the key named "Messora …"). Contacts created from orders stay in your workspace.

## Data

See the data declaration on the extension's page: what the store sends to Messora, what Messora writes to the store and what is stored.
