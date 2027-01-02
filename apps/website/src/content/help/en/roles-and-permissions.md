---
title: "Team members, roles and permissions"
seoTitle: "Team, roles and permissions | Messora"
description: "Inviting team members to Messora, what the Owner, Admin, Manager and Agent roles can do, mandatory two-factor authentication and handing over ownership."
category: "workspace"
order: 2
updated: 2027-01-02
howto:
  name: "How to invite a team member to a Messora workspace"
  steps:
    - "Open the Team and roles page in the settings menu."
    - "Click Invite user."
    - "Enter the person's e-mail address and choose a role."
    - "Click Send invitation; if e-mail cannot be sent, copy the link shown and share it with the person."
    - "Once the person opens the link and creates their account, they appear in the user list."
faq:
  - q: "How long is an invitation link valid?"
    a: "Invitations expire after 7 days. You can revoke an expired or mistaken invitation in the pending invitations list and send a new one."
  - q: "Can I change my own role?"
    a: "No. Nobody can change their own role or status; another member with the right role has to do it."
  - q: "Can a workspace end up without an owner?"
    a: "No. Messora requires at least one active owner in every workspace; the last owner cannot be demoted or disabled."
---

Everyone who can sign in to a Messora workspace is a team member, and every member has a role. The role decides what that person can see and do in the panel. This article covers inviting members, what the four roles can do and the security rules around them.

## The team page

**Settings** → **Team and roles** (in the sidebar: **Administration** → **Users**) is open only to roles that can manage users. It has three parts:

- The **Users** table: name, role, whether two-factor authentication is on (**2FA**), last sign-in and status.
- **Pending invitations**: invitations not accepted yet, who sent them and when they expire.
- **Roles**: how many permissions each role has and which areas it reaches.

{{shot:roles|The Team and roles page: the user table with the permission cards of the four roles below it.}}

## Inviting a member

1. Click **Invite user**.
2. Enter the person's e-mail address and choose a **Role**.
3. Click **Send invitation**.

If e-mail is configured, the person gets an invitation e-mail, and you can share the link as well. If it is not, the link is shown only once; take it with **Copy link** and pass it on. Invitations are valid for 7 days.

If the invited person already has an account in another Messora workspace, accepting the invitation adds this workspace to their existing account; they do not need a new one.

> **Note:** The number of users depends on your plan. Active members and pending invitations count together; once you reach the limit, no new invitation can be sent. You can see your usage on **Plan and usage**.

## The four built-in roles

| Role | In short |
|---|---|
| **Owner** | Everything: manages every member, other owners included, and every setting. |
| **Admin** | Runs the workspace: users, channels, settings and every feature. Cannot manage other admins or owners. |
| **Manager** | Runs messaging: contacts, segments, campaigns, automations and every conversation. |
| **Agent** | Answers customers in the inbox. |

### Permissions by area

The table below shows which permissions each role has. The keys in brackets are the same as the scopes you choose when creating an API key.

| Area | Permission | Owner, Admin | Manager | Agent |
|---|---|---|---|---|
| Contacts | View (`contacts.read`), edit (`contacts.update`) | Yes | Yes | Yes |
| Contacts | Create, delete and restore, import, export (`contacts.create`, `contacts.delete`, `contacts.import`, `contacts.export`) | Yes | Yes | – |
| Segments | View and manage (`segments.read`, `segments.manage`) | Yes | Yes | – |
| Campaigns | View, create, start, pause and cancel, delete (`campaigns.*`) | Yes | Yes | – |
| Inbox | See conversations assigned to oneself or unassigned (`conversations.read`), reply (`conversations.reply`) | Yes | Yes | Yes |
| Inbox | Write first to a contact with a template (`messages.send`; for API keys: send messages) | Yes | Yes | – |
| Inbox | Assign, close and reopen the conversations they see (`conversations.assign`) | Yes | Yes | Yes |
| Inbox | See every conversation, hand over a colleague's open conversations (`conversations.read_all`) | Yes | Yes | – |
| Templates | View (`templates.read`) | Yes | Yes | Yes |
| Templates | Prepare and edit templates for approval (`templates.create`) | Yes | Yes | – |
| Templates | Create, edit, tag and delete, sync with Meta (`templates.manage`) | Yes | – | – |
| Automations | View and manage (`automations.read`, `automations.manage`) | Yes | Yes | – |
| Channels | See WhatsApp accounts and numbers (`channels.read`) | Yes | Yes | – |
| Channels | Connect WhatsApp and change credentials (`channels.manage`) | Yes | – | – |
| Library | View, use and upload (`library.read`, `library.upload`) | Yes | Yes | Yes |
| Library | Edit, share and delete every team file (`library.manage`) | Yes | Yes | – |
| Departments | View departments (`departments.read`), transfer conversations (`conversations.transfer`) | Yes | Yes | Yes |
| Departments | Manage departments and routing (`departments.manage`) | Yes | – | – |
| Tickets | View and manage (`tickets.read`, `tickets.manage`) | Yes | Yes | Yes |
| Stores | View connected stores and customers' orders (`commerce.read`) | Yes | Yes | Yes |
| Customer records | View the customer's record in a connected system (CRM); add notes, tasks and appointments (`contact_cards.read`, `contact_cards.write`) | Yes | Yes | Yes |
| Market | Install and remove extensions (`extensions.manage`) | Yes | – | – |
| Ora | View (`ai.read`) | Yes | Yes | – |
| Ora | Manage settings and profiles (`ai.manage`) | Yes | – | – |
| Ora knowledge base | View and manage (`knowledge.read`, `knowledge.manage`) | Yes | Yes | – |
| Ora knowledge base | Answer unanswered questions (`knowledge.answer`); an agent's answer waits for approval | Yes | Yes | Yes |
| Search | Search the workspace (`search.read`) | Yes | Yes | Yes |
| Settings | View (`settings.read`) | Yes | Yes | – |
| Settings | Change (`settings.update`) | Yes | – | – |
| Audit log | View (`audit.read`) | Yes | Yes | – |
| Developer | API keys (`api_keys.manage`), webhooks (`webhooks.manage`) | Yes | – | – |
| Users | Invite, change roles, disable (`users.manage`) | Yes | – | – |
| Support | Reply to and close every support ticket of the workspace (`support.manage`) | Yes | – | – |

> **Tip:** Search also needs the view permission of each record type. An agent, for example, only finds the conversations they can see.

## Changing a role and disabling a member

In the Users table you can change a member's role from the select on their row and switch off their access with **Disable**. A disabled member's open sessions end at once; **Enable** gives access back. Changes are written to the audit log.

These rules apply:

- Nobody can change their own role or status.
- An **Owner** can grant any role and manage other owners.
- Every other role can only grant and manage roles below its own. An **Admin**, for example, can assign **Manager** and **Agent** but cannot change another admin's role.
- The workspace must always keep at least one active owner.

## Handing over ownership

There is no separate "transfer ownership" button; the handover takes two steps:

1. The current owner gives the new owner the **Owner** role (inviting them first if they are not a member yet).
2. The new owner can then change the former owner's role to **Admin** or lower.

Because the workspace always keeps at least one active owner, follow this order.

## Mandatory two-factor authentication for roles

On **Settings** → **Company settings**, under **Two-factor authentication**, the **Required for** field sets which roles must use two-factor authentication. By default nobody is required. A member in a selected role is sent to set up an authenticator app before they can use the panel. **Sessions** on the same page sets the inactivity sign-out and the maximum session length.

How members turn on two-factor authentication is explained in [Account security](/en/help/account-security). For the layout of the settings area, see the [settings tour](/en/help/settings-tour).
