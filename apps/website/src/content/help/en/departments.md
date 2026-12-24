---
title: "Departments: route conversations to the right team"
seoTitle: "WhatsApp departments: routing and transfers | Messora"
description: "Set up sales, support and billing departments in Messora: route conversations by number, tag or AI, assign them and transfer them between teams."
category: "inbox"
order: 3
updated: 2026-12-23
howto:
  name: "How to set up departments in Messora"
  steps:
    - "Open the Departments package in the Market, choose the parts you want and install them."
    - "Click Open the setup on the Departments page."
    - "Add your departments, their members and their leads."
    - "Choose the default department and the routing methods."
    - "Click Finish and place open conversations."
faq:
  - q: "Do department members see other departments' conversations?"
    a: "No. Members see the conversations of their own departments and those assigned to them. Roles that may read every conversation still see all of them."
  - q: "Where does a conversation go when no rule matches?"
    a: "To the default department. You choose it in the setup and can change it later under Company settings on the Departments page."
  - q: "Is my data deleted if I remove the Departments extension?"
    a: "No. Departments, members, rules, tickets and notes are kept. The inbox works as it did before, and everything carries on when you install the extension again."
---

Departments split the shared inbox into teams, such as sales, support and billing. A conversation is in one department at most, that department's members answer it, and other teams do not see it. Departments are free on every plan.

## Installing the package

Open **Market → Departments**. The package has four parts. **Departments** is the base; choose the others as you need them:

| Part | What it adds |
|---|---|
| **Departments** | Departments, members, routing, transfers and member status |
| **Tickets** | Numbered tickets for work that needs follow-up. See [Tickets](/en/help/tickets) |
| **Notes** | Notes for one department, and mentioning a department with `@code` |
| **SLA** | Response and resolution targets, with warnings before time runs out |

Installing needs the permission to manage extensions ([Market](/en/help/market)). It changes nothing by itself: the inbox works as before until the setup below is finished.

## The setup

Click **Open the setup** on the **Departments** page:

1. **AI reply**: should the AI answer in departments, or only people?
2. **Departments**: give each department a name and a short code. Do write a description: AI routing reads it to choose a department.
3. **Members**: choose who works in each department. Every department needs at least one **Lead**. A person can be in several departments.
4. **Default**: where conversations go when no rule matches.
5. **Routing**: how new conversations find their department.
6. **Review**: turn departments on with **Finish and place open conversations**.

Open conversations are placed by your number and tag rules, the rest in the default department. Closed conversations stay as they are.

## How routing works

A new conversation goes through the enabled methods in order. The first match places it. Change the order and the methods under **Routing** on the **Departments** page.

- **By the number written to**: each of your numbers can lead to a department.
- **By the contact's tags**: the first matching tag in the list wins.
- **By AI**: it reads the message and the departments' descriptions. Below the confidence you set, the next method decides.
- **By your own classifier**: your service answers with a department code. The technical details are in the [API documentation](/en/help/api-keys-and-webhooks).

Replies to a campaign can go straight to a department too. While routing runs, the conversation shows **Routing…**.

## Who answers the conversation?

The department's **Assignment** setting decides:

- **Shared pool**: members pick conversations themselves with **Take**.
- **Round robin**: the next available member gets it.
- **Least busy**: the available member with the fewest open conversations gets it.

Set a limit with **Open conversations per member**. **My status** in the top bar matters as well: members who are **Busy** or **On a break** get no automatic assignments. When nobody is available, the conversation waits in the pool and is assigned once someone is.

## Transferring to another department

Choose **Transfer** in the conversation, pick the department and, if you like, a person, and write a short note for the new team. What the old side still sees is set under **Company settings → After a transfer**: nothing, read-only access for the person who transferred, or read-only access for the old department.

## Templates and departments

With departments on, you choose which departments may use a template. Fill in **Departments** when you create a template, or open an existing one and change its departments. Only owners and admins see a template with no department. Templates by members who may create them but are not owners or admins go through an approval inside your company first, and are not sent to Meta before it. See [Message templates](/en/help/message-templates).

## Archiving a department

Instead of deleting a team that has closed, use **Archive department**: its open conversations and tickets move to the department you choose, and history and reports are kept. Only a department that never held a conversation or ticket can be deleted. When you archive the default department, the one you choose becomes the default.

## Related articles

- [Team inbox](/en/help/team-inbox)
- [Tickets](/en/help/tickets)
- [Roles and permissions](/en/help/roles-and-permissions)
