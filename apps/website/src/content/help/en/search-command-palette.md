---
title: "Search and the command palette: reach anything with ⌘K"
seoTitle: "Command palette, search and shortcuts | Messora"
description: "Search contacts, conversations, messages, campaigns and more with the Messora command palette (⌘K / Ctrl+K); use quick actions and keyboard shortcuts."
category: "workspace"
order: 4
updated: 2026-12-28
howto:
  name: "How to search with the Messora command palette"
  steps:
    - "On any page of the panel, press ⌘K (Ctrl+K on Windows) or click the search field in the top bar."
    - "Type a contact's name or phone number, a word from a message, or the name of a page."
    - "Move through the results with the arrow keys; press Tab to jump to the next group."
    - "Press Enter to open a result, or the right arrow key to see what you can do with it."
faq:
  - q: "Do I have to type Turkish letters?"
    a: "No. Search matches ğ, ş, ö, ü, ç and ı without telling them apart from their plain forms; typing \"isik\" finds \"Işık\", for example. Small typos are tolerated too."
  - q: "Why do older messages not show up in search?"
    a: "Message search covers the last 6 months of messages by default. Campaign sends are not part of message search; you can search campaigns by name."
  - q: "Can a teammate see results I cannot see?"
    a: "Yes. Search only shows the records your role may see. An agent who may not see every conversation, for example, only finds conversations assigned to them or unassigned."
---

The command palette lets you search your workspace, jump to a page and start common actions from anywhere in the panel. It is built for people who like to keep their hands on the keyboard.

## Opening the palette

On any page press **⌘K** (**Ctrl+K** on Windows and Linux), or click **Search or jump to…** in the top bar. With an empty search box, your recent searches and suggestions appear.

{{shot:search-palette|The command palette: results for a search query grouped into contacts, conversations and messages, with keyboard hints at the bottom.}}

## What is searched

Your text is searched in these groups:

| Group | What it matches |
|---|---|
| **Contacts** | Name, WhatsApp profile name, phone, e-mail, tags, custom fields |
| **Conversations** | Contact name, phone, the text of the last message |
| **Messages** | Message text from the last 6 months |
| **Groups**, **Segments** and **Tags** | Names and descriptions |
| **Campaigns** | The campaign's name and the name of its template |
| **Templates** | Template name and text |
| **Quick replies** | Shortcut and text |
| **Automations** | Name and description |
| **Offers** | Title, product, coupon code, description |
| **AI agents** | AI profile names |
| **Phone numbers** | Number and display name |
| **Webhooks** | Endpoint address, description, events |
| **Team** | Members' names, e-mail addresses and roles |
| **Library** | File name, folder, tags |
| **Market** | Installed extensions and the extensions you can install |
| **Support tickets** | Subject and ticket number |
| **Help articles** | Title and description of the help center articles |
| **Pages** and **Settings** | The panel's pages and settings pages |
| **Quick actions** | The actions below |

You can search a phone number the way you write it: `905001234567`, `5001234567` and `05001234567` find the same contact.

> **Note:** Message search covers the last 6 months by default. Campaign sends do not appear in message results.

### Turkish letters and typos

Turkish letters are optional. Search matches ğ, ş, ö, ü, ç and ı/İ without telling them apart from their plain forms: "isik" finds "Işık", "sukru" finds "Şükrü". Small typos in words are tolerated as well; phone numbers and e-mail addresses must match exactly.

### Permissions shape the results

The palette only shows records your role may see; groups you have no permission for do not appear at all:

- Agents who may not see every conversation only find conversations assigned to them or unassigned, and their messages.
- The **AI agents**, **Webhooks** and **Team** groups need the matching management permission and plan feature.
- Library files marked **Only me** appear only in their uploader's searches.

See [Roles and permissions](/en/help/roles-and-permissions).

## Quick actions

Type the name of an action to start it directly:

- **New campaign**, **Add a contact**, **Import contacts**, **Upload a file to the library**
- **Create a template**, **Create an automation**, **Create an offer**, **Create an AI agent**
- **Create a group**, **Create a segment**, **Contact support**, **Open the market**
- **Open my customers**, **See the usage report** (partner plans only)
- **Add a webhook**, **Invite a teammate**, **Go to settings**
- **Switch light / dark theme**, **Change language**, **Sign out**

Actions are filtered by your permissions too. An action your plan does not include is shown as **Not in your plan**. Type any text and choose the **Ask the assistant** row to send it straight to the [AI assistant](/en/help/ai-assistant).

## Keyboard inside the palette

| Key | What it does |
|---|---|
| ↑ / ↓ | Move through the results |
| Tab | Jump to the next group (Shift+Tab to the previous one) |
| Enter | Open the selected result |
| ⌘/Ctrl+Enter | Open the result in a new tab |
| → | Show the actions for the result |
| ← or Backspace | Go back from the actions to the results |
| Esc | Close the palette |

The actions behind the right arrow depend on the result: **Open the conversation**, **Open the contact**, **Add to a campaign**, **Copy the phone number**, **Edit the draft**, **Show the runs**, **Use in a new campaign**, **Open in a new tab** and so on. A template result opens the template beside the list; offer, webhook and team results open the matching list page.

## Limited search

If the search service is briefly unavailable, the palette shows a **Limited search** note: in the meantime only contacts are searched, by name, phone or e-mail. Pages and quick actions keep working. If you search very often in a short time, you may be asked to wait a moment.

## Keyboard shortcuts

Some shortcuts work everywhere in the panel. Press **?** while you are not in a text field to see the full list; it also shows the shortcuts of the page you are on.

| Shortcut | What it does |
|---|---|
| ⌘K / Ctrl+K | Opens the command palette |
| ⌘J / Ctrl+J | Opens or closes the AI assistant |
| ? | Shows the shortcut list |
| / | Focuses the page's search field |
| N | Starts "new" on list pages |
| G, then a letter | Goes to a section |

The letters after **G**:

| Letter | Section | Letter | Section |
|---|---|---|---|
| H | Overview | N | Channels |
| I | Inbox | U | Users |
| C | Contacts | K | API keys |
| P | Campaigns | W | Webhooks |
| T | Templates | L | Audit log |
| B | Library | F | Failed jobs |
| E | Market | D | Support |
| O | Notifications | | |
| A | Automations | S | Settings |
| J | AI assistant | M | Profile |
| G | Security | | |

Only the shortcuts of sections you may see work. Shortcuts are off while you type in a text field.
