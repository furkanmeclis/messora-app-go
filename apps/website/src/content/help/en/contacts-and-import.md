---
title: "Contacts, tags, consent and importing from CSV or Excel"
seoTitle: "Contacts and CSV/Excel import"
description: "Manage contacts, tags, groups and segments in Messora, track consent and opt-outs, import contacts from CSV or Excel, and understand the contact quota."
category: "inbox"
order: 2
updated: 2026-11-29
howto:
  name: "How to import contacts from a CSV or Excel file"
  steps:
    - "On the Contacts page click Import."
    - "Choose a CSV or Excel (.xlsx) file whose first row holds column names, then click Upload and continue."
    - "Choose what each column is; the phone number column is required."
    - "Choose whether a row with a phone number that already exists is skipped or updates the contact."
    - "Optionally tag the imported contacts or add them to a group."
    - "Click Start import and, at the end, download and check any failed rows."
faq:
  - q: "Does deleting a contact free up my quota?"
    a: "No. The quota counts the unique contacts of the billing period: the contacts that existed when the period began and every contact added during it, even if deleted later. A new period starts from the contacts that exist then."
  - q: "If my contact quota is full, are customers who write to me lost?"
    a: "No. Customers who write to you are always stored. When the quota is full, only new contacts cannot be added in the panel, through the API or by import; while the quota is exceeded, campaigns cannot start."
  - q: "My file has consent information. Can I import it?"
    a: "Importing does not change consent; contacts start with unknown consent. Mark the ones who agreed as subscribed on the contact page or with bulk actions."
---

**Contacts** is the list of everyone you can message, with their tags, groups, custom fields and consent. Customers who write to you on WhatsApp are added automatically; you can add others by hand or import them from a file.

## The Contacts page

Open **Contacts** in the sidebar. At the top there are five sections: **Contacts**, **Groups**, **Tags**, **Segments** and **Imports**.

{{shot:contacts|The contacts list with search, filters and each contact's tags and consent.}}

Search by name, phone or e-mail, and narrow the list with the **Tag**, **Group**, **Segment** and **Origin** filters. Selecting contacts opens **Bulk actions**: **Add tag**, **Remove tag**, **Add to group**, **Remove from group**, **Opt out**, **Subscribe** and **Delete**. **Export** downloads the list as a file.

### Contact details

When you add someone with **New contact**, enter the phone number in international format with the country code. On the contact's page you can edit:

| Field | What it is |
|---|---|
| **Name**, **Phone number**, **E-mail** | The basics. |
| **Contact type** | e.g. individual, corporate; used in campaign breakdowns. |
| **Variable 1–5** | Fill template placeholders in campaigns. |
| **Custom fields** | Extra information as name and value, up to 50. |
| **Tags** and **Groups** | To classify the contact and target campaigns. |
| **Notes** | Notes only your team sees. |

The contact page also shows where the contact came from (wrote to you on WhatsApp, added in the panel, imported from a file, added through the API) and their last message. **Open conversation** takes you to the inbox.

## Tags, groups and segments

- **Tags:** coloured labels on contacts. Renaming a tag changes it on every contact that has it. Automations and segments can use tags too.
- **Groups:** hand-picked lists of contacts. Add contacts from the list, from a contact's page or while importing. Deleting a group does not delete its contacts.
- **Segments:** saved filters that pick contacts by rules, such as "tagged VIP and wrote in the last 30 days". Rules can use the name, phone, e-mail, variables, date added, last message, tag, group and opt-out status, and can be nested in groups. A segment always reflects your current contacts.

## Consent and opt-out

Each contact has a separate consent status for two categories:

| Category | Covers |
|---|---|
| **Marketing** | Campaigns, offers and other marketing templates. |
| **Service** | Utility and authentication templates, such as order updates and codes, and replies inside the window. |

Statuses: **Opted in**, **Unknown** (every contact starts here), **Opt-out requested**, **Opted out**, **Resubscribed**.

- When a customer writes a stop word such as "STOP" or "İPTAL", marketing consent is turned off at once. Words such as "START" or "BAŞLAT" resubscribe them.
- Customers who ask to stop in their own words (e.g. "I don't want messages") are marked **Opt-out requested**; no marketing goes out until an agent confirms.
- If the customer chooses "Stop" for you in WhatsApp, the contact shows **Stopped in WhatsApp** and no marketing is sent.
- Change consent by hand on the contact page with **Record opt-in** or **Record opt-out**. Every change is kept as a consent record.

Stop words, confirmation replies and whether marketing goes to contacts with unknown consent are set in **Settings → Messaging → Consent and opt-out**. The default is **Send with a warning**: the campaign summary shows how many contacts have no recorded consent.

> **Important:** No setting or automation can send marketing to a contact who opted out. Only add contacts you will send marketing to from channels where you obtained their consent.

## Importing from CSV or Excel

On the **Contacts** page click **Import**. The **Import contacts** screen has three steps.

{{shot:contacts-import|The Import contacts screen with the file upload and column mapping steps.}}

1. **Upload a file:** a CSV (.csv) or Excel (.xlsx) file of up to 50 MB. The first row must hold column names. Phone numbers need the country code (+44…, for example). In CSV files, columns separated by commas, semicolons or tabs are recognised. Click **Upload and continue**.
2. **Choose what each column is:** for each column pick Phone number, Name, E-mail, Variable 1–5, Tags (separated by ; , or |) or Custom field under **Import as**; leave **Do not import** for columns you do not want. A phone number column is required.
3. **Options:**
   - **When a phone number already exists:** **Skip the row** (existing contacts stay as they are) or **Update the contact** (filled cells replace the saved values; tags are added).
   - **Tag every imported contact:** up to 10 tags.
   - **Add every imported contact to a group.**

Click **Start import**. You can leave the page; the import keeps running in the background and you are notified when it finishes. The result shows **Created**, **Updated**, **Skipped** and **Failed** row counts. **Download failed rows** gives you the problem rows with their reasons so you can fix and import them again. Past imports are listed under **Imports**.

> **Tip:** Before importing a large list, try a file with a few rows; it is a quick way to check the column mapping and phone format.

## Contact quota and the billing period

Your plan's contact tier sets how many **unique contacts** you can work with in a billing period. What counts is not the contacts saved right now but the period's unique contacts:

- The contacts that existed when the period began, plus every contact added during it.
- **Deleted contacts keep counting for that period.** For example, importing a list, sending to it, deleting it and importing another list does not free the quota.
- The same number deleted and added again counts once.
- A new period starts from the contacts that exist then. While a paid period runs, the period is the billing period; otherwise it is the calendar month.

When the quota is full, new contacts cannot be added in the panel or through the API; import rows that would create a new contact fail (existing contacts are still updated). Customers who write to you on WhatsApp are always stored, so the quota can be exceeded, and while it is exceeded no new campaign can start.

You see the period's usage in **Settings → Workspace → Plan and usage**. If you need more contacts, choose a larger contact tier: [Billing and plans](/en/help/billing-and-plans), [Pricing](/en/pricing).

## Related guides

- [Team inbox](/en/help/team-inbox)
- [Campaigns](/en/help/campaigns)
- [Account and data deletion (KVKK)](/en/help/data-deletion-kvkk)
