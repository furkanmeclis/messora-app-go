# Departments module (market extension package) — design

Date: 2026-12-13 · Status: **approved by the owner (2026-12-13, "tamam")**.
Work-queue item **3c**, after the admin/home redesign and before region and
İYS. Expected to raise revenue (owner's words: "kazanım artıracak bir
modül"): companies with several teams on one WhatsApp presence can split work
cleanly, and the package pulls in AI, API, Webhook and MCP usage.

## Goals, non-goals, anti-goals

**Goals:** departments with clean visibility; reliable routing that never
leaves a conversation homeless; transfers that keep context; an ecosystem
where each installed piece shows up on every surface (panel, mobile, API,
webhooks, MCP, assistant) in six languages; install only what you need.

**Non-goals:** company-built custom roles (D1); a separate email-style
helpdesk; the knowledge base (later, designed separately); provider/model
choice for routing (D8).

**Anti-goals (a failure even if it works):** anyone outside departments loses
a feature (D16); uninstall or archive loses data (D19, D20); a conversation
silently lands nowhere or a transfer silently fails (D4, D10); members see
another department's conversations through API, realtime, search, push or
the assistant.

## Owner's requirements (2026-12-13)

**Packaging**
- A **market extension**, free now and free later.
- Sub-modules are separate extensions that require the main one:
  **Tickets** (manage customer tickets, message the customer directly from a
  ticket), and integrated add-ons such as **internal notes** and **SLA
  reminders**. Later: **department knowledge base** with sharing between
  departments.
- **Uninstall:** removing any of these extensions deletes no data. The main
  module cannot be removed while sub-modules are installed: remove the
  sub-modules first, then the main module.

**Departments**
- A company creates departments; members are added to them.
- Members of a department see **only their department's conversations**.
  Users who see all conversations see the department on the contact /
  conversation detail.
- **Transfer** between departments.
- The inbox puts departments up front (this is the main surface); the module
  brings its own screen.
- **Templates** can be assigned to departments; a manager can open a template
  to more than one department. (Categorisation of templates by department,
  more than marketing.)
- **Who can create/manage departments** is handled by the role system; each
  company builds its own role model (custom roles already exist:
  `roles`, `role_permissions`, `user_roles`, `is_system` in
  `migrations/00002_identity.sql`; extend with department permissions).

**Routing of incoming conversations** — chosen at setup, options:
1. by the WhatsApp number the conversation came to;
2. by an existing contact's tag;
3. **AI classification** — uses the company's **own AI key**; usage is shown
   in detail in the usage pages;
4. **external endpoint** — an API call to the company's classifier.

**AI**
- "AI auto-reply" is chosen in the first setup step; each department can have
  its own AI profile.

**Mobile:** departments, transfer, tickets and notes must work in the Expo app.

## Decisions (brainstorming with the owner, 2026-12-13)

Research behind the recommendations: side-session note
`departments-oss-research.md` (Chatwoot, Zammad, FreeScout, osTicket, Odoo
Helpdesk, Rocket.Chat Omnichannel).

### D1 — Department roles: per-membership, not custom company roles
- There is **no custom role system today**: `roles` are global and seeded
  (owner/admin/manager/agent); no create-role API or screen exists. Building one
  is not part of this module.
- Each department membership carries a **department role**: `lead` (department
  manager) or `member`. A user can hold different roles in different
  departments.
- The four company roles stay; the module adds new permission keys to them
  (for example `departments.read`, `departments.manage`,
  `conversations.transfer`). Owner/admin manage all departments; a lead manages
  their own department's members and settings.

### D2 — Every language
All texts of the module and its sub-modules ship in every language the panel
and the mobile app support: **tr, en, de, es, fr, it** (`apps/web/src/i18n/messages`,
`apps/mobile/src/i18n/messages`), including webhook/API docs text, emails and
push notifications.

### D3 — A quality ecosystem: the module reaches every surface
Principle (owner): *each company opens only what it needs*; whatever it opens
is present everywhere — panel, mobile, public API, webhooks, MCP and the
in-panel AI assistant.
- **Public API:** department endpoints are in the OpenAPI spec from the start,
  documented as "requires the Departments extension". When the extension is
  not active they answer a clear error (`extension_required`), not 404 noise.
  When active, existing conversation responses gain a `department` object and
  list filters gain `department_id`.
- **API keys / scopes:** new scopes (`departments.read`, `departments.manage`,
  `conversations.transfer`, and per sub-module `tickets.*`, `sla.read`, …);
  grantable only while the matching extension is active.
- **Webhooks:** while active, every conversation and message event carries the
  conversation's `department` (id, name). New event types are offered only when
  the matching extension is active: `conversation.routed`,
  `conversation.transferred`, `department.created|updated|archived`, and from
  sub-modules `ticket.*`, `sla.warning`, `sla.breached`.
- **MCP and AI assistant:** department/ticket tools appear only when the
  extension is active and the member has the permission, and only for the
  member's own departments. A department member can, from their assistant (subject to D23)
  chat, read and act on their department's tickets and conversations (send a
  message, transfer, add a note); changing actions keep the assistant's
  existing explicit-approval step. The assistant can also coach a company
  through setup ("which routing suits you", "create the Sales department").
- **Realtime:** a department inbox channel so members get live updates only for
  their departments.

### D4 — Fallback: a mandatory default department, and "stick to the last one"
- The setup wizard requires a **default department**; any conversation no rule
  places goes there (no match, AI unsure, external endpoint down or late).
  The default can be changed **during setup and at any time after it**
  (department settings); the change applies to new routing only.
- A customer who already belongs to a department goes back to it (the
  conversation keeps its department), so the same customer is not classified
  again on every message and AI usage is not wasted.
- Every conversation stores **why** it is in its department
  (`routing_reason`: sticky, number, tag, ai, external, default, manual,
  transfer), shown on the conversation and sent in webhooks.

### D5 — Reopened conversations: the company chooses
A department setting, "when a closed conversation gets a new message":
- **return to the same department if it closed within N days, otherwise route
  again** — the default, N = 7, editable;
- **always return to the same department** (agents transfer by hand);
- **always route again** (spends AI usage each time if AI routing is on).
An open conversation always keeps its department.

### D6 — Routing methods combine as an ordered chain
Any number of methods can be on at once; they are tried in order and the
**first match wins**. Default order: receiving number → contact tag → AI →
external endpoint → default department (always last, cannot be removed). The
company reorders the methods by dragging. Sticky rules (D4, D5) run before the
chain. Cheap, exact methods first means AI and the external endpoint run only
when needed.

### D7 — External classifier: two modes, one contract
The company picks one of two modes; both use the same request body and the
same answer format.

**Request body (both modes)** — everything Messora already knows, so the
other side needs no extra API calls: the triggering message(s) (text, type,
media type), the conversation (id, receiving number, reopened or new, when it
was last closed), the contact (id, name, phone — phone can be switched off —,
tags, custom fields, language), **previous departments** of this contact with
dates, and the **list of active departments** (id, code, name) the answer may
choose from. Signed like outbound webhooks (`Messora-Signature`, HMAC-SHA256,
`t=…,v1=…`, secret rotation with overlap).

**Answer format** — JSON defined by Messora:
`{"department": "<code or id>", "assignee": "<user id or email, optional>",
"note": "<optional internal note>"}`. `assignee` is honoured only if that user
is a member of the department; otherwise in-department assignment runs as
usual (owner may correct this call).

1. **Direct answer (simplest, default):** Messora POSTs the body to the
   company's HTTPS URL and reads the JSON answer from the response. Timeout
   default 3 s, at most 5 s.
2. **Webhook → API:** Messora sends a `conversation.routing_requested` webhook
   event with the same body; the company's system answers later through the
   public API (`POST /conversations/{id}/route` with the same JSON). If no
   answer arrives within a waiting time (default 60 s, editable), the chain
   continues.

**No answer / bad answer, both modes:** timeout, HTTP error, invalid JSON or
an unknown department → the next method in the chain, finally the default
department; the reason is logged on the conversation. After repeated failures
the endpoint is skipped for a few minutes (circuit breaker) and admins get a
notification. Routing runs in the background, never inside the inbound
webhook transaction; the conversation shows "routing…" meanwhile.

**Screen:** URL, secret (copy / rotate), mode, timeout, which contact fields
to send, department codes, "test with a sample message" (shows answer and
latency), and a log of recent calls with outcome — all in six languages.

### D8 — AI routing uses the company's own AI setup, no extra choices
- A company's AI is **one channel**: in its AI settings it already chooses its
  provider and default model (its own key or Messora's AI, which bills the
  company's AI credits). Not every company has its own key.
- AI routing simply uses **that default** (`ai.Settings.DefaultProviderID` /
  `DefaultModel`). The module offers **no provider or model choice** of its
  own. If the company's AI is off, the AI method is shown disabled with a link
  to the AI settings.
- Each department has a short description ("what this department handles");
  the classifier sees the descriptions and the message and answers a
  department plus a confidence. Below the threshold (default set by the
  builder, editable) the chain continues.
- **Usage reporting:** AI routing is its own line in the usage pages (a
  dedicated `ai_usage` purpose, e.g. `route`), with calls, tokens, cost, per
  day, per chosen department, and how often it was unsure/fell through.

### D9 — Department AI profiles
- A department can have its own AI profile. Priority: **department profile,
  else the receiving number's profile** (today's `ai_profiles.phone_number_id`
  rule), else no AI.
- On a new conversation, **routing runs first** and the first automatic reply
  comes from the chosen department's profile (a sales question is not greeted
  by the support profile). Routing takes seconds; AI auto-reply waits for it
  (with a hard cap, after which the number's profile answers).
- On transfer, the receiving department's profile takes over; the
  conversation's `ai_profile_id` is updated and the change is logged.

### D10 — Visibility after transfer
- The receiving department sees the **whole history**.
- Default: the person who transferred keeps **read-only** access; the rest of
  the old department loses it. Company setting with three values: *nobody*,
  *only the person who transferred (read-only)* — default —, *the whole old
  department read-only until the conversation closes*.
- Every hop is logged (from → to, who, note, time) and shown in the timeline;
  a transfer always reports its real result (no silent failure).
- Multi-department membership: a user can be in several departments (my
  call, matching D1); they see the union of their departments' conversations.
  Users with `conversations.read_all` see everything and see the department on
  each conversation.

### D11 — Assignment inside a department
Per-department setting:
- **Pool** (default): the conversation waits in the department's shared queue;
  any member takes it (today's "unassigned", per department).
- **Round robin** among available members.
- **Least busy**: the available member with the fewest open conversations.
Automatic modes respect an optional per-member cap ("at most N open at once";
conversations waiting on the customer do not count). If nobody is available
the conversation waits in the pool and is assigned when someone becomes
available or frees capacity. A reopened conversation goes back to its last
assignee when they are available. An `assignee` from the external classifier
(D7) wins when that user is a member.

### D12 — Member status (presence)
There is no presence today (only `last_seen_at`). The module adds a member
status, set by the member in the panel and the mobile app:
- **Available** — receives automatic assignments;
- **Busy** — keeps their conversations, gets no new automatic ones;
- **On break** — like busy, with an optional "back at" time;
- **Offline** — automatic when the member has no live panel/mobile connection
  for a while (builder: ~10 min), or set by hand.
Status shows next to members in a **department sidebar** (department →
members with a status dot and open-conversation count), in the transfer sheet
and on mobile. Leads see their department's statuses; status changes are kept
for reports (time available / on break per member).

### D13 — Tickets (sub-module): linked to conversations
- A ticket is **opened from a conversation** ("open ticket"); one conversation
  can have **several tickets** (a refund and an invoice problem). A ticket can
  also be opened **without a conversation** for a contact (a phone complaint);
  writing to the customer from it starts/uses that contact's conversation on
  the chosen number (template required outside the 24-hour window).
- A ticket has its own number per company (e.g. #1042), subject, status
  (builder proposes: open, waiting on customer, waiting internally, resolved,
  closed), priority, department, assignee and contact; it **references**
  messages of the conversation instead of owning copies.
- A message written from the ticket screen is sent over WhatsApp into the same
  conversation and is linked to the ticket.
- The conversation stays the primary object; tickets are a layer on top.
  Tickets are not the tenant→Messora support tickets (`support_*`), which stay
  separate; their patterns (hidden internal notes, SLA targets per priority)
  are reused.

### D14 — SLA (sub-module): conversations and tickets
- **Conversation SLA** (needs only the main module): first response and next
  response targets.
- **Ticket SLA** (when Tickets is installed): also a resolution target,
  optionally per priority.
- Targets are per department and count **department business hours** (each
  department has a schedule; builder may reuse the company's hours as the
  default). The clock **pauses** while waiting on the customer, while the
  conversation is closed/snoozed, and outside hours; a reopen never breaches
  at once. Internal notes never count as a reply.
- On transfer the first-response clock keeps running (no reset); the new
  department's next-response target applies from the transfer.
- Warnings before a breach go first to the assignee, then to the department
  lead; a breach keeps a permanent flag for reports. Webhooks `sla.warning`,
  `sla.breached`.
- The **WhatsApp 24-hour window** is a separate countdown on wall-clock time
  ("window closes in 2 h"), with a warning; when it closes the state is
  "template required", not an SLA breach.

### D15 — Internal notes (sub-module): on top of today's notes
Internal notes already exist for everyone (`conversation_notes`, incl.
`for_ai`). The sub-module does not duplicate them; it adds:
- **@mentions** of people and departments, with panel and mobile push
  notifications;
- note **visibility**: "my department only" or "whole company";
- notes on **tickets** (when Tickets is installed);
- the **transfer note** lands as a note for the receiving department.
Uninstalling it keeps every note; mentions just stop notifying.

### D16 — Departments never break the rest of the product
Users outside any department (a marketing person running campaigns, for
example) keep working exactly as today. The module adds a layer to the inbox,
it does not take features away from other screens.

### D17 — Templates per department (hard gate)
- Templates are assigned to one or more departments by a manager.
- **Inside a department, only templates assigned to it are listed**; an
  unassigned template does not appear in any department's conversations.
  Templates must be assigned to be used there.
- Outside departments (campaigns, users with no department, admins) the
  template list works as today.

### D18 — Company approval mechanism (core, not part of this module)
A general approval flow in the core product, usable without Departments:
- Creating a template by a non-admin goes to the **company admin's approval
  screen** (owner/admin, not the department lead). Approved → the flow
  continues (draft submitted to Meta); rejected or pending → the status is
  visible to the requester (pending / approved / rejected, with a reason).
- The admin can set **"always allow"** so the approval is skipped (my call:
  per person and per role).
- Built as a generic "approval request" (action type, requester, payload,
  status, decided by, reason) so later actions can use it; template creation
  is the first action type.
- **Scope:** everyone who may create templates except the owner and admins —
  department members and non-department users (e.g. marketing) alike. Notifications, API, webhooks
  (`approval.requested|decided`), MCP/assistant and mobile follow D3, and all
  six languages (D2).

### D19 — Deleting a department means archiving it
- A department with any history is **archived**, never hard-deleted. When
  archiving, the admin picks the department that receives its open
  conversations and tickets; the move is logged on each.
- Closed conversations keep showing the archived department's name; reports
  stay correct. An archived department can be restored.
- Hard delete only for a department that never had a conversation or ticket.

### D20 — Uninstall keeps everything (my call, from the owner's rule)
- Sub-modules must be removed before the main module (new extension
  dependency support in the market runtime: `requires` in the manifest;
  install of a sub-module needs the main one active; uninstall of the main one
  is refused while a dependent is installed, with the list shown).
- Uninstalling is a soft disable: no table or row is deleted. Routing stops,
  the inbox falls back to today's visibility rules (assigned / unassigned /
  read_all), department fields disappear from API responses and webhooks, the
  department scopes and event types become unavailable, and existing webhook
  subscriptions to those events pause (they are not deleted).
- Reinstalling restores departments, memberships, rules, tickets, SLA history
  and notes as they were.

### D21 — Campaign replies
- A campaign may set an optional **"replies go to department X"**. Replies
  arriving within a window after the send (my call: 72 h, editable on the
  campaign) go straight there, routing reason `campaign`. This rule runs
  before the sticky rules of D4/D5 (a fresh campaign reply is a new intent).
- Without that setting, replies go through normal routing.

### D22 — Mobile scope
**In the Expo app:** department picker in the inbox and a department badge on
each conversation; "take" from the department pool; transfer sheet
(department or person, member statuses, note, real result); own status
(available / busy / on break); tickets (list, open, change status, write to
the customer from a ticket); @mentions in notes; SLA and 24-hour-window badges
on list rows; push for assignment, mention, SLA warning and window closing.
**Web panel only:** department setup, routing rules, external classifier,
SLA targets, template assignment, the approval screen.
**Safety:** when a conversation leaves the member's departments its cached
copy on the phone is dropped; push for conversations the member can no longer
see carries no message preview.

### D23 — Built on the extension core (modules-as-extensions, owner-approved)
Source: `docs/superpowers/specs/2026-12-13-modules-as-extensions-design.md`
(branch `design/modules-as-extensions`). That work lands first or together
with this module (it brings `requires`, the plan × extension matrix and
rights).
- **Extension package "Departmanlar"**, one Market page. Members:
  `departments` (main), `departments.tickets`, `departments.notes`,
  `departments.sla`, later `departments.kb`. Each sub-extension declares
  `requires: [departments]`; the main one cannot be uninstalled while a
  sub-extension is installed (D20 matches).
- All `runtime: builtin` (code in the main app; gates read the database).
- Each member has its own plan × extension matrix row; all are free →
  **Dahil** on every plan. Each still has its own price and trial fields (empty
  now) so pricing can change later without schema work.
- **Not auto-installed**: the Market shows "Planınıza dahil"; the company
  installs only what it needs.
- "Active" = installed + entitled + not paused. A paused member behaves like an
  uninstalled one (D20): nothing deleted.
- **privacy.yaml in six languages for each member, now.** Departments must
  declare that routing may send message text and contact data to the
  company's AI provider (Messora platform keys = listed sub-processors; own
  key = customer-chosen) and to the company's external classifier
  (customer-chosen third party). Tickets/notes/SLA declare what they store.
- **`sensitive` flag** on every settings field. Sensitive: external
  classifier URL and secret, "send phone number" switch. Non-sensitive:
  department names/descriptions, routing order, assignment mode, caps, SLA
  targets, reopen rule, transfer visibility.

**Interplay with other extensions (revises D3):**
- Department API endpoints and scopes require **Departments + Public API**
  active; department webhook events and the `department` field in payloads
  require **Departments + Webhook**. The external classifier's direct-answer
  mode is part of Departments itself; its webhook→API mode needs Webhook and
  Public API.
- **MCP / assistant:** department tools form their own MCP tool packs —
  `mcp_departments` (departments, transfer, status, routing info) and
  `mcp_tickets` — sub-extensions of MCP that also require `departments` /
  `departments.tickets`. Prices per the admin matrix. The AI assistant uses
  them only when active.
- **AI assistant limits:** it recommends Departments and its sub-extensions
  and links to the Market page; it never installs, buys or activates them. It
  may create departments and edit non-sensitive settings; sensitive ones stay
  with a person.

### D24 — One question first: does the company have AI access?
Both AI features of the module — **AI routing** and **department AI
profiles** — depend on a single check, "does this company have AI access":
the **AI ajanları** extension is active **and** the company's AI is on with a
usable channel (its own key, or Messora's AI with AI credits available).
- Without AI access: the AI routing method and the department AI profile
  fields are shown disabled with one explanation and a link (Market page of AI
  ajanları or AI settings); the chain skips AI.
- If AI access is lost later (extension paused, credits run out, key fails),
  routing skips the AI step and falls through (D4); department profiles stop
  answering like any AI profile; admins are notified once. Nothing is deleted.
- Revises D8 only in the gate; the provider/model is still the company's
  default.

### D26 — Visibility rule while the module is active (owner-approved)
- **Users with `conversations.read_all`:** everything, with the department
  shown.
- **Department member:** conversations of their departments, plus any
  conversation assigned directly to them, plus read-only transfer grants
  (D10).
- **User in no department (only `conversations.read`):** conversations
  assigned to them, and unassigned conversations **that have no department**.
  They never see department pools.
- **"Routing…" conversations** (seconds, no department yet): only
  `read_all` users.
- This one rule drives list, load, realtime channels, search, push previews,
  MCP/assistant and the mobile cache.

### D27 — Existing conversations at install (owner-approved)
- The setup wizard's last step places **open** conversations through the
  number and tag rules; the rest go to the default department. **No AI** in
  this step (no usage spent).
- **Closed** conversations stay without a department; a new message routes
  them normally.
- After uninstall → reinstall, conversations that arrived in between get the
  same treatment.

### D28 — Who creates templates (owner-approved, core change)
- A new permission "create templates" is granted to the **manager** role and
  to **department leads** (lead role in any department).
- Every template they create goes to the company admin's approval by default
  (D18; admins can set "always allow" per person or role).
- This is a core change for **every company**, with or without Departments;
  owner and admin keep creating without approval.

### D25 — Builder-check calls (mine, owner may correct)
- **Extension core first:** modules-as-extensions is a prerequisite delivered
  by its own work; this release starts when it has landed (or lands in the
  same release train). Error code for an inactive extension follows the core
  spec: `EXTENSION_NOT_ACTIVE` (replaces `extension_required` in D3).
- **"Waiting on customer" is derived**, not a new status: the last message in
  the conversation is ours. No snooze feature is added; D14's "snoozed" pause
  is dropped. No change to the core conversation states.
- **Automations:** the routing chain runs **before** inbound-message
  automations, so automations see the department. A new automation step
  "transfer to department" is added (and a "department is" condition). An
  automation `assign` to a user who is not a member of the conversation's
  department is refused and logged (use the transfer step). D9's "auto-reply
  waits for routing" applies to automation-driven AI replies too.
- **Past work stays attributed:** each message records the department that
  held the conversation when it was sent/received (`messages.department_id`),
  so per-department reports and SLA history stay correct after transfers or
  re-routing. Visibility still follows the conversation's current department
  (D10).

### D29 — Clarifications found while planning (my calls)
- **Extension keys** follow the registry pattern `^[a-z0-9][a-z0-9-]{1,39}$`:
  `departments`, `departments-tickets`, `departments-notes`,
  `departments-sla`; MCP packs `mcp-departments`, `mcp-tickets` (replaces the
  dotted/underscored names in D13–D15, D23).
- **Person @mentions already exist in core** (`conversations/notify.go`) and
  stay core; the notes sub-extension adds @department mentions, note
  audience, ticket notes and the transfer note (refines D15).
- **AI replies and automations wait for routing at most 15 s**; after that
  they run (number's AI profile) while routing continues. The webhook→API
  mode's 60 s wait (D7) only bounds routing itself (refines D9/D25).
- **Business hours:** no company hours exist (only quiet hours); each
  department has its own schedule, 24/7 by default (refines D14).
- **Approvals on mobile:** requesters see status and get push; deciding stays
  on the web (reconciles D18 with D22).
- **Notification texts:** new notification types ship in all six languages;
  the existing catalogue (TR/EN today) is not rewritten in this release.
- **Admins are not limited by the template gate** (D17) even inside a
  department conversation.
- **Department members do not see unassigned conversations without a
  department** (D26); those belong to users outside departments and read_all.
- **Leads' "create templates" right** (D28) applies while Departments is
  active; managers keep it regardless.

## Approaches (delivery) — owner chose B

- **A. Step by step:** core first, then the main module, then AI routing,
  approval, notes, tickets, SLA — each its own PR on staging. Earlier
  feedback, smaller risk per step.
- **B. One release (chosen by the owner):** everything in this document ships
  together as one release of the Departmanlar package (main + Tickets + Notes
  + SLA), together with the core approval mechanism. The extension core
  (modules-as-extensions) must land before or with it. Work may still be
  split into several PRs on a feature branch, but nothing reaches customers
  until the whole package is done and tested on staging.
- Rejected: building departments on a custom-role system first (D1, too
  large); shipping departments as an external service extension (it must
  gate core inbox visibility, so it is `runtime: builtin`, D23).

## Data model sketch (builder may refine)

All tables tenant-scoped with forced RLS like every other tenant table.
- `departments` (name, code, description for AI, default flag, assignment
  mode, member cap, business hours, reopen rule + N days, transfer-visibility
  rule, ai_profile_id, status active/archived).
- `department_members` (department, user, role lead/member).
- `department_routing` (ordered methods with their config: number →
  department map, tag → department map, AI threshold, external classifier
  config with sensitive fields encrypted).
- On `conversations`: `department_id`, `routing_reason`, `routed_at`; a
  `conversation_transfers` log (from, to, by, note, result); read-only
  grants for the transferring person (D10).
- `member_status` (+ history) for presence (D12).
- `template_departments` (template ↔ department, many-to-many).
- `approval_requests` + `approval_policies` (core, D18).
- Campaign: `reply_department_id`, `reply_window_hours`.
- Sub-modules: `tickets` (+ ticket↔message links, per-company number
  sequence), note visibility + mentions, `sla_policies` / `sla_clocks` /
  `sla_events`.
- `ai_usage` gets a `route` purpose; external classifier calls get a log
  table (D7 screen).
- Visibility is enforced in one place (the conversation scope used by list,
  load, realtime sync, search, MCP and push), extending today's
  `(see_all OR assignee …)` predicate with "or in one of my departments or
  holding a read-only transfer grant".

## Left to the builder

Exact table/column names; confidence threshold default; offline timeout
(~10 min suggested); ticket status names; how business hours reuse existing
company hours; API paths and scope names beyond those listed; circuit-breaker
numbers; Centrifugo channel naming; migration numbering and order relative to
the extension core; test plan.
