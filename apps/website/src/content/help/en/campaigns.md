---
title: "Campaigns: bulk WhatsApp sending, scheduling and analysis"
seoTitle: "Creating a WhatsApp campaign"
description: "Send an approved template to a segment, group or tag with Messora's campaign wizard, schedule it, set up campaign protection and follow the results."
category: "messaging"
order: 2
updated: 2026-12-29
howto:
  name: "How to create a WhatsApp campaign in Messora"
  steps:
    - "On the Campaigns page click New campaign."
    - "In the Basics step name the campaign and choose the sender number."
    - "In the Template step choose an approved template."
    - "In the Variables step fill each variable with contact data or fixed text and set fallbacks."
    - "In the Audience step choose a segment, group, tag or all contacts."
    - "In the Review step check the consent summary and the pre-launch analysis, and send yourself a test."
    - "Choose Start now or Schedule, then start, schedule or save the campaign as a draft."
faq:
  - q: "Do contacts who opted out receive campaigns?"
    a: "No. Contacts who turned off marketing, stopped you in WhatsApp or cannot be reached are always skipped. The review step shows how many contacts are eligible and why the others are blocked."
  - q: "Can I stop a running campaign?"
    a: "Yes. Pause stops new messages going out; messages already handed to Meta still arrive. Resume continues with the remaining recipients. Cancel permanently cancels the recipients not sent to yet."
  - q: "Who pays for campaign messages?"
    a: "Meta sets the message prices. Meta bills your WhatsApp Business account directly. The estimated Meta cost on the review step is calculated from the rate card."
---

A campaign sends a template approved by Meta to a segment, group or tag of your contacts, at the pace your number allows. Messora sends to each contact once, always leaves out people who refused, and lets you follow the send live.

## The Campaigns page

Open **Campaigns** in the sidebar. The list shows each campaign's status, progress, delivered, read and reply rates, and timing, with the latest activity first; narrow it with the status filter.

{{shot:campaigns|The campaigns list with status, progress, template and timing.}}

| Status | Meaning |
|---|---|
| **Draft** | Saved, not started. |
| **Scheduled** | Starts at the chosen date and time. |
| **Preparing** | Recipients are being collected. |
| **Running** | Sending is in progress. |
| **Paused** | Stopped by a user or by Messora. |
| **Waiting for limit** | The messaging limit is reached; it continues by itself when the limit frees up. |
| **Completed**, **Cancelled**, **Failed** | The campaign has ended. |

## Before you start

- A connected WhatsApp number: [Connecting your WhatsApp Business account](/en/help/connect-whatsapp).
- An **Approved** template for the sender's account: [Message templates](/en/help/message-templates).
- Your contacts, and tags, groups or segments that group them: [Contacts and importing](/en/help/contacts-and-import).

## Creating a new campaign

Click **New campaign**. The wizard has five steps.

{{shot:campaign-new|The campaign wizard with its steps and a preview of the template.}}

### 1. Basics

Give the campaign a **Name** (e.g. "November newsletter") and choose the **Sender** number. The number's messaging limit appears under the choice. If Meta has not reported it yet, the campaign goes to at most 250 people a day until it does; see [Messaging limit](/en/help/phone-numbers-and-display-name).

### 2. Template

Only templates Meta approved for the sender number's account are listed. The window for choosing one has search, order, filters for category, language and tag, and a large preview: [Choosing a template](/en/help/message-templates). For limited-time offer templates you can link an **Offer**: the linked offer fills the countdown end, the coupon and the image, and pauses the campaign when it ends. See [Offers](/en/help/offers).

### 3. Variables

Fill each template variable with contact data or fixed text. As contact data you can use the name (`{{name}}`, `{{first_name}}`), phone, e-mail, the contact's **Variable 1–5** fields or a custom field.

- **Fallbacks:** the text used when a contact has no value. Meta refuses empty variables, so without a fallback the contact is skipped (**Skip the contact**).
- If the template's header or cards have an image, video or document, the template's own file is already chosen. You can take another one: upload it or pick it from the media library: [Media library](/en/help/media-library).
- For website buttons with a dynamic address, enter the end of the address.

### 4. Audience

Choose who receives the campaign: **A segment**, **A group**, **A tag**, **All contacts** or **Not reached before** (re-targets the contacts a finished campaign did not reach, by reason). The approximate number of contacts appears under the choice. Duplicate numbers and people who refused are always left out when the campaign starts. A marketing campaign goes only to people who gave consent; the review step shows how many people's consent is unknown and lets you include them on purpose.

### 5. Review

The last step shows everything together:

- **Consent summary:** how many contacts are eligible, warned and blocked, and why.
- **Who gets this marketing message?** Shown for marketing templates when the consent of some people is unknown. **Only people who gave consent** is selected. The other choice names the number of people it adds; choose it only if you have their consent elsewhere. People who refused never receive it, and your company's settings can rule this choice out: [Contacts and importing](/en/help/contacts-and-import).
- **Pre-launch analysis:** estimated duration and finish, whether the send fits the messaging limit, the **Estimated Meta cost** (when no price is known for some recipients, the panel says so) and, when there is enough history, the expected delivery, read and reply rates. The forecast is fixed when the campaign starts.
- **Positive / negative mapping:** label the template's quick reply buttons as positive, negative or neutral; the analysis counts recipients accordingly.
- **People Meta puts off:** shown for marketing templates; you choose when they are tried again, see [People Meta puts off](#people-meta-puts-off).
- **Priority:** campaigns on the same number share its capacity by priority (**High**, **Normal**, **Low**).
- **Advanced:** an optional rate cap (messages per second) and the number of messages sent at once. Leave them empty if unsure.

Under **When** choose **Start now** or **Schedule**. When scheduling, the date and time are in the time zone of your profile. Then click **Save draft**, **Schedule campaign** or **Start campaign**. Before it starts or is scheduled, a confirmation shows how many people will receive the message and the estimated cost.

When automations are assigned to the template's buttons, the confirmation says which button starts which automation and asks **Run them for this campaign?**; see [Automations started by buttons](#automations-started-by-buttons).

### Send yourself a test

Click **Send me a test** on the review step, or on the page of a campaign that has not started. Enter your WhatsApp number and click **Send test**: the campaign's real message arrives, with its image, video or document, its buttons and the values of a person from the audience. Your number is remembered for next time.

- The estimated Meta fee is shown before you send; Meta charges a test like any other message.
- Tests are marked **Test** in the list and never count in the campaign's results.
- The sending rules apply to a test too: a number that refused your messages does not get one.
- You need the permission to start campaigns, and can send at most 20 tests an hour.

> **Note:** Users who cannot start campaigns can save the draft; someone allowed to start campaigns sends it. While your contact quota is exceeded, campaigns cannot start; see [Contacts and importing](/en/help/contacts-and-import).

### Drafts from the API

Your CRM or other software can leave a campaign as a draft with an API key. Everybody who may start campaigns is notified; the list and the campaign's page say **Created via the API**, and the page also names the key.

The draft can carry a **suggested start**. The campaign does not start by itself at that time: when you have checked the draft and click **Schedule** (**Start** in the mobile app), the suggested time is chosen already and you can change it. If it has passed, this is said clearly and it is not chosen. To set this up, see [API keys and webhooks](/en/help/api-keys-and-webhooks).

## Managing the send

The campaign's page shows the send live: recipients; sent, delivered, read, failed and waiting messages, rate and time left.

- **Pause:** no new messages go out; messages already handed to Meta still arrive, the rest are held.
- **Resume:** consent is checked again for the remaining recipients and sending continues. You can also schedule the resume for later. Recipients already sent to are never sent to again.
- **Cancel campaign:** recipients not sent to yet are cancelled; this cannot be undone.
- **Back to draft:** takes the schedule off a campaign that has not started; you can edit it and schedule it again.

### Automations started by buttons

Each quick reply button of a template can have an automation: [Assigning an automation to a template button](/en/help/message-templates). If you choose **Yes, run them** when you start or schedule the campaign, that automation runs when a customer taps the button in this campaign's message.

- Your answer and the assignments of that moment are kept with the campaign. Changing an assignment on the template later does not affect a campaign that has started or is scheduled.
- Each button runs once per person. Tapping the same button again counts as an ordinary message.
- When an automation is off or deleted, the confirmation warns you; the campaign is still sent and the customer's message arrives in the inbox.
- When the automation writes to the customer, the AI does not answer that message as well. Your other automations, for example those with the **Message received** trigger, still run.
- **Buttons** on the campaign's page shows how many people tapped each button and how many automations started.

### People Meta puts off

Meta limits how many marketing messages a person gets and puts some messages off. These people do not get the message; Messora tries them again later. Once the sending is over, the campaign's page shows how many people wait and when the next try is. With **Change the plan** you decide:

- **Automatically:** each person is tried again 24 hours after they were put off. This is what happens if you choose nothing else.
- **Choose a date and time:** they are tried at that time. The first 24 hours cannot be chosen.
- **Do not try again:** nobody is tried again. With nobody else left, the campaign ends at once.
- **One or two more tries:** if Meta puts someone off again, the second try follows a day later.
- **Last date:** after it nobody gets a message from this campaign, not even people still waiting for their first one.

You can make the same choice while creating the campaign, in the **Review** step. Quiet hours, consent, the messaging limit and campaign protection apply to the later tries too. Nobody who got the message is sent it again.

### When Meta changes the template's category

Meta can move a template to another category later. A **Utility** template can become **Marketing**, for example, and each message then costs more. Messora never sends in a category you did not approve:

- **When you start:** the category is read from Meta again. If it changed, you see the old and new category and the old and new estimated cost, and confirm again. A scheduled campaign pauses instead and you get a notification.
- **While it sends:** the campaign stops when Meta changes the category or charges messages in a more expensive one. Its page shows the reason, the cost so far, the people left and the estimated cost of the rest.
- **Resume** means you approve the new category. If it goes on as marketing, marketing consent and İYS are checked again for everybody left, including messages already waiting in the queue.
- **Cancel campaign** ends it without sending to the rest.

If Meta cannot be reached, nothing is sent. A scheduled campaign keeps trying for 15 minutes, then pauses and notifies you.

The **Pause history** shows each pause's reason and the figures at that moment.

## Campaign protection

**Settings → Messaging → Campaign protection** watches the signals Meta gives while a campaign is sending. Real danger signs stop the campaign. Messages Meta only puts off are a warning. Meta does not tell which customer blocked or reported you, so no such number is shown.

**Danger signs.** Each of these stops the campaign on its own:

| Setting | What it does |
|---|---|
| **Stop at once when Meta limits the number's sending (code 131048)** | Stops as soon as Meta reports this limit. |
| **Stop when Meta restricts the account** | Stops when an account restriction is reported. |
| **Stop when Meta pauses or disables the template** | Stops when the template's status changes. |
| **Stop when the number's or the template's quality is at** | **Red**, **Yellow or red** or **Never**. |
| **Also stop when quality falls below what it was at the start** | Stops when it falls from green to yellow, for example. |
| **Stop when more than this share opts out after the campaign (%)** | Counts people who leave in the panel, with a stop word or in WhatsApp. |

**Messages Meta puts off (131049).** Meta holds some marketing messages back so that nobody gets too many. This is not a penalty, and the share differs a lot from list to list. Above the share you set, the campaign's page shows a warning. Turn on **Also stop the campaign above this share** if you want it to stop.

People who had turned marketing off in WhatsApp before (131050) are counted on their own and never stop a campaign. They are marked and skipped by later marketing campaigns.

**Your earlier campaigns.** The settings page shows the rates of your finished campaigns together, and a suggestion based on them. Thresholds never change on their own. If there are too few campaigns, the page says so.

**Preview.** The **Preview** button shows where your latest campaigns would have stopped with the settings on screen. It changes nothing.

### When a campaign stops

The campaign's page says which rule stopped it, how many people out of how many, the threshold and what to do. A red box is a danger sign, an amber box a warning. After a danger sign, you confirm that you looked at the cause before the campaign goes on. When you resume, counting starts again.

All signals, and how they changed over time, are under **Analysis center → Sending health**.

## Analysis center

The **Analysis center** on the campaign's page shows what Meta reported and what Messora calculated side by side. Tabs: **Overview**, **Cost**, **Sending health**, **Breakdowns**, **Forecast vs actual** and **Reports**.

- The **Overview** tab shows where messages drop off on the way from sent to replied.
- The chart over time on the same tab shows sent, delivered, read, replied and failed messages. You choose the period (**First hour**, **First 24 hours**, **All**, **Custom**) and the interval (1 minute to 1 day, or **Automatic**); the **Cumulative** view shows how the total grows. Click a measure to hide it, or read the same numbers with **Show as a table**. Times are in your workspace's time zone. In the mobile app the chart is on the **Analytics** screen.
- Every figure names its source: **Meta** (delivery statuses, errors, pricing category) or **System calculation** (audience, replies, positive/negative reactions, opt-outs, forecasts).
- A reply or opt-out is credited to the campaign that reached the contact last, within the attribution window (7 days by default).
- Filter the recipients table by status, tag or group, tag the recipients you select, or open a follow-up campaign draft with them.
- Export the recipient list as CSV or Excel, and get the campaign report as Excel or as a PDF ready to print and share. Large exports are downloaded from the **Reports** tab when ready.

Meta does not report which customer blocked or reported you, so the **Sending health** tab shows aggregate signals only.

## Meta charges

Meta prices campaign messages by the recipient's country and the template's category. The **Estimated Meta cost** on the review step is calculated from the rate card on **Settings → WhatsApp → Meta prices**; countries missing from the rate card are not guessed: the panel says for how many recipients the price is unknown. The actual cost appears on the **Cost** tab.

Meta charges you directly for messages, whichever way you are connected: the fees go to your WhatsApp Business Account and its payment method at Meta. Messora never deducts them from a balance; the estimate is only there to help you plan. For current prices: [Pricing](/en/pricing), [WhatsApp pricing 2026](/en/blog/whatsapp-pricing-2026-guide).

## Related guides

- [Labelling and comparing campaigns](/en/help/compare-campaigns)
- [Message templates](/en/help/message-templates)
- [Phone numbers and display name](/en/help/phone-numbers-and-display-name)
- [Automations](/en/help/automations)
