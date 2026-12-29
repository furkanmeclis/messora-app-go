---
title: "Labelling and comparing campaigns"
seoTitle: "Comparing WhatsApp campaigns"
description: "Label your campaigns, compare messages with and without a price over the same time, see whether a difference is real or chance, and export a PDF, Excel or CSV."
category: "messaging"
order: 3
updated: 2026-12-28
howto:
  name: "How to compare campaigns in Messora"
  steps:
    - "On the Campaigns page select the campaigns you want to compare and click Label."
    - "Type the name of the new label and press Enter; give it a group if you like."
    - "Open Compare and choose at least two labels or two campaigns."
    - "Choose how long after the start is counted: 1 hour, 24 hours, 72 hours or Everything."
    - "Read whether the difference is real or chance, and what else is different."
    - "Use Export for a PDF, Excel or CSV file."
faq:
  - q: "Can I label a campaign that was already sent?"
    a: "Yes. Campaigns can be labelled in any status, also when completed, cancelled or failed. Labels are for your team only; they never change the message that was sent."
  - q: "Does deleting a label delete its campaigns?"
    a: "No. Only the label goes; the campaigns and their results stay. Before you delete it you see how many campaigns are affected."
  - q: "Why does the comparison show no orders or revenue?"
    a: "Because orders are not linked to campaigns. Messora does not guess a link, and the page says so."
---

"Does the same offer work better with the price or without it?" To answer that, label your campaigns and put the labels side by side.

## Labelling campaigns

Campaign labels are separate from contact and template tags. There are four places to add them:

- the first step of the **New campaign** wizard (optional),
- **Label** on the campaign's page,
- a campaign's row in the **Campaigns** list,
- several selected campaigns in the list, all at once.

For a new label just type its name and press Enter. A campaign has at most 20 labels. A follow-up campaign draft takes the labels along.

### Groups are optional

To keep the answers to one question together, give the labels a **Group**:

| Group | Labels |
|---|---|
| Price | With price, Without price |
| Offer | Lifetime, Yearly |

In **Manage labels** you can rename a label, change its colour and group, merge it into another one or delete it.

### Filtering by label

In the campaigns list, **Filter by label** shows campaigns with **Any of them**, **All of them** or **Without labels**. It works together with the status filter and the search, and the search finds label names too. The filter is part of the page's address, so you can send the link to a colleague.

## Comparing

Open **Compare** on the Campaigns page. Choose 2 to 8 **labels** or **campaigns**. With labels you can narrow it down with **Only those that also have**: for example "With price" and "Without price" within "Lifetime".

### Example

The made-up Spring Studio sent its lifetime membership offer for three weeks with the price and for three weeks without it:

| | With price | Without price |
|---|---|---|
| Campaigns | 3 | 3 |
| Delivered | 4,050 | 4,025 |
| Replied | 5.1% (207 / 4,050) | 10.4% (419 / 4,025) |
| Positive replies | 3.2% (130 / 4,050) | 6.9% (279 / 4,025) |

The page says: "Without price is very probably really higher." Below that it says what else is different: the campaigns with the price started on Saturdays, the others on Sundays. Part of the difference may come from the day; to be sure, send both messages on the same day to similar audiences.

### How the numbers are counted

- **The same time:** every campaign is counted for the same time after its own start. A campaign that has not reached that time yet is marked and left out of the label's total.
- **A label's rate** is not the average of its campaigns' rates; it is calculated from the total numbers. The count and its base stand beside every rate.
- **Messages to be retried** are not counted as failed; they are shown on their own.
- **People who got more than one message** are named separately; someone who got a message from both sides counts in both.
- **Currencies** are never added up; each is shown on its own.
- **In older campaigns** whose message times were not kept, the messages cannot be counted by time; the page says how many are missing.

### Real difference or chance?

| What the page says | What it means |
|---|---|
| "is very probably really higher" | Chance alone hardly explains such a difference. |
| "may be higher, but it is not certain" | There is a hint; send a few more campaigns. |
| "This difference may well be chance" | Do not pick a side on these numbers. |
| The numbers are still too small | With few people nothing is claimed. |

This only weighs chance. If the audience, day, number or template also differ, they may be the cause.

## PDF, Excel and CSV

**Export** puts exactly the selection on the screen into a file. The **Analysis center** of a single campaign has the same button.

- The **PDF** is ready for a meeting: your company name and logo, the key figures, charts, tables and notes.
- The **Excel** file has the summary, campaigns, failure reasons and hours on separate sheets.
- The **CSV** has the same numbers in one table.

The files hold totals only, never recipients' names or numbers. In the mobile app the file opens in your phone's share sheet.

## Who can see it?

Everyone who can see campaigns sees the labels and the comparison. Changing labels needs the permission to create campaigns: [Roles and permissions](/en/help/roles-and-permissions).

## Related guides

- [Campaigns](/en/help/campaigns)
- [Message templates](/en/help/message-templates)
- [Offers](/en/help/offers)
