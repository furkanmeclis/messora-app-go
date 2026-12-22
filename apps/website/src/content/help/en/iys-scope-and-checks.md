---
title: "İYS: what is checked, and when"
seoTitle: "İYS consent checks and scope | Messora"
description: "Messora's İYS extension works only on marketing templates to the +90 numbers of customers in Türkiye. Learn when İYS is asked, how opt-outs are reported and what Messora does not do."
category: "messaging"
order: 6
updated: 2026-12-22
faq:
  - q: "Does the İYS check apply to my customers abroad?"
    a: "No. It applies only to marketing templates sent to the phone numbers of customers in Türkiye, which start with +90. Numbers in other countries and service (utility, authentication) messages are not affected."
  - q: "What happens when İYS cannot be reached?"
    a: "An İYS outage never counts as consent. Single sends fail; a campaign pauses instead of sending and can be resumed once İYS answers again."
  - q: "Does Messora guarantee that a consent is legally valid?"
    a: "No. Messora checks the recorded consent and the İYS status and helps you report opt-outs. Collecting and keeping your customers' consent remains your business's responsibility."
---

İYS (İleti Yönetim Sistemi) is Türkiye's register of consents for commercial electronic messages. In Messora, İYS support comes with the free **İYS** extension in the Market. It works **only in Türkiye** and **only for the phone numbers of customers in Türkiye (+90)**.

## Scope

The İYS rule applies when all three hold:

- The message is a **marketing** template (templates of unknown category count as marketing),
- The recipient's number starts with **+90**,
- It is sent on WhatsApp by a campaign, the inbox, the API, the Partner API or an automation.

Utility and authentication templates, replies within the 24-hour window and numbers outside +90 are not affected.

## When it is checked

- **Campaign preflight:** how many Turkish numbers the audience has, how many have no recorded consent and, with the extension, how many İYS records as refused or has no record of.
- **When a campaign starts and sends:** with the extension, each number is asked from İYS and the answer is kept for a day. Numbers İYS records as **RET** are skipped; numbers without a record are sent with a warning.
- **Single sends:** marketing templates from the inbox, the API and automations follow the same rule.

When the platform requires İYS, a company without the extension sends marketing templates to +90 numbers only to people with recorded consent. Starting a campaign then offers two choices: **Install İYS (free)** or **Send only to people who consented**. Your choice is recorded in the audit log.

## Reporting opt-outs to İYS

When a customer stops marketing messages on WhatsApp (for example by writing one of your stop words) and their number starts with +90, Messora prepares an **opt-out report** and tells you. It is due **three business days** after the opt-out.

On **Settings › İYS** you choose one of three ways:

- **After my approval:** each report waits for you; you are reminded when one business day is left.
- **Automatically:** reports go to your integrator as they arrive.
- **Not by Messora:** you report yourself; Messora still tells you about each opt-out.

A report that cannot be sent is marked **failed** after three attempts and you are told; fix the settings and approve it again.

## Template checks and evidence

**Settings › İYS** shows, as hints, whether your marketing templates seem to lack your trade name, MERSİS number, a way to opt out (for example "Reply RET to stop") or a way to reach you; no template is blocked. From the same page you can download the consent evidence of a period as CSV; your credentials are never in it.

## What Messora does not do

- It does not collect consent or record consent in İYS for you,
- It does not manage e-mail or SMS consents,
- It does not check that your consent texts are legally sufficient.

To connect your integrator, see [Connecting İYS with İleti Merkezi](/en/help/iys-iletimerkezi) or [İYS checks with NetGSM](/en/help/iys-netgsm).
