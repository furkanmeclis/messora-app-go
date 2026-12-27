---
title: "Offers: promote time-limited deals with campaigns"
seoTitle: "Time-limited offers and coupon campaigns | Messora"
description: "Create time-limited offers in Messora: discount, coupon, start and end, an image from the library; link an offer to a campaign and it stops when the offer ends."
category: "messaging"
order: 4
updated: 2026-12-27
howto:
  name: "How to create a time-limited offer in Messora"
  steps:
    - "Open Templates in the sidebar and switch to the Offers tab."
    - "Click New offer, enter the offer title and choose when it ends."
    - "Add the coupon code if there is one, the website link and the button text."
    - "Write the message or choose an approved template, add an image if you like and check the WhatsApp preview."
    - "Click Submit for review and confirm; Messora creates the offer and sends its template to Meta."
    - "Once Meta approves the template, click Start a campaign."
faq:
  - q: "What happens to a campaign when its offer ends?"
    a: "When the offer reaches its end or is ended by hand, the campaigns linked to it that are still sending are paused and the remaining recipients get no message. A new campaign cannot start with an ended offer."
  - q: "Does WhatsApp show the countdown with every template?"
    a: "No. Only Meta's limited-time offer templates show the countdown. With a normal marketing template, the offer's details reach the message through placeholders and the image header."
  - q: "How long can the coupon code be?"
    a: "At most 15 characters for a limited-time offer; this is WhatsApp's limit."
---

An offer is a time-limited deal your campaigns promote: a discount, a coupon code, a start and an end. When you link an offer to a campaign, the campaign uses the offer's end, coupon and image, and it stops by itself when the offer ends.

## What an offer is for

An offer keeps these details in one place:

| Field | Meaning |
|---|---|
| **Title** | The offer's name, shown above the countdown (required; at most 16 characters for a limited-time offer, which is WhatsApp's limit) |
| **Discount** | For example "25% off" (at most 60 characters) |
| **Coupon code** | The code the customer copies (at most 15 characters for a limited-time offer) |
| **Starts** and **Ends** | When the offer is valid; the end must be after the start |
| **Product or service** | What the offer is about |
| **Description** | Longer text |
| **Image** | The image at the top of the message, chosen from the library |
| **Website link** | The web page the customer goes to |
| **Template** | The message template the offer is meant for |

You can use the same offer in several campaigns. Change the end, coupon or image in one place and the linked campaigns use the new values.

## The Offers page

Offers live next to templates: open **Templates** in the sidebar and switch to the **Offers** tab.

{{shot:offers|The offers list: each offer's title, status, start and end, coupon code and linked template.}}

The list shows each offer's status:

- **Draft**: saved but not published; it never becomes active on its own.
- **Scheduled**: published, waiting for its start.
- **Active**: between its start and end.
- **Ended**: its end has passed or it was ended by hand. An ended offer cannot be reopened.

Statuses move with the clock. The list also shows each linked template's **Meta approval**; an offer whose template is approved has a **Start a campaign** action. To end an offer early, use the end action in the list; the campaigns linked to it are paused.

## Creating an offer

**New offer** opens one page: the form on the left, the **WhatsApp preview** on the right. Messora creates the offer and its WhatsApp template together.

1. On the **Offers** tab, click **New offer**.
2. Under **The offer**, enter the **Offer title** (at most 16 characters) and choose when it **Ends**. **Tonight**, **In 3 days**, **In a week** and **In 2 weeks** set the end with one click.
3. Under **Coupon and link**, enter the **Coupon code (optional)**; codes you used recently are one click away. Add the **Website link** and the **Button text**.
4. Under **Message**, choose one:
   - **Write a new message**: write the **Message text** (at most 600 characters) and add an **Image (optional)**. For a value that differs per customer, such as the first name, add `{{1}}` and give an example.
   - **Use an approved template**: offered when you have an approved limited-time offer template. No review is needed.
   - If you work with departments, a new message also has the section **Departments**: choose which departments may use the template. If you choose none, only owners and admins see it.
5. **Advanced options** hold the template name and language, the start, the discount, product and description, a text header instead of an image, and **Save as a draft (not active yet)**. You can leave them as they are.
6. Click **Submit for review** and confirm. With an approved template the button is **Create offer**.

Meta reviews new templates, usually within 30 minutes and at most 48 hours. The page shows the result; **Check the status again** refreshes it. Once the template is approved, **Start a campaign** opens the campaign wizard with the offer and its template filled in.

To change an offer later, use the edit button in the list. The dialog holds all of the offer's fields.

### An image from the library

The image comes from the media library: pick one there, or upload a new one from your computer. WhatsApp accepts JPEG and PNG images of at most 5 MB. See [Media library](/en/help/media-library).

> **Note:** If you try to delete a library image that an offer which has not ended still uses, Messora warns you; if you delete it anyway, sends with that image fail.

## Using the offer in a campaign

The shortest way is **Start a campaign** on the offer. In a campaign you create yourself, choose the offer in the **Offer** field. How it is used depends on the campaign's template:

- **Limited-time offer template:** WhatsApp shows the countdown to the offer's end and the coupon code. Unless the campaign sets its own coupon, the offer's coupon is used; an empty image header takes the offer's image. WhatsApp Web and the desktop app show that this offer type is not supported there.
- **Normal marketing template:** the offer's image fills an empty image header. In variable values you can use the placeholders `{{offer_title}}`, `{{offer_discount}}`, `{{offer_coupon}}`, `{{offer_ends}}`, `{{offer_url}}`, `{{offer_product}}` and `{{offer_description}}`. The countdown only appears with limited-time offer templates.

If the offer ends while a campaign is sending, the campaign is paused and the remaining recipients wait. A campaign cannot be created, started or resumed with an ended offer. For campaigns see [Campaigns](/en/help/campaigns); for template types see [Message templates](/en/help/message-templates).

> **Tip:** Limited-time offer templates are always in the marketing category and need Meta's approval. Make sure the template is approved before you schedule the campaign.

## The AI assistant and search

Offers also appear elsewhere in the panel:

- **Command palette** (⌘K / Ctrl+K): find offers by name, or open a new one with the **Create an offer** quick action. See [Search and the command palette](/en/help/search-command-palette).
- **AI assistant**: if your plan includes the template tools, the assistant can list offers, fetch an offer's details, and create and update offers after you approve. See [AI assistant](/en/help/ai-assistant).

Deleting an offer does not affect campaigns that used it before; they keep their own values and nothing is sent again.
