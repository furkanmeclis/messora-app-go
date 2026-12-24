---
title: "The WhatsApp 24-hour rule: how the customer service window works"
seoTitle: "The WhatsApp 24-hour rule explained"
description: "The 24-hour rule of the WhatsApp Business API: when the window opens, what you can send, what to do once it closes, what is charged and how to organise a team."
date: 2026-12-23
updated: 2026-12-23
translationKey: "service-window"
tags: ["24-hour rule", "Customer service", "WhatsApp Business API"]
faq:
  - q: "When does the 24-hour window start?"
    a: "When the customer sends you a message. Each new message from the customer starts the time again; messages you send do not extend it."
  - q: "Can I write to a customer after the window has closed?"
    a: "Yes, but only with a template Meta has approved. If the customer replies to it, a new window opens."
  - q: "Does sending a template open the window?"
    a: "No. Only a message from the customer opens it."
  - q: "Are replies inside the window free?"
    a: "Since 1 October 2026 the first 1,000 service messages of each business number are free every month. Messages above that are charged."
---

"Why can't I write to this customer?" is one of the most common questions from teams on the WhatsApp Business API. The answer is nearly always the **24-hour customer service window**. The rule is simple, but it shapes how you organise the day.

## The rule in one sentence

When a customer writes to you, a 24-hour window opens. During it you can reply freely; after it you can only send an **approved template**.

Every message from the customer starts the time again. If someone writes at 10:00 on Monday and once more at 16:00, the window stays open until 16:00 on Tuesday. The messages you send make no difference.

## What can you send, and when?

| Message | Window open | Window closed |
|---|---|---|
| Free text | Yes | No |
| Image, video, document, audio | Yes | Only in a template's header (not audio) |
| Utility template (order, appointment) | Yes | Yes |
| Marketing template | Yes | Yes, with consent |

The WhatsApp Business **app** has no such rule; it applies to the API only. We compare the two in [WhatsApp Business app or API?](/en/blog/whatsapp-business-app-vs-api)

## Are messages inside the window charged?

Meta counts your free-form replies as **service messages**. Since 1 October 2026:

- The first **1,000 service messages** of each business number are free every month. What you do not use does not carry over.
- Service messages above that are charged.
- Utility templates sent inside an open window are charged too.

For figures and worked examples, see our [2026 WhatsApp pricing guide](/en/blog/whatsapp-pricing-2026-guide).

## Customers who come from an ad

When someone arrives from a click-to-WhatsApp ad on an Android or iOS phone and you answer within the customer service window, a **free entry point** window opens as well. That is about what you pay. The 24-hour rule for free text still applies. More in [Click-to-WhatsApp ads](/en/blog/click-to-whatsapp-ads).

## What if the window has closed?

### 1. Use the right template

A short, clear template is enough to pick up an unfinished conversation:

> Hello {{1}}, we have an answer to your question about {{2}}. Reply to this message to continue.

When the customer replies, a new window opens and you can write freely. Do not add a discount or a suggestion, or Meta will classify the template as marketing. The rules are in [Template messages and approval](/en/blog/whatsapp-template-message-approval).

### 2. Prepare it in advance

Approval can take up to 24 hours, so writing a template after the conversation has closed is too late. Keep at least one "we have an answer" and one "we need more information" template approved.

### 3. Do not insist

If the customer does not reply to the template, do not send it every day. Blocks and reports lower the template's [quality rating](/en/blog/whatsapp-messaging-limits-and-quality-rating).

## Organising the team around the window

**Put the ones running out first.** Look at the time left in the window, not only at the order of arrival.

**Give every conversation an owner.** The conversation nobody has taken is the one whose window you miss.

**Ask for everything at once.** Instead of "What is your order number?" and two hours later "And your address?", ask for both together.

**Plan for Friday evening.** A customer who writes at 18:00 on Friday has a window until 18:00 on Saturday. If you are closed at the weekend, you will need a template on Monday morning. A short automatic reply outside business hours can say when you will be back.

**Do not try to keep the window open.** Only the customer's message extends it. "Are you still there?" extends nothing and tires people.

## Three common mistakes

1. **"I sent a template, so I can write for 24 hours."** No. The customer has to reply first.
2. **"The window closes at the end of the day."** No. It closes exactly 24 hours after the customer's last message.
3. **"I can send campaigns while the window is open."** The window does not replace marketing consent. Asking a question is not asking for campaigns.

## The window in Messora

Messora's [team inbox](/en/features/team-inbox) shows at the top of every conversation until when the window is open. Once it closes, the reply box points you to a template. With the **Window closing** trigger you can build an automation that warns your team before an unanswered customer's time runs out.

## Sources

- [Meta: Sending messages, customer service windows](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages)
- [Meta: Pricing on the WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)

The rules in this article were checked against Meta's documentation on 23 December 2026. Meta may change them.
