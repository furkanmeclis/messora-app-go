---
title: "Team inbox: conversations, assignment, notes and templates"
seoTitle: "Using the team inbox"
description: "Assign and close conversations in the Messora inbox, mention teammates with @ in internal notes, and send templates outside the 24-hour window."
category: "inbox"
order: 1
updated: 2027-01-02
faq:
  - q: "Which conversations do agents see?"
    a: "Users with the agent role see only conversations assigned to them or to nobody. Owners, admins and managers see every conversation."
  - q: "Who is responsible for a conversation nobody has taken?"
    a: "Whoever replies first. The conversation is assigned to them automatically; one that already has somebody stays with that person. Replies by the AI, automations and API keys assign nobody."
  - q: "What happens when a customer writes to a closed conversation?"
    a: "The customer's new message reopens the conversation automatically and the change is written to its history. Messages you send never reopen a closed conversation."
  - q: "How do I write to a customer after 24 hours?"
    a: "Once the window has closed you can only send a template approved by Meta. Switch to the Template tab in the reply box, choose the template, fill in its variables and click Send template."
---

The **Inbox** is where you and your team answer your customers' WhatsApp messages. There is one conversation per customer and business number; you can assign and close conversations, leave internal notes and send templates when needed.

{{shot:inbox|The inbox with the conversation list on the left, an open conversation in the middle and the customer panel on the right.}}

## Conversation list and filters

The list on the left shows the most recently active conversations first. Search by name or phone in the box at the top. Filters:

| Filter | Options |
|---|---|
| **Status** | **Open**, **Closed**, **All** |
| **Assignee** | The tabs **All**, **Mine** and **Unassigned**, each with the number of open conversations you can see in it (99+ for more than 99). If you see every conversation, you can also choose one colleague under **Filters** |
| **Waiting for a person** | Open conversations handed over by Ora or a colleague that nobody has taken yet, longest wait first. The button shows how many, each row how much of the 24-hour window is left |
| **Waiting for a reply** | Open conversations where the customer wrote last, longest wait first |
| **Overdue** | Open conversations where the customer has waited longer than your workspace allows |
| **Unread** | Only conversations with unread messages |
| **Ora** | Conversations **With Ora** or **Waiting for a person** (if you use AI agents) |

> **Note:** Users with the agent role see only conversations assigned to them or to nobody. Owners, admins and managers see them all. About roles: [Roles and permissions](/en/help/roles-and-permissions).

If [departments](/en/help/departments) are on in your workspace, your departments are listed on the left as well. Open one to see that team's conversations; pick up a waiting one with **Take**, and send one that reached the wrong team on with **Transfer**.

## Assignment and status

Whoever replies in a conversation nobody has becomes responsible for it. A conversation that already has somebody stays with them, even when a colleague helps out with a reply. **Take it** gives you a conversation before you reply. The list at the top of a conversation hands it to a teammate and shows how many open conversations each has; **Unassigned** removes the assignment. The assignee is notified.

- **Close:** close the conversation when it is done. Closed conversations appear under the **Closed** filter.
- **Reopen:** reopens a closed conversation by hand.
- When a customer writes to a closed conversation, it reopens by itself.

With a conversation open, and while you are not typing, these keys work:

| Key | What it does |
|---|---|
| `D` | **Take it** or **Take over** |
| `K` | **Close** or **Reopen** |
| `Y` | **No reply needed** |
| `T` | **New ticket** |
| `E` | **Edit** Ora's suggestion |
| `J` / `P` | Next / previous conversation in the list |

Every assignment, close and reopen is written to the conversation's **History** and to the audit log. When an agent hands a conversation over, it leaves their own list.

### No reply needed

Not every message needs an answer, a "thank you" for example. **No reply needed** takes the conversation out of the waiting list until the customer writes again; it stays open. The button is at the top of the conversation and beside waiting conversations in the list; the key is `Y`. **Reply needed after all** takes it back.

For many conversations at once, press **Choose conversations** above the list, pick them and choose **No reply needed**. The envelope button only marks them as read. The three-dot menu chooses everything shown, or applies an action to every conversation that matches your filters; it shows how many there are and asks first. Conversations Ora handed over to the team and nobody has taken are named separately and stay in the list unless you tick them. Nothing is sent to customers. If you change your mind, **Undo** in the notification takes back this action only; customers who wrote in the meantime are back in the list already.

With the **Waiting for a reply** filter on, **Automatic replies only** shows conversations in which nothing but [automatic replies](/en/help/automatic-replies) came since the customer waits, so you can choose them without mixing in real customers.

### Overdue conversations

A conversation is marked **Overdue** when the customer has waited longer than the time under **Settings → Notification defaults → Waiting customers** (30 minutes to begin with). Where a department has response targets (SLA), its target counts instead. The team can also be notified: see [Notifications](/en/help/notifications).

### Team workload and handing over everything

The people button above the list opens the **Team workload**: how many open conversations and tickets each person has, and how many are overdue. Click a name to see that person's conversations.

When somebody is on holiday or ill, hand over all their open conversations at once:

1. Click **Hand over** beside the person.
2. Choose where they go: to a person, to a department (if you use departments) or back to the pool, where nobody is responsible.
3. Check the number and confirm.

Closed conversations and tickets stay as they are. The new owner gets one notification, and the step is written to the audit log. You can always hand over your own conversations; handing over somebody else's needs the permission to see every conversation.

## Replying

The reply box has three tabs: **Message**, **Template** and **Note**.

On **Message** type free text and click **Send** or press Enter; Shift+Enter starts a new line. An unfinished reply stays as a **Draft** when you leave the conversation. The lightning button or `/` opens the quick replies. The paperclip (**Attach a file**) adds an image, video, document or audio:

- **Upload** picks a file from your computer.
- **Library** picks a file from your team's media library. About the library: [Media library](/en/help/media-library).
- Add a caption if you like.

Each bubble shows the message status (Queued, Sent, Delivered, Read, Failed).

## The 24-hour customer service window

Under WhatsApp's rules you can send free-form messages within 24 hours of the customer's last message. The top of the conversation shows the window:

- **24h window until …:** you can send free text and media.
- **24h window closed:** instead of the **Message** tab you need an approved template. When the customer replies, the window opens again.

### Sending a template from the inbox

1. Switch to the **Template** tab in the reply box.
2. Click **Choose a template** and pick an approved one. Type to search, move with the arrow keys and choose with Enter; the whole message is shown beside the list.
3. Fill in the template's variables. If it has an image, video or document, the template's own file is already chosen; you can upload another one or pick it from the library.
4. Check the preview and click **Send template**.

{{shot:inbox-template|The template picker and variable fields in the inbox reply area.}}

The template is shown in the conversation as the customer saw it. Creating templates: [Message templates](/en/help/message-templates).

> **Important:** Templates cannot be sent to a contact who opted out. Consent rules: [Contacts and importing](/en/help/contacts-and-import).

## Internal notes and @mentions

What you write on the **Note** tab is never sent to the customer; only your team sees it.

To get a teammate's attention, mention them with **@** in the note. You can mention someone by:

- the part of their e-mail address before the @ (e.g. `@ayse` for `ayse@company.com`),
- their first name (e.g. `@Emma`),
- their first and last name written together (e.g. `@EmmaClark`).

Upper and lower case do not matter. Only members who can open the conversation are notified; mentioning yourself sends nothing.

{{shot:inbox-note|An internal note in a conversation mentioning a teammate with @.}}

The person mentioned is told in the notification centre and, by default, by web push and e-mail too. Notification preferences: [Notifications](/en/help/notifications).

If you use an AI agent, you can turn on **Note for Ora** while writing a note: Ora reads it as an instruction and never quotes it to the customer.

## Customer panel and tags

The **Customer** panel on the right shows the contact's name, phone, consent and **Tags**. You can edit the tags here; **Open contact** takes you to the contact's page for groups and custom fields. The **History** section lists assignments, closes and subscription changes in order.

With a connected online store, the **Orders** tab shows the customer's latest orders, their payment and shipment tracking ([WooCommerce](/en/help/woocommerce)).

If the customer writes a stop word such as "STOP" or "İPTAL", their marketing consent is turned off and this appears in the conversation's history.

## Working with Ora

Depending on your plan, Ora (the AI) can answer conversations too. At the top of the conversation:

- **Ora mode:** **Off**, **Suggest** (Ora suggests a reply, you send it), **Auto reply** or **Replies need your approval** (Ora writes, a person approves).
- **Hand to Ora** gives the conversation to Ora; **Take over** takes it on yourself.
- When Ora writes a suggestion, the card **Ora's suggestion** appears above the reply box: **Accept**, **Edit** or **Reject**.

When Ora hands a conversation to the team, a box above the messages shows the reason (for example **The customer asked for a person**), a short summary and the suggested next step. **Take over** in the box gives the conversation to you. More in [AI agents](/en/help/ai-agents).

## Related guides

- [Contacts and importing](/en/help/contacts-and-import)
- [Message templates](/en/help/message-templates)
- [Notifications](/en/help/notifications)
