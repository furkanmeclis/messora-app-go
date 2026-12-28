---
title: "Phone numbers, quality, messaging limit and display name"
seoTitle: "Phone numbers, quality and display name"
description: "Follow your numbers, quality rating, messaging limit and throughput on Messora's Numbers page, and learn how Meta approves your display name."
category: "whatsapp"
order: 2
updated: 2026-12-27
faq:
  - q: "What happens when the messaging limit is reached?"
    a: "The limit is the number of unique customers you can start conversations with outside the 24-hour window. When it is reached, campaigns switch to Waiting for limit and continue by themselves once the limit frees up. You can still reply to customers who write to you inside the window."
  - q: "Can I change my display name in Messora?"
    a: "No. The display name and business profile are managed in Meta, in WhatsApp Manager, and Meta reviews name changes. The approved name appears in the Verified name column in Messora."
  - q: "Why does the quality rating drop?"
    a: "Meta sets the quality rating from how customers reacted to your messages recently. It drops when blocks and reports increase. Avoid unwanted or too frequent marketing messages."
---

When you connect your WhatsApp Business account, its numbers arrive in Messora automatically. The **Numbers** page shows each number's quality rating, messaging limit and throughput; your display name goes through Meta's approval.

## The Numbers page

Go to **Settings → WhatsApp → Numbers**. The page has these parts:

- **WhatsApp accounts:** your connected accounts, their status (**Active**, **Error**, **Disabled**, **Disconnected**), WABA ID and last sync time.
- **Phone numbers:** every number in your accounts.
- **Send capacity per number:** shown while campaigns are sending or waiting; each number's current rate and what is left of its messaging limit.

{{shot:phone-numbers|The Numbers page with WhatsApp accounts and the phone numbers table with quality, messaging limit and throughput columns.}}

### The phone numbers table

| Column | Meaning |
|---|---|
| **Number** | The number as displayed. |
| **Verified name** | The display name Meta approved. |
| **Account** | The WhatsApp account the number belongs to. |
| **Quality** | Meta's quality rating: **High**, **Medium**, **Low** or **Unknown**. |
| **Messaging limit** | Your portfolio's messaging limit and the number's throughput level. |
| **Throughput** | How many messages per second the number can send, and when it was last checked with Meta. |

The **Default** mark next to a number shows the number used by requests and campaigns that name no sender. Use **Set default** to make another number the default.

### How the figures are kept up to date

Messora reads the quality rating, messaging limit and throughput level from Meta regularly; the change notifications Meta sends update them in between. To refresh at once, use **Sync** next to the account: numbers and templates are fetched from Meta again.

If Meta no longer accepts the account's access, the account shows the problem and a button to connect it again with Meta. Nothing can be sent from it until then.

## Quality rating

The quality rating reflects how your customers reacted to your messages recently. It drops when customers block or report you.

- **High:** all good.
- **Medium:** take care; review what you send and how often.
- **Low:** Meta may restrict the number's limit. Send less marketing and narrow your audience.

When quality drops to medium or low, an alert appears under **Alerts** on the **Overview** dashboard. With the **Campaign protection** setting you can also have running campaigns paused automatically when quality drops to a given level; see [Campaigns](/en/help/campaigns).

> **Tip:** The best way to keep quality high is to message only customers who agreed to it, with the kind of content and frequency they expect. For consent records see [Contacts and importing](/en/help/contacts-and-import).

## Messaging limit

The messaging limit is the number of **unique customers** you can start conversations with outside the 24-hour customer service window, within a rolling 24 hours. Meta sets it for your business portfolio; numbers in the same portfolio share the limit.

- Replies to a customer who wrote to you within the last 24 hours do not count against it.
- Meta raises the limit step by step while your quality stays good and your volume grows. Current tiers and conditions are on [Meta's messaging limits page](https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits).
- Meta may not report the limit of a newly connected number right away. Until it does, campaigns go to at most **250 people a day**; the rest wait and are sent the following days. Replies to customers who write to you are not affected.
- The **Pre-launch analysis** on the review step of the campaign wizard shows whether the send fits in what is left of the limit.
- When the limit is reached the campaign switches to **Waiting for limit**; messages already queued are still sent, and the campaign continues by itself once the limit frees up.

## Throughput

Each number has a throughput level set by Meta. At the standard level it can send up to 80 messages per second, at the high level up to 1,000. Messora paces sending to that ceiling; campaigns running on the same number share its capacity by priority.

## Display name

The display name is the name your customers see for your business in WhatsApp. You enter it when you add the number (for example in the **Connect with Meta** window) and Meta reviews it.

- The name must match your business and follow Meta's display name rules; generic words unrelated to your business or another brand's name are not accepted, for example.
- The approved name appears in the **Verified name** column on the **Numbers** page.
- To change the name, open WhatsApp Manager in Meta; the new name is reviewed again. The number's row shows how the review is going (for example **New name in review**). Once Meta approves the name, Messora registers the number with it by itself; you do not need to do anything.

For the detailed rules see [Meta's phone numbers documentation](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers).

## Business profile

Business profile details such as the profile photo, description, address, website and e-mail are not edited in the Messora panel at the moment. You can update them in Meta through WhatsApp Manager.

## Related guides

- [Connecting your WhatsApp Business account](/en/help/connect-whatsapp)
- [Campaigns](/en/help/campaigns)
- [Message templates](/en/help/message-templates)
