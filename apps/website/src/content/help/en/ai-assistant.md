---
title: "Ora, Messora’s AI assistant: ask your workspace in plain language"
seoTitle: "How to use Ora, the AI assistant in the panel | Messora"
description: "Open Ora, Messora’s AI assistant, from the top bar, ⌘J or ⌘K; look things up and run changes through approval cards. Role, plan and AI credit rules explained."
category: "ai"
order: 2
updated: 2027-01-02
howto:
  name: "How to use Ora in Messora"
  steps:
    - "Click the Ora button in the top bar or press ⌘J (Ctrl+J on Windows)."
    - "Type your question or the task you want done and send it."
    - "Read the answer; steps show what Ora did, and charts and tables show the figures it found."
    - "When a change is proposed, check what it would do on the approval card."
    - "Click the button that starts with Approve if it is right, or Decline if it is not."
faq:
  - q: "Can Ora change anything without my approval?"
    a: "No. Tools that read run at once, but every action that changes data is first shown as an approval card and only runs when you approve it."
  - q: "Which plans include Ora?"
    a: "Ora comes with the Growth, Pro and Enterprise plans; the Starter plan does not include it. On Growth the campaign, automation and webhook tools are not available."
  - q: "Can admins read my chats?"
    a: "No. Chats with Ora are personal; nobody, not even the workspace's admins, can see another member's chats."
  - q: "Does Ora do anything without being asked?"
    a: "Only what you switch on yourself: a summary, suggestions for the AI profiles or a job of your own at set times. Everything is off at first, and a change still waits for your approval."
---

Ora is Messora’s AI assistant inside the panel, still experimental: you ask in plain language, it finds information in your workspace and prepares changes for you to approve. It works with your role's permissions, and nothing changes without your approval.

## Opening Ora

There are four ways to reach Ora in the panel:

- **Top bar**: the Ora icon (**Ask Ora**) opens Ora in a side panel. On a phone the panel opens full screen.
- **⌘J** (**Ctrl+J** on Windows and Linux): opens or closes the side panel.
- **⌘K / Ctrl+K command palette**: type something and choose **Ask Ora: “…”** to ask your text right away. See [Search and the command palette](/en/help/search-command-palette).
- **Full page**: **Ora** in the sidebar (or **G** then **J**) opens the `/assistant` page with your chats side by side. **Open as a page** in the side panel goes there too.

In the mobile app Ora has its own place in the bottom bar. The notifications then open with the bell at the top right of the **Inbox**. If your plan lacks Ora, the bottom bar keeps **Notifications**.

{{shot:assistant|Ora’s side panel: a question, the tools Ora used and an answer as a table.}}

A new chat starts with what is useful to you now:

- **Waiting for you**: a colleague's question, a change to approve, a file that is ready. Click a row to go there. When nothing waits, this part is not there.
- **Night summary**: if you added it, four figures of the newest one; **Open the summary** shows all of it. Only on the full page.
- **Example questions**: based on the tools your role can use, such as "Which conversations wait for a reply?". After your first question they stay folded; **Show** opens them, **Collapse** folds them, and your choice is remembered.

## What the icon shows

Ora's icon in the top bar shows what Ora is doing; point at it to read it in words. If several things are true at once, the most important one shows. In the menu on the left the same icon stands beside Ora with a short word, such as **Working**, **To approve** or **Ready**.

| The icon | Means |
|---|---|
| Grey dot | Ready, nothing to do |
| Turning arcs, green dot | Ora is working |
| Question mark on orange | A question waits for your answer: from the AI to the team, or from a colleague to you |
| Exclamation mark on orange | A change waits for your approval |
| Green dot with a ring around it | Ora has news for you: your question to a colleague came to an end |
| Green tick | Done; shows for a moment |
| Red cross | Something went wrong, or the connection broke |
| Pale arcs, empty dot | Off: not in your plan, AI is switched off or the credits are used up |

With reduced motion set on your device the icon does not move.

## Chats

Each chat is yours alone; not even the workspace's admins can see another member's chats. Start a new topic with **New chat**; your first message becomes the chat's title. The list is grouped by day; a chat with a red dot waits for your answer or approval. In the side panel and on a phone the chats are in the menu at the top, where you can search them too. Up to 200 chats are kept per member; beyond that the oldest are removed.

**Name, icon and colour**: Ora gives each chat an icon and a colour by its topic. To change them, click the pencil beside the chat's name or the menu of its row in the list. There you can take one of four names Ora suggests from the chat or write your own, and choose one of 16 icons and 8 ready colours, or a colour of your own with **Own colour**. Ora never changes what you chose by hand; **Let Ora choose the icon** gives it back. The first suggestions use no extra AI credits, only **New ideas** does.

While Ora is working you can cut the answer short with **Stop**; what it wrote so far is kept. The button under each answer copies it.

## What Ora can do

Ora uses the **same tools** as the MCP server that outside AI apps connect to ([MCP and connected apps](/en/help/mcp-connected-apps)). The tools are grouped by topic:

| Topic | Examples |
|---|---|
| Contacts | Searching contacts, contact details, creating and updating contacts, tags, groups and segments, contact notes |
| Inbox | Listing and reading conversations, replying, assigning, closing, reopening, internal notes, quick replies; for questions like "What was asked for most?", the buttons customers tapped and the needs noted |
| Messaging | Listing numbers, sending a message |
| Templates and offers | Listing templates, creating and changing a template draft, listing, creating and updating offers |
| Campaigns | Creating a campaign draft, preflight check, scheduling, pausing, resuming, statistics; for questions like "Which sector was hardest this week?", all of a period's campaigns together |
| Automations | Creating and updating automations, switching them on and off, listing runs |
| Webhooks | Listing, creating, updating and testing endpoints, deliveries |
| Library | Listing and viewing media files |
| Insights | Searching the workspace, the overview, tag, segment and group insights, your notifications, quiet hours, Meta's message prices, the referral programme, the status of your data requests and, for providers, your customers' usage |
| Knowledge base and İYS | Your AI's sources and answers; opt-outs to report to İYS and what templates lack |
| Stores | Connected stores, the orders of a conversation's customer |
| Workspace and team | Reading settings, members and roles, AI usage and credits, who changed what, failed background jobs |

The tools you get are limited by two things:

- **Your role**: Ora acts as you, with the permissions you have in the panel. If you may not start campaigns, for example, neither can Ora. See [Roles and permissions](/en/help/roles-and-permissions).
- **Your plan**: tool groups depend on the plan. Growth has no campaign, automation or webhook tools; Pro and Enterprise have all of them.

## Charts, tables and questions

Ask for a chart or a table ("Show the read rates of the last campaigns as a chart"), or let Ora choose one:

- **Charts**: line, bar, stacked bar and donut. Point at the chart, or tap it on a phone, to read a value; **Show as a table** gives the same numbers as a table.
- **Tables**: click a heading to sort, search in long tables and turn the pages. A linked row opens its record.
- **Questions**: when your answer decides what comes next, Ora asks with choices: one, several, or buttons, sometimes with **Write something else**. Your choice appears as your message and the question folds into one line. You can also ignore it and write on; the question then closes.

The figures come straight from your workspace's data, not from Ora's own words. When there are more records than shown, the chart or table says so. A choice never approves a change: every change still waits on its own approval card.

## Having Ora ask a colleague

Write "Ask Mehmet: when does this product arrive?" Ora finds the person, shows the text on the approval card and sends it once you approve. When several people have that name, Ora asks you which one you mean.

- **Only the words you wrote are sent.** If your colleague may not see the customer in question, the customer's name, number and conversation stay out, and Ora tells you so.
- A colleague who is in the panel gets a mark on Ora's icon and a small button; what they are writing is not interrupted. One who is away or on a break gets a notification.
- They can answer, choose **I don't know** or suggest somebody else. The answer comes to the same chat.
- After an hour without an answer your colleague is reminded once; three hours later you hear that no answer came. Quiet hours do not count. **Take the question back** cancels a question that waits.
- Only the two of you see the question and the answer.

If you do not want such questions, switch off **Colleagues may ask me** in **Account → Notifications**.

## Your status

Click your name in the sidebar (in the mobile app: the top left of the **Inbox**) to set your status to **Available**, **Busy** or **On a break**. After ten minutes without using the panel or the app you show as offline, and you are available again when you come back. A break or busy you chose stays until you change it.

## Asking about a file

Add files with the paperclip, drag them onto the chat or paste a screenshot (in the mobile app: camera, photos or files), then ask: "Which orders on this list are above 1,000?" Ora reads **pictures, PDF, Word (.docx), Excel (.xlsx), CSV and text files**: up to 5 with a message, 20 MB each.

- The answer names the page or the row it comes from.
- Of a very long file only the beginning is read; the file says **Only its beginning was read**.
- A damaged file, one with a password or a scan without text cannot be read. You see the reason on the file. For a scan, add a photo of the page.
- A picture you add shows at once as a small preview. Click it to enlarge it; the arrows go to the other pictures, and you can take it out there too.
- If the AI model in use cannot see pictures, you are told before you send.

Only you can open the files you add. They are deleted with the chat.

## Preparing Excel and PDF files

Ask for a file: "Prepare an Excel file of the contacts added this month." Ora chooses the title, the columns and the filter. **The rows, sums and averages come from your workspace's data**, not from Ora's words. The file carries your company's logo (its name if there is no logo), the date, who prepared it and page numbers.

- An Excel file holds up to 20,000 rows, a PDF up to 2,000. If there are more records, the card says so.
- A large file is prepared in the background. You can close the chat; a notification tells you when it is ready.
- **Download** works for 7 days, and only for you.
- You need the permission to export contacts; campaign data needs the permission to view campaigns. Every file is written to the audit log.

## Approval cards for changes

Tools that read (listing, searching, fetching details) run at once. While Ora works its steps are open; once done they fold into one line such as "Looked in 2 steps". Click the line to open them. When a step failed they stay open and say why. Every tool that changes data is shown as an **approval card** before it runs:

1. The card's title asks the thing itself, such as "Add Ayşe Örnek to the contacts?". Below it stand who is affected, what happens once you approve, and everything the action would do, field by field. For a campaign the number of people, the estimated cost and the time are shown large; an action that cannot be undone carries a red warning.
2. Check the fields. A value shown as **Will be cleared** is emptied.
3. The approve button names what it does, such as **Approve and add**, and runs the action as you; **Decline** cancels it and tells Ora you declined. A decided card folds into one line.

With the keyboard: **⌘⏎** approves, **⌘⌫** declines, and in a question **⌘⏎** answers (Ctrl instead of ⌘ on Windows and Linux). The approval shortcuts do nothing while the message box has text in it. An action that cannot be undone asks for **⌘⏎** twice; if you do not press again within a few seconds, nothing happens.

When Ora offers to install an extension, the card also shows the extension's privacy declaration: approving installs it and accepts the declaration for the workspace, as the Market's install button does. The card links to the full declaration in the Market. Ora installs free extensions only; for a paid one it gives you the Market's link instead of a card. The mobile app approves installs from version 1.0.2; older versions ask you to update or to install in the Market.

Every approved change is written to the audit log in your name, marked "via Ora". If you write a new message while a card is waiting, the waiting action never runs. To change something, decline and ask Ora to correct it.

> **Important:** Ora can make mistakes; check important answers and never approve a card without reading it.

## What Ora does by itself

Ora can also work at set times. **Nothing is on until you add it**, and nobody else sees what you add. Open **Ora’s work** at the top of the Ora page, or write in the chat: "Every weekday at 10 give me a summary."

- **Summary of the night**: what the AI answered, where it struggled, who still waits and which questions stayed open. Each figure is counted from your data and opens the list behind it. On a quiet day there is no summary. For owners, admins and managers.
- **Suggestions for the AI profiles**: see below. For those who manage AI profiles.
- **Job of your own**: describe what Ora should do each time, for example "List the open tickets and say which are urgent." The result is in a chat of its own.

You choose days, time and time zone, and see about how many AI credits it uses before you save. You can change, pause, run at once or delete each one, and see its last runs. A notification tells you about the result.

Ora works with your role here too. **A job never changes anything by itself**: if it wants to, an approval card waits for you in the chat. When a tenth of the month's credits or less is left, this work stops first, so the rest is there for the AI profiles that answer customers. A job also stops when your role no longer allows it or when it failed three times in a row; you are told why.

## Suggestions for the AI profiles

Ora looks at questions the AI could not answer and at what your team replied, and proposes a text for the AI profile. Open **AI profiles → Ora’s suggestions** to see the instructions now and with the suggestion, and the conversations it is based on. **Apply** it, **Edit** it first or **Decline** it. **Take back** brings the previous instructions back. Nothing changes until you decide.

## Memory and greeting

Both are off until you switch them on. Open **Settings** at the top of the Ora page:

- **Remember my preferences**: Ora remembers how you like to work across chats, such as "keep answers short". It asks before it remembers something. Customers' data, passwords, health and other sensitive data are not kept. You can correct or delete each entry; nobody else sees them, not even your admins.
- **Greet me after a break**: when you come back after 30 minutes, Ora names what is open for you: colleagues' questions, changes waiting for your approval and files that are ready. Each once a day, and nothing when nothing is open.

## What Ora cannot do

Critical actions are not available to Ora at all, not even with approval:

- deleting anything (contacts, campaigns, the workspace…),
- members, roles and invitations, and transferring ownership,
- managing API keys and sessions,
- payments, invoices and the plan, buying credits, installing paid extensions,
- security and two-factor settings, two-factor rules for the team,
- importing data, and exporting data without the export permission.

You do these yourself in the panel. For now Ora does not accept voice messages and does not answer from the help center's articles.

## AI credits and availability

Ora runs on Messora's AI keys; each answer is paid from your workspace's **AI credits**, and the credits used appear under the answer. You can follow its use on **Settings → Usage** as "Ora". Ora is unavailable in these cases, and the panel points you to the right setting:

- AI is switched off for the workspace (**Settings → AI settings**),
- the month's AI credits are used up (**Plan and credits**),
- the monthly AI budget is used up.

Each member can ask up to 10 questions a minute. Messora's support team cannot use Ora when it enters your panel through support access.

## Which plans include it

Ora comes with the **Growth**, **Pro** and **Enterprise** plans; the **Starter** plan does not include it. If your plan lacks it, it appears locked in the sidebar and **See plans** shows the options. Your earlier chats stay readable and deletable. See [Billing and plans](/en/help/billing-and-plans) and [Pricing](/en/pricing).
