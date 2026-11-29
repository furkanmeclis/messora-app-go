---
title: "Offers: promote time-limited deals with campaigns"
seoTitle: "Time-limited offers and coupon campaigns | Messora"
description: "Create time-limited offers in Messora: discount, coupon, start and end, an image from the library; link an offer to a campaign and it stops when the offer ends."
category: "messaging"
order: 4
updated: 2026-11-29
howto:
  name: "How to create a time-limited offer in Messora"
  steps:
    - "Open Templates in the sidebar and switch to the Offers tab."
    - "Click New offer and enter the title, discount, coupon code, start and end."
    - "Give the image as an https address or pick it from the media library."
    - "Choose the template the offer is meant for and check the preview."
    - "Tick Publish so the offer is active between its dates, then click Create offer."
    - "When you create a campaign, choose this offer in the Offer field."
faq:
  - q: "What happens to a campaign when its offer ends?"
    a: "When the offer reaches its end or is ended by hand, the campaigns linked to it that are still sending are paused and the remaining recipients get no message. A new campaign cannot start with an ended offer."
  - q: "Does WhatsApp show the countdown with every template?"
    a: "No. Only Meta's limited-time offer templates show the countdown. With a normal marketing template, the offer's details reach the message through placeholders and the image header."
  - q: "How long can the coupon code be?"
    a: "The coupon code can be up to 20 characters. If the offer is used with a limited-time offer template, WhatsApp's rule limits it to 15 characters."
---

An offer is a time-limited deal your campaigns promote: a discount, a coupon code, a start and an end. When you link an offer to a campaign, the campaign uses the offer's end, coupon and image, and it stops by itself when the offer ends.

## What an offer is for

An offer keeps these details in one place:

| Field | Meaning |
|---|---|
| **Title** | The offer's name (required, at most 120 characters) |
| **Discount** | For example "25% off" (at most 60 characters) |
| **Coupon code** | The code the customer copies (at most 20 characters; 15 with limited-time offer templates) |
| **Starts** and **Ends** | When the offer is valid; the end must be after the start |
| **Product or service** | What the offer is about |
| **Description** | Longer text |
| **Image (https)** | A public image address, or an image chosen from the library |
| **Offer page** | The web page the customer goes to |
| **Template** | The message template the offer is meant for |

You can use the same offer in several campaigns. Change the dates, coupon or image in one place and the linked campaigns use the new values.

## The Offers page

Offers live next to templates: open **Templates** in the sidebar and switch to the **Offers** tab.

{{shot:offers|The offers list: each offer's title, status, start and end, coupon code and linked template.}}

The list shows each offer's status:

- **Draft**: saved but not published; it never becomes active on its own.
- **Scheduled**: published, waiting for its start.
- **Active**: between its start and end.
- **Ended**: its end has passed or it was ended by hand. An ended offer cannot be reopened.

Statuses move with the clock. To end an offer early, use the end action in the list; the campaigns linked to it are paused.

## Creating an offer

1. On the **Offers** tab, click **New offer**.
2. Fill in **Title**, **Discount** and **Coupon code**.
3. Choose **Starts** and **Ends**.
4. Optionally add **Product or service**, **Description** and **Offer page**.
5. Add the image (see below).
6. Choose the template the offer is meant for from **Template**. Limited-time offer templates are tagged "countdown" in the list.
7. If the offer should be active between its dates, tick **Publish (active between start and end)**; otherwise it stays a draft.
8. Click **Create offer**.

The **Preview** next to the form shows how the message looks on WhatsApp.

### An image from the library

There are two ways to add the image: type a public address into **Image (https)**, or pick an image with the **Library** picker. The picker only offers JPEG and PNG images, which WhatsApp accepts, and checks the limits (at most 5 MB, at most 4096 pixels on an edge) when you use the file. You can also upload a new image from your computer and save it to the library at the same time. See [Media library](/en/help/media-library).

> **Note:** If you try to delete a library image that an offer which has not ended still uses, Messora warns you; if you delete it anyway, sends with that image fail.

## Using the offer in a campaign

When you create a campaign, choose the offer in the **Offer** field. How it is used depends on the campaign's template:

- **Limited-time offer template:** WhatsApp shows the countdown to the offer's end and the coupon code. Unless the campaign sets its own coupon, the offer's coupon is used; an empty image header takes the offer's image. WhatsApp Web and the desktop app show that this offer type is not supported there.
- **Normal marketing template:** the offer's image fills an empty image header. In variable values you can use the placeholders `{{offer_title}}`, `{{offer_discount}}`, `{{offer_coupon}}`, `{{offer_ends}}`, `{{offer_url}}`, `{{offer_product}}` and `{{offer_description}}`. The countdown only appears with limited-time offer templates.

If the offer ends while a campaign is sending, the campaign is paused and the remaining recipients wait. A campaign cannot be created, started or resumed with an ended offer. For campaigns see [Campaigns](/en/help/campaigns); for template types see [Message templates](/en/help/message-templates).

> **Tip:** Limited-time offer templates are always in the marketing category and need Meta's approval. Make sure the template is approved before you schedule the campaign.

## The AI assistant and search

Offers also appear elsewhere in the panel:

- **Command palette** (⌘K / Ctrl+K): find offers by name, or open a new one with the **Create an offer** quick action. See [Search and the command palette](/en/help/search-command-palette).
- **AI assistant**: if your plan includes the template tools, the assistant can list offers, fetch an offer's details, and create and update offers after you approve. See [AI assistant](/en/help/ai-assistant).

Deleting an offer does not affect campaigns that used it before; they keep their own values and nothing is sent again.
