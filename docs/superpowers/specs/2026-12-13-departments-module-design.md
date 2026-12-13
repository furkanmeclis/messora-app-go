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

## Open for brainstorming

1. Fallback when routing fails or AI is unsure (default department, queue)?
2. Can a user belong to several departments? Department managers vs members?
3. Does a transferred conversation keep its history visible to the old
   department?
4. Campaign replies: route to the campaign's department?
5. How tickets relate to the existing support module (tenant → Messora) —
   separate, customer-facing tickets.
