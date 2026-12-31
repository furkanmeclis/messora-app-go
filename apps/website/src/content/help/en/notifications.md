---
title: "Notifications: stay informed in the panel, by push and by e-mail"
seoTitle: "Notification centre and notification settings | Messora"
description: "Use the Messora notification centre; set the panel, push and e-mail channels, e-mail summaries, quiet hours and the workspace's notification defaults."
category: "workspace"
order: 3
updated: 2026-12-31
howto:
  name: "How to set your notification preferences in Messora"
  steps:
    - "Open Notifications in the Account section of the sidebar."
    - "In the Events table, switch the In the panel, Push and E-mail channels on or off for each event."
    - "Under E-mail delivery, choose At once, Hourly summary or Daily summary."
    - "Optionally switch on Use quiet hours and enter the start and end times."
    - "Under Push notifications, click Turn on for this device and allow it in the browser."
    - "Click Save."
faq:
  - q: "Does Messora need to be open to receive push notifications?"
    a: "No. Once push notifications are on for a device, you get them while the browser runs even if no Messora tab is open. They work in Chrome, Edge, Firefox and Safari (macOS, and iOS when added to the home screen)."
  - q: "Do I lose notifications during quiet hours?"
    a: "No. During quiet hours no push notifications or immediate e-mails are sent; the e-mails arrive when the quiet hours end. If customers are still waiting for a reply then, one push notification says how many. The panel keeps showing everything."
  - q: "Can I turn off security notifications?"
    a: "The notification for a new sign-in to your account is always on in the panel and cannot be switched off. A security e-mail is also sent for that sign-in."
---

Notifications gather everything in this workspace that concerns you: conversations assigned to you, mentions in notes, finished campaigns, failing automations, support replies. For each event you choose whether it reaches you in the panel, as a push notification or by e-mail.

## The notification centre

The bell in the top bar opens the notification centre; the number of unread notifications appears on the icon.

{{shot:notifications|The notification centre: notifications grouped under Today and Yesterday, the unread filter and the Mark all as read button.}}

In the notification centre:

- the **Notifications** tab shows the notifications for you, and the **Live activity** tab shows what happens in the workspace right now (new messages, campaign updates);
- the **All** and **Unread** filters narrow the list;
- clicking a notification opens the page it is about; **Mark as read** or **Mark all as read** clears the list;
- **See all notifications** opens the full list, and **Notification settings** your personal preferences.

If unread notifications about the same thing arrive again within a short time, they merge into one line with a count such as "×3". A merged notification does not send another push notification or e-mail. Read notifications are deleted after 30 days, unread ones after 90 days.

## Channels

| Channel | What it does |
|---|---|
| **In the panel** | Appears in the notification centre |
| **Push** | Shows a notification in this device's browser, even when no Messora tab is open |
| **E-mail** | Goes to your account's e-mail address, at once or as a summary |

No e-mail is sent for a notification you have already read. Every notification e-mail has a link to your preferences.

## Which events are notified

Messora's defaults are below (In the panel / Push / E-mail). Your workspace's admins may have changed them.

| Event | Default |
|---|---|
| **A conversation is assigned to me** | on / on / on |
| **A new message in my conversation** | on / on / off |
| **My customer has waited too long** | on / on / off |
| **The AI hands a customer over to the team** | on / on / off |
| **Nobody has taken a conversation** | on / on / off |
| **A colleague’s conversations are handed over to me** | on / on / on |
| **Someone mentions me in a note** | on / on / on |
| **A customer's 24-hour window is closing** | on / on / off |
| **A conversation is handed over to me** | on / on / on |
| **A campaign finishes** | on / off / on |
| **A campaign stops with an error** | on / on / on |
| **A contact import finishes** | on / off / off |
| **A file Ora prepared is ready**, **Ora could not prepare a file** | on / on / off |
| **When Ora’s summary is ready**, **When Ora finished a job** | on / on / off |
| **When Ora has suggestions for the AI profiles**, **When Ora could not do a job** | on / off (on in the app) / off |
| **An automation fails** | on / off / on |
| **A template was approved** | on / on / off |
| **A template was rejected** | on / on / on |
| **Meta paused a template** | on / on / on |
| **Meta disabled a template** | on / on / on |
| **The quality of a template dropped** | on / off (on in the app) / on |
| **Meta changes the category of a template** | on / on / on |
| **A plan limit is close** | on / off / on |
| **A plan limit is reached** | on / on / on |
| **A payment is due** | on / off / off |
| **A payment fails** | on / on / off |
| **Support replies to my request** | on / on / off |
| **A new sign-in to my account** | always on / off / off |

Some notifications only go to people with the matching permission; a failed automation, for example, is notified to the members who can manage automations.

### Waiting customers

Messora tells your team when a reply takes too long, once for each wait:

- **A customer has waited too long** (30 minutes to begin with) goes to the person responsible for the conversation.
- **Nobody has taken the conversation** (10 minutes to begin with) goes to the members of the department, or to everyone who can reply when there is none.

With the second one on, the team hears in two more cases:

- **When the AI hands a customer over**, the notification goes out at once and says why. If nobody takes the conversation within an hour, it is repeated once.
- **Two hours before the 24-hour window closes** there is a last warning: to the person responsible, or to everyone who can reply when there is none.

When several customers wait, one notification says how many are waiting at that moment, for example "12 customers are waiting for the team". As new ones come in it is sent again, every 15 minutes at most. The number goes down by itself when somebody takes or answers a conversation. Conversations the AI is handling do not count, and where a department has response targets (SLA), its own warnings apply instead. Admins change the times or switch the alerts off under **Settings → Notification defaults → Waiting customers**; everyone can turn them off for themselves in the **Events** table.

### Template changes

When Meta decides on a template, the member who submitted it, owners and admins are told, once for each change. The notification gives Meta's reason and opens the template. When many templates change at the same time, they come as one notification. A change of category is announced because it changes the price of each message. See [Message templates](/en/help/message-templates).

### Mentions

When you mention a teammate with `@` in an internal note in the inbox, they get a notification. You can mention someone by the part of their e-mail address before the @, by their first name or by their full name without spaces (for example `@deniz` or `@denizyilmaz`). An agent who may not open the conversation gets no mention notification, and neither does the note's author. See [Team inbox](/en/help/team-inbox).

### Security notifications

**A new sign-in to my account** is always on in the panel and cannot be switched off. Because a security e-mail already goes out for a new sign-in, this notification's e-mail channel starts off. For account security see [Account security](/en/help/account-security).

## Your personal preferences

On the **Notifications** page in the **Account** section of the sidebar (or through **Notification settings** in the notification centre) you choose your own preferences. Your choices apply in this workspace only; anything you leave as it is follows the workspace default.

1. In the **Events** table, switch **In the panel**, **Push** and **E-mail** on or off for each event.
2. **E-mail delivery**: **At once**, **Hourly summary** or **Daily summary (08:00)**. A summary gathers waiting notifications into one e-mail.
3. **Quiet hours**: switch on **Use quiet hours** and enter **From** and **To**. The times follow your time zone and may run past midnight.
4. Click **Save**. **Use workspace defaults** resets all your choices.

> **Note:** During quiet hours no push notifications or immediate e-mails are sent; waiting e-mails arrive when the quiet hours end. The panel still shows everything in the meantime.

### Turning on push notifications

1. In the **Push notifications** section of the same page, click **Turn on for this device**.
2. Allow notifications when the browser asks.
3. Check that it works with **Send a test**.

Push notifications work in Chrome, Edge, Firefox and Safari (macOS, and iOS when Messora is added to the home screen). The **Devices** list shows the devices that receive them; remove one with **Remove**. If the browser has blocked notifications, allow them in the browser settings first.

## Workspace defaults

Admins decide what members get when they have not chosen otherwise, on **Settings → Notification defaults**.

{{shot:notification-prefs|The notification defaults page: the workspace's default panel, push and e-mail channels for each event, and the e-mail delivery choice.}}

Here you choose each event's channels and the default **E-mail delivery**. When you later change a default, everyone who has not made their own choice for that event gets the new value; members who chose for themselves keep their preference. Changes are written to the audit log. For more on settings see [Settings tour](/en/help/settings-tour).
