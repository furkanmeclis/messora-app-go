# Support tickets and feedback

Phase 18 P8: workspaces talk to Messora's support team from the panel
(`app.<base>`), the team works every company's tickets in the platform admin
panel (`admin.<base>`). Code: `internal/modules/support`, migration
`00040_support.sql`, panel routes `/support*`, admin routes `/tickets*` and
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

## Platform admin panel

| Route | What |
| --- | --- |
| `/tickets` | Support inbox: DataTable of every company's tickets with filters (status with counts, category, priority, company, assignee: anyone / me / unassigned / an admin, search by subject, number or company) and both SLA timers |
| `/tickets/<id>` | Thread with internal notes (dashed amber, a lock), the composer (reply or internal note, canned responses in the customer's language, files, the status after sending — default *waiting for the customer*), status / priority / category / assignee, SLA, rating, the context, *Open company* (`/tenants/<id>`), one-click **support access**, **merge** into another ticket of the same company |
| `/feedback` | Feedback board: ratings (average), text, screenshots, company, tags, status (new / reviewed / ticket); *Turn into ticket* |
| `/tickets/settings` | Categories (key, TR/EN labels, active), SLA targets per priority, automatic closing, attachment limits, notification recipients, canned responses |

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

**Ticket numbers.** One platform-wide sequence: `MSR-T-000123`. The inbox
search accepts the number with or without the prefix and zeros.

## Settings (nothing static)

Stored in `platform_settings.support` and edited at `/tickets/settings`
(`GET/PUT /platform/support/settings`, `platform.support_settings_update` in
the platform audit log, re-read within 15 seconds):

| Setting | Default |
| --- | --- |
| `categories` | question (Soru), bug (Hata), feature (Özellik isteği), billing (Faturalama), account (Hesap) — inactive ones stay on old tickets |
| `sla` | low 48 h / 168 h, normal 24 h / 72 h, high 4 h / 24 h |
| `auto_close_days` | 7 |
| `attachments` | 10 MB per file (at most 25 MB), 5 files per message, PNG, JPEG, WebP, GIF, PDF, text, CSV, JSON, ZIP (`image/*` allowed; SVG and HTML never) |
| `notify` | `new_tickets`: `all` (or `high`, `none`); `recipients`: empty = every active platform admin |

Canned responses are a platform table (`support_canned_responses`: title,
Markdown text, language tr / en / any).

## Notifications

| What | To | How |
| --- | --- | --- |
| Ticket received | the creator | e-mail `support_ticket_received` (number, subject, category, priority, the first-response target) |
| New ticket (per `notify.new_tickets`) | the recipients | e-mail `support_new_ticket` (company, number, subject, category, priority, who, the start of the description; link to `/tickets/<id>`) |
| Support reply, status change by support, automatic closing | the creator | e-mail `support_reply` (agent's first name, the start of the reply or the new status), realtime `notification.created` with `kind` `support.replied` / `support.status_changed`, `ticket_id`, `number` on the creator's personal channel (toast + help menu badge) |

Support mail comes from Messora, not from the company: always through the
platform sender (never a Kurumsal company's own SMTP) with the platform's
reply-to; the header still shows the workspace (`identity.NotifySupportCustomer`,
`identity.NotifySupportTeam`). Templates: docs/EMAIL.md.

**Notification centre (P6).** `support.Service.SetNotify` (or
`Options.Notify`) receives every event (`support.ticket_created`,
`support.replied`, `support.status_changed`, `support.customer_replied`,
`support.feedback_created`) after commit with the tenant, ticket, number,
subject, status and the users it concerns; P6 wires it to `notify.Send`.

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
`POST /platform/support/feedback/{id}/ticket`.

None of these is part of the public API reference (session or platform
only).

## Tests

- Unit: `internal/modules/support` (numbers, due dates and SLA states,
  settings validation, type sniffing and allow-list, file names, user agents,
  excerpts); e-mail golden files for the three kinds (TR/EN); panel
  `src/lib/support.test.ts` (types, user agents, sizes, context, safe
  Markdown subset).
- Integration: `TestSupportTickets` (`internal/app`): ticket with a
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
- E2E: `support.spec.ts` (a member opens a ticket with an uploaded
  screenshot, the admin adds a note and replies in the inbox, the member
  sees the reply but not the note and gets both e-mails, the feedback
  widget's item reaches the board).
