---
title: "A tour of settings: groups and pages"
seoTitle: "Messora settings: groups and pages"
description: "The groups of the Messora settings area, what you can change on each page, locked plan modules, the sticky save bar and the unsaved-changes warning."
category: "workspace"
order: 1
updated: 2027-01-02
faq:
  - q: "Why can't I see some settings pages?"
    a: "The settings menu only shows the pages your role is allowed to open. For example, Team and roles is open to roles that can manage users, and API keys to roles that can manage API keys."
  - q: "What does the lock next to a page mean?"
    a: "That module is not included in your current plan. When you open the page you see what the module does, which plans include it and an Upgrade plan button."
  - q: "I can see a setting but not change it. Why?"
    a: "Your role may be allowed to view settings but not change them. For example, the Manager role reads the workspace settings; changing them takes an Owner or Admin."
---

In Messora the whole configuration of a workspace lives in one place, the **Settings** area. This article explains how settings are grouped, what you can change on each page and how saving works.

## Opening settings

In the sidebar, click **Settings** in the **Administration** group. On wide screens a grouped menu opens on the left; on narrow screens and phones the same menu appears at the top of the page as a **Go to a settings page** select.

{{shot:settings|The settings area: the grouped settings menu on the left and the Company settings page on the right.}}

The menu lists only the pages your role can open. If you have access to none of a group's pages, the group is hidden too. What each role can do is covered in [Roles and permissions](/en/help/roles-and-permissions).

## Groups and pages

### Company

| Page | What you do there |
|---|---|
| **Company settings** | Your company's name and logo; the default language, time zone and date and time formats for new members; the company region (decides the currency and tax; after the first proforma or invoice only support can change it); which roles must use two-factor authentication; when inactive people are signed out and how long a session may last; read receipts. Without your own e-mail server, the sender name and reply-to address of your workspace's e-mails are here too. |
| **Team and roles** | Invite users, change their roles, disable them and see what each role covers. |
| **Notification defaults** | What members of the workspace get by default. Each member can change their own preferences in their account. See [Notifications](/en/help/notifications). |
| **E-mail server** | Sending through your own SMTP server. Shown only on plans that include it. |

### Plan and billing

| Page | What you do there |
|---|---|
| **Plan and usage** | What your plan includes and how much of it is used. |
| **Billing** | Subscription, payments, proformas, invoices and Ora credits. Details: [Billing and plans](/en/help/billing-and-plans). |
| **Referrals** | Your invite link and rewards, when the [referral programme](/en/help/referral-programme) is on in your workspace. |

### WhatsApp

| Page | What you do there |
|---|---|
| **Numbers** | Connected phone numbers and their display names. See [Phone numbers and display name](/en/help/phone-numbers-and-display-name). |
| **WhatsApp connection** | Connects your WhatsApp numbers through Meta. See [Connect WhatsApp](/en/help/connect-whatsapp). |
| **Meta prices** | Meta's per-message rate card used for cost estimates. |

### Messaging

| Page | What you do there |
|---|---|
| **Quick replies** | Saved answers the team inserts in the inbox with "/". |
| **Consent and opt-out** | Stop and resume words, confirmation messages and how contacts with unknown consent are treated. |
| **Quiet hours** | Hours when campaigns and automations hold their messages until morning. |
| **Campaign protection** | When a running campaign pauses itself to protect your number. |
| **Template defaults** | The language, category and footer a new template starts with. |
| **Approvals** | Template requests waiting for an owner or admin. |
| **İYS** | Consent checks for Turkish (+90) numbers, with the free İYS extension. See [İYS](/en/help/iys-scope-and-checks). |

### Ora

On **Company Ora settings** you switch Ora on and set its limits; **Usage** shows the Ora credits spent. The Ora profiles themselves are in the sidebar. Details: [Ora profiles](/en/help/ai-agents).

### Integrations

| Page | What you do there |
|---|---|
| **API keys** | Scoped keys for your integrations. |
| **Webhooks** | Signed requests sent to your systems when events happen. |
| **Connected apps (MCP)** | AI clients such as Claude, ChatGPT and Cursor that work as you. Every member sees their own connections. |

Each of these pages appears once its extension is installed from the [Market](/en/help/market). They are explained step by step in [API keys and webhooks](/en/help/api-keys-and-webhooks) and [MCP and connected apps](/en/help/mcp-connected-apps).

### Records and data

| Page | What you do there |
|---|---|
| **Audit log** | Every security-related action, newest first. Entries cannot be changed or deleted. |
| **Failed jobs** | Background jobs that did not finish after several tries; retry or delete them. |
| **Data and privacy** | Requests to export, anonymize or delete your company's data. See [Company data requests](/en/help/company-data-requests). |

Your own password, two-factor authentication and passkeys are not here but in your account: [Account security](/en/help/account-security).

## Locked modules

A module your plan does not include shows a lock icon. Clicking a locked item in the sidebar opens an intro dialog; going straight to the page's address shows the same intro as a full page. The intro contains:

- what the module does, with three short points,
- **Included in** (the plans that include it),
- **Upgrade plan** (takes you to **Plan and usage**),
- **Learn more** (the feature page on messora.tech) and **Not now**.

Modules that can be locked include API keys, webhooks, Ora profiles, the MCP server and Ora.

> **Note:** If you moved to a lower plan, what you set up earlier (API keys, webhook endpoints, agents) is not deleted. A notice appears at the top of the page; you can review and delete those items, but not change them or add new ones.

## The save bar and unsaved changes

Settings pages are split into sections, and each section is saved on its own:

1. When you change a field, the bar at the bottom of the section shows **Unsaved changes** and sticks to the bottom of the screen, so it stays visible on long pages.
2. Click **Save** to apply the change.
3. Click **Discard** to undo it; the fields return to their saved values.

If you try to open another panel page while a change is unsaved, the **Leave without saving?** dialog appears. **Leave without saving** drops the changes; **Stay on this page** lets you save them. Your browser also warns you if you try to close the tab or reload the page.

> **Tip:** If your role can only view a setting, the fields are shown read-only and no save bar appears.
