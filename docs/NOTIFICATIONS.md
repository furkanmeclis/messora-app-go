# Notifications

Per-user notifications of a workspace (Phase 18 P6): `apps/backend/internal/modules/notify`,
migration 00044, the panel's bell (`components/notification-center.tsx`),
Account → Notifications, Settings → Notifications and the admin panel's
Web push page.

## Sending

A producer describes what happened and calls `notify.Send` in the
transaction of its change:

```go
err := notify.Send(ctx, tx, notify.Event{
    Kind:     notify.ConversationAssigned,
    Users:    []uuid.UUID{assignee},          // or Permission: "campaigns.start"
    Exclude:  []uuid.UUID{actor},
    Params:   map[string]string{"actor": "Deniz", "contact": "Ayşe"},
    Link:     "/inbox?status=all&c=" + id.String(), // a panel path
    GroupKey: id.String(),                     // coalesce on this object
    Key:      "msg:" + messageID.String(),     // idempotency (optional)
})
```

`Send` writes the outbox task `notify:deliver` with the tenant of `ctx`
(it refuses a context without a tenant). The worker resolves the
recipients (active members; with `Permission`, those whose role grants
it), and for each one, in one transaction:

1. inserts a receipt `(event key, user)`: a retried task skips people it
   handled (the key is `Key`, else the task id `outbox:<id>`);
2. resolves the person's channels (below); with none, stops;
3. coalesces: an unread notification of the same kind and `GroupKey`
   updated within the kind's window gets `count + 1` and the new words,
   otherwise a new row; words are rendered in the person's language;
4. in-app: publishes `notification.created` (`notification_id`, `kind`,
   `category`, `count`, `coalesced`, `unread_count`; no text) on the
   person's channel `user:<user_id>`;
5. a **new** notification (not a coalesced one) queues `notify:push`
   unless quiet hours are on, and `notify:email` when the person's e-mail
   is immediate and not quiet; otherwise it waits for the digest
   (`email_pending`).

When the in-app channel is off the row is still written (it carries the
push or e-mail) but the notification center does not list it.

A new message's notification can wait up to 5 seconds (25 with the AI's opinion)
while Messora checks whether it is an automatic reply, and is left out when it
is and the setting says so (docs/AUTO_REPLIES.md).

## Catalogue

| Kind | Category | In-app / push / e-mail | Coalesces | Sent by |
| --- | --- | --- | --- | --- |
| `conversation.assigned` | inbox | on / on / on | 10 min per conversation | assignment (not to oneself) |
| `conversation.message` | inbox | on / on / off | 15 min per conversation | customer message of an assigned conversation, to the assignee |
| `conversation.ai_handoff` | inbox | on / on / off | [who waits](#customers-who-wait) | the AI handed a conversation over that nobody is responsible for: at once, and once more an hour later when nobody has taken it, to those who can see and answer it, with the reason in plain words. Six languages |
| `conversation.waiting` | inbox | on / on / off | [who waits](#customers-who-wait) | a customer has waited longer than the company's limit (`settings.waiting_alerts`, 30 minutes to begin with): to the assignee, once per wait ([INBOX.md](INBOX.md#waiting-customers)). Six languages |
| `conversation.unassigned` | inbox | on / on / off | [who waits](#customers-who-wait) | nobody has taken a waiting conversation (10 minutes to begin with): to the members of its department, else to everyone who can reply, once per wait; not for one the AI handed over. Six languages |
| `conversation.window_closing` | inbox | on / on / off | [who waits](#customers-who-wait); per conversation from departments-sla | the 24-hour window of a customer who waits closes within two hours: to the assignee, else to those who can answer, once per customer message. departments-sla also tells the assignee when nobody waits for an answer. Wall-clock time, never an SLA breach. Six languages |
| `conversation.bulk_handover` | inbox | on / on / on | — | all open conversations of a member were handed over to the person: one notification with the count. Six languages |
| `note.mention` | inbox | on / on / on | 10 min | `@name` in an internal note (e-mail local part, first name, full name without spaces; only members who may open the conversation; not the author) |
| `conversation.handoff` | inbox | on / on / on | 10 min | AI escalation or a person's handover to someone |
| `campaign.awaiting_approval` | campaigns | on / on / off | — | an API key left a draft ([CAMPAIGN_ANALYTICS.md](CAMPAIGN_ANALYTICS.md#drafts-from-another-system)), to `campaigns.start`, once per draft. Six languages |
| `campaign.finished` | campaigns | on / off / on | — | completed campaign, to its creator (else `campaigns.start`) |
| `campaign.failed` | campaigns | on / on / on | — | failed campaign |
| `campaign.resumed` | campaigns | on / on / off | — | a campaign went on after its WhatsApp account was connected again ([WHATSAPP.md](WHATSAPP.md#connecting-it-again)), to `campaigns.start` |
| `campaign.not_resumed` | campaigns | on / on / on | — | it did not: its offer ended, its template is missing, or the workspace may not send; to `campaigns.start` |
| `campaign.category_changed` | campaigns | on / on / on | — | a campaign waits for a decision: Meta changed its template's category, or could not be asked for it ([CAMPAIGN_ANALYTICS.md](CAMPAIGN_ANALYTICS.md#the-templates-category)); with the cost so far, the people left and the cost of the rest; once per pause, to `campaigns.start`. Six languages |
| `import.finished` | contacts | on / off / off | — | finished or failed contact import, to who started it |
| `assistant.file_ready` | ai | on / on / off | — | an Excel or PDF file of the assistant that was finished in the background ([ASSISTANT.md](ASSISTANT.md#excel-and-pdf)), to who asked for it; opens the chat. Six languages |
| `assistant.file_failed` | ai | on / on / off | — | it could not be prepared. Six languages |
| `routine.summary` | routines | on / on / off | — | Ora's summary for the member who added it ([ASSISTANT.md](ASSISTANT.md#oras-own-work)); only when there is something in it. Opens the summary. Six languages |
| `routine.result` | routines | on / on / off | — | a job of the member's own ran, or a change of it waits for approval; opens its chat. Six languages |
| `routine.suggestions` | routines | on / off·on / off | — | new suggestions for the AI profiles, with their number. Six languages |
| `routine.problem` | routines | on / off·on / off | — | a job could not run or was stopped, with the reason; once until it works again. Six languages |
| `automation.failed` | automations | on / off / on | 1 h per automation | failed run, to `automations.manage` |
| `channel.disconnected` | channels | **always** / on / on | — | a WhatsApp account was disconnected ([WHATSAPP.md](WHATSAPP.md#disconnected-accounts)), to `channels.manage`, once per disconnect |
| `plan.limit_approaching`, `plan.limit_reached` | billing | on / off·on / on | 24 h | plan limits, below (to `settings.update`) |
| `billing.payment_due`, `billing.payment_failed` | billing | on / off·on / off | 24 h | billing job and card payments, below (billing e-mails go out already) |
| `support.reply` | support | on / on / off | 10 min | P8 (the branded `support_reply` e-mail goes out from the support module, so the notification's own e-mail is off) |
| `security.new_login` | security | **always** / off / off | — | identity, with the `login_alert` e-mail |
| `ai.access_lost` | ai | on / off / on | 24 h | the company lost AI access (ai-agents extension inactive, AI off, no usable channel, no AI credits, its key refused) after it had it, at most once a day, to `ai.manage`; AI routing and department AI profiles stop until it is back (departments spec D24). Six languages |
| `classifier.unavailable` | departments | on / off / on | 1 h | the external classifier of Departments mode failed five times in a row (timeout, HTTP error, invalid JSON); the routing chain skips it for 5 minutes, to `departments.manage`; a success resets the count (departments spec D7). Six languages |
| `conversation.transferred_in` | departments | on / on / on | — | a conversation was transferred to a department (Departmanlar extension): to its assignee when the transfer names one, else to the department's leads; never to the person who moved it (departments spec D10). Six languages |
| `note.department_mention` | inbox | on / on / on | 10 min | an internal note names a department with `@code` (departments-notes extension): to the department's members who can open the conversation, never to the note's author; the mention is kept in `note_mentions`. A department note (`audience: department`) is listed only to the department's members, members with `conversations.read_all` and its author; a transfer's note is for the receiving department; without the extension notes show as before (departments spec D15). Six languages |
| `assistant.colleague_question` | assistant | on / on / off | — | a colleague asks the person something through Ora while they are away or on a break, and once more after an hour ([ASSISTANT.md](ASSISTANT.md#asking-a-colleague)). It names the asker, never the question; it counts as read once the question ends. Six languages |
| `assistant.colleague_answer` | assistant | on / on / off | — | their own question was answered, is not known or got no answer, while they are away; opens the chat. Six languages |
| `answer_review.on` | assistant | on / on / off | — | the reviews of the team's answers, or the topics for managers, were switched on ([ANSWER_REVIEWS.md](ANSWER_REVIEWS.md)): to every member, and to one who joins later; opens what is reviewed, why and for how long. Six languages |
| `answer_review.objection` | assistant | on / on / off | 1 h | a member disagrees with a review of their answer, to `answer_reviews.decide`, never to the member; it names nobody. Six languages |
| `answer_review.decided` | assistant | on / on / off | — | the member's objection was accepted or refused. Six languages |
| `assistant.team_question` | assistant | on / on / off | 15 min per question | an AI profile with "Ask the team" does not know an answer: to everybody who can see and answer the conversation. It counts as read for all of them once the question is settled; after ten minutes `conversation.ai_handoff` follows ([AI.md](AI.md#ask-the-team)). Six languages |
| `ticket.assigned` | departments | on / on / on | — | a ticket was assigned to the person (departments-tickets), never by themself. Six languages |
| `ticket.customer_replied` | departments | on / on / off | 15 min per ticket | the customer wrote in the conversation of an open ticket assigned to the person. Six languages |
| `sla.warning` | departments | on / on / off | — | an SLA target (first response, next response, resolution) is due within the department's `warn_before_minutes` (departments-sla): to the conversation's or ticket's assignee, and 5 minutes later to the department's leads when it is still not met. Six languages |
| `sla.breached` | departments | on / on / on | — | an SLA target passed: to the assignee and the department's leads, once; the breach stays even after a late answer. Six languages |
| `iys.opt_out` | compliance | on / off / on | 1 h | a +90 contact stopped marketing; a report is queued or awaits approval ([IYS.md](IYS.md)) |
| `iys.report_due` | compliance | on / on / on | 24 h | reports awaiting approval one business day before their deadline, once per report |
| `iys.report_failed` | compliance | on / on / on | — | a report failed three times |
| `iys.connection_failed` | compliance | on / on / on | 24 h | the integrator refused the credentials; the connection is unverified |
| `partner.credit_low` | billing | on / off·on / on | once a day per customer | a provider's customer fell below its credit threshold ([PARTNERS.md](PARTNERS.md#warnings)), to `partner.manage`. Six languages |
| `partner.sends_failed` | channels | on / off·on / on | at most once in 24 h | a provider's failed sends reached its threshold ([PARTNERS.md](PARTNERS.md#warnings)), to `partner.manage`. Six languages |
| `template.approved` | templates | on / on / off | — | Meta approved a template, or a paused one can be sent again. This and the kinds below go to the member who submitted it and to `templates.manage` (owners and admins), however the change was found, once ([WHATSAPP.md](WHATSAPP.md#keeping-templates-current)); more than three of a kind in one sync are one notification. They open `/templates/<id>`. Six languages |
| `template.rejected` | templates | on / on / on | — | Meta rejected it, with the reason |
| `template.paused` | templates | on / on / on | — | Meta paused it because of its quality |
| `template.disabled` | templates | on / on / on | — | Meta disabled it for good |
| `template.quality_dropped` | templates | on / off·on / on | — | its quality fell (push: phones only) |
| `template.category_changed` | templates | on / on / on | — | Meta changed its category or announced it: the price changes with it |

The category `assistant` is **Ora's** own (docs/ASSISTANT.md): what it asks or
reports itself, in the panel under the name and icon of Ora. It has no kind yet, so
nothing shows in the settings; with its first kind a person chooses its channels
like any other's, in the panel and in the app. On Android it uses the app's one
channel (`notifications`) like every category; a channel of its own would need a
store build and is not made. Neither connected apps nor Ora itself read it.

Adding a kind: a `Def` in `catalog.go` (category, defaults, window, words
in all six languages with `{param}` placeholders and `{count}`; a sentence
built by the producer goes in per language with `notify.InLanguages`), its label in the panel's
`notifications.kinds`, then `notify.Send` where it happens.

## Customers who wait

`conversation.ai_handoff`, `conversation.unassigned`, `conversation.waiting`
and `conversation.window_closing` do not count events. They say how many
customers wait **now**, of those the reader may see. Code: `notify/waits.go`
(what a person was told, table `notification_waits`, migration `00430`) and
`conversations/waitnotices.go` (who waits, who hears of it).

- **One unread notification of a kind per person.** The first customer rings at
  once. Further ones ring together with the number of that moment ("12
  customers are waiting for the team"), 15 minutes after the last ring at the
  earliest (`RenotifyAfter`): a new notification takes the old one's place.
- **The number stays right by itself.** The minute task `conversations:waiting`
  corrects it without a sound when somebody takes, answers or closes a
  conversation or marks it as needing no reply. When nobody waits any more the
  notification counts as read.
- **The link** opens the conversation when it is one, else the list.
- **Quiet hours.** Nothing rings; the panel shows everything. When they end and
  customers still wait, one push says how many, whatever the kinds.
- **Without previews** the phone shows how many wait, never a name. The push
  never carries a message or the AI's summary.

`conversations.NotifyTeam`, called in the transaction that hands a
conversation over, queues `conversations:tell_team`: it announces the pending
handoff by the AI and shows the toast in open panels
(`conversation.escalated`, `conversation.handed_over`) to the same people.

A run marks what is new (`conversation_handoffs.announced_at`, `reminded_at`,
`conversations.pool_alerted_for`, `wait_alerted_for`, `window_warned_at`) and
writes the notifications in one transaction, so a repeated task tells nothing
twice. It counts with one query for the whole company; its cost follows the
number of members, not of customers. Runs of a company take turns (an advisory
lock, taken before any row).

## Plan limits

`notify.PlanLimit` (in the caller's transaction) and `notify.Limits.Report`
(its own transaction, for callers without one open) send
`plan.limit_approaching` once the use reaches 80 % of the limit and
`plan.limit_reached` on the first refusal, to the members with
`settings.update` (owners, admins), linking `/settings/plan`. Each level is
sent once per tenant, limit and period: the marker `plan_limit_notices`
(migration 00059) is read first and written with the notification only when
missing, so retries and concurrent requests send nothing twice; an
approaching notice after the limit was reached is not sent.

| Limit | Period | Approaching | Reached |
| --- | --- | --- | --- |
| `contacts` | the contact quota period (docs/ENTITLEMENTS.md) | the creating transaction (panel, API or automation send to a new number, an import batch) | the refusal: panel and API sends after their rolled-back transaction; an automation in its run's transaction (the send's savepoint rolled back); an import in the batch's transaction, which commits the rows that passed |
| `storage_bytes` | calendar month (UTC): storage never resets, so at most monthly | the library upload's transaction; import files and the logo afterwards | after the refused upload |
| `ai_credits_per_month` | calendar month (UTC) | 80 % of the plan's monthly allowance used, in the booking's transaction | no credits left (AI with Messora's keys pauses) |
| `api_calls_per_month` | calendar month (UTC) | the call that reaches 80 % (the counter is atomic: one call sees it) | the first refused call |

A refusal is an `entitlements.Refusal` (the 409 it answers plus the use,
limit and period); whoever owns the refused transaction reports it once the
transaction ended, never from a second pooled transaction inside it. There
is no per-period message limit (WhatsApp messages are paid from the message
balance or Meta directly), so none is notified.

## Payments

From the billing job and the PayTR card paths (docs/BILLING.md), to the
members with `settings.update`, linking `/settings/billing`, with a
summary in the reader's language (invoice number, amount, date, the card as brand and last four
digits — nothing more of it):

- `billing.payment_due`: once per open renewal, three days before it is due
  (the period's end, `billing_events` kind `payment_due_notice`); with
  automatic renewal on it names the card that will be charged.
- `billing.payment_failed`: every failed card attempt (automatic renewal or
  checkout), with when the next automatic attempt is; once per attempt
  (only a pending attempt fails, key `payment_failed:<card payment>`).

The platform role, which writes billing, cannot write the outbox: the
notification is queued after the platform transaction committed, in a
tenant transaction of its own (best effort, like the billing e-mails).

## Workspace quiet hours

Settings → Messaging → Quiet hours (`GET/PUT /settings/quiet-hours`,
`settings.read` / `settings.update`, audited `settings.quiet_hours_update`;
`apps/backend/internal/modules/quiethours`). Not to be confused with a person's quiet
hours below, which only hold their own push and e-mail.

- **Window:** enabled, start and end (`HH:MM`), days of the week, in the
  workspace time zone (Settings → Language and time, `default_timezone`).
  A window belongs to the day it starts on (22:00–08:00 on Friday ends
  Saturday 08:00); an end not after the start is on the next day; start and
  end must differ. Wall-clock times: across a DST change the night is an
  hour shorter or longer, a start in the skipped hour starts when the clock
  reaches it. The API returns the window in effect, else the next one.
- **Campaigns:** the dispatcher pauses a running campaign at its next tick
  inside the window (`paused`, reason `quiet_hours`, `resume_at` = the
  window's end, in the pause history); the scheduler job resumes it then
  like any scheduled resume. A campaign started or scheduled inside the
  window pauses before its first send. Messages already queued are held by
  the send path and released on resume; a campaign message whose send runs
  inside the window waits for the end (a queue retry, not a failed attempt).
  A resume asked inside the window is scheduled for its end. Recipients are
  sent once; the pause snapshot and counters stay right.
- **Automations:** a step that sends the customer a message (`reply`,
  `send_template`, `ai_auto_reply`, `ai_generate_message` with output
  `send`) inside the window puts the run in `waiting` until the end and runs
  that step then (logged with reason `quiet_hours`); other steps run at once.
- **Not affected:** inbox replies, the AI's conversation replies, consent
  confirmations, and messages sent through the API.
- Per workspace: one workspace's quiet hours never slow another's sends.
  Settings are cached for 15 s per process; a read error sends (quiet hours
  defer, they never lose messages).

## Preferences

Three levels, each channel separately: the catalogue's default ← the
workspace default (`notification_workspace_defaults`, Settings →
Notifications, `settings.update`, audited) ← the person's choice
(`notification_preferences`). The API stores only what differs from the
next level, so a later change of a default reaches everyone who did not
choose. Locked channels (security in-app) cannot be turned off.

- **E-mail delivery:** immediate, hourly or daily summary (08:00 in the
  person's time zone); `null` follows the workspace.
- **Quiet hours:** a daily window in the person's time zone (may wrap
  midnight). No push and no immediate e-mail inside it; the e-mail waits
  and goes out with the first digest run after it; in-app is unaffected.
- The digest runs every 15 minutes per tenant (`notify:digest`): hourly
  at least 55 minutes after the last one, daily once a day from 08:00,
  never in quiet hours; one waiting immediate e-mail is sent as
  `notification`, more as `notification_digest` (20 listed, "and N more").

## Mobile push

The mobile app's channel `mobile_push` (docs/MOBILE.md): default as web
push, quiet hours and coalescing as above, sent through Expo
(`notify:mobile_push`, receipts `notify:mobile_receipts`), IDs and the deep
link only unless the person enables previews (`mobile_previews` in
`/me/notification-preferences`; Account → Notifications → Mobile app →
"Show message previews"). The matrices of Account → Notifications and
Settings → Notifications have a "Mobile app" column. Tickets with
`DeviceNotRegistered` drop the device's token at once, receipts are read
after 15 minutes with the same rule, five other refusals in a row drop it
too. Admin: `GET/PUT /platform/mobile-push` (admin panel → Platform
settings → Mobile push; the Expo access token is sealed and write-only).

A push (web or mobile) about a conversation its recipient can no longer
read when it is sent (Departments mode: moved to another department, D22)
shows the neutral line in the recipient's language and opens `/inbox`
(`notify.Service.SetConversationCheck`, `conversations.Service.CanUserRead`).
Mentions follow the same rule: only members with at least read-only access
are notified.

## Web push

- The platform admin sets it up (admin panel → Platform settings → Notifications and e-mail, `GET/PUT
  /platform/web-push`): enabled, subject (`mailto:` or `https:`), and a
  P-256 VAPID key pair created on the first save or on request; the
  private key is sealed (AES-GCM, AD `platform:web_push.vapid`) in
  `platform_settings.web_push` and never shown. Regenerating invalidates
  existing subscriptions. 30 s cache per replica.
- Account → Notifications subscribes this browser: a **push-only** service
  worker `public/push-sw.js` registered with scope `/push/` (no page lives
  there, so it never controls or caches a page; the PWA clean-up keeps it),
  `PushManager.subscribe` with the public key, `POST /me/push-subscriptions`.
  Devices are listed and removed per person and workspace.
- `apps/backend/internal/platform/webpush`: RFC 8291 `aes128gcm` encryption (verified
  against the RFC's test vector), RFC 8292 VAPID (ES256), TTL 12 h,
  `Urgency: high`, `Topic` = hash of kind + group (one pending message
  per conversation). Endpoints go through the SSRF-safe client (https,
  public addresses). 404/410 deletes the device; five refusals in a row
  too. The message carries title, body, absolute link (with
  `?workspace=` at the shared app host) and the notification id.

## E-mail

`notification` and `notification_digest` (docs/EMAIL.md), as the
workspace (identity's branding, link origin and sender), in the
recipient's language, with an unsubscribe link to Account →
Notifications. A read notification is not e-mailed.

## Realtime

`user:<user_id>` (wire `tenant:<tenant_id>:user:<user_id>`) is a
server-side subscription of the connection token; a subscription token or
`/realtime/sync` for it is issued only to that user. Events:
`notification.created` and `notification.read` (`notification_id` or all,
`unread_count`), and `assistant.file` (`file_id`, `thread_id`, `status`: a file of
the assistant changed). Marking a conversation read (`POST /conversations/{id}/read`)
also reads the person's unread notifications about it (`conversation.message`,
`conversation.assigned`, `conversation.handoff`, `note.mention`; matched on
`group_key`), with one `notification.read` per notification. The re-sync returns the person's notifications changed
since, as `notification.created` (100 at most).

### Toasts

A notification that arrives while the panel is open pops up
(`components/live-toasts.tsx`, rules in `lib/live-toasts.ts`): icon and colour
by kind, title, two lines of text, time, the customer's initials for a new
message, **Open** and close. At most two are on the screen, one for customer
messages and one for the rest; further ones are counted in it ("5 new
messages"). None appears for the conversation on the screen, for re-synced
notifications or for one that only adds to an unread notification, and one
read elsewhere goes. Results of actions (`components/ui/sonner.tsx`) look the
same. Toasts open right under the top bar, at the centre, on every page.

## API

| Operation | |
| --- | --- |
| `GET /notifications?before&unread&limit` | items, `unread_count`, `has_more` |
| `POST /notifications/{id}/read`, `POST /notifications/read-all` | `updated`, `unread_count` |
| `GET/PUT /me/notification-preferences` | the matrix with defaults and locks, digest, quiet hours, time zone |
| `GET/PUT /settings/notifications` | workspace defaults |
| `GET/POST /me/push-subscriptions`, `DELETE …/{id}`, `POST …/test` | devices, and whether web push is available with its key |
| `GET/PUT /platform/web-push` | admin host only |

All are session-only (not in the public API); the person's own
operations work while the workspace is read-only.

## Retention

Daily per tenant (`notify:retention`): read notifications after 30 days,
all after 90; receipts after 7 days.
