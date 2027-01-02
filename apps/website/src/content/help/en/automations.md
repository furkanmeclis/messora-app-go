---
title: "Automations: automatic replies and follow-ups on a flow canvas"
seoTitle: "How to set up WhatsApp automations | Messora"
description: "Build Messora automations on the flow canvas: triggers, steps, conditions, waits, template sends, Ora steps, ready-made automations and run history."
category: "messaging"
order: 3
updated: 2027-01-02
howto:
  name: "How to set up an automation in Messora"
  steps:
    - "Open Automations in the sidebar and click New automation, or install a ready-made automation from the Market."
    - "Select the trigger node on the canvas and choose when the automation starts."
    - "Drag steps from the Nodes panel onto the canvas and connect the nodes."
    - "Select each node and fill in its fields in the Inspector on the right."
    - "Name the automation and save it with Create automation or Save changes."
    - "Click Try to see step by step what it would do, without sending anything."
    - "When you are ready, switch on Active and follow the results in Run history."
faq:
  - q: "Why does my new automation not run?"
    a: "Automations are created switched off. Turn on the Active switch in the Inspector or in the list. A ready-made automation cannot be switched on until the steps marked Setup needed are filled in."
  - q: "Can an automation send a message after the 24-hour window has closed?"
    a: "The Reply step sends free text and only works while the 24-hour customer service window is open; otherwise it is skipped. To reach the customer outside the window, use the Send template step with an approved template."
  - q: "Can two automations trigger each other in a loop?"
    a: "No. Nothing an automation does (messages it sends, tags it adds, conversations it closes) starts another automation. An automation also runs only once for the same event."
---

Automations act for you when something happens: they answer an incoming message, tag a contact, wait a while and follow up, or hand the conversation to your team. Each automation has one **trigger** followed by **steps**, and you edit it on an n8n-style flow canvas.

## The Automations page

Open **Automations** in the sidebar. The list shows each automation's name, trigger, **Active** switch, number of runs and last run. **New automation** starts with an empty canvas. To start from a proven flow, install a ready-made automation from the Market (see below).

> **Note:** Seeing and editing automations depends on your role's permissions. If you may only view them, the editor says "You can view this automation but not change it." See [Roles and permissions](/en/help/roles-and-permissions).

## The flow canvas

{{shot:automation-canvas|An automation's flow canvas: the trigger node at the top, connected steps below it, the node palette on the left and the inspector on the right.}}

The canvas has three parts:

- **Nodes** (left): every step you can add, grouped into **Message**, **Contact & inbox**, **Flow**, **Ora** and **Integration**. Drag a node onto the canvas, or click it to add it after the selected node.
- **Canvas** (centre): the trigger is at the top. To connect two nodes, drag from a node's bottom handle to another node's top handle. Each node has exactly one incoming connection.
- **Inspector** (right): the settings of the selected node, of the trigger, or of the automation itself (name, description, **Active**).

The canvas controls offer **Zoom in**, **Zoom out**, **Fit to screen**, **Overview map**, **Tidy up the layout** (automatic arrangement) and **Full screen**. ⌘/Ctrl+Z undoes, ⇧⌘/Ctrl+Shift+Z redoes, ⌘/Ctrl+S saves, Backspace or Delete removes the selection. If you delete a step between two nodes, the nodes before and after it are connected. What a step you have just added still lacks is shown once you leave the field or the step. A missing value, an unconnected node or a condition nested too deeply is shown on the node with a red outline and a message.

## Triggers

| Trigger | Fires when |
|---|---|
| **Message received** | A customer message arrives: any message, or one that contains, exactly matches or starts with a keyword |
| **New contact** | The first message ever arrives from a contact |
| **Tag added** | A person or an integration adds the tag to a contact (CSV imports do not fire it) |
| **Message status** | An outbound message is delivered, read or fails |
| **Conversation closed** | A conversation is closed |
| **Subscription request** | The customer writes a stop word, an opt-out request or a resubscribe word |
| **Window closing** | The 24-hour window is about to close and the customer's message is still unanswered |
| **No reply** | Nobody answered for a set time: the customer, or the team |
| **Campaign reply** | A customer replies to a campaign message |
| **Reaction** | The customer reacts positively or negatively (an emoji or a campaign reaction) |
| **Template button** | The customer taps the template button this automation is assigned to, in a campaign started with button automations on |
| **Ora escalation** | Ora hands a conversation to a person |

Every trigger has a **Cooldown per contact**: within that time, at most one run per contact. Runs that only checked a condition and did nothing do not count. A new automation that gives every message the same answer starts with 1 hour, so that customers do not get that answer again with every message they write; you can change it.

> **Important:** On WhatsApp only a message from the customer reopens the 24-hour window. Use **Window closing** to give the customer a genuinely useful answer or to alert your team, never to send filler to "keep the window open".

## Steps

Common steps:

- **Reply**: a free-text message; only sent inside the 24-hour window.
- **Send template**: an approved template message with its variables. For templates with an image, video or document the template's own file is already chosen; you can pick another one from the [media library](/en/help/media-library). For templates see [Message templates](/en/help/message-templates). A marketing template goes only to contacts who gave consent; for the others the step is skipped. **Also send when consent is unknown** includes contacts whose consent is unknown, if your company's settings allow it. Contacts who refused never get it.
- **Add tag**, **Remove tag**, **Add to group**, **Set field**: update the contact.
- **Assign conversation**, **Close conversation**, **Hand to a person**, **Internal note**: inbox workflow. An internal note is never sent to the customer.
- **Wait**: pauses the run for 1 second to 30 days. Waits resume where they left off, even after a server restart.
- **Condition**: splits the flow. One of the **Yes** and **No** paths runs; the steps on the **Then** output run afterwards in both cases. A condition can look at the message text, whether the message came outside working hours, contact fields, tags, whether the window is open and more.
- **Mute automations**: no automation starts for the contact for a set time.
- **HTTP request** and **Send e-mail**: notify outside systems (e-mail needs SMTP to be configured).

The **Insert** menu of a text field lists by name what can go into the text: the customer's name, the phone number, the customer's message and more. Your choice is written as a placeholder such as `{{name}}` or `{{message}}` and filled in when the message is sent.

A step that cannot apply (window closed, contact opted out, empty template variable) is logged as **Skipped** and the run continues. A step that errors stops the run as **Failed**.

### Ora steps

The steps in the **Ora** group bring Ora into the flow: **Ora: write a message**, **Ora: analyse message**, **Ora: detect intent** (follow it with a **Condition** to branch), **Ora: collect details**, **Ora: choose segment**, **Ora: auto reply**, **Ora: route to an agent** and **Ora: build customer profile**. **Hand to Ora** gives the conversation to the number's Ora profile.

Ora steps need Ora to be switched on for the workspace; while it is off, the canvas marks these nodes with a warning. Ora steps use Ora credits. See [Ora profiles](/en/help/ai-agents).

## Ready-made automations and sector suggestions

Ready-made automations are free content packs in the **Market**, under **Ready automations**: welcoming new customers, an unsubscribe request, handing over to an agent, an answer outside working hours, a 24-hour window reminder, following up when the customer goes quiet, campaign follow-up, positive and negative customer responses and more. Open **Market** in the sidebar and choose that category. Open one, check what it adds and install it in the language of your choice, accepting its privacy declaration (owners and admins). The automation starts switched off and is fully editable. Some flows have values only you can choose (for example which template); those nodes are marked **Setup needed** and the automation cannot be switched on until they are filled in. Those that answer or read with Ora need the AI agents extension installed and active.

If you chose your sector in the setup wizard or in the **Suggestions for your sector** card on the overview page, **Recommended automations** lists the ready automations that suit it; each opens its Market page.

## Switching on, off and saving

A new automation is saved with **Create automation**, an existing one with **Save changes**. To run it, switch on **Active**; inactive automations never start. How many automations can be active at once depends on your plan ([Pricing](/en/pricing)).

> **Tip:** Saving a change to the trigger or the steps cancels that automation's runs in progress. Moving nodes around on the canvas does not affect them.

## Trying an automation

Click **Try** above the canvas to see what the automation would do before it goes live. It uses the flow as it stands on the canvas, saved or not.

1. Choose **Sample data** (a made-up name, tags and consent) or **A contact** from your list.
2. If the trigger is a message, write what the customer says. Left empty, a message that starts the automation is assumed.
3. Click **Try it**.

The path is numbered on the canvas, and each step is listed with its result: which way a condition went, which message would be sent and why a step would be skipped. Waits are passed over. **Nothing is sent, no contact changes, no outside address is called and no Ora credit is spent.**

Steps that need the outside world (Ora, HTTP request, e-mail) show **Not carried out**, and what depends on their answer is marked as not certain. You can carry out one such step, or really send one message to the chosen contact, with the button under it. A confirmation first says what will happen.

## Run history

The editor's **Run history** link lists every run of the automation: the status (**Queued**, **Running**, **Waiting**, **Completed**, **Failed**, **Cancelled**), the contact, start and end time, and the error. **Details** shows the result of each step. Steps that send a message show where it stands now: **On its way**, **Sent**, **Delivered**, **Read**, or **Not delivered** with the reason. A run with a message that was not delivered is marked **A message did not reach the customer** in the list. **View on canvas** numbers the path the run took on the canvas; steps it did not reach are dimmed, and the step where it failed or waits is marked. Failed runs also reach the [notification centre](/en/help/notifications) if you have that notification switched on.
