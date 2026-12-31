# Departments

The Departmanlar package splits a workspace's inbox into departments
(sales, support, billing…): every conversation belongs to at most one
department, its members work it, and the rest of the team does not see it.
It is a built-in Market package of four extensions:

| Extension | Needs | Adds |
| --- | --- | --- |
| `departments` | — | departments, members and leads, routing, transfers, assignment, member status, template approvals for departments |
| `departments-tickets` | `departments` | tickets (with or without a conversation), writing to the customer from a ticket |
| `departments-notes` | `departments` | department notes and `@code` mentions |
| `departments-sla` | `departments` | response and resolution clocks, warnings, breaches, business hours |

Every gate goes through the extension core: an endpoint of an extension
that is not active answers 403 `EXTENSION_NOT_ACTIVE` with the extension
and its state. The core refuses to install a sub-extension before
`departments` and to uninstall `departments` while a sub-extension is
installed (`EXTENSION_HAS_DEPENDENTS`, which lists them).

**Departments mode** runs while `departments` is active **and** its setup
is finished (`department_settings.setup_completed_at` is set). Outside it
the inbox, notes, templates, automations, webhooks and realtime behave
exactly as without the package.

## Model

- `departments`: name, `code` (stable machine name, 2–32 characters of
  lowercase letters, digits, `_` and `-`, unique), description (the AI
  router reads it), AI profile, assignment mode, member cap, business
  hours, reopen rule, `is_default`, `status` (`active` or `archived`).
  Exactly one active department is the default.
- `department_members`: user, role `lead` or `member`. A member can belong
  to several departments.
- `department_settings` (one row per workspace): default department,
  routing methods and their order, AI threshold, AI reply choice, transfer
  visibility, `setup_completed_at`.
- `conversations.department_id`, `routing_state` (`none`, `pending`,
  `placed`), `routing_reason`.
- `conversation_transfers`: every routing placement, transfer (done or
  failed) and archive move, with who did it and the note.
- `member_status`: `available`, `busy`, `break` (with `back_at`),
  `offline`. It is the core's (docs/PRESENCE.md); the extension keeps
  `member_status_history` for the leads' report while it is active.

All tables are tenant tables with RLS enabled and forced
(`tenant_id default app_tenant_id()`). Migrations 00180–00196.

## Visibility

In Departments mode a member without `conversations.read_all` sees a
conversation when one of these holds:

1. it is assigned to them;
2. it belongs to one of their departments and is not `pending`;
3. it has no department and is assigned to them or to nobody (the usual
   rule);
4. they hold a read-only grant after a transfer (see below).

Members with `conversations.read_all` see everything, including
conversations still being routed (shown as "routing…"). The rule applies
to the list, search, the conversation, its messages, notes and media,
realtime channels (`inbox:department:<id>`), push previews, MCP tools and
the assistant. The phone drops a conversation from its cache as soon as an
event shows it left the member's scope, or when `GET
/conversations/{id}` answers 404.

## Routing

A customer message in a conversation without a department starts
routing; the conversation is `pending` meanwhile and its automations and
AI reply wait.

1. **Campaign reply.** A reply within a campaign's reply window
   (`reply_department_id`, `reply_window_hours`) goes to that department.
2. **Reopen.** A reopened conversation follows its department's reopen
   rule: `same` keeps the department, `window` keeps it when the
   conversation was closed less than `reopen_days` ago, `reroute` routes
   again.
3. **The chain**, in the order set in `PUT /departments/routing`:
   - `number`: the company number the customer wrote to;
   - `tag`: a contact tag;
   - `ai`: the company's AI picks a department code (skipped without AI
     access; an answer below `ai_threshold` goes on);
   - `external`: the company's own classifier (below).
4. **Default.** Nothing matched: the default department.

Deadlines: the held automations and AI turn go on after 15 seconds at the
latest (`RoutingReplyCap`), and a conversation still pending after
`max(wait, 10 s) + 30 s` (`wait`: the classifier's webhook wait) is placed
in the default department. A lost task still ends at the deadline.

After placement the department's assignment mode runs:

- `pool`: members take conversations themselves (`POST
  /conversations/{id}/take`; 409 `CONVERSATION_TAKEN` when someone was
  faster);
- `round_robin`: the next available member with room after the last one;
- `least_busy`: the available member with the fewest open conversations
  not waiting on the customer.

A preferred assignee (the classifier's choice, or the last assignee of a
reopened conversation) wins when available and under the member cap.
Members who are busy or on a break are skipped; when nobody can take it,
the conversation waits in the pool and is assigned, oldest first, when a
member becomes available.

### The company's own system (the external classifier)

The panel's page is Departments › Your own system (`/departments/classifier`).
It leads through the setup in order (write the service, address, secret, in
webhook mode the webhook and the API key, test, routing) and shows examples
built from the form and the workspace's own department codes.

Direct mode: Messora POSTs the request to the service's HTTPS URL, signed
like webhook deliveries, and the response is the answer. Webhook mode:
Messora sends `conversation.routing_requested` to a webhook endpoint (signed
with that endpoint's secret) and the answer comes with
`POST /conversations/{id}/route`. The URL and the secret of the page are
needed in this mode too: without them the step is skipped, and the page's
test always asks the URL directly. The request, response, timeouts and the
circuit breaker are in docs/WEBHOOKS.md, "The departments classifier".

`POST /departments/classifier/test` returns, besides the outcome, what the
page shows: the JSON sent (`request_body`), its `Messora-Signature` header
(`request_signature`) and the first 2048 bytes of the response
(`response_body`, null when none came).

The page's sample services (Node.js, PHP, Python, Go, each for both modes)
and examples live in `apps/web/src/lib/classifier-samples.ts`. They cannot
drift from the backend: `classifier-samples.test.ts` compares them with the
files in `apps/backend/internal/modules/departments/testdata/samples` and
with the help article, and `samples_test.go` compares the examples with the
real request and runs every service against requests signed by the real
code. After a change: `UPDATE_SAMPLES=1 node --test
src/lib/classifier-samples.test.ts` in `apps/web`, then the Go tests.

Verifying a request (the secret is the one
`POST /departments/classifier/rotate-secret` returned; the value below is a
placeholder). During the 24 hours after a renewal the header has two `v1`
values, so check each:

```python
import hashlib, hmac, time

secret = b"mcls_example-signing-secret"
header = request.headers["Messora-Signature"]          # t=1766395864,v1=…
parts = [p.partition("=")[::2] for p in header.split(",")]
t = next(v for k, v in parts if k == "t")
assert abs(time.time() - int(t)) <= 300
expected = hmac.new(secret, t.encode() + b"." + request.body, hashlib.sha256).hexdigest()
assert any(hmac.compare_digest(expected, v) for k, v in parts if k == "v1")
```

## Transfers

`POST /conversations/{id}/transfer` (`conversations.transfer`) moves a
conversation to another active department, optionally to a member of it,
with a note (at most 2000 characters, shown to the receiving department).
Automations (`transfer_to_department`), the AI and API keys transfer the
same way. Every attempt is recorded with its real result; a refused
transfer is a 422 (`same_department`, `department_archived`,
`department_not_found`, `assignee_not_member`) or a 409, never a 200.

The previous assignee is cleared unless an assignee is given. Who keeps
read-only access is the workspace's transfer visibility: `nobody`,
`transferrer` (the person who transferred) or `old_department` (the
members of the department it left). Read-only access answers
`access: read_only`; replies and changes are refused.

`POST /conversations/handover` moves **all open conversations** of a member
at once, to a person, a department (Departments mode, with
`conversations.transfer`) or the pool; see [INBOX.md](INBOX.md#handing-over-everything).

## Archive and delete

Archiving a department with a target moves its open conversations and
tickets there (logged as `archive` transfers), points its number and tag
rules at the target and, for the default department, hands the default
over. Without a target only a department that is not the default and has
no open conversation is archived. The default department is never
deleted. Memberships, closed conversations and reports keep the archived
department.

## Templates and approvals

In Departments mode a template is opened to departments (`PUT
/templates/{id}/departments`); in a conversation of a department members
see and send only the templates opened to it. Owners, admins and API keys
see everything. The template builder and the offer screen (`POST /offers`,
`template.department_ids`) offer the choice while the template is made. Members with the "create templates" permission who are not
owners or admins (managers, leads) create templates through an approval
request: `POST /templates` answers 202 with the request, an owner or admin
(editing a submitted one, `PATCH /templates/{id}`, too)
approves or rejects it with a reason (`/settings/approvals`), and only an
approved request is submitted to Meta. Policies can always allow chosen
people or roles.

## Tickets (`departments-tickets`)

A ticket has a number, subject, priority (`low`, `normal`, `high`,
`urgent`), status (`open`, `waiting_customer`, `waiting_internal`,
`resolved`, `closed`), department, assignee, contact and optionally a
conversation. Writing to the customer from a ticket follows WhatsApp's
24-hour window: text inside it, an approved template outside it (422
`OUTSIDE_SERVICE_WINDOW` otherwise). Ticket visibility follows the
conversation rule (`conversations.read_all` reads every ticket).

## Notes (`departments-notes`)

A note is for the company or for the conversation's department
(`audience: department`). `@code` in a note mentions a department; its
members who can read the conversation are notified
(`note.department_mention`).

## SLA (`departments-sla`)

Clocks run in the department's business hours (at most three `HH:MM`
spans a day, workspace time zone; none: around the clock):

- `first_response` starts at the customer's first message;
- `next_response` starts at a customer message when none runs;
- `resolution` starts with a ticket (by its priority's policy).

A reply by a member, an API key or the AI meets a response clock;
automations, campaigns and notes do not. A late reply records `met_at` and
the clock stays breached. Closing a conversation pauses its clocks;
reopening it starts a fresh next-response clock. A transfer keeps the
first-response clock and restarts the next-response clock with the new
department's target. Waiting for the customer pauses a ticket's
resolution clock. The minute task warns the assignee before the target
(`warn_before_minutes`), the leads 5 minutes later, flags breaches
(`sla.breached`) and warns the assignee 2 hours before the customer's
24-hour window closes (`conversation.window_closing`). A customer who waits
for an answer is left to the inbox's own warning, unless the company switched it
off ([INBOX.md](INBOX.md#waiting-customers)).

## Setup

The wizard (`/departments/setup`) asks whether the AI answers in
departments, creates the departments, their members and leads, picks the
default and the routing methods, then `POST /departments/setup/complete`.
Completing the setup starts Departments mode and places the open
conversations without a department by the number and tag rules, the rest
in the default department, in batches. AI and the classifier never run in
this backfill (no credits spent, no burst on the classifier); closed
conversations stay as they are.

## Uninstall and reinstall

Uninstalling never deletes data: departments, members, rules, transfers,
tickets, notes, clocks and grants stay. The gates fall back to the usual
behaviour at once (department fields leave webhook payloads, events of the
extension are shown as paused, scopes of the extension cannot be granted to
new API keys). Uninstalling `departments` releases the conversations
waiting for routing; uninstalling `departments-sla` pauses its clocks.
Installing again with the setup finished resumes: open conversations that
arrived meanwhile are placed (the backfill), resolution clocks run again.
The extension core runs these steps through its state hooks
(`extensions.Service.OnStateChange`, docs/EXTENSIONS.md).

## Interfaces

- Panel: `/departments` (list, settings, routing, classifier, SLA per
  department), the inbox's department sidebar, transfer sheet, routing
  badges and "Take", `/tickets`, `/settings/approvals`, "My status" in the
  top bar.
- Mobile: department chip in the inbox, badges, "Take", the transfer
  sheet, my status, tickets (More), SLA and read-only banners in the
  conversation, my template requests under Templates.
- Webhooks: docs/WEBHOOKS.md. MCP: docs/MCP.md (`mcp-departments`,
  `mcp-tickets`). Automations: docs/AUTOMATIONS.md. Notifications:
  docs/NOTIFICATIONS.md.
