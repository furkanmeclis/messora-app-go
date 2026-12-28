---
title: "Connecting your WhatsApp Business account to Messora"
seoTitle: "Connect your WhatsApp Business account"
description: "Connect your WhatsApp Business account to Messora with Connect with Meta: what you need, the steps in Meta's window, the PIN and disconnecting."
category: "whatsapp"
order: 1
updated: 2026-12-27
howto:
  name: "How to connect a WhatsApp Business account with Connect with Meta"
  steps:
    - "Open Settings → WhatsApp → WhatsApp connection."
    - "Read what you grant and choose an option for the two-step verification PIN."
    - "Click Connect with Meta and sign in with Facebook in the Meta window that opens."
    - "Choose or create your business portfolio, WhatsApp Business account and number."
    - "Verify the number with the code sent by SMS or voice call and finish the window."
    - "Wait for Messora to finish the connection steps and store the PIN it shows somewhere safe."
faq:
  - q: "Do I need my own Meta app or an access token?"
    a: "No. You connect in Meta's own window with your Facebook sign-in; there is no app to create, no token to copy and no webhook to set up."
  - q: "My number is in the WhatsApp Business app today. Can I connect it?"
    a: "Yes, but it then no longer works in the app on your phone: a number works in one place only. To connect it to Messora you first delete its account in the WhatsApp app on your phone. The number then stops working in the app, and WhatsApp erases its chats and their backup from your phone; export the chats you need beforehand. If you want to keep the app, use a second number: a landline or a new SIM will do, it only has to receive an SMS or a call. Using the same number in the app and in Messora at once is not offered yet."
  - q: "Are my conversations deleted when I disconnect?"
    a: "No. When you disconnect an account, conversations and history stay; the account just stops sending and receiving events."
---

Messora runs on the WhatsApp Business Platform (Cloud API). To send and receive messages you connect your WhatsApp Business Account (WABA) in Meta to your workspace. You do this in Meta's own window with **Connect with Meta**; you do not need a Meta app of your own.

The connection settings are in **Settings → WhatsApp → WhatsApp connection**. Opening the page needs permission to manage channels (owners and admins). You reach the same step from the **WhatsApp** step of the setup wizard.

{{shot:meta-connect|The WhatsApp connection page with the Connect with Meta card.}}

## What you need before you start

- A **business portfolio** (Business Manager) in Meta where you are an admin. If you have none, you can create one in the Meta window.
- A **phone number** for WhatsApp. It must be able to receive a verification code by SMS or voice call; a landline works too.
- A **display name** your customers will see. Meta reviews the display name separately; see [Phone numbers and display name](/en/help/phone-numbers-and-display-name).

> **Note:** If the page says "New connections are off right now", write to our support team from the button there. Numbers that are already connected keep working.

> **Is your number in the WhatsApp app today?** A number works in one place only. To connect it to Messora you first delete its account in the app; the number then stops working there, and WhatsApp erases its chats and their backup. Export the chats you need first (in the chat: menu → **Export chat**); an export can be read, but not loaded back. If you want to keep the app, connect a second number.

## Connect with Meta

1. In **Settings → WhatsApp → WhatsApp connection** find the **Connect with Meta** card.
2. Open **Fees, permissions and PIN** and read **What you grant Messora**: managing the WhatsApp Business account you choose (numbers, templates, settings and webhooks), sending and receiving messages from its numbers, and reading the business portfolio you pick in the window, limited to the assets you share.
3. In the same section choose an option for the **Two-step verification PIN**. Meta registers the number with a 6-digit PIN:
   - If the number already has a PIN, choose **Use my own PIN** and enter it.
   - Otherwise leave **Let Messora choose one (shown once afterwards)**.
4. Click **Connect with Meta**. Meta's window opens; allow pop-ups if your browser blocks them.
5. In the Meta window sign in with Facebook, then:
   - choose or create your business portfolio,
   - choose or create your WhatsApp Business account,
   - enter the display name and number, or choose a number already in your WhatsApp Business account (before you enter a number you use in the WhatsApp app, read [the warning above](#what-you-need-before-you-start)),
   - verify the number with the code sent by SMS or voice call,
   - finish the window.
6. Messora runs the steps in order and shows progress: **Check what Meta granted**, **Reserve the account for this workspace**, **Receive the account's webhooks**, **Register the number**, **Activate the account**.

{{shot:meta-connected|The connected account and the one-time PIN shown after connecting with Meta.}}

When it is done you see "{account} is connected." and the account appears under **Accounts connected through Messora's Meta app**. If Messora chose the PIN, it is shown **once** on this screen: use **Copy PIN** and keep it somewhere safe. You need it if you ever move the number to another provider.

> **Important:** A WhatsApp Business account can be connected to only one Messora workspace. An account connected to another workspace is refused.

### If a step fails

The connection waits at the step where it stopped and the card shows why:

- **Try again** runs that step again; earlier steps are not repeated.
- The code from Meta's window is valid for a short time and only once. If it expired, **Connect with Meta again** is enough.
- If registering the number failed because of the PIN, enter the number's existing PIN and try again.
- **Abandon** undoes the unfinished connection.

## Meta's message fees

Meta charges message fees directly to your own WhatsApp Business account, not through Messora. Add a payment method in WhatsApp Manager (**Add payment method**): without one, Meta does not deliver paid messages such as marketing and utility templates. About Meta's prices: [WhatsApp pricing 2026](/en/blog/whatsapp-pricing-2026-guide).

## After connecting

- Your phone numbers and the approved templates in Meta are imported automatically. You see the numbers on the **Numbers** page: [Phone numbers and display name](/en/help/phone-numbers-and-display-name).
- Send a message to the number from your own phone; it should appear in the **Inbox**. If your messages are delivered but no customer message arrives, check Meta Business Settings → Accounts → WhatsApp accounts → the account → the number → **Conversation routing**: the number may route customers' messages to another business or app.
- Start creating templates: [Message templates](/en/help/message-templates).
- If you picked sector suggestions in the wizard, you find them on the templates page.

## Disconnecting

Use **Disconnect** in the list on the **WhatsApp connection** page. Messora's app stops receiving the account's events and nothing is sent from it any more; conversations and history stay. You can connect the account again later with Meta. You can also remove access in Meta Business Settings → Integrations.

If the connection ends on Meta's side, the account shows **Disconnected** on the **Numbers** page with the reason. Click **Reconnect** and choose the same WhatsApp Business account and number in Meta's window; waiting replies are sent and paused campaigns go on where they stopped.
