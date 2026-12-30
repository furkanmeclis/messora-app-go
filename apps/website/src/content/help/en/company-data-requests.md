---
title: "Exporting, anonymizing or deleting your company's data"
seoTitle: "Company data: export and deletion | Messora"
description: "How a workspace owner exports all of the company's data as an encrypted ZIP file, or asks for it to be anonymized or deleted, and what happens at each step."
category: "account"
order: 4
updated: 2026-12-25
howto:
  name: "How to request an export of your company's data in the Messora panel"
  steps:
    - "Open Settings and choose Data and privacy."
    - "Choose New request and select Export all data."
    - "Read and tick every declaration."
    - "Enter your account password (and your two-factor code if you use two-factor authentication), then send the request."
    - "When the request is ready, choose Show password, enter your account password again and download the ZIP file."
faq:
  - q: "Who can make a data request?"
    a: "Only the workspace's owners. Other roles do not see the Data and privacy page."
  - q: "Is the ZIP password sent by e-mail?"
    a: "No. The password is shown only on the Data and privacy page, after you enter your account password again. E-mails only tell you that the export is ready."
  - q: "One of my customers asks for their data. What do I do?"
    a: "On Settings → Data and privacy, find the person under One person's data and click Export data. The ZIP file holds a readable report and a JSON file. Review it before you send it: it also contains your team's internal notes."
  - q: "Are invoices deleted too?"
    a: "No. Invoices, proformas and payments are never deleted: tax law requires them to be kept for 10 years, so they are kept anonymized."
  - q: "Can I change my mind?"
    a: "Yes, while a request waits for approval, and for anonymization and deletion during the cooling-off period after approval. Use Cancel on the request."
---

A workspace owner can ask for three things about the company's data in the panel: an **export** of everything, **anonymization** or **deletion**. This article explains how each works. For your customers' individual requests (deleting one contact, for example) see [Data deletion and KVKK requests](/en/help/data-deletion-kvkk).

## Where to find it

Open **Settings → Data and privacy**. The page is visible to the workspace's **owners** only. It shows the requests you made, their status and a timeline of every step.

## The three kinds of request

- **Export all data:** a ZIP file with every record of the workspace (contacts, conversations and messages, campaigns and their recipients, templates, automations, offers, the media library, tags and segments, members, the audit log, invoices and proformas, settings) as JSON and CSV files, plus the stored media files.
- **Anonymize:** personal data (contacts, message contents and media, members' personal details) is masked for good; aggregate statistics stay. The workspace is closed afterwards.
- **Delete:** the workspace's data is removed: records, stored files, search entries and the WhatsApp connections. The workspace is closed afterwards.

**Invoices, proformas and payments are never deleted.** Tax law requires them to be kept for 10 years, so they are kept in anonymized form.

## Making a request

1. Choose **New request** and the kind of request.
2. Read the declarations and tick each one. The text you accept, its version, the time, your IP address and your user are recorded with the request.
3. Enter your **account password**. If you use two-factor authentication, also enter a code from your authenticator app.
4. Optionally add a note and send the request.

You can have one open request of each kind at a time. You get an e-mail when the request is received and at every important step.

## Approval

- **Exports** start at once when the platform approves exports automatically; otherwise they wait for Messora's approval.
- **Anonymization and deletion** always wait for Messora's approval.

If a request is rejected, the reason is shown on the request and sent to you by e-mail.

## Cooling-off period (anonymization and deletion)

After an anonymization or deletion request is approved, a **cooling-off period** starts (30 days by default). Until it ends you can still choose **Cancel** on the request and nothing is changed. When the period ends the job runs and cannot be undone.

## Downloading an export

When the export is ready you get an e-mail that only says so; the file and its password are never sent by e-mail.

1. On **Data and privacy**, choose **Show password** on the request and enter your account password again. The ZIP file's password is shown; copy it and keep it somewhere safe.
2. Choose **Download** to download the ZIP file.

The ZIP file is encrypted with **AES-256**. 7-Zip, WinZip, The Unarchiver and similar tools open it with the password. The download link works for **7 days** by default; afterwards the file is removed and you need a new request. Every download and every time the password is shown is recorded in the audit log.

> **Important:** By accepting the declarations, your company takes responsibility for keeping the exported file and its password safe. Anyone with both can read your company's data.

## Exporting one person's data

When a customer asks which data you keep about them, export only their data under **One person's data** on the same page:

1. Search for the contact by name or phone number and choose it.
2. Click **Export data** and confirm your account password if you are asked.
3. When the file is ready, click **Download**.

The ZIP file contains a report that opens in any browser (`report.html`), the same data for computers (`data.json`) and the files that were exchanged: profile, custom fields, tags, notes, consent history, orders, records in connected systems, tickets, campaigns and messages. The file is not encrypted, so that the person can open it. The link expires like that of a company export, and the request and every download are recorded in the audit log.

> **Important:** The file also contains your team's internal notes and may mention other people. Review it before you send it.

## Backups

Deleted or anonymized data stays in backups until the backup rotation ends (at most **35 days**); then it is gone from the backups too.

## How long it takes

Data requests are answered within **30 days** at the latest, the legal period. The request list shows each request's deadline.
