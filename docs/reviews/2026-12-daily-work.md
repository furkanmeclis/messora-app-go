# Everyday screens: review and repairs (December 2026)

**The reviewers were simulated.** Nine AI agents, each with only a role, a few tasks and the start address, used the panel in a real browser on a throw-away installation with invented data. They saw no code, documentation or each other's findings. This finds obstacles well; it does not replace watching real customers.

Scope: home of a company already in use, inbox, contacts, templates, campaigns and offers, automations, library, quick replies, search, notifications.

Reviewers of the first round: support agent (desktop), support agent (phone), marketing, team leader, non-technical owner, data cleaner, keyboard and screen reader user, sceptical designer, and one who tried to break things.

## Findings and what was done

"Met by" counts reviewers. Severity: **B** blocks, **S** slows, **A** annoys. Each finding was checked in the product or the code before it was repaired.

### Inbox and home

| Finding | Met by | | Repair |
|---|---|---|---|
| Agents can neither take, hand over nor close a chat, and nothing says so | 4 | B | Agents take, hand over and close what they see; a colleague's open chats stand next to the name |
| Nobody sees who waits longest; campaign messages bury customers | 5 | B | "Waiting for a reply" filter, longest first, with the time in each row; campaign messages no longer move a chat |
| A half-written reply is lost on switching chats | 4 | B | Kept as a draft, marked in the list |
| A quick reply with an unfilled `{{…}}` reaches the customer | 4 | B | Refused when saving and when sending |
| Saving or sending offline, or after the session ended, destroys the text | 1 | B | The form stays and the save waits for the connection or the new sign-in |
| Inbox crashes after quick clicking | 2 | B | Short waits and retries instead of an error page |
| *Second round:* an answer that failed to arrive still takes the customer off the waiting list | 1 | B | They stay on it until something reaches them |
| *Second round:* typing right after a click on "Note" triggers shortcuts; `/ödeme` inserts another ready answer | 1 | B | The box has the cursor; the exact shortcut comes first |
| *Second round:* on a phone, Back leaves search and notifications open; after a hand-over it leads to "not found" | 1 | S | Back closes them; the list takes the place of the chat given away |
| Home counts "1 thing" while more is waiting, and leads nowhere | 5 | S | One row that opens exactly those chats |
| Template bubbles cut off; newest message out of view | 4 | S | Bubbles fit; one's own message is followed |
| Search misses closed chats, spaces in numbers and the last digits | 5 | S | All three are found; a hit opens at the message |
| Mentioning a colleague is guesswork | 3 | S | List after typing @ |
| On a phone, Back leaves the page instead of closing the panel or menu | 1 | S | Back closes the top layer |
| Screen reader: no sender or time per message, about 150 Tab stops | 1 | S | Named messages, one Tab stop with arrow keys, skip link, shortcuts |
| A page the role may not open jumps to the home without a word | 1 | S | Says so |

### Contacts

| Finding | Met by | | Repair |
|---|---|---|---|
| Bulk "subscribe" turns recorded refusals into permission | 1 | B | Refusals are left alone; the question gives the numbers and asks for a reason |
| `0532…` and `532…` refused or read as another country | 1 | B | Read as dialled in the workspace's country |
| No way to merge duplicate people or tags, or to correct a number | 2 | B | Merge contacts, merge tags, edit the number |
| Import: no check before the start, unusable error file, no way back | 2 | B | Check first, error file in the person's own columns, find an import's contacts again |
| Two people edit one record, the later save wipes the earlier one | 1 | B | Only changed fields are saved (also quick replies, campaign drafts, templates); an automation changed meanwhile is not overwritten |
| Search and segments tell İ from i and ş from s | 2 | S | Capitals and accents are ignored |
| Very long names push buttons and columns off the screen | 1 | B | They wrap or are shortened |

### Campaigns and offers

| Finding | Met by | | Repair |
|---|---|---|---|
| Two sets of numbers for one campaign | 3 | S | One definition everywhere, the home included |
| Unknown cost shown as "0 USD" | 3 | B | "Unknown" or "at least …" |
| Unclear who is written to without a permission | 2 | S | One wording at every step, with the number of people |
| *Second round, caused by our own first repair:* a new start time alone was not saved, without a word | 1 | B | Saved; a refusal closes the dialog and shows its reason |
| *Second round:* no way to pick who read but did not answer | 1 | S | Filter and button "Read, no reply" |
| *Second round:* remaining time ignores people Meta put off until tomorrow; two failure counts | 1 | S | They are told apart |
| Failures only as codes | 2 | S | Reasons with count and advice |
| No way back from "scheduled" but cancelling | 1 | S | "Back to draft" |
| Leaving a filled-in form asks nothing | 3 | S | Asks |

### Automations, templates, library, quick replies

| Finding | Met by | | Repair |
|---|---|---|---|
| Run history speaks in codes | 1 | S | Plain sentences |
| Leaving the editor loses changes | 2 | S | Asks |
| Raw Meta words and `{{1}}` in templates | 3 | S | Named in the reader's language |
| A side panel crushes the page behind it | 2 | S | It lies over the page |
| Quick replies cannot be deleted visibly | 1 | A | In the row's menu |
| Command palette asks the AI instead of opening the page | 1 | S | Pages first |

**Dropped after checking:** "notifications clear my filter" (intended: a notification must show its chat); "the chat about curtains is not found" (it did not exist); two contact counts that differed only because of how the test data was made.

## Before and after

@@SCORES@@

## Speed

@@SPEED@@

## For other areas

- Departments: an empty page without a next step for managers.
- "Offline" is shown beside people who are working.
- A ticket can only be assigned to oneself; the audit log shows raw identifiers.
- The sign-in page ignores the browser's language and is shown even to people who are signed in.
- Market cards cut their text; "Sessiz saatler" is easily read as opening hours.

## İşletme sahibinin kararına kalanlar

@@OWNER@@
