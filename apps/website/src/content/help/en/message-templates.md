---
title: "Message templates: building, variables and Meta approval"
seoTitle: "Creating WhatsApp message templates"
description: "Build WhatsApp templates in Messora's template builder: categories, components, variable examples, a media header from the library and Meta's approval statuses."
category: "messaging"
order: 1
updated: 2026-12-25
howto:
  name: "How to create a WhatsApp message template in Messora and submit it for approval"
  steps:
    - "On the Templates page click New template."
    - "Choose the account, template type, category, name and language."
    - "Add a header if you like; for an image, video or document header upload a sample file or pick one from the library."
    - "Write the message body and insert variables with Add variable."
    - "Enter an example value for every variable."
    - "Add a footer and buttons if you like, and check the preview."
    - "Click Submit for review and follow the template's status in the Templates list."
faq:
  - q: "How long does template approval take?"
    a: "Meta makes the decision; most templates are decided quickly, some take longer. When the status changes, the list in Messora updates by itself."
  - q: "Why was my template rejected?"
    a: "Meta's reason is shown next to the template. The most common causes are the wrong category, missing or unsuitable example values and text that breaks Meta's content rules. Fix it and submit it as a new template."
  - q: "Can I use templates I created in Meta Business Suite?"
    a: "Yes. Click Sync from Meta on the Templates page; the templates in your account are brought into Messora."
---

When you start the conversation on WhatsApp, or the customer has not written to you in the last 24 hours, you can only send **templates** approved by Meta. Messora's template builder lets you build a template step by step, checks Meta's limits as you type and previews how it looks in WhatsApp.

## The Templates page

Open **Templates** in the sidebar. The list shows each template's name, language, category, status and quality.

{{shot:templates-list|The templates list with each template's category, language, status and quality.}}

- Narrow the list with the **Account**, **Status**, **Category**, **Language** and **Header** filters.
- **Sync from Meta** fetches templates you created in Meta, or whose status changed, again.
- **Details** shows a template's variables and examples; **Use in a campaign** starts preparing a new campaign with that template.
- **Template drafts** holds drafts you created from the sector guide that have not been sent to Meta yet. Use **Open in builder**, check them and submit them for approval.

Deleting a template also deletes that language version in Meta. Campaigns that use it can no longer start, and Meta does not let you reuse the name for 30 days.

## Categories

| Category | For |
|---|---|
| **Marketing** | Campaigns, offers, announcements, re-engagement. |
| **Utility** | Messages about the customer's own transaction: orders, shipping, appointments, account updates. |
| **Authentication** | One-time verification codes. |

The category decides Meta's price and the consent rules. Meta may classify a utility template with marketing content as marketing.

## Creating a new template

Click **New template**. The builder shows the fields and the template's **Preview** side by side.

{{shot:template-builder|The template builder with its fields and a WhatsApp-style preview of the template.}}

### 1. Type, category and language

- **Account:** the WhatsApp account the template belongs to.
- **Template type:** **Standard** (header, body, footer and up to 10 buttons), **Carousel** (marketing: one message and 2–10 swipeable cards), **Limited-time offer** (marketing: countdown and coupon) or **One-time password** (verification codes with a copy or autofill button).
- **Category** and **Language** (e.g. `tr` or `en_US`).
- **Name:** lower-case letters, digits and underscores, e.g. `order_status`.
- **Departments:** with departments on, which of them may use the template. If you choose none, only owners and admins see it. See [Departments](/en/help/departments).

### 2. Header

Optional: **Text**, **Image**, **Video**, **Document** or **Location**. A text header has up to 60 characters and one variable.

An image, video or document header needs a **sample file** for Meta's review (JPEG/PNG, MP4 or PDF). Pick it from your computer on the **Upload** tab, or from your team's media library on the **Library** tab. If you tick **Save to library** while uploading, the file can be reused in later templates and campaigns. See [Media library](/en/help/media-library).

> **Note:** If you connected the account with your own Meta app, the account needs its App ID saved to create templates with a media header.

### 3. Message body and variables

The body is required and has up to 1024 characters. Variables come in two formats:

- **Numbered:** `{{1}}`, `{{2}}` … in order, without gaps.
- **Named:** such as `{{first_name}}`, `{{order_id}}`, with lower-case letters, digits and underscores.

**Add variable** adds the next variable to the body. Under **Example values** enter a realistic example for every variable; Meta reviews the template with them. The preview shows the examples in place of the variables.

Meta rejects texts that start or end with a variable, or that are very short for the number of variables in them. The builder says so under the body while you type and names the variable.

Example: for `Hello {{1}}, your order {{2}} has shipped.` the examples could be `Emma` and `12345`.

You can use WhatsApp formatting: `*bold*`, `_italic_`, `~strikethrough~`.

### 4. Footer and buttons

- **Footer:** optional small text under the message, up to 60 characters, no variables.
- **Buttons:** up to 10. Types: **Quick reply**, **Website**, **Call number**, **Copy code**, **WhatsApp call** and **Flow**. Only the types allowed in the chosen category are offered. Quick replies stay together, before or after the other buttons. A website address may end in one variable (e.g. `https://shop.example/{{1}}`); enter a full example address for it.

The builder checks Meta's limits as you type; when something is wrong you see "Some fields need attention." and an explanation under the field.

### 5. Submit for approval

Click **Submit for review**. The template is sent to Meta and appears in the list as **Pending**.

## Approval statuses and quality

| Status | Meaning |
|---|---|
| **Pending** | Meta is reviewing it. |
| **Approved** | Usable in the inbox, campaigns and automations. |
| **Rejected** | Meta did not accept it; the reason is shown next to the template. **Correct and resubmit** opens a copy under a new, free name; it is not submitted while nothing but the name has changed. |
| **Paused** | Meta stopped the template for a while because of negative customer feedback. |
| **Disabled** | Meta turned the template off for good. |

The **quality** rating Meta gives (green, yellow, red) is shown in the list too. Status and quality changes update the list as they arrive from Meta.

> **Tip:** With **Campaign protection** on, campaigns that use a template are paused automatically when Meta pauses or disables it. See [Campaigns](/en/help/campaigns).

## Using an approved template

- **In the inbox:** send it from the **Template** tab while the 24-hour window is closed: [Team inbox](/en/help/team-inbox). The estimated Meta fee is shown before you send, here and on the contact's page; if no price is known, the panel says so.
- **In campaigns:** send it in bulk to a segment, group or tag: [Campaigns](/en/help/campaigns).
- **In automations:** send it automatically from a trigger: [Automations](/en/help/automations).
- **In offers:** link limited-time offer templates to an offer: [Offers](/en/help/offers).
