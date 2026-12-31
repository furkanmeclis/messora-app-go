# Support tickets and feedback

Phase 18 P8: workspaces talk to Messora's support team from the panel
(`app.<base>`), the team works every company's tickets in the platform admin
panel (`admin.<base>`). Code: `apps/backend/internal/modules/support`, migration
`00047_support.sql`, panel routes `/support*`, admin routes `/tickets*` and
`/feedback`.

## Workspace (tenant panel)

| Route | What |
| --- | --- |
| `/support` | The workspace's tickets (DataTable: subject + number, status, category, priority, opened by, last update; filters Active / Mine / All; "New reply" badge) |
| `/support/new` | New ticket: category, priority (low / normal / high), subject, Markdown description with preview, attachments, and the context that goes with it, shown before sending |
| `/support/<id>` | The thread: the description, replies of both sides with files, status events; reply, close / reopen, satisfaction rating (1–5 emoji scale + comment) once resolved or closed |

The sidebar footer has **Help & support** (tickets, a new ticket about the
current page — `?from=<path>` —, *Send feedback*) with a badge of unread
support replies; the user menu also opens the feedback dialog.

**Attachments.** "Add screenshot" captures a tab or window with
`navigator.mediaDevices.getDisplayMedia` (the current tab is offered where
the browser supports `preferCurrentTab`) and uploads it as PNG; without
screen capture it opens an image file picker. "Attach file" uploads any
allowed file. Files upload at once (`POST /support/attachments`, raw body,
through the BFF route `/bff/support-upload`, which the edge proxy does not
buffer) and are linked when the ticket, reply or feedback is sent.

**Context.** The panel sends the page URL, language, time zone, screen and
window size; the server adds what it can trust: browser and operating system
(from the request's User-Agent), the app version, the workspace and the
user. All of it is shown on the form before sending and to the support team
on the ticket.

**Feedback.** A lighter item than a ticket: an emoji scale (1 very unhappy …
5 very happy), optional text, up to three screenshots or files, the page.

### Who may do what

| | Every member | The ticket's creator | `support.manage` (owner, admin) |
| --- | --- | --- | --- |
| See the workspace's tickets and threads | ✓ | ✓ | ✓ |
| Open tickets, send feedback | ✓ | ✓ | ✓ |
| Reply, close, reopen, rate | — | ✓ | ✓ |

Every member seeing every ticket avoids duplicates ("someone reported this
already") and lets a colleague follow up; replying stays with the person who
asked or the workspace's admins, so the support team talks to someone who
knows the case. "Unread" is the creator's (opening one's own ticket marks
the replies read). A platform admin inside the company's panel through
**support access** may read but never write tickets
(`403 SUPPORT_SESSION_NOT_ALLOWED`): support answers from the platform panel.
Support endpoints accept panel sessions only (no API keys) and work while a
subscription is read-only (`x-messora-read-only: allow`): a company that
cannot pay must still reach support.

## Feedback engine

Short forms that ask what helps and what is missing, the permission to publish
an answer on the website, and the numbers behind who is asked what. Quick
feedback above stays as it is, with its API; its 1–5 faces and the 1–10 scores
here are never averaged together. Code: `apps/backend/internal/modules/feedback`,
migrations `00420`–`00422`; panel `src/components/feedback`, app
`src/features/feedback`; admin panel `/feedback/answers`, `/feedback/publications`,
`/feedback/settings`. **Everything is off until an admin turns it on.**

| Form | Asks |
| --- | --- |
| Feature (`module`) | what helped, a score 1–10, what was hardest (score below 6 only), what to add |
| Periodic (`periodic`) | one module used often (score, liked, complaint) and one not used ("Why not?"); two at most |
| General (`general`) | the feature form about Messora as a whole |
| Our customers (`listing`) | once, members with `settings.update`: name (and logo) on the website, what Messora made easier |

Only the score is required. `modules.go` lists the modules with the permission
and the Market extension each needs: a module that the member may not open or
whose extension is not active is never asked about (a test makes every new
extension choose). Modules have no names in the backend: texts carry
`{module}` and the panel and the app put the name of their own menu there.

**When.** `rules.go`: not in an account's first seven days; every day, week,
month (default) or never, one setting per account for the panel and the app;
at most one invitation per calendar day of the person's time zone on all
devices together (`POST /feedback/invitation` takes it under a row lock right
before it is shown); "Later" waits 72 hours; the kinds take turns; an answered
module rests for 90 days. The clients wait for a quiet moment: no other window,
nothing being written, not on the campaign, template, automation, plan and
payment pages. A support access session is never asked or counted. After
"Never" one optional "Why?" follows and nothing more; the help menu still
opens the forms.

**The panel.** In a wide window the form stands beside the page. Its pin is the
one choice every drawer shares: unpinned it floats over the page and a click
outside closes it. What was written stays.

**In the assistant's chat.** When the assistant finished a piece of work (a
complete answer for which a tool ran, nothing left to approve or answer), the
same invitation may come as a small card under that answer, by the same rules
and out of the same question sets: one a day, "Later", the chosen frequency.
Not over a message that is being written. The chat only reports the finished
work and keeps the place (`in-chat.tsx`, in the panel and the app); no model is
asked, no AI credit is spent and nothing is stored in the chat. In the panel the
card moves to the page's corner when the chat closes.

**Usage.** `member_module_usage` has one number per member, module and day.
The clients count openings and send them every five minutes and when the page
is left (`POST /feedback/usage`): no content, address, search or customer.
Nothing is counted while the engine is off; rows older than 90 days go with
the hourly `support:tick`. "Not used" is only claimed when openings on five
days over two weeks are known, as an older app version does not count.

**Who sees an answer.** Messora only, and the form says so. The application
role may write `feedback_responses` but has no right to read a score or a text
back; there is no entry in the company's audit log, no notification and no log
line. An answer cannot be turned into a ticket, because every member sees the
workspace's tickets. The company's data export lists that a form was sent, not
by whom or what it said.

**Texts.** Six languages, built in as version 1 (`texts.go`); saving in
`/feedback/settings` opens a new version. An answer keeps the question it was
asked and its version; a permission keeps the wording that was agreed to.

### On the website

Publishing is asked per question set, off by default; the box starts unticked
and is not needed to send. The text is the "what helped" answer, word for word,
shown before sending. A member with `settings.update` may sign with name and
company, company only, or stay anonymous; everybody else is anonymous. Stored:
text, signature, version, wording, language and time of the agreement.
Screenshots are never published.

1. `/feedback/publications` → **Ready to publish**: copy the text unchanged into
   `apps/website/src/data/voices.ts` (a shorter one needs a new permission), and
   after the website's release **Mark published**.
2. A permission taken back (Account → Notifications; app: Settings → Feedback)
   moves a published text to **Remove from the website**, also on the admin's
   "Today" list. Take it out of the file, release, **Mark removed**.
3. When the person or the company is deleted, the published text alone moves to
   `feedback_takedowns` (a trigger, so every kind of deletion is covered) and
   waits there until it is marked removed; then nothing of it is left.

While `voices.ts` is empty the website builds no section, no `/customer-reviews`
page and no link. Never add an example or a made-up comment.

**Deletion.** An account takes its answers, permissions, usage and setting along
(foreign keys); its screenshots become unsent uploads, which the hourly job
removes. A company's deletion removes all its rows; an anonymization keeps the
scores without the texts.

## Platform admin panel

| Route | What |
| --- | --- |
| `/tickets` | Support inbox: DataTable of every company's tickets with filters (status with counts, category, priority, company, assignee: anyone / me / unassigned / an admin, search by subject, number or company) and both SLA timers |
| `/tickets/<id>` | Thread with internal notes (dashed amber, a lock), the composer (reply or internal note, canned responses in the customer's language, files, the status after sending — default *waiting for the customer*), status / priority / category / assignee, SLA, rating, the context, *Open company* (`/tenants/<id>`), one-click **support access**, **merge** into another ticket of the same company |
| `/feedback` | Quick feedback board: ratings (average), text, screenshots, company, tags, status (new / reviewed / ticket); *Turn into ticket* |
| `/feedback/answers`, `/feedback/publications`, `/feedback/settings` | The feedback engine: answers with filters and averages, texts for the website, switches and question texts |
| `/settings/support` | Categories (key, name in six languages, active), the signature in six languages, SLA targets per priority, automatic closing, attachment limits, notification recipients, canned responses |

**Statuses.** `open` (waiting for support), `pending` (waiting for the
customer), `resolved`, `closed`. A support reply sets `pending` unless the
admin picks another; a customer reply reopens `pending`, `resolved` and
`closed` tickets. A merged ticket is closed for good and points to the
other one (`409 SUPPORT_TICKET_MERGED`); both threads note the merge.

**SLA.** On creation the first response is due after
`sla.<priority>.first_response_hours`, the resolution after
`resolution_hours` (wall-clock hours, no business hours or pausing). A
priority change recomputes both from the creation time. States: `running`,
`due_soon` (less than a quarter of the target left), `breached`, `met`,
`missed` (met after the due time); the first support reply meets the first
response, resolving or closing meets the resolution.

**Automatic closing.** The hourly job `support:tick` (per company) closes
`pending` and `resolved` tickets without activity for `auto_close_days`
(default 7; 0 never), notes it in the thread and e-mails the creator. The
same job deletes uploads never sent with a ticket, reply or feedback after
24 hours (object and row). Internal notes do not count as activity.

**Support access from a ticket.** `POST /platform/support/tickets/{id}/support-access`
opens a WP2 support access grant whose reason is
`Destek talebi MSR-T-000123: <subject>` (both audit logs as with
`/platform/tenants/{id}/support-sessions`) and adds an internal note to the
thread; the panel opens the company's panel in a new tab.

**A person who lost their second factor.** Check who they are on another
channel than the request came from (call the number on the company's file),
then *Reset two-factor sign-in* on the person's page (`/users/<id>`; needs the
permission, see [SECURITY.md](SECURITY.md)). The note says how the identity
was checked, without ID numbers or document contents.

**Ticket numbers.** One platform-wide sequence: `MSR-T-000123`. The inbox
search accepts the number with or without the prefix and zeros.

## Settings (nothing static)

Stored in `platform_settings.support` and edited at `/settings/support`
(`GET/PUT /platform/support/settings`, `platform.support_settings_update` in
the platform audit log, re-read within 15 seconds):

| Setting | Default |
| --- | --- |
| `categories` | question (Soru), bug (Hata), feature (Özellik isteği), billing (Faturalama), account (Hesap), general (Genel), kvkk (KVKK başvurusu: 72 h / 720 h, alert 120 h before) — inactive ones stay on old tickets; optional per-category `first_response_hours`, `resolution_hours`, `alert_before_hours` |
| `sla` | low 48 h / 168 h, normal 24 h / 72 h, high 4 h / 24 h |
| `auto_close_days` | 7 |
| `attachments` | 10 MB per file (at most 25 MB), 5 files per message, PNG, JPEG, WebP, GIF, PDF, text, CSV, JSON, ZIP (`image/*` allowed; SVG and HTML never) |
| `notify` | `new_tickets`: `all` (or `high`, `none`); `recipients`: empty = every active platform admin |
| `inbound` | `enabled`, `addresses` (`merhaba` → general, `kvkk` → kvkk / high), `default_category` general, `rate_limit_per_hour` 10, `max_total_bytes` 25 MB, `drop_failed_auth`, `acknowledge` |
| `signature` | `tr`, `en`, optional `de`, `fr`, `it`, `es` (Markdown, ≤ 4000 characters) |

Canned responses are a platform table (`support_canned_responses`: title,
Markdown text, one of the six languages or any).

## Notifications

| What | To | How |
| --- | --- | --- |
| Ticket received | the creator | e-mail `support_ticket_received` (number, subject, category, priority, the first-response target) |
| New ticket (per `notify.new_tickets`) | the recipients | e-mail `support_new_ticket` (company, number, subject, category, priority, who, the start of the description; link to `/tickets/<id>`) |
| Support reply, status change by support, automatic closing | the creator | e-mail `support_reply` (agent's first name, the start of the reply or the new status), for replies also the notification centre's `support.reply` (in-app, push) |

Support mail comes from Messora, not from the company: always through the
platform sender (never a Kurumsal company's own SMTP) with the platform's
reply-to; the header still shows the workspace (`identity.NotifySupportCustomer`,
`identity.NotifySupportTeam`). Templates: docs/EMAIL.md.

**Notification centre (P6).** A support reply is also sent through
`notify.Send` as `support.reply` (in-app and push by default, linked to
`/support/<id>`, coalesced per ticket for 10 minutes); its e-mail channel is
off by default because the branded `support_reply` e-mail above already goes
out.

## Realtime

Open pages follow a ticket without a reload (docs/ARCHITECTURE.md §12): the
workspace's `/support`, `/support/<id>` and the help menu's badge, and the
support team's `/tickets` and `/tickets/<id>`. The event is
`support.ticket.updated` with the ticket's id and nothing else; the page then
reads the ticket again with its own rights, and a half-typed reply stays.

| Channel | Who | What |
| --- | --- | --- |
| `tenant:<id>:support:tickets` | every signed-in member of the workspace (subscription token) | changes of the workspace's own tickets that it can see |
| `tenant:platform:support:tickets` | platform admins (`POST /platform/realtime/connection-token` subscribes it) | changes of every ticket |

Every writer in `internal/modules/support` calls `announce` in the
transaction that makes the change (outbox, so nothing is sent before the
commit): new tickets, replies of both sides, status, priority and category,
ratings, merges (both tickets), feedback turned into a ticket, inbound e-mail
and automatic closing. The MCP tools call the same operations. A change the
company cannot see (an internal note, the assignee, a support access note, a
failed e-mail) goes to the platform's channel only, and a ticket without a
company has no company event. The platform role writes these events under its
own policy (migration 00280). There is no re-sync for this channel: after a
gap the page reads everything again.

## Inbound e-mail (Phase 18 P15)

There are no mailboxes: `merhaba@`, `kvkk@` … `<base domain>` are only
addresses. Resend receives the domain's mail (MX → Resend) and posts its
`email.received` webhook to **`https://hooks.<base>/webhooks/resend/inbound`**
(Caddy sends `/webhooks/*` of every host to the API). Code:
`apps/backend/internal/modules/support/inbound.go`, `resend.go`, `mailtext.go`,
`emailreply.go`, `inbox_tick.go`; migration `00050_support_inbound_email.sql`.

**Set up in Resend** (once): Webhooks → Add endpoint → the address above,
event `email.received`; copy its signing secret (`whsec_…`) into admin →
Support settings → Inbound e-mail; an API key with access to received
e-mails (`re_…`) too, unless the platform sender already sends through
`smtp.resend.com` (its password is then used). Both are stored sealed
(`platform_settings.support_inbound_secrets`).

**The webhook.** Verified like Svix (`svix-id`, `svix-timestamp`,
`svix-signature`: HMAC-SHA256 over `id.timestamp.body` with the secret,
five minutes' tolerance): unsigned, badly signed or stale → 401; no secret
→ 503; inbound off → 404. The webhook only carries metadata, so the
e-mail is read with `GET /emails/receiving/{id}` and its files with
`GET /emails/receiving/{id}/attachments` (download links valid an hour).
Each e-mail id is claimed once in `support_inbound_emails`: a retry of a
handled one answers `duplicate`; a failed one (Resend down, no API key) is
`failed` with its reason and handled again on Resend's retry (500).

**What is dropped** (200 `dropped`, the reason in the admin list):
`Auto-Submitted` other than `no`, `X-Autoreply`/`X-Autorespond`,
`Precedence: bulk|junk|list|auto_reply`, `List-Id`/`List-Unsubscribe`,
delivery reports and empty return paths, `mailer-daemon@`/`postmaster@`/
`no-reply@` senders, `X-Spam-Flag: YES`, SPF **and** DMARC failing
(`drop_failed_auth`), mail from our own inbound addresses (loops), more
than `rate_limit_per_hour` tickets/replies of one sender in an hour, and
mail whose attachments together exceed `max_total_bytes`.

**Address → category.** The first recipient (To, Cc, received-for) that is
a configured address decides (`kvkk+ref@` is `kvkk@`); another address on
the base domain gets `default_category`. Defaults: `merhaba@` → General
(normal), `kvkk@` → **KVKK request** (high; 72 h first response, **720 h =
30 days** resolution whatever the priority, alert 120 h before). A
category may carry its own `first_response_hours`, `resolution_hours` and
`alert_before_hours`; older settings documents get General, KVKK and the
inbound defaults on read.

**New ticket or reply.** A message whose `In-Reply-To`/`References` names
a Message-ID of a ticket's thread (inbound mail, our replies) is a reply
on that ticket; so is one whose subject carries `MSR-T-000123` when the
sender is that ticket's requester, creator or linked user (anyone else
quoting a number gets a ticket of their own). A merged ticket leads to
the one it was merged into. A reply is the customer's message on the
ticket (also a company's ticket, when its creator answers our e-mail) and
reopens a pending, resolved or closed one.

A new ticket has **no company** (`tenant_id` NULL, `source = email`): only
the platform role sees it, never a workspace, even when the sender is a
Messora user — then it links to the person (`linked_user_id`) and their
most recently used workspace (`linked_tenant_id`, *Open company* and
support access use it). The requester's address, name and language
(one of the panel's six: Content-Language, else the letters and common words
of the text, else Turkish; a user's own language wins) and the address it came to are kept. The e-mail itself is the
thread's first event (`email_received`) with its Message-ID, the
authentication results, the refused files and the **sanitized HTML**.

**Text and HTML.** The body is the text part (or the HTML's text) without
the quoted history: from the first "On … wrote:" / "… tarihinde … yazdı:" /
"-----Original Message-----" / Outlook `From:`+`Sent:` block / `-- `
signature line, and the trailing `>` block; inline answers stay. The
original HTML is reduced to a safe subset (structure, text, http(s)/mailto
links with `noopener noreferrer nofollow`, `data:`/`cid:` images only — no
remote image can track the reader —, no styles, scripts, forms, frames or
event handlers), at most 500 KB, served by
`GET /platform/support/messages/{id}/html` with a `sandbox` CSP and shown
in a sandboxed `srcdoc` frame.

**Attachments** follow the ticket rules (content sniffing, size and count
limits, never HTML or SVG); refused ones are listed on the message. Files
of an e-mail ticket live under `t/platform/support/…`.

**Replies by e-mail.** A support reply on an e-mail ticket goes to the
requester as `support_email_reply` (the whole reply rendered from
Markdown, the files attached up to 15 MB, the signature in the
requester's language) **from the address the mail came to** (when it is on
the platform sender's domain; otherwise that address is the Reply-To),
with `In-Reply-To`/`References` of the thread and a Message-ID
`<msr-t-000123.…@domain>` kept on the message, and without
`Auto-Submitted` (a person wrote it). A failed send adds an internal
`email_failed` event. New e-mail tickets are confirmed to the sender
(`support_email_received`, `acknowledge`) and announced to the support team
like panel tickets (`notify.new_tickets`, `support_new_ticket`).

**Deadlines.** The hourly platform job `support:inbox_tick` raises the
operations alert `support_sla_due` (P12 recipients, rules, quiet hours)
once per ticket when a category with `alert_before_hours` (KVKK) nears its
resolution target, closes e-mail tickets after `auto_close_days` and
removes unsent uploads of e-mail tickets.

**Languages.** The mails to a customer (`support_ticket_received`,
`support_reply`, `support_email_received`, `support_email_reply`) exist in
the panel's six languages; the reader gets theirs, and English for any other.
Texts the admin writes follow one rule: the reader's language, else English,
else Turkish. That goes for the **signature** (`signature.<language>`,
Markdown from the editor: name, title, links, a logo by https URL; appended to
every `support_reply` and `support_email_reply`) and for the category names
(`label_<language>`; Turkish and English are required, the categories Messora
comes with are translated until an admin renames them). Preview of a reply
with the signature: `POST /platform/support/signature-preview`.

## Security and isolation

- `support_tickets`, `support_messages`, `support_attachments` and
  `feedback_items` are tenant tables (`tenant_isolation`, composite foreign
  keys on `(tenant_id, id)`). The platform role reads and writes them
  through `platform_access` policies; every platform write first scopes the
  transaction to the ticket's company (`SetTenantLocal`).
- **Internal notes never reach a company:** besides the queries (the
  workspace API never asks for them), restrictive `hide_internal` policies
  hide internal messages and their attachments from `messora_app` for any
  query; only the platform role (not a member of `messora_app`) sees them.
  Internal notes are recorded only in the platform audit log.
- The application role cannot delete tickets, messages or feedback, and has
  no access to canned responses.
- **Attachments** live in the private store under the company's prefix
  (`t/<tenant>/support/<yyyy>/<mm>/<uuid>.<ext>`). The type is sniffed from
  the content (the declared type only refines plain text into CSV/JSON), so
  an HTML page named `.png` is refused. Downloads are authenticated API
  routes that check visibility first (`GET /support/attachments/{id}`:
  the company's non-internal files of tickets, or one's own unsent upload;
  `GET /platform/support/attachments/{id}`), served with `nosniff`, a
  sandboxing CSP, `private, no-store`, inline only for images, PDF and
  text. Presigned `/media/s/` links are not used: they are tenant-bound and
  refused at the admin host, where the support team opens the same files.
- Audit: the company's log gets the ticket's public actions
  (`support.ticket_create`, `…_reply`, `…_close`, `…_reopen`, `…_rate`,
  `…_update`, `…_answer`, `…_merge`, `…_from_feedback`,
  `support.feedback`); the platform log every admin action (`tenant.ticket_*`,
  `tenant.feedback_update`, `platform.canned_response_*`,
  `platform.support_settings_update`).
- `/platform/support/*` is platform-only (`x-messora-host: platform`, a
  workspace session gets 401/404); `/support/*` needs a workspace session.

## API

Workspace: `GET /support/options`, `GET /support/summary`,
`GET|POST /support/tickets`, `GET /support/tickets/{id}`,
`POST /support/tickets/{id}/messages|close|reopen`,
`PUT /support/tickets/{id}/rating`, `POST /support/attachments?filename=`,
`GET /support/attachments/{id}`, `POST /support/feedback`.

Platform: `GET /platform/support/tickets`, `GET|PATCH /platform/support/tickets/{id}`,
`POST …/{id}/messages|attachments|merge|support-access`,
`GET /platform/support/attachments/{id}`, `GET /platform/support/admins`,
`GET|PUT /platform/support/settings`, `GET|POST /platform/support/canned-responses`,
`PATCH|DELETE /platform/support/canned-responses/{id}`,
`GET /platform/support/feedback`, `PATCH /platform/support/feedback/{id}`,
`POST /platform/support/feedback/{id}/ticket`,
`POST /platform/realtime/connection-token`.

Feedback engine: `GET /feedback`, `PUT /feedback/frequency`,
`POST /feedback/invitation`, `POST /feedback/invitation/later`,
`GET /feedback/form`, `POST /feedback/responses`, `POST /feedback/listing`,
`GET /feedback/permissions`, `POST /feedback/permissions/{id}/withdraw`,
`POST /feedback/usage`; platform `GET|PUT /platform/feedback/settings`,
`GET /platform/feedback/question-sets`, `PUT …/question-sets/{key}`,
`GET /platform/feedback/responses`, `PATCH …/responses/{id}`,
`GET /platform/feedback/stats`, `GET /platform/feedback/publications`,
`PATCH …/publications/{id}`.

None of these is part of the public API reference (session or platform
only).

## Tests

- Unit: `apps/backend/internal/modules/support` (numbers, due dates and SLA states,
  settings validation, type sniffing and allow-list, file names, user agents,
  excerpts); e-mail golden files for the three kinds (TR/EN); panel
  `src/lib/support.test.ts` (types, user agents, sizes, context, safe
  Markdown subset).
- Integration: `TestSupportTickets` (`apps/backend/internal/app`): ticket with a
  screenshot and context, HTML disguised as PNG refused, confirmation and
  team e-mails, inbox with SLA and search, assignment, internal note with a
  file, reply → tenant sees it + e-mail, internal note and file invisible to
  the company (API and the application role itself), unread, member
  permissions, reopen by reply, rating, merge, feedback → tags → ticket,
  canned responses, settings (SLA from the settings, notify `high`), the
  auto-close job and the stale upload cleanup, support access from a ticket,
  audit, isolation from another company, platform scope;
  `TestEveryTableIsTenantScoped` lists `support_canned_responses` as a
  platform table.
  `TestSupportRealtime`: who is told about which change, per writer, and the
  tokens of both sides; `TestCentrifugoAcceptsIssuedTokensAndRefusesOthers`
  has the platform's channel on a real Centrifugo.
- Feedback engine: rules, texts and averages in
  `apps/backend/internal/modules/feedback`; `TestFeedbackForms`,
  `TestFeedbackInvitations`, `TestFeedbackSkipsMissingExtensions` and
  `TestFeedbackPublishing` (`apps/backend/internal/app`); panel
  `src/lib/feedback.test.ts` and `feedback-engine.spec.ts`; app
  `src/__tests__/feedback.test.tsx`; website `src/scripts/voices.test.ts`.
- E2E: `support.spec.ts` (a member opens a ticket with an uploaded
  screenshot, the admin adds a note and replies in the inbox, the member
  sees the reply but not the note, without a reload and with their own
  half-typed text intact, and gets both e-mails, the feedback
  widget's item reaches the board).
