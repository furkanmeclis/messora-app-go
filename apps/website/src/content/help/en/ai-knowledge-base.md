---
title: "AI knowledge base: add your website, files and answers"
seoTitle: "How to set up the AI knowledge base | Messora"
description: "Add your website, PDF, Word and text files and questions with answers to the Messora AI knowledge base; see what was read, refresh it and fix problems."
category: "ai"
order: 3
updated: 2026-12-24
howto:
  name: "How to add a source to the AI knowledge base"
  steps:
    - "Install AI knowledge base from the Market."
    - "Open Knowledge base in the sidebar and click Add a source."
    - "Choose Website, File or Questions and answers."
    - "For a website, enter the address and click Preview to see which pages will be read."
    - "Click Add and read, then open the source to check the text that was read."
faq:
  - q: "Can I add a scanned PDF?"
    a: "No. A scanned document contains pictures of text, not text. Messora says that no readable text was found; add a version with real text or type the content as questions with answers."
  - q: "My website was down during a refresh. Is my content gone?"
    a: "No. When a site does not answer, the text that was read earlier stays. Text is removed only when the site clearly says that a page is gone or may not be read."
  - q: "Is my content sent to an AI provider?"
    a: "Not in this version: it only collects and reads your content. The extension's privacy information in the Market always says what is sent where."
---

The knowledge base collects what your AI should know in one place: your website, your files and the questions customers ask, with the answers you want given.

> **Note:** This version collects and reads your content. Your AI profiles start answering from it with the next version. Until then, keep the important facts in the profile's instructions; see [AI agents](/en/help/ai-agents).

## Before you start

The knowledge base is a free extension that needs **AI agents**. Install it from **Market → AI knowledge base**. **Owner**, **Admin** and **Manager** can see and change it.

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

## Common problems

- **The site does not allow automatic reading (robots.txt).** If the site is yours, allow `MessoraBot` in its robots.txt.
- **No readable text was found.** The file is a scan, or the page is built only by scripts.
- **The file is protected with a password.** Upload it without one.
- **Your plan's page or text limit is reached.** The usage is at the top of the page. Delete sources you no longer need or choose a larger plan; see [Billing and plans](/en/help/billing-and-plans).

## What to add, and what not

Add only content you may use and that customers may see: no personal data, passwords or internal documents. Old prices and expired campaigns lead to wrong answers, so delete them.

## Deleting

Deleting a source removes everything read from it and its stored file. Pausing the extension keeps your content; uninstalling it deletes all of it. Content that was deleted cannot be brought back.
