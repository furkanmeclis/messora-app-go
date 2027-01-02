---
title: "Ora profiles: let Ora answer your customers on WhatsApp"
seoTitle: "How to set up a WhatsApp AI agent | Messora"
description: "Set up profiles for Ora, Messora's AI: instructions per number, auto reply or suggestions, handoff rules, information collection, Ora credits and what your plan includes."
category: "ai"
order: 1
updated: 2027-01-02
howto:
  name: "How to set up an Ora profile for a WhatsApp number in Messora"
  steps:
    - "In Settings, open Company Ora settings and switch on Use Ora."
    - "Open Ora profiles in the sidebar and click New profile."
    - "Name the profile and choose the WhatsApp number it answers on."
    - "Describe your business, products and tone in the Instructions field."
    - "Set up auto reply, handoff to a person, information collection and allowed actions."
    - "Save the profile and try it with a sample conversation in the Test console."
faq:
  - q: "What happens when a customer asks for a person?"
    a: "Ora hands the conversation to your team right away. This rule is always on and cannot be switched off, because Meta's policy requires a quick, clear path to a person."
  - q: "If our Ora credits run out, are customers left without an answer?"
    a: "No. Conversations Ora was answering are handed to your team with the reason Ora credits used up and appear under Waiting for a person in the inbox. Credits renew at the start of the month."
  - q: "Can Ora change contact details on its own?"
    a: "It only collects the fields you allow in the profile and marks them as unverified. It never overwrites a value a person, an import or the API entered, or one a team member verified."
---

Ora is the name of Messora's AI. It answers the messages your WhatsApp numbers receive using your instructions, or suggests replies to your team. For each number you create an **Ora profile**: you write what Ora knows there and how it talks, and you decide when it hands over to a person.

## Before you start: switch Ora on

First install the **AI agents** extension from the **Market**. Then check that **Use Ora** is switched on in **Settings → Company Ora settings**. While it is off, Ora does nothing anywhere: no replies, suggestions or automation steps. On the same page you can also set:

- **AI disclosure**: how Ora tells customers they are talking to an AI assistant (Turkish and English).
- **Data sharing notice**: the text explaining that messages go to the AI provider and are not used for training.
- **Ora replies per conversation and hour**: a speed and cost guard; beyond it the conversation goes to an agent.
- **Messages Ora reads**: how many recent messages Ora sees in one turn.
- **Classify replies to campaigns**: Ora labels each contact's first written reply to a campaign as positive, negative or neutral.

**Owners**, **Admins** and **Managers** can see the Ora settings and profiles. Profiles are changed by **Owners** and **Admins**; the Ora settings by the owner and the people the owner chose under **Who can change these settings**.

## Creating an Ora profile

{{shot:ai-agents|The Ora profiles list: each profile's number, auto reply setting and whether it is active or paused.}}

On the **Ora profiles** page, click **New profile**. Each number has at most one profile.

### Instructions

The **Instructions (system prompt)** field is Ora's source of knowledge: who it is, what it knows about the business (products, pricing policy, opening hours, return terms, frequent questions) and its tone. Write the most important facts here. For your website, files and longer lists of questions, use the [Ora knowledge base](/en/help/ai-knowledge-base): Ora searches it while it answers. Messora adds the platform rules itself, such as handoff, disclosure and information collection.

Format the text with headings, lists and bold in the **Editor** view, or write it plainly in the **Markdown text** view. Headings and short lists help Ora follow long instructions. Very long texts open in the Markdown view only.

> **Tip:** In the inbox you can add a **Note for Ora** to a conversation to give instructions for that conversation only (for example "Shipping is free for this customer"). Ora reads the note as an instruction and never quotes it to the customer.

### Auto reply or suggestions?

- With **Reply automatically** on, Ora answers the customer itself.
- With it off, Ora only writes **suggestions**; your team reviews them in the inbox with **Accept**, **Edit** or **Reject**.

Use **Status** to set the profile to **Paused** and stop it for a while.

### Handoff to a person

In **Handoff to a person** you choose when Ora gives the conversation to your team:

- **When the customer asks for a person**: always on. Meta's Business Messaging Policy requires a quick, clear path to a person.
- **When confidence is below**: Ora is not sure enough of its answer.
- **When Ora cannot answer**.
- **Always hand over these intents**: for example `complaint`, `refund_request`.
- **When the customer needs an action Ora may not take**.
- **When a person takes over**: **Stop Ora** or **Keep suggesting replies**.

On handoff the conversation goes to the team's pool (or its assignee); the inbox shows the reason, Ora's summary, the customer's need and a suggested next step. Conversations waiting for a person are listed under the **Waiting for a person** filter and the right people are notified ([Notifications](/en/help/notifications)).

The settings under **On handoff** are optional:

- **Ask the team when it does not know**: Ora does not hand over at once but asks everybody who can answer the customer. A card appears in the panel and the mobile app. Whoever says **I’m on it** has the question for 5 minutes; their answer goes to the customer word for word and Ora goes on. The customer may wait up to 10 minutes; without an answer the conversation is handed over as usual. A suggestion shows only with its source in the knowledge base and is never sent by itself. If you like, the customer gets a short message meanwhile. After the answer you can choose other customers who asked the same, one by one, and add the answer to the knowledge base. It does not work on numbers connected to ClickFix or outside the department's business hours.
- **Ask one question first when it does not know**: before it hands over for not knowing, Ora asks one clarifying question; if that does not help, it hands over. Requests for a person, critical intents and actions it may not take are always handed over at once.
- **Handoff message**: goes to the customer once when the conversation is handed over (while the 24-hour window is open). Do not promise anything you may not keep.
- **Responsible for handed over conversations**: a conversation nobody is responsible for is assigned to this person, who is notified. A department distributes its own conversations.

**Settings → Ora → Usage** lists **Why Ora handed over**.

### Reading customers' files

Turn on **Read the customer's files** to let Ora read the pictures, PDF, Word, Excel and CSV files a customer sends and use them in its reply. It is off on every profile until you turn it on.

- For **payment receipts, identity and health documents** Ora decides nothing: the conversation always goes to your team.
- Ora does not guess at a file it cannot read or understand; it hands the conversation over (or asks one question first, if you turned that on).

### Information collection and allowed actions

With **Collect information from customers** on, Ora asks only for the fields you list (name, e-mail, custom fields), one or two at a time and after answering. Collected values are marked as collected by Ora and not verified; your team can verify them on the contact card. **May create a contact for an unknown number** and **May update existing contact fields** are separate permissions. With **Hand a new contact to the team once the required fields are collected** you can pass a ready lead to, say, your sales team. Special categories of data such as health, beliefs, identity or card numbers and passwords cannot be added as fields.

**Allowed actions** limit what Ora may do: **Create contacts**, **Update contact fields**, **Add tags**, **Assign conversations**, **Add internal notes**, and **Automations it may run**.

### Natural reply speed

This section is off by default: Ora sends its reply as soon as it is ready. With **Wait before sending the reply** on, it waits between the **shortest** and the **longest** time you choose after the customer's last message (at most 120 seconds).

- **Wait longer for longer replies**: long replies go out later. When off, the wait is random.
- **Show "typing…" while it waits**: the customer sees the indicator. It marks their message as read, and it is not shown when read receipts are off in **Settings → General**.
- If the customer writes again meanwhile, Ora answers all messages together.
- If an agent writes or takes over, or the conversation is closed, the waiting reply is not sent. If Ora is switched off, the conversation goes to your team.

The setting only changes when a reply is sent. Whether Ora says that it is an AI follows the setting below, and when a customer asks, it always tells the truth.

### Lookups

Under **Lookups** you choose what Ora may look at while it answers. With **Online store** on, it reads products, prices, stock and the customer's own orders in your connected store ([WooCommerce](/en/help/woocommerce)). It only reads, and it shares an order only with the phone number the order was placed with. Its lookups appear on the conversation's **Activity** tab. A reply that looked something up makes more than one Ora request, so it uses more credits.

### Saying it is an AI

**In the first message** (default), **When asked** or **Never**. With "Never" the panel warns you, because customers may think they are talking to a person.

### Test console

Try the saved profile with sample messages in the **Test console**. You see the reply, the confidence, the intent, the handoff decision and the collected details. Nothing is sent to a customer. With lookups on, the console uses sample store data.

## Ora in the inbox

A conversation's header shows who is answering and the **Ora mode**: **Off**, **Suggest**, **Auto reply** or **Awaiting approval** (Ora writes, and the reply is sent once an agent approves it). **Hand to Ora** gives the conversation to Ora; **Take over** gives it to you, and an agent writing a reply takes it over too. With **Ora for this contact** switched off in the customer panel, Ora never answers that contact. Because Ora sends free text, it only answers inside the 24-hour customer service window. See [Team inbox](/en/help/team-inbox).

You can also use Ora in automations (steps such as **Ora: auto reply** and **Ora: detect intent**): [Automations](/en/help/automations).

## Ora credits and plans

Ora can answer customers on every plan; how many profiles you can create and the **Ora credits** included each month depend on your plan ([Pricing](/en/pricing)). Each request Ora makes spends credits; nothing needs setting up and there is no model to choose.

You see the remaining credits on **Settings → Plan and usage**, and what Ora used on **Settings → Usage** (in the Ora group). When the credits run out:

- conversations Ora was answering are handed to your team with the reason **Ora credits used up**;
- Ora steps in automations stop;
- a notice appears on every page.

Credits renew every month. For plan details see [Billing and plans](/en/help/billing-and-plans).

> **Important:** Messora sends conversations only to the configured AI provider and asks providers not to keep the data where they offer that option. WhatsApp data is not used to train models. Details: [Security](/en/security).
