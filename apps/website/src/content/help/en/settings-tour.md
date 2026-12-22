---
title: "A tour of settings: groups and pages"
seoTitle: "Messora settings: groups and pages"
description: "The groups of the Messora settings area, what you can change on each page, locked plan modules, the sticky save bar and the unsaved-changes warning."
category: "workspace"
order: 1
updated: 2026-12-22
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

{{shot:settings|The settings area: the grouped settings menu on the left and the General page on the right.}}

The menu lists only the pages your role can open. If you have access to none of a group's pages, the group is hidden too. What each role can do is covered in [Roles and permissions](/en/help/roles-and-permissions).

## Groups and pages

### Workspace

| Page | What you do there |
|---|---|
| **General** | Your organisation's name and logo. The name appears in the panel, in e-mails and on the sign-in page. |
| **Language and time** | The company region (decides the currency and tax; after the first invoice only support can change it) and the defaults for new members: language, time zone, date and time formats. Everyone can change their language, time and own region in their profile. |
| **Team and roles** | Invite users, change their roles, disable them and see what each role covers. |
| **Plan and usage** | What your plan includes and how much of it is used. |
| **Billing** | Subscription, payments, proformas, invoices and AI credits. Details: [Billing and plans](/en/help/billing-and-plans). |

### Channels

| Page | What you do there |
|---|---|
| **WhatsApp connection** | How Messora connects to Meta for your WhatsApp numbers. See [Connect WhatsApp](/en/help/connect-whatsapp). |
| **Numbers** | Connected phone numbers and their display names. See [Phone numbers and display name](/en/help/phone-numbers-and-display-name). |
| **Meta prices** | Meta's per-message rate card used for cost estimates. |

### Messaging

| Page | What you do there |
|---|---|
| **Consent and opt-out** | Stop and resume words, confirmation messages and how contacts with unknown consent are treated. |
| **Campaign protection** | When a running campaign pauses itself to protect your number. |
| **Media library** | Whether new uploads are shared with the whole team by default. See [Media library](/en/help/media-library). |

### AI

On **AI settings**, **AI agents**, **Models** and **Usage** you manage the AI defaults of your workspace, your agents and credit usage. **Providers** lets you use your own AI keys and appears in the menu only when your plan includes that feature. Details: [AI agents](/en/help/ai-agents).

### Developer

| Page | What you do there |
|---|---|
| **API keys** | Scoped keys for your integrations. |
| **Webhooks** | Signed requests sent to your systems when events happen. |
| **Connected apps (MCP)** | AI clients such as Claude, ChatGPT and Cursor that work as you. Every member sees their own connections. |
| **API reference** | Opens the interactive API reference in a new tab. |

These pages are explained step by step in [API keys and webhooks](/en/help/api-keys-and-webhooks) and [MCP and connected apps](/en/help/mcp-connected-apps).

### E-mail

On **E-mail server** you set the sender name and reply-to address of your workspace's e-mails; this is available on every plan. The section for sending through your own SMTP server opens only on plans that include it.

### Security

| Page | What you do there |
|---|---|
| **Two-factor and sessions** | Which roles must use two-factor authentication, after how many hours of inactivity people are signed out, and the maximum session length in days. |
| **Audit log** | Every security-related action, newest first. Entries cannot be changed or deleted. |

Your own password, two-factor authentication and passkeys are not here but in your account: [Account security](/en/help/account-security).

### Notifications

**Notification defaults** decide what members of the workspace get by default. Each member can change their own preferences in their account. See [Notifications](/en/help/notifications).

## Locked modules

A module your plan does not include shows a lock icon. Clicking a locked item in the sidebar opens an intro dialog; going straight to the page's address shows the same intro as a full page. The intro contains:

- what the module does, with three short points,
- **Included in** (the plans that include it),
- **Upgrade plan** (takes you to **Plan and usage**),
- **Learn more** (the feature page on messora.tech) and **Not now**.

Modules that can be locked include API keys, webhooks, AI agents, your own AI keys, the MCP server and the AI assistant.

> **Note:** If you moved to a lower plan, what you set up earlier (API keys, webhook endpoints, agents) is not deleted. A notice appears at the top of the page; you can review and delete those items, but not change them or add new ones.

## The save bar and unsaved changes

Settings pages are split into sections, and each section is saved on its own:

1. When you change a field, the bar at the bottom of the section shows **Unsaved changes** and sticks to the bottom of the screen, so it stays visible on long pages.
2. Click **Save** to apply the change.
3. Click **Discard** to undo it; the fields return to their saved values.

If you try to open another panel page while a change is unsaved, the **Leave without saving?** dialog appears. Choosing **Leave** drops the changes; close the dialog to stay and save. Your browser also warns you if you try to close the tab or reload the page.

> **Tip:** If your role can only view a setting, the fields are shown read-only and no save bar appears.
