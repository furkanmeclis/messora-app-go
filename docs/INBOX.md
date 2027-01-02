# Inbox: ownership, waiting customers and the trash

Who is responsible for a conversation, who waits too long, and what happens
to deleted contacts. Code: `apps/backend/internal/modules/conversations`
(`handover.go`, `waiting.go`, `waitnotices.go`), `apps/backend/internal/modules/contacts/trash.go`,
migrations `00265` to `00267` and `00299`. Departments and their response targets:
[DEPARTMENTS.md](DEPARTMENTS.md).

## Whoever replies takes the conversation

A member's reply in a conversation without an assignee assigns it to them.
The conversation row is locked for it, so of two who reply at once exactly
one gets it; both messages go out. A conversation that has somebody stays
with them, also when it was the AI's or waited for a person and a colleague
answers. Replies by the AI, automations, campaigns and API keys assign
nobody. A suggestion of the AI that a member sends counts as their reply;
approving an answer of the AI does not.

The assignment is in the history, the timeline and the audit log and sends
the webhook `conversation.assigned`, like one by hand.

## Unread conversations in the menu

The panel's menu and the browser tab's title show how many open
conversations have unread messages (a dot when the menu shows icons only),
as the app's inbox tab does. `GET /conversations/unread-count` counts by the
list's own visibility rules and stops at 100, shown as "99+"; the partial
index `conversations_unread_idx` (migration `00299`) holds exactly those
rows. The panel reads it again after `conversation.updated` on the
channels it already follows, in Departments mode also on the member's
departments' channels (`department_ids`), and after a reconnect. A burst of
events is one read, at most every 3 seconds and every 10 in a hidden tab
(`apps/web/src/hooks/use-unread-conversations.ts`).
When the request limit is used up, the number stays and is read again after
`Retry-After`.

## How many conversations each tab holds

`GET /conversations/counts` says how many open conversations the tabs **All**,
**Mine** and **Unassigned** hold (`all`, `mine`, `unassigned`): the rows of the
list with `status=open`, by its own visibility rules, Departments mode and
read-only grants included. Other filters do not change the numbers. Counting
stops at 100, shown as "99+". `CountInboxTab` reads each way to see a
conversation from an index, mostly `conversations_open_assignee_idx` (migration
`00510`), and threads that only a campaign started are looked at only when the
others are fewer than 100. All numbers together may take one second; one that is
not ready by then is left out, and whoever shows it shows no number.

The panel shows them on the tabs while the list shows open conversations, and
reads them again when a conversation changes: every five seconds at most, once a
minute in a tab nobody looks at (`useInboxCounts`).

## Keys in the inbox

While nobody is typing: **D** takes the conversation (**Take it**, **Take
over**), **K** closes or reopens it, **Y** is **No reply needed**, **T** opens
its tickets, **E** edits the AI's suggestion, **R** goes to the reply box, **J**
and **P** open the next and the previous conversation of the list. **K** was
"previous" before, **E** "close", **A** "take" and **W** "no reply needed".
Actions for many conversations and notifications have no keys.

## A message the connection lost

A reply, a template, a file or a note whose answer never came back (the
connection dropped, the page was closed while sending) stays in the browser
tab with its Idempotency-Key (`apps/web/src/lib/unsent.ts`,
`components/unsent.tsx`). The composer shows it as **Message not sent** with
**Try again** and **Discard**, also after a reload; the text stays in the box
too. The same content is always sent with the same key, whether by **Try
again** or from the box, so the server answers a second request with the first
result and the customer gets one message. Changed content is another message
with a key of its own. An entry is forgotten after 23 hours, because the
server keeps keys for 24.

A clear refusal by the server (window closed, no consent …) is no lost
message: it is shown as before and the text stays.

## Marking conversations as read

Opening a conversation marks it read for the team and, with the workspace
setting `send_read_receipts`, sends the customer's newest message a read
receipt ([WHATSAPP.md](WHATSAPP.md)). The panel shows it at once; when the
server refuses, the count comes back with a message.

`POST /conversations/read` marks many with one request: up to 500
`conversation_ids`, or every unread one matching a `filter` (the same as of
`GET /conversations`). `dry_run` only counts them and returns `as_of`; sent
back, it leaves conversations with a newer message unread. The panel shows
that number before it marks everything.

- **Who.** Members with `conversations.read` or `conversations.read_all`. The
  server marks only what the member may open (Departments mode included) and
  leaves out what they merely see after a transfer. Other ids are ignored and
  do not count.
- **No read receipts**, whatever the setting says: nobody has looked at the
  messages, and hundreds of calls at once would eat into Meta's limits.
  Opening one of the conversations later sends none either, until the
  customer writes again.
- **Everyone else sees it live.** Up to 100 conversations are announced one by
  one, more as a single `conversation.updated` without `conversation_id` per
  inbox channel: read the list again.
- The member's own notifications about these conversations are read as well.
  The audit log has one entry with the count (`conversation.bulk_read`).

## How the panel stays current

The server renders the inbox once; from then on the browser reads only what
changed (`apps/web/src/lib/inbox-live.ts`, routes under `/bff/inbox`).

- **The list.** The conversations named by the events of a moment are asked
  for together (`GET /conversations?ids=…` with the list's filters), at most
  once a second. The server decides: one that is missing from the answer
  leaves the list. More than 50 at once read the first page.
- **The open conversation.** Each event reads only the parts it changes, for
  example the messages for `message.created`. Templates and quick replies are
  kept for five minutes.
- **Opening one** changes the address without loading the page. The messages
  come first, what stands around them after. The newest click wins: loads of
  conversations that were left are cancelled, and those are not marked read.
- **When something was missed** (a long gap in the connection) the page is
  read as a whole. A hidden tab gathers events and reads once when it is seen
  again; the list's first page is read again every minute.

Every read counts against the member's limit of 600 API requests a minute,
which all their tabs and devices share. When it is used up:

- A live read is refused: the list and the conversation stay on the screen,
  and only what was refused is asked for again after `Retry-After` (up to half
  as long again, so that tabs do not come back together).
- The page itself is refused: it renders without what is missing, says **One
  moment, please** in its place and fills itself.
- Any other page of the panel shows the same notice and loads again by itself
  (`apps/web/src/lib/rate-limit.ts`).

Numbers and how to measure: [PERFORMANCE.md](PERFORMANCE.md) "Gelen kutusu".

## Handing over everything

`POST /conversations/handover` moves every open conversation of a member:

| `to` | Goes to | Needs |
| --- | --- | --- |
| `user` | `assignee_id` | `conversations.assign` |
| `department` | `department_id`, assigned there by the department's own rule, never to the person who is relieved | Departments mode, `conversations.transfer` |
| `pool` | nobody | `conversations.assign` |

Somebody else's conversations need `conversations.read_all` as well.
Conversations that are in the chosen department already only lose their
assignee. Closed conversations and tickets do not move. It runs in batches of
100; one that breaks off keeps what it moved, and repeating it continues.
Each conversation has the change in its history, the audit log has one entry
with the count (`conversation.bulk_handover`), and each receiver gets one
notification.

`GET /conversations/assignees` carries for each member the open, waiting and
overdue conversations and the open and overdue tickets;
`include_inactive=true` adds former members who still have some.

## Campaign tests in the conversation

A message that was sent to try a campaign out carries the label **Campaign
test** in the thread. The history marks it with `campaign_test: true`
(absent on every other message); `campaign_tests` says which ones they are.

## Automatic replies

A customer's automatic greeting or away message carries the label **Automatic
reply** with the reasons, and can be corrected with one click. What else follows
is a setting: docs/AUTO_REPLIES.md.

## Waiting customers

`conversations.waiting_since` is set by a customer's message and cleared by
an answer. **No reply needed**
(`PUT /conversations/{id}/no-reply-needed`, `conversations.reply`) clears it
without one, meets the running response clocks, and is over with the
customer's next message. Taking it back restores the wait.
An event (the customer deleted or edited a message) is no message: it changes
neither the wait nor the thread's status (docs/WHATSAPP.md "Messages WhatsApp
does not pass on"). A poll or a GIF, whose content WhatsApp keeps, does start
the wait.

The company sets two times on **Settings → Notification defaults**
(`/settings/waiting-alerts`, 5 to 1440 minutes):

| Rule | Default | To |
| --- | --- | --- |
| waited too long (`conversation.waiting`) | 30 minutes | the assignee |
| nobody has taken it (`conversation.unassigned`) | 10 minutes | the members of its department, else everyone who can reply |

With the second rule on, the team also hears

- **at once** that the AI handed a conversation over that nobody is
  responsible for (`conversation.ai_handoff`), with the reason, and **once more
  after an hour** when nobody has taken it. This stands in for the second rule:
  one wait is never announced as both. When the customer waits anew after an
  answer, it is announced again after the time above;
- **two hours before** the 24-hour window of a customer who waits closes
  (`conversation.window_closing`): the assignee, else whoever can answer, once
  per customer message. No extension is needed. departments-sla then warns only
  about customers who do not wait for an answer.

Whoever can answer: members who see the conversation and may reply. In
Departments mode the department's members; outside every department, or when
none of them can answer, those who see everything.

The minute task `conversations:waiting` announces each wait once
(`wait_alerted_for`, `pool_alerted_for` hold the `waiting_since` that was
announced). Several are one notification with the number of customers who wait
now ([NOTIFICATIONS.md](NOTIFICATIONS.md#customers-who-wait)). Left out:
conversations the AI is answering, closed ones, those in the trash or marked as
needing no reply, waits older than a day, and waits a response clock of the SLA
part covers, which has warnings of its own.

**Waiting for a person** (`ai=waiting_human`, a button above the list with its
number) shows the open conversations that were handed over and that nobody has
taken, without those that need no reply, the longest wait first, and how much of
the 24-hour window is left. Taking one, answering it (also through the API, from
the phone or from ClickFix) or closing it takes it off the list. Not every one
has a customer waiting for an answer: the AI may answer and hand over after it.
The number is `waiting_human` of `GET /conversations/unread-count`; the
assistant's `list_conversations` uses the same filter.

**Overdue** (`overdue`, and the filter of the same name) means: an unmet
response clock has passed its target where the SLA part is active and a clock
runs; otherwise the customer has waited longer than the first time above, also
when its notification is off. A ticket is overdue when its resolution clock
has passed its target.

## No reply needed for many at once

`POST /conversations/no-reply-needed` (`conversations.reply`) does the same for
up to 500 `conversation_ids`, or every waiting conversation that matches a
`filter`. Nothing is sent to customers. While conversations are being chosen the
panel's bar has the number, "mark as read" and this; what applies to everything
shown or every match is in its three-dot menu.

- **Count first.** `dry_run` only counts and returns `as_of`; sent back, it
  leaves alone whose customer wrote after it. `marked` and `skipped` add up to
  the chosen ones: what the member may not act on, what does not wait and who
  wrote meanwhile is skipped without an error.
- **Handed over to the team** and not taken yet (`pending_handoff_id`): left
  out, and counted in `handed_over`. The panel names the number in its question
  and marks them only when the member ticks the box (`include_handed_over`).
- **Each one** follows the rules of a single one: the response clocks stop, the
  timeline has an entry, the customer's next message brings it back. The audit
  log has one entry with the count (`conversation.bulk_no_reply`). Up to 100 are
  announced one by one, more as one event per inbox channel.
- **Undo.** Each action is a row in `no_reply_batches`, its conversations are in
  `no_reply_items` with the `no_reply_at` they got.
  `POST /conversations/no-reply-needed/{batchId}/undo` lets those wait again
  whose `no_reply_at` is still the same, since when they had waited; only who
  did it can take it back. What changed since stays.

**Automatic replies only** (`auto_replies=true`, a button that appears with
**Waiting for a reply**) shows who waits although everything they wrote since is
known to be automatic. `wait_is_automatic` in the database decides, for this
filter and for the tidying up of old ones ([AUTO_REPLIES.md](AUTO_REPLIES.md)
"Older automatic replies").

## Contacts in the trash

Deleting a contact (`DELETE /contacts/{id}`, the bulk action) sets
`contacts.deleted_at` and `trashed_at` on its conversations and tickets. For 30 days
`/contacts/trash` lists it, and restoring brings everything back; then the
job `contacts:trash_purge` deletes it for good, as erasing does. All of it
needs `contacts.delete`; a restore also needs room in the plan.

**Nothing else sees it.** The restrictive policy `trash` on the three tables
hides these rows from every query of the application roles, so lists, search,
segments, campaigns, exports, the API and the plan's count need no condition
of their own. Only a transaction that set `app.trash` (`contacts.ShowTrash`)
sees them. A new query that reads a table of contact data without joining
`contacts` or `conversations` must check that the contact is there first.

**Erasure requests** never pass through the trash: `erase=true` on the delete,
`erase: true` in the bulk action, `/contacts/trash/erase` for one that is in
the trash, and the workspace's own data requests delete at once.

While a contact is in the trash:

- A new message of the person, or one the team writes on the phone after the
  deletion, brings the contact back with its history and consent. System
  notices and old messages delivered again do not.
- Adding the number again, an import with it, or sending to it brings the
  contact back, too. Giving the number to another contact is refused
  (`CONTACT_IN_TRASH`).
- Delivery states and Meta's stop or resume of marketing still apply, unseen.
- Automation runs were cancelled and response clocks stopped by the deletion;
  restoring does not start them again.
- History that is still being imported from the phone stays with the hidden
  contact.
