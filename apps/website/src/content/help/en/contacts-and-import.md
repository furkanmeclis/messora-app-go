---
title: "Contacts, tags, consent and importing from CSV or Excel"
seoTitle: "Contacts and CSV/Excel import"
description: "Manage contacts, tags, groups and segments in Messora, track consent and opt-outs, import contacts from CSV or Excel, and understand the contact quota."
category: "inbox"
order: 2
updated: 2026-12-27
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
  - q: "Can I restore a deleted contact?"
    a: "Yes, for 30 days: open Contacts → Trash and click Restore. The contact comes back with its conversations, messages and notes. After 30 days it is deleted for good."
  - q: "Does deleting a contact free up my quota?"
    a: "No. The quota counts the unique contacts of the billing period: the contacts that existed when the period began and every contact added during it, even if deleted later. A new period starts from the contacts that exist then."
  - q: "If my contact quota is full, are customers who write to me lost?"
    a: "No. Customers who write to you are always stored. When the quota is full, only new contacts cannot be added in the panel, through the API or by import; while the quota is exceeded, campaigns cannot start."
  - q: "My file has consent information. Can I import it?"
    a: "Importing does not change consent; contacts start with unknown consent. Record the consent of those who agreed on the contact page or with bulk actions, and write how they agreed. Bulk actions leave people who refused marketing messages as they are."
---

**Contacts** is the list of everyone you can message, with their tags, groups, custom fields and consent. Customers who write to you on WhatsApp are added automatically; you can add others by hand or import them from a file.

## The Contacts page

Open **Contacts** in the sidebar. At the top there are six sections: **Contacts**, **Groups**, **Tags**, **Segments**, **Imports** and **Trash**.

{{shot:contacts|The contacts list with search, filters and each contact's tags and consent.}}

Search by name, phone or e-mail; results appear while you type, ignoring case and accents. The **Filters** button holds filters such as tag, group, segment, marketing and service consent; the ones you choose show above the list and can be removed there. Selecting contacts opens the bulk actions: **Add tag**, **Add to group** and, under **More**, **Remove tag**, **Remove from group**, **Record marketing consent**, **Opt out of all messages** and **Delete**. **Export** downloads the filtered list as a file, with consent, groups and custom fields.

If a customer is saved twice, select both and choose **More → Merge**, or use **Merge with another contact** on the contact's page, and choose which one stays. Messages, tags, groups and notes end up on the contact that stays, and the stricter consent applies. From then on messages go only to the number of the contact that stays. Merging cannot be undone.

### Deleting and restoring

**Delete** moves contacts to the **Trash**, with their conversations, messages and notes. Until they are restored they appear nowhere else: not in lists, search, segments, campaigns, exports or the API. Under **Trash** you see who deleted a contact, when, and when it goes for good.

- **Restore** brings contacts back as they were, for 30 days.
- **Delete for good** removes them at once. After 30 days this happens by itself.
- If the person writes to you again meanwhile, the contact comes back with its history. Adding the same number again does the same.

If somebody asks you to erase their data, tick **Delete for good right away** when you delete: see [Data deletion and KVKK requests](/en/help/data-deletion-kvkk).

### Contact details

When you add someone with **New contact**, enter the phone number as you dial it in your country or with the country code (+44…). On the contact's page you can edit:

| Field | What it is |
|---|---|
| **Name**, **Phone number**, **E-mail** | The basics. A mistyped number can be corrected here. |
| **Contact type** | e.g. individual, corporate; used in campaign breakdowns. |
| **Variable 1–5** | Your own details about the person, e.g. an appointment date; they fill template placeholders in campaigns. |
| **Custom fields** | Extra information as name and value, up to 50. |
| **Tags** and **Groups** | To classify the contact and target campaigns. |
| **Notes** | Notes only your team sees. |

The contact page also shows where the contact came from (wrote to you on WhatsApp, added in the panel, imported from a file, added through the API) and their last message. **Open conversation** takes you to the inbox.

## Tags, groups and segments

- **Tags:** coloured labels on contacts. Renaming a tag changes it on every contact that has it. **Merge with another tag** in the row menu makes one tag of two. Automations and segments can use tags too.
- **Groups:** hand-picked lists of contacts. Add contacts from the list, from a contact's page or while importing. Deleting a group does not delete its contacts.
- **Segments:** saved filters that pick contacts by rules, such as "tagged VIP and wrote in the last 30 days". Rules can use marketing and service consent, tag, group, name, phone, e-mail, variables, custom fields, date added and last message, and can be nested in groups. A segment always reflects your current contacts.

## Consent and opt-out

Each contact has a separate consent status for two categories:

| Category | Covers |
|---|---|
| **Marketing** | Campaigns, offers and other marketing templates. |
| **Service** | Utility and authentication templates, such as order updates and codes, and replies inside the window. |

Statuses: **Opted in**, **Unknown** (every contact starts here), **Opt-out requested**, **Opted out**, **Resubscribed**.

- When a customer writes a stop word such as "STOP" or "İPTAL", marketing consent is turned off at once. Words such as "START" or "BAŞLAT" resubscribe them.
- Customers who ask to stop in their own words (e.g. "I don't want messages" or "stop messaging me") are marked **Opt-out requested**; no marketing goes out until an agent confirms.
- If the customer chooses "Stop" for you in WhatsApp, the contact shows **Stopped in WhatsApp** and no marketing is sent.
- Change consent by hand on the contact page with **Change consent**. Every change is kept as a consent record.

Stop words, confirmation replies and whether marketing may go to contacts with unknown consent are set in **Settings → Messaging → Consent and opt-out**. Campaigns and automations send marketing only to people who gave consent. With the default, **Only by deliberate choice**, somebody can include contacts with unknown consent on purpose, and the campaign shows how many they are. With **Never** nobody can.

> **Important:** No setting or automation can send marketing to a contact who opted out. Only add contacts you will send marketing to from channels where you obtained their consent.

## Importing from CSV or Excel

On the **Contacts** page click **Import**. The **Import contacts** screen has three steps.

{{shot:contacts-import|The Import contacts screen with the file upload and column mapping steps.}}

1. **Upload a file:** a CSV (.csv) or Excel (.xlsx) file of up to 50 MB. The first row must hold column names. Phone numbers can be written as dialled in your country or with the country code (+44…). In CSV files, columns separated by commas, semicolons or tabs are recognised. Click **Upload and continue**.
2. **Choose what each column is:** for each column pick Phone number, Name, E-mail, Variable 1–5, Tags (separated by ; , or |) or Custom field under **Import as**; leave **Do not import** for columns you do not want. A phone number column is required. Below the mapping you see how many contacts are new, how many already exist and which rows are faulty.
3. **Options:**
   - **When a phone number already exists:** **Skip the row** (existing contacts stay as they are) or **Update the contact** (filled cells replace the saved values; tags are added).
   - **Tag every imported contact:** up to 10 tags.
   - **Add every imported contact to a group.**

Click **Start import**. You can leave the page; the import keeps running in the background and you are notified when it finishes. The result shows **Created**, **Updated**, **Skipped** and **Failed** row counts. Rows are skipped when their number is already saved or repeats in the file; **Download skipped rows** shows which ones. **Download failed rows** gives you the problem rows with your own columns and the reasons, so you can fix and import them again. To undo a wrong file, open **Contacts added by this import**, select all and delete them. Past imports are listed under **Imports**.

> **Tip:** If more rows are faulty than you expected, check the phone number column and the mapping before you start.

## Contact quota and the billing period

Your plan's contact tier sets how many **unique contacts** you can work with in a billing period. What counts is not the contacts saved right now but the period's unique contacts:

- The contacts that existed when the period began, plus every contact added during it.
- **Deleted contacts keep counting for that period.** For example, importing a list, sending to it, deleting it and importing another list does not free the quota.
- The same number deleted and added again counts once.
- A new period starts from the contacts that exist then. While a paid period runs, the period is the billing period; otherwise it is the calendar month.

When the quota is full, new contacts cannot be added in the panel or through the API; import rows that would create a new contact fail (existing contacts are still updated). Customers who write to you on WhatsApp are always stored, so the quota can be exceeded, and while it is exceeded no new campaign can start.

You see the period's usage in **Settings → Plan and billing → Plan and usage**. If you need more contacts, choose a larger contact tier: [Billing and plans](/en/help/billing-and-plans), [Pricing](/en/pricing).

## Related guides

- [Team inbox](/en/help/team-inbox)
- [Campaigns](/en/help/campaigns)
- [Account and data deletion (KVKK)](/en/help/data-deletion-kvkk)
