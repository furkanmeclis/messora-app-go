---
title: "Connecting your WooCommerce store to WhatsApp"
seoTitle: "WooCommerce WhatsApp integration: order messages | Messora"
description: "Connect your WooCommerce store to Messora and send order confirmations, shipping and delivery updates and payment reminders on WhatsApp automatically."
category: "developers"
order: 3
updated: 2026-12-24
howto:
  name: "How to connect a WooCommerce store to Messora"
  steps:
    - "Open WooCommerce in the Market, install it and accept the privacy declaration."
    - "Click Connect, enter your store's address and choose Continue to approval."
    - "Sign in to your store and approve the access."
    - "Check the WooCommerce drafts on the Templates page and send them to Meta for approval."
    - "Once a template is approved, turn on its automation."
faq:
  - q: "Can I connect more than one store?"
    a: "Yes. Click Connect again for each store. An automation can run for one store or for all of them."
  - q: "Are messages sent for orders without a phone number?"
    a: "No. Only orders and customers with a billing phone number reach your automations."
  - q: "Can the AI tell somebody about another person's order?"
    a: "No. Order details go only to a customer who writes from the phone number the order was placed with. Otherwise the AI says that it cannot share them and offers a person."
  - q: "Do messages start going out right after installing?"
    a: "No. The automations are switched off and the templates are drafts. Messages go out once Meta has approved the template and you have turned the automation on."
---

The WooCommerce extension connects your store's orders and customers to WhatsApp automations. A new order, a status change or an unpaid order can start an automation.

## Before you start

- Your store must open over **https**, and **Settings → Permalinks** in WordPress must be set to anything but "Plain".
- You need an administrator account in WordPress.
- A security plugin or firewall must allow access to your store's `/wp-json/wc/v3/` address and webhooks to `https://extensions.messora.tech`.

## Connecting the store

1. Click **Install** on **Market → WooCommerce**.
2. Click **Connect**, enter the store's address and choose **Continue to approval**.
3. Your store asks you to sign in and approve Read/Write access.
4. You come back to Messora, and within a few seconds the connection is **Connected**.

If the approval page does not open, choose **Enter keys manually instead**. Create the key in WooCommerce under **Settings → Advanced → REST API → Add key**, with **Read/Write** permission.

## Products and orders

Once the store is connected, Messora reads your products and the orders of the last 180 days. Your store's webhooks and a check every 15 minutes bring later changes.

**Store page** on the connection shows how the import goes: the last update, the number of products and orders, and any error with its reason. **Sync again** reads all products and recent orders from the start. Everyone can see the page; syncing again needs the permission to manage extensions.

When you open a conversation, the **Orders** tab of the panel on the right shows that customer's latest 20 orders with their products, payment and shipment tracking.

### The AI can look things up in your store

Turn on **Lookups → Online store** in your [AI profile](/en/help/ai-agents), and the AI answers questions such as "Where is my order?" or "Do you have this in L?" with what your store says.

- Order details are shared only with the phone number the order was placed with.
- The AI only reads. It cannot cancel, refund or change an order.
- If it cannot reach the information, it does not guess; it hands the conversation to your team.

## Ready-made messages

Installing adds four template drafts and four automations that are switched off:

| Automation | When |
|---|---|
| Order confirmation | A new order arrives |
| Shipped | The order gets the "Shipped" status |
| Delivered | The order gets the "Delivered" status |
| Payment reminder | It is still unpaid after an hour |

Open the drafts on the **Templates** page, check the text and send them for approval ([Message templates](/en/help/message-templates)). Then open the automation of an approved template and switch it to **Active** ([Automations](/en/help/automations)).

> **Note:** "Shipped" and "Delivered" are not WooCommerce's own statuses; a shipping or order status plugin adds them. If your store uses other statuses, choose those in the trigger.

## Your own automation

The triggers are **Order created**, **Order status changed**, **Payment still pending** and **Customer created**. Use order details in your messages, such as `{{event:order_number}}`, `{{event:total}}`, `{{event:items}}` and `{{event:payment_url}}`. Steps can write back to the store too: **Add order note** and **Update order status**.

Marketing messages need the customer's consent. Do not mix an order or shipping update with a promotion in one template; Meta classifies such a template as marketing.

## Troubleshooting

Messora checks every store every five minutes. If a connection shows **Problem**, the reason is next to it: a revoked key, a store that cannot be reached, or an error the store returned. Fix it and click **Check**; missing webhooks are created again too. Errors of the product and order import are on the store page; Messora tries again by itself.

## Removing

Removing the connection deletes Messora's webhooks from the store and the stored keys, products and orders from Messora. You have to delete the WooCommerce key yourself: **WooCommerce → Settings → Advanced → REST API**, its name starts with "Messora". Contacts created from orders stay in your workspace.

## Related articles

- [Market](/en/help/market)
- [Order and cart notifications for online stores](/en/blog/whatsapp-order-and-cart-notifications)
