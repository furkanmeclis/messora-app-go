---
title: "AI assistant: ask your workspace in plain language"
seoTitle: "How to use the in-panel AI assistant | Messora"
description: "Open the Messora AI assistant from the top bar, ⌘J or ⌘K; look things up and run changes through approval cards. Role, plan and AI credit rules explained."
category: "ai"
order: 2
updated: 2026-12-31
howto:
  name: "How to use the Messora AI assistant"
  steps:
    - "Click the assistant button in the top bar or press ⌘J (Ctrl+J on Windows)."
    - "Type your question or the task you want done and send it."
    - "Review the information the assistant found and the tools it used in the answer."
    - "When a change is proposed, check the parameters on the approval card."
    - "Click Approve and run if it is right, or Decline if it is not."
faq:
  - q: "Can the assistant change anything without my approval?"
    a: "No. Tools that read run at once, but every action that changes data is first shown as an approval card and only runs when you click Approve and run."
  - q: "Which plans include the assistant?"
    a: "The AI assistant comes with the Growth, Pro and Enterprise plans; the Starter plan does not include it. On Growth the campaign, automation and webhook tools are not available."
  - q: "Can admins read my chats?"
    a: "No. Assistant chats are personal; nobody, not even the workspace's admins, can see another member's chats."
---

The AI assistant is a helper inside the panel: you ask in plain language, it finds information in your workspace and prepares changes for you to approve. It works with your role's permissions, and nothing changes without your approval.

## Opening the assistant

There are four ways to reach the assistant:

- **Top bar**: the ✨ (**Ask the assistant**) button opens the assistant in a side panel. On a phone the panel opens full screen.
- **⌘J** (**Ctrl+J** on Windows and Linux): opens or closes the side panel.
- **⌘K / Ctrl+K command palette**: type something and choose **Ask the assistant: “…”** to ask your text right away. See [Search and the command palette](/en/help/search-command-palette).
- **Full page**: **AI assistant** in the sidebar (or **G** then **J**) opens the `/assistant` page with your chats side by side. **Open as a page** in the side panel goes there too.

{{shot:assistant|The AI assistant side panel: a question, the tools the assistant used and an answer as a table.}}

The first time, suggested questions appear based on the tools your role can use, such as **Waiting conversations**, **New contacts**, **Approved templates**, **Campaign results**, **Extensions**, **AI profiles** and **Support tickets**.

## Chats

Each chat is yours alone; not even the workspace's admins can see another member's chats. Start a new topic with **New chat**; your first message becomes the chat's title. You can **Rename** and **Delete** chats. Up to 200 chats are kept per member; beyond that the oldest are removed.

While the assistant is working you can cut the answer short with **Stop**; what it wrote so far is kept.

## What the assistant can do

The assistant uses the **same tools** as the MCP server that outside AI apps connect to ([MCP and connected apps](/en/help/mcp-connected-apps)). The tools are grouped by topic:

| Topic | Examples |
|---|---|
| Contacts | Searching contacts, contact details, creating and updating contacts, tags, groups and segments, contact notes |
| Inbox | Listing and reading conversations, replying, assigning, closing, reopening, internal notes, quick replies |
| Messaging | Listing numbers, sending a message |
| Templates and offers | Listing templates, creating and changing a template draft, listing, creating and updating offers |
| Campaigns | Creating a campaign draft, preflight check, scheduling, pausing, resuming, statistics |
| Automations | Creating and updating automations, switching them on and off, listing runs |
| Webhooks | Listing, creating, updating and testing endpoints, deliveries |
| Library | Listing and viewing media files |
| Insights | Searching the workspace, the overview, tag, segment and group insights, your notifications, quiet hours, Meta's message prices, the referral programme, the status of your data requests and, for providers, your customers' usage |
| Knowledge base and İYS | Your AI's sources and answers; opt-outs to report to İYS and what templates lack |
| Stores | Connected stores, the orders of a conversation's customer |
| Workspace and team | Reading settings, members and roles, AI usage and credits, who changed what, failed background jobs |

The tools you get are limited by two things:

- **Your role**: the assistant acts as you, with the permissions you have in the panel. If you may not start campaigns, for example, neither can the assistant. See [Roles and permissions](/en/help/roles-and-permissions).
- **Your plan**: tool groups depend on the plan. Growth has no campaign, automation or webhook tools; Pro and Enterprise have all of them.

## Approval cards for changes

Tools that read (listing, searching, fetching details) run at once, and their results appear in the answer. Every tool that changes data is shown as an **approval card** before it runs:

1. The card shows **Approve this action?**, the tool's name and the parameters it will send.
2. Check the parameters.
3. **Approve and run** runs the action as you; **Decline** cancels it and tells the assistant you declined.

When the assistant offers to install an extension, the card also shows the extension's privacy declaration: approving installs it and accepts the declaration for the workspace, as the Market's install button does. The card links to the full declaration in the Market. The assistant installs free extensions only; for a paid one it gives you the Market's link instead of a card. The mobile app approves installs from version 1.0.2; older versions ask you to update or to install in the Market.

Every approved change is written to the audit log in your name, marked "via the AI assistant". If you write a new message while a card is waiting, the waiting action never runs. To change a parameter, decline and ask the assistant to correct it.

> **Important:** The assistant can make mistakes; check important answers and never approve a card without reading it.

## What the assistant cannot do

Critical actions are not available to the assistant at all, not even with approval:

- deleting anything (contacts, campaigns, the workspace…),
- members, roles and invitations, and transferring ownership,
- managing API keys and sessions,
- payments, invoices and the plan, buying credits, installing paid extensions,
- security and two-factor settings, two-factor rules for the team,
- exporting and importing data.

You do these yourself in the panel. For now the assistant does not accept attachments or voice messages and does not answer from the help center's articles.

## AI credits and availability

The assistant runs on Messora's AI keys; each answer is paid from your workspace's **AI credits**, and the credits used appear under the answer. You can follow its use on **Settings → Usage** as "AI assistant". The assistant is unavailable in these cases, and the panel points you to the right setting:

- AI is switched off for the workspace (**Settings → AI settings**),
- the month's AI credits are used up (**Plan and credits**),
- the monthly AI budget is used up.

Each member can ask up to 10 questions a minute. Messora's support team cannot use the assistant when it enters your panel through support access.

## Which plans include it

The AI assistant comes with the **Growth**, **Pro** and **Enterprise** plans; the **Starter** plan does not include it. If your plan lacks it, it appears locked in the sidebar and **See plans** shows the options. Your earlier chats stay readable and deletable. See [Billing and plans](/en/help/billing-and-plans) and [Pricing](/en/pricing).
