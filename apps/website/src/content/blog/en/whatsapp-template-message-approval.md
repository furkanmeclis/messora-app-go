---
title: "WhatsApp template messages: categories, examples and approval"
seoTitle: "WhatsApp template message approval"
description: "How to write a WhatsApp template message and get it approved: categories, parts, variable rules, reasons for rejection, quality and ready-to-use examples."
date: 2026-12-23
updated: 2026-12-23
translationKey: "templates"
tags: ["WhatsApp templates", "Template approval", "WhatsApp Business API"]
faq:
  - q: "How long does WhatsApp template approval take?"
    a: "Meta's documentation says a decision can take up to 24 hours. If a template is rejected you can correct it and submit it again, or appeal."
  - q: "Why was my template moved to marketing?"
    a: "A utility template with a discount, a suggestion or other promotion is classified as marketing. Approved templates are checked again as well, so the category can change later."
  - q: "How many variables can a template have?"
    a: "There is no fixed number, but it has to suit the length of the message. Variables must be in order, the text must not begin or end with one, and each needs a sample value."
  - q: "Why is a template paused?"
    a: "Because of negative feedback from recipients. Meta pauses it for 3 hours the first time and 6 hours the second; the third time it is disabled."
---

If you are the one starting a WhatsApp conversation, or the customer has not written in the last 24 hours, you can only send **template messages** that Meta has approved. Campaigns, order updates, appointment reminders and login codes all begin with a template.

A template is a message whose text was approved in advance. Parts such as the customer's name, order number or date are variables you fill in each time.

| Situation | What can you send? |
|---|---|
| The customer wrote in the last 24 hours | Free text, images and files, and templates too |
| The customer never wrote, or wrote longer ago | Approved templates only |

More on this in [The WhatsApp 24-hour rule](/en/blog/whatsapp-24-hour-customer-service-window).

## Template categories

Every template is in one of three categories. The category decides the price and what the text may contain.

### Marketing

The broadest category: campaigns, new products, cart reminders, birthday discounts, invitations. It needs the recipient's consent.

### Utility

Messages without promotion that follow something the person did or asked for, or that carry information they need: order confirmations, shipping updates, appointment reminders, invoices, changes to an account.

### Authentication

Templates that send a one-time password. They use Meta's fixed formats with a button to copy or fill in the code, and cannot contain URLs, media or emoji.

### Mixed content counts as marketing

A template with both utility and marketing content is classified as marketing. So is one whose content cannot be told, such as a single variable.

| Template text | Category |
|---|---|
| "Your order has shipped. Tracking number: {{1}}" | Utility |
| "Your order has shipped. Get 10% off your next one with CODE10" | Marketing |
| "Your appointment is tomorrow at {{1}}, see you then." | Utility |
| "{{1}}" | Marketing (unclear content) |

The difference shows on the bill: see the [2026 WhatsApp pricing guide](/en/blog/whatsapp-pricing-2026-guide).

## The parts of a template

| Part | Required? | Limits |
|---|---|---|
| Header | No | Text: up to 60 characters and 1 variable. Media: image, video or document |
| Body | Yes | Up to 1,024 characters, several variables |
| Footer | No | Up to 60 characters |
| Buttons | No | Up to 10 in total |

With more than three buttons, people see the first two and the rest under "See all options". Put the action that matters in the first two.

A quick reply such as "Stop these messages" in marketing templates gives people an easy way out. Without one, they block or report you, and that lowers your [quality rating](/en/blog/whatsapp-messaging-limits-and-quality-rating).

### Variables

Variables are numbered, like `{{1}}` and `{{2}}`, or named, like `{{first_name}}`.

- Numbers go in order: `{{3}}` cannot follow `{{1}}`.
- The template cannot begin or end with a variable.
- Both pairs of braces must be complete, with no special characters such as `#`, `$` or `%` inside.
- The number of variables must suit the length of the text.
- Every variable needs a realistic sample value.

A poor example:

> "{{1}} {{2}}, {{3}}"

A good one:

> "Hello {{1}}, your order {{2}} shipped today. Your tracking number is {{3}}. Thank you for choosing us."

## Special types

- **Limited-time offer** (marketing): shows a countdown and a code to copy.
- **Carousel** (marketing): one message with 2 to 10 cards to swipe through, each with an image or video. All cards must have the same parts.
- **One-time password** (authentication): uses Meta's own text; you choose options such as the expiry note.
- **WhatsApp Flows:** a button opens a form inside the chat, for example for bookings, applications or surveys.

## Names and languages

- Names use lower-case letters, digits and underscores: `order_shipped`, `appointment_reminder_v2`.
- The same name can exist in several languages. Each language is reviewed separately, and Meta does not translate the text for you.
- Choose names you will understand in six months. `november_sale` is better than `campaign_3`.

## Approval, step by step

1. **Create the template** in WhatsApp Manager, through the API or in your platform's builder.
2. **Add samples** for every variable and for a media header. They are part of the review.
3. **Submit it.** Its status becomes "in review".
4. **Wait for the decision**, which can take up to 24 hours.
5. **Use it** as soon as it is approved.
6. **If it is rejected, correct it or appeal.** An appeal is made in WhatsApp Manager and has to include a sample.

Do not submit templates on the day of the campaign. A few days leave time for one correction.

## Common reasons for rejection

| Reason | Example | What to do |
|---|---|---|
| Wrong variable format | `{1}`, `{{1}} {{3}}`, `{{2}}` at the end | Use double braces, keep the order, end with a sentence |
| Too many variables | 4 variables in 10 words | Write more text or use fewer variables |
| No useful sample | "test" for `{{1}}` | Use realistic values: "Anna", "SP-10482" |
| Policy violation | A prohibited product, a misleading claim | Check Meta's business and commerce policies |
| Asking for sensitive data | Full card number, password | Do not ask for it on WhatsApp |
| Duplicate | A second template with the same text | Use the first one, or change the wording |

## After approval

**The category can change.** Meta checks approved templates again and can move a utility template to marketing. It keeps working, at the marketing price. Presenting marketing as utility again and again can lead to restrictions.

**Quality is followed.** Each template is green, yellow, red or not yet known. When people react badly, it is paused for 3 hours, then for 6, and then disabled. To keep the quality up:

- Send only to people who agreed and who will care.
- Say in the first line who you are and why you are writing.
- Try a new template on a small group first.

## Examples you can adapt

### Order confirmation (utility)

> Hello {{1}}, we have received your order {{2}}. The total is {{3}}. We will let you know here when it is ready.

### Appointment reminder (utility)

> Hello {{1}}, this is a reminder of your appointment on {{2}} at {{3}}. Please let us know if you cannot come.

Buttons: "I will be there", "Change the time"

### Payment reminder (utility)

> Hello {{1}}, your invoice of {{2}} is due on {{3}}. If you have already paid, please ignore this message.

### Seasonal campaign (marketing)

> Hello {{1}}, selected items from our winter collection are 20% off. The offer runs until {{2}}, while stocks last.

Footer: "Reply STOP if you do not want these messages."

### Cart reminder (marketing)

> Hello {{1}}, the items in your cart are still waiting for you. You can complete your order with the button below.

A cart reminder is marketing, not utility. More in [Order and cart notifications for online stores](/en/blog/whatsapp-order-and-cart-notifications).

## Templates in Messora

With [Messora's template builder](/en/features/template-builder) you prepare text and media headers, buttons, variables, limited-time offers, carousels and one-time passwords, and send them to Meta from the same page. It checks the limits as you type. Approval, pauses and quality stay up to date in the panel, and approved templates are ready for [campaigns](/en/features/campaigns) and automations.

## Sources

- [Meta: Template categorization](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization)
- [Meta: Template review](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-review)
- [Meta: Template quality](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-quality)

The rules in this article were checked against Meta's documentation on 23 December 2026. Meta may change them.
