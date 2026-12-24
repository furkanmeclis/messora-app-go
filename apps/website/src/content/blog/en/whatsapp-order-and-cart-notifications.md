---
title: "WhatsApp order and cart notifications for online stores"
seoTitle: "WhatsApp order and cart notifications"
description: "WhatsApp order confirmations, shipping updates and abandoned cart messages for your store: the right category, consent, timing, sample templates and WooCommerce."
date: 2026-12-23
updated: 2026-12-23
translationKey: "ecommerce-notifications"
tags: ["E-commerce", "Order notifications", "Abandoned cart"]
faq:
  - q: "Which category is an abandoned cart message?"
    a: "Marketing. Meta treats a cart reminder as marketing even if you submit it as utility, so the customer's marketing consent is needed."
  - q: "Do I need separate consent for an order confirmation?"
    a: "Order and shipping updates belong to a transaction and are not marketing. Still, say clearly at checkout that you will send updates on WhatsApp, and respect people who do not want them."
  - q: "Can I add a discount code to a shipping message?"
    a: "That makes the template marketing: it costs more and needs marketing consent. Keep updates and promotions apart."
  - q: "Can customers confirm cash-on-delivery orders on WhatsApp?"
    a: "Yes. A utility template with two quick reply buttons, one to confirm and one to cancel, suits this well."
---

After ordering, customers want to know two things: did you get my order, and when will it arrive? Answering before they ask takes work off your support team. WhatsApp is a good channel for it, as long as each message is in the right category and goes out at the right time.

## Which message is in which category?

Meta puts every template in a category, which decides both the price and the consent you need.

| Message | Category | Marketing consent |
|---|---|---|
| Order confirmation | Utility | Not needed |
| Shipped, delivered | Utility | Not needed |
| Payment pending (an order was placed) | Utility | Not needed |
| Return status | Utility | Not needed |
| Abandoned cart | **Marketing** | Needed |
| "You may also like" | **Marketing** | Needed |
| Discounts, new collection | **Marketing** | Needed |

A utility template must not promote anything and must concern the customer's own transaction. One that mixes the two counts as marketing. In most countries marketing messages cost more than utility messages, so a discount line at the end of a shipping update is an expensive one. See the [2026 WhatsApp pricing guide](/en/blog/whatsapp-pricing-2026-guide).

## Five basic notifications

### 1. Order confirmation

Send it right after the order. The order number and the total are enough.

> Hello {{1}}, we have received your order {{2}}. Total: {{3}}. We will let you know here when it ships.

### 2. Shipped

Do not send it without a tracking number and link, or the customer will ask you for them.

> {{1}}, your order {{2}} is on its way. Tracking number: {{3}}. Use the button below to follow it.

### 3. Delivered

Keep it short and say what to do if something is wrong. This is not the place for "see our new products".

> {{1}}, your order {{2}} has been delivered. If anything is wrong, reply to this message and we will help.

### 4. Payment reminder

This is for an **order** that was placed but not paid, such as a bank transfer. Send it once, within a few hours.

> Hello {{1}}, your order {{2}} is waiting for payment. You can complete it with the link below. If you have already paid, please ignore this message.

### 5. Cash-on-delivery confirmation

Add two quick reply buttons, "Confirm" and "Cancel". That way you catch mistaken and abandoned orders before you ship them.

## How to send abandoned cart messages

A cart reminder can bring sales, but done badly it costs you customers. Four rules:

1. **Only write to people who gave consent.** Typing a phone number at checkout is not marketing consent. Offer a separate box that is not ticked in advance, and check the rules of the countries you sell in.
2. **Wait a while.** A message after five minutes feels like being watched. A few hours is a sensible start; adjust it to your own results.
3. **Send it once.** Second and third reminders to someone who did not reply raise the risk of being blocked.
4. **Leave out people who bought.** Check whether the order was completed right before sending.

> Hello {{1}}, {{2}} is still in your cart. To complete your order, use the button below. Reply STOP if you do not want these messages.

Meta also limits how many marketing messages a person gets from all businesses, so some cart messages may not be delivered. See [messaging limits and quality rating](/en/blog/whatsapp-messaging-limits-and-quality-rating).

## Collect phone numbers properly

Notifications need a complete number with its country code.

- Make the phone field required at checkout and check its format.
- Say "We will send your order updates on WhatsApp".
- Use a separate box for marketing consent. Placing an order and wanting campaigns are two decisions.
- Keep e-mail notifications on for customers who do not use WhatsApp.

## Be ready for replies

Customers will write back to the number: "Can I change the address?", "An item is missing." Their message opens a 24-hour [customer service window](/en/blog/whatsapp-24-hour-customer-service-window) in which you can answer freely. Sending updates from a number nobody reads leaves a worse impression than sending none.

## What to measure

- **Delivery rate:** if it is low, the numbers are wrong.
- **"Where is my order?" questions:** they should fall if the updates work.
- **Orders from cart messages:** compare with a similar group that got no message; some customers would have come back anyway.
- **Opt-outs and blocks:** if they rise, send fewer cart messages.

## Setting it up with WooCommerce and Messora

Messora's [WooCommerce extension](/en/market/woocommerce) connects your store and adds four template drafts and four automations: order confirmation, shipped, delivered and payment reminder. The automations are switched off at first: you check the templates, send them to Meta for approval, and turn on the ones that pass. The help center has the steps: [Connecting your WooCommerce store](/en/help/woocommerce).

The extension currently follows **orders** that were placed but not paid, not unfinished **carts**. On another store platform, you can build the same flows with the API and webhooks.

## Sources

- [Meta: Template categorization](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization)
- [Meta: Per-user marketing template message limits](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/marketing-templates/per-user-limits)

The rules in this article were checked against Meta's documentation on 23 December 2026. Meta may change them. This article is not legal advice.
