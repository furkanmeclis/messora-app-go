# Inbox: ownership, waiting customers and the trash

Who is responsible for a conversation, who waits too long, and what happens
to deleted contacts. Code: `apps/backend/internal/modules/conversations`
(`handover.go`, `waiting.go`), `apps/backend/internal/modules/contacts/trash.go`,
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

The minute task `conversations:waiting` announces each wait once
(`wait_alerted_for`, `pool_alerted_for` hold the `waiting_since` that was
announced) and merges several within an hour into one notification. Left out:
conversations the AI is answering, waits older than a day, and waits a
response clock of the SLA part covers, which has warnings of its own.

**Overdue** (`overdue`, and the filter of the same name) means: an unmet
response clock has passed its target where the SLA part is active and a clock
runs; otherwise the customer has waited longer than the first time above, also
when its notification is off. A ticket is overdue when its resolution clock
has passed its target.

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
