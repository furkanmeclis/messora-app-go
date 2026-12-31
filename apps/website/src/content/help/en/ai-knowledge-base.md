---
title: "AI knowledge base: add your website, files and answers"
seoTitle: "How to set up the AI knowledge base | Messora"
description: "Add your website, PDF, Word and text files and questions with answers to the Messora AI knowledge base; see what was read, refresh it and fix problems."
category: "ai"
order: 3
updated: 2026-12-31
howto:
  name: "How to add a source to the AI knowledge base"
  steps:
    - "Install AI knowledge base from the Market."
    - "Open Knowledge base in the sidebar and click Add a source."
    - "Choose Website, File or Questions and answers."
    - "For a website, enter the address and click Preview to see which pages will be read."
    - "Click Add and read, then open the source to check the text that was read."
    - "Open the AI profiles tab and switch on the profiles that should answer from it."
faq:
  - q: "Can I add a scanned PDF?"
    a: "No. A scanned document contains pictures of text, not text. Messora says that no readable text was found; add a version with real text or type the content as questions with answers."
  - q: "My website was down during a refresh. Is my content gone?"
    a: "No. When a site does not answer, the text that was read earlier stays. Text is removed only when the site clearly says that a page is gone or may not be read."
  - q: "Is my content sent to an AI provider?"
    a: "Only the passages that fit a question, together with the conversation, when an AI profile answers from the knowledge base. Your files and whole texts are not sent for indexing. The extension's privacy information in the Market says what is sent where."
  - q: "Do customers see where an answer comes from?"
    a: "No. Your team sees the sources under the AI's message in the inbox; the customer sees only the answer."
---

The knowledge base collects what your AI should know in one place: your website, your files and the questions customers ask, with the answers you want given. The AI profiles you choose answer customers from it.

## Before you start

The knowledge base is a free extension that needs **AI agents**. Install it from **Market → AI knowledge base**. **Owner**, **Admin** and **Manager** can see and change it; the **Agent** role only answers unanswered questions.

## Adding a source

Open **Knowledge base** in the sidebar and click **Add a source**.

### Website

1. Enter the address, for example your help or shipping page.
2. Choose **The whole site** or **Only this page**. A whole site means the pages at and below the address, found through the site's sitemap or its links.
3. Set **Pages at most** and how often the site is read again: **Every day**, **Every week**, **Every month** or **Only when I refresh it**.
4. Click **Preview**: you see how many pages will be read, which ones, and how the first one reads.
5. Click **Add and read**.

### File

Drop a PDF, Word (DOCX), TXT or Markdown file of up to 20 MB. When a file changes, delete the old source and add the new file.

### Questions and answers

Give the list a name and click **Create the list**. Then add questions one by one with **Add a question**, or many with **Import CSV**: the first column is the question, the second the answer. A question that is already in the list gets the new answer.

> **Tip:** Write questions the way customers ask them. One short, clear answer per question works best.

## Checking what was read

Open a source to see the text Messora read from every page. If something important is missing, it is probably in a picture or added to the page by a script; add it as a question with an answer.

| Status | Meaning |
|---|---|
| **Waiting** | The source is in the queue |
| **Reading** | Messora is reading it; the page updates by itself |
| **Ready** | It was read; pages that could not be read are listed under **With a problem** |
| **Failed** | Nothing could be read; the reason is next to it |

## Letting your AI profiles answer from it

1. Open the **AI profiles** tab.
2. Switch on every profile that should answer from the knowledge base.
3. Choose **All sources**, which includes sources you add later, or **Only chosen ones**.
4. Click **Save**.

When a customer asks about your business, the profile searches the sources and answers only what they or its instructions support. It also finds Turkish content for a question in English. When nothing fits, it does not guess: it says that it does not know, or hands the conversation to a person by the profile's rules.

## Trying a question

Open **Try a question**, choose a profile and write a question the way a customer would. You see the answer, the passages the AI found and which of them it used. Nothing is sent to a customer. An answer costs AI credits.

## Seeing the sources of an answer

In the inbox, an AI message or draft that rests on the knowledge base shows its number of sources. Click it to see which ones. Only your team sees this.

## Unanswered questions

This list is how your knowledge base gets better. It collects what customers asked and the AI could not answer, most asked first. Each line says in how many conversations it was asked, when last, and which AI profile could not answer it. Phone numbers, e-mail addresses and links are removed, and a question is deleted after 180 days or with its conversation.

1. Open **Unanswered questions**.
2. Click **Add the answer**, change the question if needed and write the answer.
3. Make sure that the answer is **For everyone who asks**, choose the list and click **Check**.
4. Read the question and answer that will be added, then click **Add to the knowledge base**.

The AI knows the answer from the next question on. Customers who asked before get no message. When there seems to be a price, a date or personal data in the answer, you see a warning before you add it. An answer that concerns one customer only does not go into the knowledge base; write to them in the conversation.

### Joining the same question

Messora shows questions with similar words side by side under **May be the same question**. **Join** makes one answer cover both; **Different questions** means they are not suggested again. No question is joined by itself because it looks alike. You can take it back at once with **Undo**, or later with **Show the wordings** in the row's menu.

### Closing what you do not need

**Not needed** in the row's menu takes a question off the list; it stays closed when a customer asks it again. You find closed questions under the filter **Not needed** and bring them back with **Open again**.

### Your team's answers and approval

The **Agent** role can answer too: the questions of the conversations they see in the inbox. These answers go under **Waiting for approval**, and the AI does not use them until an **Owner**, **Admin** or **Manager** approves them. Whoever approves can change the answer, or reject it with a reason.

The tab **Answers given** shows who wrote each answer, who approved it, and in how many conversations the AI used it. Deleted conversations do not count.

In the mobile app you find the list under **Unanswered questions** and can answer and approve there. The AI assistant can list the questions, suggest which to join and add your answer after you approve it.

## Common problems

- **The site does not allow automatic reading (robots.txt).** If the site is yours, allow `MessoraBot` in its robots.txt.
- **No readable text was found.** The file is a scan, or the page is built only by scripts.
- **The file is protected with a password.** Upload it without one.
- **Your plan's page or text limit is reached.** The usage is at the top of the page. Delete sources you no longer need or choose a larger plan; see [Billing and plans](/en/help/billing-and-plans).

## What to add, and what not

Add only content you may use and that customers may see: no personal data, passwords or internal documents. Old prices and expired campaigns lead to wrong answers, so delete them.

## Deleting

Deleting a source removes everything read from it and its stored file. Pausing the extension keeps your content; uninstalling it deletes all of it. Content that was deleted cannot be brought back.
