---
title: "Message templates: building, variables and Meta approval"
seoTitle: "Creating WhatsApp message templates"
description: "Build WhatsApp templates in Messora's template builder: categories, components, variable examples, a media header from the library and Meta's approval statuses."
category: "messaging"
order: 1
updated: 2027-01-02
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
    a: "Meta's reason is shown next to the template. The most common causes are the wrong category, missing or unsuitable example values and text that breaks Meta's content rules. Open the template and choose Edit to correct it under the same name, or Correct and resubmit to submit it as a new template."
  - q: "Can I change a template Meta has already approved?"
    a: "Yes. Open it and choose Edit. Name, language and category stay as they are, and Meta allows one edit in 24 hours and ten in 30 days. Meta may review the template again; until it is approved it cannot be sent."
  - q: "Can I use templates I created in Meta Business Suite?"
    a: "Yes. Messora reads your account's templates every hour. To see a new one at once, click Sync from Meta on the Templates page."
---

When you start the conversation on WhatsApp, or the customer has not written to you in the last 24 hours, you can only send **templates** approved by Meta. Messora's template builder lets you build a template step by step, checks Meta's limits as you type and previews how it looks in WhatsApp.

## The Templates page

Open **Templates** in the sidebar. The list shows each template's name, language, category, status and quality.

{{shot:templates-list|The templates list with each template's category, language, status and quality.}}

- **Search templates** looks at everything a template says: name, header, message, footer, buttons with their links and phone numbers, carousel cards and tags. Upper case, accents and formatting marks do not matter. The words you typed are highlighted; when a match is in a part the card does not show, the card says where.
- **Order** sorts by **Newest**, **Last used** or **By name**. Messora keeps your choice in this browser. For templates made in Meta the creation date is not known, so **Newest** goes by the best date there is.
- Narrow the list with the **Account**, **Status**, **Category**, **Language**, **Header** and **Tag** filters.
- Messora reads your templates from Meta every hour and hears of most changes at once. **Sync from Meta** fetches them right away.
- **Use in a campaign** starts preparing a new campaign with that template.
- **Use as a starting point** opens the builder with a copy of the template under a new name. The original stays as it is.
- **Template drafts** holds drafts you created from the sector guide that have not been sent to Meta yet. Use **Open in builder**, check them and submit them for approval.

### Everything about one template

Click a template's name or **Details**: the details open beside the list, so you can go through several templates one after another. **Open as a full page** gives the template a page and an address of its own that you can share with your team.

There you find:

- the status in plain words, with Meta's explanation and recommendation when Meta rejected, paused or disabled the template;
- the quality with Meta's reasons, and changes of the category;
- **Figures**: how many messages were sent, delivered, read, replied to and failed in a period you choose. They count the messages sent from Messora;
- **Where it is used**: campaigns, automations and offers;
- **History**: submissions, edits and every change of status, quality and category;
- the template's tags, variables and preview.

### Assigning an automation to a template button

Under **Button automations** in a template's details you choose an automation for each quick reply button, change it, or remove it with **No automation**. You need the permission to manage templates.

An assignment starts nothing by itself: whoever starts a campaign is asked each time whether the automations run, see [Campaigns](/en/help/campaigns). A warning appears here when the automation is off or was deleted. If you edit the template and change a button's text, the old assignment is shown as having no effect; remove it and assign the new button.

### Tags for templates

Sort templates with your own tags, for example "Season" or "Shipping". Owners and admins create, rename, recolour and delete them with **Manage tags** and choose a template's tags in its details with **Edit tags**. Everyone who sees templates can filter by them.

- Template tags are separate from contact tags. They stay in Messora and never go to Meta.
- A tag counts for every language of a template.
- Deleting a tag takes it off every template; the templates stay.

### Deleting a template

Deleting a template also deletes that language version in Meta. Campaigns that use it can no longer start, and Meta does not let you reuse the name for 30 days.

## Categories

| Category | For |
|---|---|
| **Marketing** | Campaigns, offers, announcements, re-engagement. |
| **Utility** | Messages about the customer's own transaction: orders, shipping, appointments, account updates. |
| **Authentication** | One-time verification codes. |

The category decides Meta's price and the consent rules. Meta may classify a utility template with marketing content as marketing.

Meta can also change the category of a template later. Messora shows the change, or its date when Meta announces it beforehand, on the template and in a notification, because the price of each message changes with it: marketing messages usually cost more than utility messages.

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

An image, video or document header needs a **sample file** for Meta's review (JPEG/PNG, MP4 or PDF). Pick it from your computer on the **Upload** tab, or from your team's media library on the **Library** tab. A file you upload here is always saved to the library, and Messora remembers it for the template: when you send the template later, the file is already chosen. See [Media library](/en/help/media-library).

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
| **Rejected** | Meta did not accept it; the reason is shown next to the template. **Edit** corrects it under the same name. **Correct and resubmit** opens a copy under a new, free name; it is not submitted while nothing but the name has changed. |
| **Paused** | Meta stopped the template for a while because of negative customer feedback: 3 hours the first time, 6 hours the second. It can be sent again when the pause ends. |
| **Disabled** | Meta turned the template off for good, for example after a third pause. |

The **quality** rating Meta gives (green, yellow, red) is shown in the list too. Status and quality changes update the list as they arrive from Meta.

Messora also notifies the member who submitted the template, and owners and admins, when Meta approves, rejects, pauses or disables a template, when its quality drops and when its category changes. Everyone chooses the channels under [Notifications](/en/help/notifications).

> **Tip:** With **Campaign protection** on, campaigns that use a template are paused automatically when Meta pauses or disables it. See [Campaigns](/en/help/campaigns).

## Editing a submitted template

Open the template and click **Edit**. The builder opens with its content; **Save and send for review** sends your version to Meta, where it replaces the whole template.

- Approved, rejected and paused templates can be edited.
- Name and language never change. The category of an approved template cannot be changed either.
- An approved template can be edited once in 24 hours and ten times in 30 days. The page shows how many edits are left and when the next one is possible. Edits made in Meta's WhatsApp Manager count for Meta too, but Messora cannot see them.
- While a scheduled, running or paused campaign uses the template it cannot be edited; Messora names the campaign.
- Meta may review the template again. **Until it is approved it cannot be sent**, also not by the automations and offers that use it; Messora lists them before you save.
- If you change the variables, check everything that uses the template afterwards, or its messages will fail.
- If you need your company's approval to create templates, you need it for an edit too.
- Meta can refuse an edit even when it is allowed. What you typed stays on the page and the edit is not counted. Try again later, or click **Submit as a new template**: the same content opens in the builder under a new name. You choose the template's own sample images, videos or documents again.

If a template has parts that Messora cannot edit, edit it in Meta's WhatsApp Manager.

## Choosing a template to send

Campaigns, the inbox, tickets and automations open the same window for choosing a template: search, order, and filters for category, language and tag at the top, the list on the left and the whole message beside it. You can do it all from the keyboard: type, move with the arrow keys, choose with Enter and close with Escape.

If the template has an image, video or document, or carousel cards with them, **its own file is already chosen**; you can pick another one for this send. For templates that came from Meta, Messora takes the file of the last campaign with the template, or copies the example from Meta into the library. When no file is found, or it was deleted from the library or belongs to another member as a private file, choose one yourself.

## Using an approved template

- **In the inbox:** send it from the **Template** tab while the 24-hour window is closed: [Team inbox](/en/help/team-inbox). The estimated Meta fee is shown before you send, here and on the contact's page; if no price is known, the panel says so.
- **In campaigns:** send it in bulk to a segment, group or tag: [Campaigns](/en/help/campaigns).
- **In automations:** send it automatically from a trigger: [Automations](/en/help/automations).
- **In offers:** link limited-time offer templates to an offer: [Offers](/en/help/offers).
