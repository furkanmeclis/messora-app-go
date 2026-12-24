---
title: "WhatsApp messaging limits and quality rating: how to raise and protect them"
seoTitle: "WhatsApp messaging limits and quality"
description: "What is the WhatsApp messaging limit, and how do you go from 250 to 2,000 and beyond? Template quality, pausing, per-user marketing limits and good habits."
date: 2026-12-23
updated: 2026-12-23
translationKey: "limits-quality"
tags: ["Messaging limits", "Quality rating", "WhatsApp Business API"]
faq:
  - q: "How many people can a new business message per day?"
    a: "A new business portfolio can send templates to 250 different people in a moving 24-hour period, outside the customer service window. Replies inside the window do not count."
  - q: "Does adding a second number double my limit?"
    a: "No. The limit belongs to the business portfolio, and all of its numbers share it."
  - q: "Does replying to customers use up my limit?"
    a: "No. The limit only counts the different people you message outside the customer service window."
  - q: "What does error 131049 mean?"
    a: "Meta chose not to deliver the message because of how many marketing messages the person receives. Wait at least 24 hours before trying the same person again."
---

You prepared a campaign for 5,000 people, and only some of the messages went out. Often nothing is broken: you have met Meta's **messaging limit**. This article explains what the limit counts, how it goes up, and how it relates to template quality.

New to the API? Start with [What is the WhatsApp Business API?](/en/what-is-whatsapp-business-api)

## What does the limit count?

It is the number of **different people** you can message **outside** the customer service window in a **moving 24-hour period**. Three details matter:

- **It counts people, not messages.** Two templates to the same person do not use up two people.
- **It counts the last 24 hours, not the calendar day.** Nothing resets at midnight.
- **Replies do not count.** Once a customer writes to you, your answers inside the [24-hour window](/en/blog/whatsapp-24-hour-customer-service-window) are outside the limit.

The limit belongs to the **business portfolio**, not to a number. Every number in the portfolio shares it, so adding a number gives you no extra capacity.

## The levels

| Level | Different people in 24 hours |
|---|---|
| Start | 250 |
| 1 | 2,000 |
| 2 | 10,000 |
| 3 | 100,000 |
| 4 | Unlimited |

### From 250 to 2,000

According to Meta's documentation, one of these is enough:

1. **Business verification.** Verify your Meta Business portfolio with your company's documents.
2. **Verification through a partner.** Some solution partners can take you through it.
3. **Good sending.** Have 2,000 messages delivered outside the window within 30 days, using high-quality templates.

For most businesses the first is the most predictable. Start weeks before your campaign, so there is time if a document needs correcting.

### Beyond 2,000

Further increases are automatic, and depend partly on the quality of your messages and on how much of your current limit you use. A business that writes to a few hundred people a week will not drift up to 100,000. You get there with regular, relevant sending that really uses the limit.

## What is the quality rating?

Meta gives every template a quality state:

| State | Meaning |
|---|---|
| Green | High quality |
| Yellow | Medium quality; take care |
| Red | Low quality; it may be paused |
| Unknown | Not enough data yet |

People's reactions decide it: blocks, reports and lack of interest bring it down. A technically correct message is not enough. The person has to expect it.

### What happens when quality drops?

A template that gets negative feedback is **paused**: for 3 hours the first time and 6 hours the second. The third time it is disabled. Attempts with a paused template are not charged and do not count towards your limit, but your campaign stops halfway.

With templates that are new, recently unpaused or not green, Meta may first **hold back** some of the messages. If the first recipients react well, the rest go out; if not, the held messages are dropped. So do not leave a large campaign with a brand-new template to the last minute.

## The per-person marketing limit

A marketing message can stay undelivered even when you have limit left. Meta also limits how many marketing messages a person receives from **all businesses**, and does not publish the number. Such a message comes back with error `131049`.

- Wait at least 24 hours before trying the same person again. Retrying at once changes nothing.
- Marketing messages sent inside an open customer service window do not count towards this limit.
- Marketing templates are currently not delivered to US numbers (+1).

## Growing and protecting your limit

### Start from a list with consent

Nothing lowers quality faster than a bought or forgotten list. Write only to people who agreed to hear from you, and check the marketing rules of the countries you send to.

### Send to the most interested people first

Try a new template on people who recently bought from you or wrote to you. Their good reaction clears the way for the rest.

### Spread a large list over days

With a limit of 2,000 and a list of 6,000, plan at least three days. Leave room for that day's order and appointment messages: outside the window, they use the same limit.

### Make leaving easy

Show a clear way to opt out. People who cannot leave easily will block you, and that costs you quality.

### Watch the frequency

Know how many marketing messages a person gets from you each week. If reads and replies fall while opt-outs rise, send less.

## A short checklist before a campaign

1. Look up your portfolio's current limit in WhatsApp Manager.
2. Work out how many people you messaged outside the window in the last 24 hours.
3. Check the template's quality. If it is yellow, review the text and the audience.
4. Leave out people who opted out or never gave consent.
5. Start with a small group and watch the results for a few hours.

## What Messora does

Before you start a campaign in Messora, the forecast shows whether it fits your messaging limit and how long it will take. With **campaign protection** on, a campaign stops by itself if Meta pauses its template. More on the [campaigns](/en/features/campaigns) page.

## Sources

- [Meta: Messaging limits](https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits)
- [Meta: Template quality, pausing and pacing](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-quality)
- [Meta: Per-user marketing template message limits](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/marketing-templates/per-user-limits)

The rules in this article were checked against Meta's documentation on 23 December 2026. Meta may change them.
