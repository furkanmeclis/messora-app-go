# Departments module (market extension family) — design sketch

Date: 2026-12-13 · Status: queued as item **3c**, after the admin/home
redesign and before region and İYS. Finish the design with the owner
(brainstorming) before writing the plan. Expected to raise revenue
(owner's words: "kazanım artıracak bir modül").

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
  member's own departments. A department member can, from their assistant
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

## Open for brainstorming

1. Fallback when routing fails or AI is unsure (default department, queue)?
2. Can a user belong to several departments? Department managers vs members?
3. Does a transferred conversation keep its history visible to the old
   department?
4. Campaign replies: route to the campaign's department?
5. How tickets relate to the existing support module (tenant → Messora) —
   separate, customer-facing tickets.
