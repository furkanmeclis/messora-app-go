---
title: "Account security: password, two-factor and passkeys"
seoTitle: "Account security and two-factor | Messora"
description: "Protect your Messora account: your password, two-factor authentication, recovery codes, passkeys, linked accounts, active sessions and sign-in alerts."
category: "account"
order: 1
updated: 2026-12-27
howto:
  name: "How to turn on two-factor authentication for a Messora account"
  steps:
    - "Open Security in the Account group of the sidebar."
    - "On the Two-factor authentication card, click Turn on."
    - "Scan the QR code with your authenticator app or enter the key shown by hand."
    - "Type the code the app shows and confirm."
    - "Save the recovery codes shown in a safe place and click I saved them."
faq:
  - q: "I lost my phone. How do I sign in?"
    a: "Use one of the recovery codes you got when you turned on two-factor authentication; each code works once. After signing in, get new recovery codes on the Security page and set up your authenticator app again. If you have lost the codes too, write to Messora support: once we have checked your identity, we can reset two-factor authentication."
  - q: "If I add a passkey, do I still need to enter a code?"
    a: "No. Signing in with a passkey counts as two-factor authentication, so no code is asked. Your authenticator app can stay as a recovery method."
  - q: "I think someone signed in to my account from somewhere I don't know. What should I do?"
    a: "On the Security page click Sign out all other sessions, change your password and turn on two-factor authentication. Changing your password also signs you out on every other device."
---

The **Security** page gathers your Messora account's own security settings: password, two-factor authentication, passkeys, linked accounts and active sessions. These settings belong to your account and apply in every workspace you are a member of.

## Opening the Security page

In the **Account** group of the sidebar, click **Security**. The **Account protection** indicator at the top sums up how well your account is protected as **Strong**, **Fair** or **Needs attention**, and lists missing steps (for example **Turn on two-factor authentication**) as links.

{{shot:security|The Security page: the account protection indicator, two-factor authentication, passkeys, password and active sessions.}}

If your workspace's administrators made two-factor authentication mandatory for your role, you are taken straight to this page after signing in and see the **Two-factor authentication is required** notice. The rest of the panel stays closed until you finish the setup.

## Password

On the **Password** card, fill in **Current password** and **New password**, then click **Change password**. The new password must be at least 12 characters; the indicator under the field shows its strength.

Changing your password signs you out on every other device; only the device you are using stays signed in.

## Two-factor authentication

With two-factor authentication on, signing in also asks for a code from an authenticator app such as 1Password, Google Authenticator or Aegis.

1. On the **Two-factor authentication** card, click **Turn on**.
2. Scan the QR code with your authenticator app or enter the key shown by hand.
3. Type the code the app shows into **Code from the app**.
4. Your recovery codes are shown. Save them in a safe place and click **I saved them**.

> **Important:** Recovery codes are not shown again. If you lose your phone, each one can be used once. When you have used them up or lost them, get **New recovery codes** on the same card; the old codes stop working.

To turn two-factor authentication off, click **Turn off**. Sensitive actions such as turning it off or getting new recovery codes open the **Confirm it is you** dialog, where you enter your password or a code from your authenticator app. The confirmation stays valid for 10 minutes.

### If you lose your device and your recovery codes

Write to Messora support. We check your identity in another way than the message you sent, then reset two-factor authentication. You get an e-mail about it, you are signed out on every device and your passkeys are removed. With the link in a second e-mail you choose a new password; after signing in, set up two-factor authentication again. Support never asks you for a password or a code.

## Passkeys

A passkey lets you sign in with your fingerprint, face or device PIN, with no password and no code. A passkey counts as two-factor authentication.

1. On the **Passkeys** card, click **Add a passkey**.
2. Confirm in your browser's or device's prompt.
3. Type a name you will recognise in **Device name** (for example MacBook, iPhone) and click **Save**.

The list shows when each passkey was added and last used; manage them with **Rename** and **Remove**. On the sign-in screen, use the **Use a passkey** button at the top. If you sign in with your password and have no passkey yet, the panel offers once to add one on that device; you can decline. When a passkey is added or removed, a security notice is sent to your account's e-mail address.

> **Note:** Passkeys work at the Messora addresses (`app.messora.tech` and your company's Messora sub-domain), not on custom domains. There you sign in with your password and authenticator app.

## Linked accounts (GitHub, Google and Apple)

Signing in with GitHub, Google or Apple is available only when Messora has turned these providers on; otherwise the **Linked accounts** card is not shown. When the card is there:

- Click **Link** to connect a provider and **Unlink** to remove it. Both ask you to confirm it is you again.
- Your password keeps working after you unlink.
- Signing in with a provider counts as one step: if two-factor authentication is on, you are still asked for the code from your authenticator app.
- With Apple you can hide your e-mail address. If you were invited at another address, sign in with that one first and then link Apple here: Messora cannot connect a hidden address to your account by itself.

## Active sessions

The **Active sessions** card lists the devices currently signed in to your account, with browser, operating system, IP address and last activity. The device you are using is marked **This device**.

- To sign out a device, click **Sign out** on its row.
- To sign out everywhere except the device you are using, click **Sign out all other sessions**.

How long sessions stay open is set by your workspace's administrators (**Settings** → **Company settings** → **Sessions**).

## Security e-mails

Messora sends you an e-mail when two-factor authentication is turned on or off, when a recovery code is used, when recovery codes are renewed and when a passkey is added or removed. It gives the time, the IP address and the approximate device, never a code or password. If it was not you, change your password and sign out the other sessions. E-mails about your account always come from the sender name **Messora**, even if your company uses its own sender name.

## Sign-in alerts

When someone signs in to a workspace from an IP address your account has never used there, you get an e-mail with the time, IP address, approximate location and device. If it was not you, reset your password straight away with the link in the e-mail and sign out the other sessions.

Related articles: [Roles and permissions](/en/help/roles-and-permissions) (mandatory two-factor authentication per role), [Notifications](/en/help/notifications). For Messora's infrastructure security, see the [Security](/en/security) page.
