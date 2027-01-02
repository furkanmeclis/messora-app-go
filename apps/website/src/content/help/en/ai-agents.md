---
title: "AI agents: answer on WhatsApp with AI"
seoTitle: "How to set up a WhatsApp AI agent | Messora"
description: "Set up Messora AI agents: instructions per number, auto reply or suggestions, handoff rules, information collection, AI credits and what your plan includes."
category: "ai"
order: 1
updated: 2027-01-02
howto:
  name: "How to set up an AI agent for a WhatsApp number in Messora"
  steps:
    - "In Settings, open AI settings and switch on Use AI."
    - "Open AI profiles in the sidebar and click New profile."
    - "Name the profile and choose the WhatsApp number it answers on."
    - "Describe your business, products and tone in the Instructions field."
    - "Set up auto reply, handoff to a person, information collection and allowed actions."
    - "Save the profile and try it with a sample conversation in the Test console."
faq:
  - q: "What happens when a customer asks for a person?"
    a: "The AI hands the conversation to your team right away. This rule is always on and cannot be switched off, because Meta's policy requires a quick, clear path to a person."
  - q: "If our AI credits run out, are customers left without an answer?"
    a: "No. Conversations the AI was answering are handed to your team with the reason AI credits used up and appear under Waiting for a person in the inbox. Credits renew at the start of the month."
  - q: "Can the AI change contact details on its own?"
    a: "It only collects the fields you allow in the profile and marks them as unverified. It never overwrites a value a person, an import or the API entered, or one a team member verified."
---

AI agents answer the messages your WhatsApp numbers receive using your instructions, or suggest replies to your team. Each agent is an **AI profile**: it is bound to one number, you write what it knows and how it talks, and you decide when it hands over to a person.

## Before you start: switch AI on

First install the **AI agents** extension from the **Market**. Then check that **Use AI** is switched on in **Settings → AI settings**. While it is off, no AI work runs anywhere: no replies, suggestions or automation steps. On the same page you can also set:

- **AI disclosure**: how the AI tells customers they are talking to an AI assistant (Turkish and English).
- **Data sharing notice**: the text explaining that messages go to the AI provider and are not used for training.
- **AI replies per conversation and hour**: a speed and cost guard; beyond it the conversation goes to an agent.
- **Messages the AI reads**: how many recent messages the AI sees in one turn.
- **Classify replies to campaigns**: the AI labels each contact's first written reply to a campaign as positive, negative or neutral.

**Owners**, **Admins** and **Managers** can see the AI settings and profiles. Profiles are changed by **Owners** and **Admins**; the AI settings by the owner and the people the owner chose under **Who can change these settings**.

## Creating an AI profile

{{shot:ai-agents|The AI profiles list: each profile's number, auto reply setting and whether it is active or paused.}}

On the **AI profiles** page, click **New profile**. Each number has at most one profile.

### Instructions

The **Instructions (system prompt)** field is the agent's source of knowledge: who it is, what it knows about the business (products, pricing policy, opening hours, return terms, frequent questions) and its tone. Write the most important facts here. For your website, files and longer lists of questions, use the [AI knowledge base](/en/help/ai-knowledge-base): agents search it while they answer. Messora adds the platform rules itself, such as handoff, disclosure and information collection.

Format the text with headings, lists and bold in the **Editor** view, or write it plainly in the **Markdown text** view. Headings and short lists help the agent follow long instructions. Very long texts open in the Markdown view only.

> **Tip:** In the inbox you can add a **Note for AI** to a conversation to give instructions for that conversation only (for example "Shipping is free for this customer"). The AI reads the note as an instruction and never quotes it to the customer.

### Auto reply or suggestions?

- With **Reply automatically** on, the AI answers the customer itself.
- With it off, the AI only writes **suggestions**; your team reviews them in the inbox with **Accept**, **Edit** or **Reject**.

Use **Status** to set the profile to **Paused** and stop it for a while.

### Handoff to a person

In **Handoff to a person** you choose when the AI gives the conversation to your team:

- **When the customer asks for a person**: always on. Meta's Business Messaging Policy requires a quick, clear path to a person.
- **When confidence is below**: the AI is not sure enough of its answer.
- **When the AI cannot answer**.
- **Always hand over these intents**: for example `complaint`, `refund_request`.
- **When the customer needs an action the AI may not take**.
- **When a person takes over**: **Stop the AI** or **Keep suggesting replies**.

On handoff the conversation goes to the team's pool (or its assignee); the inbox shows the reason, the AI's summary, the customer's need and a suggested next step. Conversations waiting for a person are listed under the **Waiting for a person** filter and the right people are notified ([Notifications](/en/help/notifications)).

The settings under **On handoff** are optional:

- **Ask the team when it does not know**: the AI does not hand over at once but asks everybody who can answer the customer. A card appears in the panel and the mobile app. Whoever says **I’m on it** has the question for 5 minutes; their answer goes to the customer word for word and the AI goes on. The customer may wait up to 10 minutes; without an answer the conversation is handed over as usual. A suggestion shows only with its source in the knowledge base and is never sent by itself. If you like, the customer gets a short message meanwhile. After the answer you can choose other customers who asked the same, one by one, and add the answer to the knowledge base. It does not work on numbers connected to ClickFix or outside the department's business hours.
- **Ask one question first when it does not know**: before it hands over for not knowing, the AI asks one clarifying question; if that does not help, it hands over. Requests for a person, critical intents and actions it may not take are always handed over at once.
- **Handoff message**: goes to the customer once when the conversation is handed over (while the 24-hour window is open). Do not promise anything you may not keep.
- **Responsible for handed over conversations**: a conversation nobody is responsible for is assigned to this person, who is notified. A department distributes its own conversations.

**Settings → AI → Usage** lists **Why the AI handed over**.

### Reading customers' files

Turn on **Read the customer's files** to let the AI read the pictures, PDF, Word, Excel and CSV files a customer sends and use them in its reply. It is off on every profile until you turn it on.

- For **payment receipts, identity and health documents** the AI decides nothing: the conversation always goes to your team.
- The AI does not guess at a file it cannot read or understand; it hands the conversation over (or asks one question first, if you turned that on).

### Information collection and allowed actions

With **Collect information from customers** on, the AI asks only for the fields you list (name, e-mail, custom fields), one or two at a time and after answering. Collected values are marked as collected by AI and not verified; your team can verify them on the contact card. **May create a contact for an unknown number** and **May update existing contact fields** are separate permissions. With **Hand a new contact to the team once the required fields are collected** you can pass a ready lead to, say, your sales team. Special categories of data such as health, beliefs, identity or card numbers and passwords cannot be added as fields.

**Allowed actions** limit what the AI may do: **Create contacts**, **Update contact fields**, **Add tags**, **Assign conversations**, **Add internal notes**, and **Automations it may run**.

### Natural reply speed

This section is off by default: the AI sends its reply as soon as it is ready. With **Wait before sending the reply** on, it waits between the **shortest** and the **longest** time you choose after the customer's last message (at most 120 seconds).

- **Wait longer for longer replies**: long replies go out later. When off, the wait is random.
- **Show "typing…" while it waits**: the customer sees the indicator. It marks their message as read, and it is not shown when read receipts are off in **Settings → General**.
- If the customer writes again meanwhile, the AI answers all messages together.
- If an agent writes or takes over, or the conversation is closed, the waiting reply is not sent. If the AI is switched off, the conversation goes to your team.

The setting only changes when a reply is sent. Whether the AI says that it is an AI follows the setting below, and when a customer asks, it always tells the truth.

### Lookups

Under **Lookups** you choose what the AI may look at while it answers. With **Online store** on, it reads products, prices, stock and the customer's own orders in your connected store ([WooCommerce](/en/help/woocommerce)). It only reads, and it shares an order only with the phone number the order was placed with. Its lookups appear on the conversation's **Activity** tab. A reply that looked something up makes more than one AI request, so it uses more credits.

### Saying it is an AI

**In the first message** (default), **When asked** or **Never**. With "Never" the panel warns you, because customers may think they are talking to a person.

### Test console

Try the saved profile with sample messages in the **Test console**. You see the reply, the confidence, the intent, the handoff decision and the collected details. Nothing is sent to a customer. With lookups on, the console uses sample store data.

## AI in the inbox

A conversation's header shows who is answering and the **Ora mode**: **Off**, **Suggest**, **Auto reply** or **Replies need your approval** (Ora writes, and the reply is sent once an agent approves it). **Hand to Ora** gives the conversation to Ora; **Take over** gives it to you, and an agent writing a reply takes it over too. With **Ora for this contact** switched off in the customer panel, Ora never answers that contact. Because Ora sends free text, it only answers inside the 24-hour customer service window. See [Team inbox](/en/help/team-inbox).

You can also use AI in automations (steps such as **AI: auto reply** and **AI: detect intent**): [Automations](/en/help/automations).

## AI credits and plans

AI agents are part of every plan; how many profiles you can create and the **AI credits** included each month depend on your plan ([Pricing](/en/pricing)). AI requests use Messora AI and spend credits; nothing needs setting up and there is no model to choose.

You see the remaining credits on **Settings → Plan and usage**, and what the AI used on **Settings → Usage** (in the AI group). When the credits run out:

- conversations the AI was answering are handed to your team with the reason **AI credits used up**;
- AI steps in automations stop;
- a notice appears on every page.

Credits renew every month. For plan details see [Billing and plans](/en/help/billing-and-plans).

> **Important:** Messora sends conversations only to the configured AI provider and asks providers not to keep the data where they offer that option. WhatsApp data is not used to train models. Details: [Security](/en/security).
