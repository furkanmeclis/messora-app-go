---
title: "Connecting Claude, ChatGPT and Cursor with MCP"
seoTitle: "MCP: connect Claude, ChatGPT, Cursor | Messora"
description: "Connect Claude, ChatGPT, Cursor and VS Code to your workspace with the Messora MCP address: consent screen, tool packs, permissions and connected apps."
category: "developers"
order: 2
updated: 2026-12-31
howto:
  name: "How to connect an AI app to the Messora MCP server"
  steps:
    - "In the settings menu, open Connected apps (MCP) in the Integrations group and copy the MCP address."
    - "In your AI app, open the screen for adding a remote MCP server or custom connector."
    - "Paste the address you copied; if authentication is asked for, choose OAuth."
    - "On the Messora consent screen that opens, check the app, the workspace and the tool packs."
    - "Click Allow access and return to the app."
faq:
  - q: "Can a connected app see data I cannot see?"
    a: "No. The app works as you and only with your role's permissions. If your role changes, the app's access changes with the next request."
  - q: "Can an AI app delete the workspace or make payments?"
    a: "No. Deleting, managing members and roles, payments and the plan, API keys, security settings and data exports are never offered as MCP tools."
  - q: "Which plans include MCP?"
    a: "The MCP server is included on Growth and higher plans. Growth includes the contacts, inbox, messages, templates, media library and search packs; Pro and Enterprise include every pack."
---

Messora's MCP (Model Context Protocol) server lets AI apps such as Claude, ChatGPT and Cursor work with your workspace. You connect an app once; from then on it works as you, doing only what your role allows.

## The MCP address

You find the address in the **MCP address** card on **Settings** → **Integrations** → **Connected apps (MCP)**. Every member can open this page. For workspaces on the shared address, it is:

```text
https://app.messora.tech/mcp
```

Enterprise workspaces with their own address use that address followed by `/mcp`; always take the exact value from the card on the page with **Copy**.

{{shot:connected-apps|The Connected apps page: the MCP address, connection steps per app, the tool packs and the list of connected apps.}}

> **Note:** The MCP server is included on Growth and higher plans. If your plan does not include it, the page is shown locked and the consent screen says so.

## Choosing the parts

MCP is a package in the Market. An owner or admin checks the parts apps may use (contacts, inbox, campaigns and so on) on **Market → MCP** and clicks **Install selected**. The base part is chosen automatically. The tools of a part that is not installed never appear in an app. Some parts your plan does not include can be bought separately; see [Market](/en/help/market).

## Connecting your app

The **How to connect** section on the page shows the steps for each app:

| App | Where to add it |
|---|---|
| Claude (claude.ai and desktop) | Settings → Connectors → Add custom connector; paste the address. |
| ChatGPT | Settings → Apps & Connectors → Create (developer mode); paste the address and choose OAuth as authentication. |
| Cursor | Settings → Tools & MCP → New MCP server; enter the address as its url. |
| VS Code | Command Palette → "MCP: Add Server" → HTTP; paste the address. |
| Claude Code | In a terminal: `claude mcp add --transport http messora https://app.messora.tech/mcp` |

If you prefer Cursor's configuration file, add this to `.cursor/mcp.json`:

```json
{"mcpServers": {"messora": {"url": "https://app.messora.tech/mcp"}}}
```

Once the address is added, the app does the rest itself: it opens Messora in your browser, asks you to sign in if needed and shows the consent screen.

## The consent screen

The consent screen shows the app and the workspace side by side:

- **The app**: apps Messora recognises (Claude, ChatGPT, Cursor, VS Code and others) are shown with their logo and a **Recognised app** label. An app Messora does not recognise comes with an **Unverified app** warning. You also get a warning when an app calls itself a known brand but sends its codes to another address.
- **Workspace**: if you have several workspaces, switch with **Use another workspace**.
- **It will be able to**: the requested tool packs and, for each pack, how many tools your role opens. Packs can be marked **Read only**, **Not in your plan** or **Nothing for your role**; you can leave out packs you do not want.

When you have checked everything, click **Allow access**, or **Cancel** to stop. If you connected the same app before, allowing again updates its access.

> **Important:** Approve only if you started the connection yourself and trust the app. Support sessions cannot connect apps.

## Permissions: your role and your plan

A connected app can never do more than you. A tool is available only when all three of these hold:

1. Your plan includes the MCP server and the tool's pack.
2. You allowed that pack for the connection.
3. Your role has the permission the tool needs.

Your role is read on every request, so if it changes, the app's access changes immediately. Every change the app makes is written to the audit log as you, with a note such as "via Claude (MCP)". Each connection has its own per-minute request budget, and tool calls count towards your plan's monthly API quota.

### Tool packs

| Pack | What it can do |
|---|---|
| **Contacts** | Searching, adding, updating and restoring contacts; changing their message consent; tags, groups, segments, notes. |
| **Inbox** | Reading, answering, assigning, handing over and closing conversations; sending the AI's drafts; internal notes, quick replies. |
| **Messages** | Send WhatsApp messages and approved templates. |
| **Templates and offers** | List templates, create and change template drafts and offers. |
| **Campaigns** | Campaign drafts, checks, test messages, starting and scheduling, pausing, cancelling; results. |
| **Automations** | Create automations, switch them on and off. |
| **Webhooks** | Configure and test webhook endpoints. |
| **Media library** | Seeing the workspace's files; renaming, moving and sharing them; folders. |
| **Search and analytics** | Search the workspace, overview and insights, your notifications, quiet hours, Meta's message prices, the referral programme, the status of your data requests (Data and privacy; requesting, cancelling and downloading stay with you in the panel) and, for providers, the usage report of your customers. The insights of a tag, segment or group name campaigns and contacts, so they come only with the Contacts and Campaigns packs as well. |
| **Market** | Read the Market's extensions, the installed ones and their connections. An app never installs an extension, because it cannot show you the privacy declaration: install from the Market, or ask the AI assistant in the panel. |
| **AI profiles** | Read and change AI profiles (with AI agents in your plan); hand a conversation to the AI or take it back, which needs the Inbox pack as well. |
| **Support** | Your workspace's support tickets with Messora: read, open and reply. |
| **Knowledge base** | The sources, pages and answers your AI replies from: reading, adding and changing them. |
| **İYS** | Read whether İYS applies to you, the opt-outs to report and what your templates lack (with the İYS extension). Credentials are never shown. |
| **Stores** | Read your connected stores; the orders of a conversation's customer need the Inbox pack as well. |
| **Workspace and team** | Read the workspace's settings, members and roles, AI usage and failed background jobs, as far as your role may. E-mail addresses are left out, and nothing here can be changed. The audit log never goes to an app; the assistant in the panel can read it for you. |

Growth includes the Contacts, Inbox, Messages, Templates and offers, Media library and Search and analytics packs; Pro and Enterprise include every pack. Market and Support come with every plan that includes the AI assistant, AI profiles with every plan that includes AI agents.

### What search finds

The app's search only returns records from the packs you allowed: contacts, groups, segments and tags need the Contacts pack, conversations and messages the Inbox pack, campaigns the Campaigns pack. Extensions need the Market pack, AI profiles the AI profiles pack, support tickets the Support pack. With Search and analytics alone, it finds only the help articles. Team members are never found by connected apps.

If you connected an app before this rule, it may find less than it used to. Connect it again and allow the packs it needs.

Your notifications follow the same rule: an app reads a notification about a conversation only with the Inbox pack, one about a campaign only with the Campaigns pack, one about a support ticket only with the Support pack. Notifications about payments, your plan and sign-ins never reach an app.

When Messora adds a tool to a pack, apps you connected earlier do not get it by themselves. Connect the app again and allow the pack to give it the new tools, still only within your role.

### Actions that are never open

Critical actions are closed to apps: deleting anything (the workspace, contacts, campaigns…), ownership, members, roles and invitations, API keys and sessions, billing, payments and the plan, security and two-factor settings, changing workspace settings, data exports and imports, and rotating secrets.

## Seeing connected apps and disconnecting

The **Connected apps** list shows, under **My apps**, the apps you connected: app, access, last use, number of calls and when it was connected. Members who can manage API keys also see the whole team's connections under **All members**.

To remove an app's access, choose **Disconnect** on its row and confirm. The app loses access at once; someone has to allow it again for it to reconnect.

## Related articles

- [API keys and webhooks](/en/help/api-keys-and-webhooks)
- [Roles and permissions](/en/help/roles-and-permissions)
- [AI assistant](/en/help/ai-assistant): the assistant inside the panel that works with the same tools.
