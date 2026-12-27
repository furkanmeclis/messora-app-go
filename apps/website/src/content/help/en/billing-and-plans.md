---
title: "Billing, plans and payment"
seoTitle: "Billing, plans and payment | Messora"
description: "Messora plans and trial, contact tiers, card payments and automatic renewal with PayTR, bank transfer, proformas, invoices, AI credits and Meta fees."
category: "account"
order: 2
updated: 2026-12-25
howto:
  name: "How to pay for a Messora subscription by card"
  steps:
    - "Open the Billing page in the settings menu."
    - "Before the first payment, fill in and save the Invoice details section."
    - "In the Plans section, choose your plan and billing cycle and click Choose; a proforma is created."
    - "On the open proforma, click Pay by card."
    - "If you want automatic renewal, tick the option to save your card and click Continue to payment."
    - "Complete the payment with 3-D Secure on PayTR's secure page."
faq:
  - q: "Is my data deleted when the trial ends?"
    a: "Not at once. If nothing is paid, the workspace turns read-only: you can view and export everything, while sending and creating new records pause. Once a payment is made, the workspace is back to normal at once. If you don't move to a paid plan, your data is deleted 30 days after the trial ends, under the Terms of Service."
  - q: "Are WhatsApp message fees included in the plan price?"
    a: "No. Meta's per-message fees are separate from the plan. Meta bills them to your own WhatsApp Business Account, through the payment method you add at Meta, whichever way you connect. Messora never charges, collects or deducts them."
  - q: "How do I cancel my subscription?"
    a: "As an owner of the workspace, open Settings → Billing and click Cancel subscription. Before you confirm you see the end date and when the workspace becomes read-only. Until then everything works, and you can take the cancellation back."
  - q: "Is my card stored?"
    a: "Your card number and CVV are never stored at Messora. If you choose to save the card, only PayTR's card token, the last four digits, the brand and the expiry date are kept."
---

You manage your subscription, payments and documents on **Settings** → **Billing**. What your plan includes and how much of it is used is shown on **Plan and usage**. This article contains no prices; for current prices see the [Pricing](/en/pricing) page.

{{shot:billing|The Billing page: the current plan, balances, plan options and open proformas.}}

## Plans and the trial

Messora has four plans: **Starter**, **Growth**, **Pro** and **Enterprise**. They differ in limits such as users, WhatsApp numbers, AI agents, active automations, monthly AI credits, API calls and storage, and in features such as API access or the MCP server. Enterprise is priced per offer (**Ask for an offer**).

A new workspace starts with a 14-day trial. It has the limits of the plan you clicked on the Pricing page; if you did not choose one there, those of the Growth plan. In the last 3 days you see a reminder in the panel. If you choose and pay for a plan before the trial ends, the remaining trial days are kept.

Moving to a lower plan never deletes or switches anything off: what exists keeps working; only adding more beyond the limit is refused.

## Contact tiers

A plan can be sold in contact ranges; a higher range adds an amount to the plan's price. When choosing a plan you pick your range in the **Contacts** field.

- What counts is **the unique contacts of the billing period**: the contacts that existed when the period began plus those added during it, even if they were deleted later. A number deleted and added again counts once.
- At the limit, no new contact can be added by hand, by import, through the API or by automations; existing contacts can still be updated.
- A customer who writes to you is **never refused**; they are stored and counted. Over the limit, a new campaign cannot be started.
- Moving to a higher range is prorated over the remaining days; a lower range applies at the next renewal.

## Choosing and changing a plan

1. On the Billing page, fill in **Invoice details**: company or individual, address and billing e-mail. The country is your company region and cannot be changed here. In Türkiye a company also enters its tax office and VKN and an individual the TCKN; elsewhere the tax or VAT number is optional. This is required before the first proforma.
2. In **Plans**, pick the plan and the cycle (**Monthly** or **Yearly**) and click **Choose**.
3. A proforma is created; the plan applies when it is paid.

A higher plan applies as soon as its prorated proforma is paid. A lower plan or another cycle applies at the next renewal; you can drop a scheduled change with **Keep the current plan**. The currency follows your **company region**, the country you chose at sign-up (**Settings** → **Language and time**): businesses in Türkiye are priced, invoiced and charged in Turkish lira plus VAT (KDV); businesses abroad in US dollars, without Turkish VAT. The proforma shows the tax's name, rate and amount on a line of its own. The owner can change the region until the first proforma or invoice; after that, only Messora support can, and existing documents keep their currency.

If you have a discount code, enter it in **Discount code** above the plans before you choose; see [Discount and bonus codes](/en/help/discount-and-bonus-codes). Invited by another Messora customer? The invitation's first-purchase discount applies on its own; see [Referral programme](/en/help/referral-programme).

## Payment methods

### Paying by card (PayTR)

On an open proforma, click **Pay by card**. You pay on PayTR's secure page, opened inside the panel; 3-D Secure runs there and Messora never sees your card number. Tick **Save my card for automatic renewals** if you like and click **Continue to payment**. The result is shown on its own page and the receipt is sent to your e-mail.

In **Saved cards** you see your cards, pick the card that pays renewals with **Make default** and remove a card with **Delete** (it is deleted at PayTR too).

With **Automatic renewal** on, the default card pays the renewal a few days before the period ends (3 days by default). If a charge fails, it is retried a few days apart and you get an e-mail after each failed attempt. If the last attempt fails too, the unpaid process below takes over. Automatic renewal needs a saved card; without one it switches off.

### Bank transfer

The proforma shows the bank account details and a **Payment reference**. Write the reference in the description of the transfer so the payment is matched to the proforma. Transfers are applied after the Messora team has checked and confirmed them. Anything paid beyond what is owed is kept as **Account credit** and pays your next proformas.

## Proformas and invoices

- **Open proformas**: documents waiting for payment, with due date, total including tax and what is left to pay. You can download each proforma's PDF.
- **Proformas**: the history of subscription, plan upgrade and AI credit pack proformas.
- **Invoices**: once a payment is received your invoice appears here as **Being issued**; when the official invoice is issued it shows **Issued** with its number and you can get it with **Download**.

Proformas, reminders and payment notices go to the billing e-mail and to the workspace's owners.

### Currencies

Every proforma and invoice is in one currency. Lira prices are calculated from the dollar list at a rate fixed for a pricing period (the Billing page shows since when it applies), so the amount of a proforma does not change before you pay it. A lira document never shows a dollar amount. An invoice abroad carries no Turkish VAT and states the export of services exemption.

A transfer pays only proformas in its own currency: pay a lira proforma to the lira account and a dollar proforma to the dollar account. If support changes your company region, the next proforma uses the new currency; credit in the other currency is shown separately, and support can convert it on request.

## AI credits

Every plan includes a monthly amount of AI credits, spent on AI requests made with Messora's keys and renewed every month. If you need more, buy **AI credit packs** in the **AI credits** section; purchased packs are valid for 12 months. The remaining credits are shown under **Balances**.

## Meta's message fees are separate

Meta charges per message for WhatsApp, and these fees are not part of the Messora plan.

- **Meta bills you directly**, whether you connect with your own Meta app or with Messora's **Connect with Meta** (Tech Provider) connection. The fees go to your WhatsApp Business Account and are paid with the payment method you add in WhatsApp Manager (**Add payment method**).
- **Messora does not pay or resell Meta's fees.** There is no message balance to top up, and Messora never deducts Meta's fees from your Messora balances; your Messora invoices cover only the plan and AI credits.
- **Without a payment method at Meta**, Meta does not deliver paid messages such as marketing and utility templates. Free replies inside the 24-hour customer service window keep working.

For the fee categories, see our [WhatsApp pricing guide](/en/blog/whatsapp-pricing-2026-guide) and the [Pricing](/en/pricing) page.

## What happens if a payment is missed?

1. Before the period ends, a renewal proforma is created and e-mailed to you.
2. Reminder e-mails arrive 7 and 3 days before the due date and on the due day.
3. If it is still unpaid when the period ends, the status becomes **Payment due** and a grace period starts (7 days by default). Everything keeps working during it.
4. When the grace period ends too, the workspace turns **Read-only**.

In read-only mode you can view and export everything, but sending, campaigns, automations, AI replies and creating new records pause. Messages from your customers are not lost and keep arriving. Once the payment is made, the workspace becomes active again at once. A trial that ends without payment goes straight to read-only; without a paid plan its data is deleted after 30 days, under the [Terms of Service](/en/legal/terms). The same goes for a subscription that ended. Before that, the owners get an e-mail 14 days and again 3 days ahead, and **Settings → Billing** shows the date. Paying for a plan cancels the deletion.

## Cancelling the subscription

An **owner** of the workspace can end the subscription at any time:

1. Open **Settings** → **Billing** and click **Cancel subscription** on the plan at the top.
2. Read the end date, the end of the grace period and what happens to your data, then confirm.

Everything keeps working until the paid period (or the trial) and its grace period end. No renewal is created and your card is not charged; an unpaid renewal proforma is cancelled. Afterwards the workspace turns read-only, and you can still view and export your data for at least 30 days. The owners get a confirmation by e-mail, and the audit log records it.

Changed your mind? Until the end, click **Take back cancellation** on the same page. After the end, choose and pay for a plan to start again.

## Refunds

Refund and withdrawal terms are on the [Cancellation and refunds](/en/legal/cancellation-refund) page. To ask for a refund, open a support ticket; see [Support and feedback](/en/help/support-and-feedback). Refunds of card payments go back to the card used, through PayTR.
