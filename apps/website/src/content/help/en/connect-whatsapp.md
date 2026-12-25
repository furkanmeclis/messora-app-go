---
title: "Connecting your WhatsApp Business account to Messora"
seoTitle: "Connect your WhatsApp Business account"
description: "Connect your WhatsApp Business account to Messora with Connect with Meta or your own Meta app: what Meta asks for, the PIN, testing and disconnecting."
category: "whatsapp"
order: 1
updated: 2026-12-24
howto:
  name: "How to connect a WhatsApp Business account with Connect with Meta"
  steps:
    - "Open Settings → Channels → WhatsApp connection."
    - "Read what you grant and choose an option for the two-step verification PIN."
    - "Click Connect with Meta and sign in with Facebook in the Meta window that opens."
    - "Choose or create your business portfolio, WhatsApp Business account and number."
    - "Verify the number with the code sent by SMS or voice call and finish the window."
    - "Wait for Messora to finish the connection steps and store the PIN it shows somewhere safe."
faq:
  - q: "Why does Connect with Meta say Coming soon?"
    a: "This method runs through Messora's Meta app and can be used when it is turned on for the platform. While it is off, connect with your own Meta app; that method is always available."
  - q: "My number is in the WhatsApp Business app today. Can I connect it?"
    a: "Yes, but it then no longer works in the app on your phone: a number works in one place only. To connect it to Messora you first delete its account in the WhatsApp app on your phone. The number then stops working in the app, and WhatsApp erases its chats and their backup from your phone; export the chats you need beforehand. If you want to keep the app, use a second number: a landline or a new SIM will do, it only has to receive an SMS or a call. Using the same number in the app and in Messora at once is not offered yet."
  - q: "Are my conversations deleted when I disconnect?"
    a: "No. When you disconnect an account connected with Connect with Meta, conversations and history stay; the account just stops sending and receiving events."
---

Messora runs on the WhatsApp Business Platform (Cloud API). To send and receive messages you connect your WhatsApp Business Account (WABA) in Meta to your workspace. There are two methods: **Connect with Meta** (recommended) and **Your own Meta app**.

The connection settings are in **Settings → Channels → WhatsApp connection**. Opening the page needs permission to manage channels (owners and admins). You reach the same step from the **WhatsApp** step of the setup wizard.

{{shot:meta-connect|The WhatsApp connection page with the connection methods and the Connect with Meta card.}}

## Which method should I choose?

| | Connect with Meta | Your own Meta app |
|---|---|---|
| Meta app needed? | No | Yes, you create it |
| App ID, App secret, token | Not needed | You enter them |
| Webhook setup | Not needed | You do it in your app |
| When to use | When it is available in your workspace | Always |

If the **Connection method** card shows Messora Tech Provider as **Coming soon**, the method is not available yet; connect with your own Meta app.

## What you need before you start

- A **business portfolio** (Business Manager) in Meta where you are an admin. If you have none, you can create one in the Meta window.
- A **phone number** for WhatsApp. It must be able to receive a verification code by SMS or voice call; a landline works too.
- A **display name** your customers will see. Meta reviews the display name separately; see [Phone numbers and display name](/en/help/phone-numbers-and-display-name).

> **Is your number in the WhatsApp app today?** A number works in one place only. To connect it to Messora you first delete its account in the app; the number then stops working there, and WhatsApp erases its chats and their backup. Export the chats you need first (in the chat: menu → **Export chat**); an export can be read, but not loaded back. If you want to keep the app, connect a second number.

## Connect with Meta

1. In **Settings → Channels → WhatsApp connection** find the **Connect with Meta** card.
2. Read **What you grant Messora**: managing the WhatsApp Business account you choose (numbers, templates, settings and webhooks), sending and receiving messages from its numbers, and reading the business portfolio you pick in the window, limited to the assets you share.
3. Choose an option for the **Two-step verification PIN**. Meta registers the number with a 6-digit PIN:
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

> **Important:** A WhatsApp Business account can be connected to only one Messora workspace and by one method. An account connected to another workspace is refused.

### If a step fails

The connection waits at the step where it stopped and the card shows why:

- **Try again** runs that step again; earlier steps are not repeated.
- The code from Meta's window is valid for a short time and only once. If it expired, **Connect with Meta again** is enough.
- If registering the number failed because of the PIN, enter the number's existing PIN and try again.
- **Abandon** undoes the unfinished connection.

To move an account connected with your own Meta app to this method, first **Disable** it on the **Channels** page (its history is kept), then connect with Meta; the connection takes over the same account.

## Connecting with your own Meta app

With this method you create your own app in Meta for Developers and enter its details in Messora. The **Connect your own Meta app** steps on the page follow the same order:

1. **Create a Meta app:** in [Meta for Developers](https://developers.facebook.com/apps) create a Business app and add the WhatsApp product. The App ID and App secret are under App settings → Basic.
2. **Create a System User token:** in Meta Business Settings → System users add a system user with the Admin role, assign your app and WhatsApp account to it, and generate a token with the `whatsapp_business_messaging` and `whatsapp_business_management` permissions that "Never" expires.
3. **Enter the details:** with **Connect account** enter a name, the WhatsApp Business Account ID, the access token, the App ID and the App secret. Messora checks them with Meta before saving; secrets are stored encrypted and never shown again.
4. **Set up the webhook in your app:** enter the **Callback URL** and **Verify token** shown on the page under WhatsApp → Configuration → Webhook in your app, click "Verify and save" and subscribe to the listed fields (at least `messages`).
5. **Test the connection:** **Test connection** checks the token, the phone numbers, the webhook subscription, where Meta sends the numbers' messages and whether webhooks arrive. If your messages are delivered but no customer message arrives, it asks you to check Meta Business Settings → Accounts → WhatsApp accounts → the account → the number → **Conversation routing**: the number may route customers' messages to another business or app.

> **Tip:** Temporary tokens copied from the App Dashboard expire quickly and sending stops. Always use a System User token that never expires. Owners and admins are warned when a token is about to expire.

When you connect with your own app, Meta charges you directly for messages; a payment method must be set up in WhatsApp Manager. About Meta's prices: [WhatsApp pricing 2026](/en/blog/whatsapp-pricing-2026-guide).

## After connecting

- Your phone numbers and the approved templates in Meta are imported automatically. You see the numbers on the **Channels** page: [Phone numbers and display name](/en/help/phone-numbers-and-display-name).
- Send a message to the number from your own phone; it should appear in the **Inbox**.
- Start creating templates: [Message templates](/en/help/message-templates).
- If you picked sector suggestions in the wizard, you can now create them with **Create these**.

## Disconnecting

- **Connected with Connect with Meta:** use **Disconnect** in the list on the **WhatsApp connection** page. Messora's app stops receiving the account's events and nothing is sent from it any more; conversations and history stay. You can connect the account again later with Meta or with your own app. You can also remove access in Meta Business Settings → Integrations.
- **Connected with your own app:** use **Disconnect** on the **Channels** page. The account's numbers and templates are removed from Messora. Accounts with message history cannot be removed; use **Disable** instead. A disabled account sends nothing and can be enabled again later.
