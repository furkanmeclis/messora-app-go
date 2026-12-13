# Departments (Departmanlar package) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One release of the Departmanlar extension package (`departments` + `departments-tickets` + `departments-notes` + `departments-sla`) together with the core approval mechanism and the "create templates" permission: departments with one visibility rule, a routing chain that never leaves a conversation homeless, transfers that always report their real result, in-department assignment and presence, tickets, notes, SLA, on panel, mobile, API, webhooks, MCP and the assistant in six languages.

**Architecture:** A new `internal/modules/departments` package owns departments, membership, routing, transfer, presence and assignment; `internal/modules/tickets` and `internal/modules/sla` are the sub-extensions; `internal/modules/approvals` is core. All are `runtime: builtin` extensions gated through the extension core (`Active(ctx, key)`), never through plan flags. Visibility is one predicate (`conversations.Viewer`) used by list, load, realtime, search, push, mentions and therefore MCP/assistant (they call the API as the member). Routing runs in the background from an outbox task; messaging defers the inbound automations and the AI turn until the conversation is placed (with a hard cap), so automations see the department.

**Tech Stack:** Go (chi, kin-openapi, oapi-codegen, sqlc, goose, asynq outbox tasks, MCP Go SDK), PostgreSQL with forced RLS, Centrifugo, Meilisearch (search module), Next.js panel (`apps/web`), Expo app (`apps/mobile`), node:test, jest.

**Spec:** `docs/superpowers/specs/2026-12-13-departments-module-design.md` (D1–D28). Prerequisite spec: `docs/superpowers/specs/2026-12-13-modules-as-extensions-design.md` on branch `design/modules-as-extensions` (delivered by its own plan; Task 1 pins the interfaces consumed here).

## Global Constraints

- **Six languages for every user-visible text:** tr, en, de, es, fr, it — panel (`apps/web/src/i18n/messages/<lang>/`), mobile (`apps/mobile/src/i18n/messages/<lang>/`), e-mails, push and in-app notifications (`internal/modules/notify/catalog.go`), API/OpenAPI descriptions and webhook docs, `privacy.yaml` locale keys, extension manifests and docs. A task that adds a text adds it in all six or its test fails.
- **Spec-first:** change `packages/openapi/openapi.yaml`, then `nice -n 15 make api` (and `nice -n 15 make mobile-api` when an operation has `x-mobile: true`); queries in `apps/backend/queries/app/`, then `nice -n 15 make sqlc`. Never hand-edit generated code.
- **Tenancy:** every new table has `tenant_id`, RLS enabled **and forced**, policy `tenant_isolation … USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id())` (pattern: `migrations/00049_mcp_server.sql`), composite FKs as the neighbouring tables do; none is added to `platformTables` in `internal/platform/database/tenancy_integration_test.go`, so `TestEveryTableIsTenantScoped` covers it. Permissions rows go to the global `permissions`/`role_permissions` tables (they are platform tables).
- **No data deletion** on uninstall, pause, archive, entitlement lapse or plan change. Down migrations may drop; no code path deletes department, ticket, note, SLA, grant, routing or transfer rows (only hard delete of a never-used department, D19, and log retention of classifier calls, 30 days).
- **Extension gates only through the core:** `Gate.Active(ctx, key)` (Task 1). No `plans.features` checks for anything in this plan. Inactive → `403 EXTENSION_NOT_ACTIVE`.
- **Extension keys** (registry pattern `^[a-z0-9][a-z0-9-]{1,39}$` forbids dots/underscores): `departments`, `departments-tickets`, `departments-notes`, `departments-sla`; MCP packs `mcp-departments`, `mcp-tickets`.
- **"Departments mode"** = `departments` active **and** `department_settings.setup_completed_at IS NOT NULL`. Outside it every inbox rule is today's (D16, D20).
- **Migrations:** take the next free numbers on `main` **after** the extension core's migrations; names in this plan are `<n>_…sql` in the order given. `nice -n 15 make migrations-lint` after each.
- **Commits:** author `Furkan Meclis <71632315+furkanmeclis@users.noreply.github.com>`; no AI/assistant attribution anywhere (commits, PR text, branch names, code comments, docs). Feature branch `feat/departments`; PRs into it, squash; `main` only after staging sign-off (Task 46).
- **Machine load:** every local command with `nice -n 15`, one heavy command at a time (`make api`, `make sqlc`, `go build`, web/mobile builds never in parallel). Integration suites (`//go:build integration`) run in CI only; locally compile them with `nice -n 15 go vet -tags integration ./internal/app/ ./internal/platform/database/`. Install nothing on the Mac (no brew, JDK, Android SDK, global npm packages).
- Do not touch WhatsApp coexistence/BSUID code.

## Review Focus

1. **Cross-department leak:** a member of Sales must not receive a Support conversation through list, `GET /conversations/{id}`, `GET /realtime/sync`, a Centrifugo subscription, search, a push preview, a mention notification, or MCP `list_conversations`/`read_conversation` → `TestDepartmentIsolationAcrossSurfaces` (Task 12).
2. **Stuck in "routing…":** the external classifier times out, answers late, or the worker dies mid-route; the conversation must still land in the default department within the deadline and automations/AI must run → `TestClassifierTimeoutFallsThrough` (Task 20), `TestRouteDeadlinePlacesInDefault` and `TestReplyCapResumesInbound` (Task 15).
3. **Uninstall → reinstall loses state:** departments, members, routing, tickets, SLA history, notes, grants and webhook subscriptions must come back unchanged, and conversations that arrived in between get the D27 backfill → `TestReinstallRestoresEverything` (Task 37).
4. **Transfer reports success but failed:** archived target, non-member assignee, a concurrent transfer, or a rolled-back tx must return an error and leave a `result='failed'` log row, never `200` → `TestTransferFailuresAreReported` (Task 24).
5. **Automation assigns outside the department:** an `assign` step targeting a non-member is refused and logged, conversation unchanged → `TestAutomationAssignOutsideDepartmentRefused` (Task 27).

## File map (new)

- `apps/backend/internal/modules/approvals/` — approvals.go (service), policies.go, handler.go
- `apps/backend/internal/modules/departments/` — extgate.go, departments.go, members.go, settings.go, router.go, methods.go, aimethod.go, classifier.go, transfer.go, grants.go, presence.go, assign.go, templates.go, archive.go, lifecycle.go, backfill.go, notes.go, handler*.go
- `apps/backend/internal/modules/conversations/visibility.go`
- `apps/backend/internal/modules/tickets/` — tickets.go, messages.go, handler.go
- `apps/backend/internal/modules/sla/` — hours.go, clocks.go, tick.go, handler.go
- `extensions/departments/`, `extensions/departments-tickets/`, `extensions/departments-notes/`, `extensions/departments-sla/`, `extensions/mcp-departments/`, `extensions/mcp-tickets/` — extension.yaml, privacy.yaml, locales/{tr,en,de,es,fr,it}.json, docs/{lang}/guide.md, assets/icon.svg
- `apps/web/src/app/(panel)/departments/`, `apps/web/src/app/(panel)/tickets/`, `apps/web/src/app/(panel)/settings/approvals/`
- `apps/mobile/src/features/departments/`, `apps/mobile/src/features/tickets/`

---

## Phase 0 — Prerequisites

### Task 1: Extension-core interfaces present; local gate adapter

**Files:**
- Create: `apps/backend/internal/modules/departments/extgate.go`
- Test: `apps/backend/internal/modules/departments/extgate_test.go`

**Interfaces:**
- Consumes (from the extension-core plan, by name; if the core landed with other names, only this file and the list below change):
  - `extensions.Service.Active(ctx context.Context, key string) (bool, error)` — installed ∧ entitled ∧ not paused, read from the database under the request tenant.
  - `apperr.ExtensionNotActive(key string) error` → HTTP 403, code `EXTENSION_NOT_ACTIVE`, `details.extension`.
  - OpenAPI operation vendor key `x-messora-extension: <key>` enforced by `apiguard` (API-key principals additionally need Public API, MCP principals MCP + the tool's pack).
  - Manifest fields `runtime: builtin`, `requires: [<key>]`, settings field `sensitive: bool`; built-in manifests published by the main app at start.
  - `extensions.Service.OnStateChange(key string, fn func(ctx context.Context, tx pgx.Tx, active bool) error)` — called inside the transaction that installs, uninstalls, pauses, resumes or lapses `key` for the tenant.
  - Uninstall of a main extension with installed dependents → 409 `EXTENSION_REQUIRED_BY`, `details.dependents`.
  - `mcp.Category{Key string; Extension string}` (pack = sub-extension of MCP) and `webhooks.EventType{Type, Description, Extension string}` with emission skipped while `Extension` is inactive (subscriptions kept).
  - Constants `extensions.KeyPublicAPI`, `extensions.KeyWebhook`, `extensions.KeyAIAgents`, `extensions.KeyMCP`.
- Produces: `departments.Gate interface { Active(ctx context.Context, key string) (bool, error) }`; constants `KeyDepartments = "departments"`, `KeyTickets = "departments-tickets"`, `KeyNotes = "departments-notes"`, `KeySLA = "departments-sla"`, `KeyMCPDepartments = "mcp-departments"`, `KeyMCPTickets = "mcp-tickets"`; `func ActiveAll(ctx context.Context, g Gate, keys ...string) (bool, error)`.

- [ ] **Step 1:** Check on `main` that every consumed name above exists (`grep -rn` for each in `apps/backend/internal`); if one is missing, stop and report — this plan does not build the core.
- [ ] **Step 2: Failing test** `TestActiveAllNeedsEveryKey`: fake gate `{departments: true, departments-sla: false}` → `ActiveAll(ctx, g, KeyDepartments)` true; `ActiveAll(ctx, g, KeyDepartments, KeySLA)` false; gate error is returned unchanged.
- [ ] **Step 3:** `cd apps/backend && nice -n 15 go test ./internal/modules/departments/ -run ActiveAll` → FAIL; implement; → PASS.
- [ ] **Step 4:** Commit `feat(departments): extension gate adapter`.

---

## Phase 1 — Core approval mechanism and "create templates" (D18, D28)

### Task 2: Schema — approvals, policies, `templates.create`

**Files:**
- Create: `apps/backend/migrations/<n>_approvals.sql`, `apps/backend/queries/app/approvals.sql`
- Generated: `apps/backend/internal/db/*`

**Interfaces:**
- Produces tables:
  - `approval_requests (id uuid pk uuidv7, tenant_id, action_type text CHECK IN ('template.create'), requester_id uuid → users ON DELETE SET NULL, requester_role text, payload jsonb NOT NULL, summary text, status text CHECK IN ('pending','approved','rejected','cancelled','failed') DEFAULT 'pending', decided_by uuid NULL, decided_at, reason text CHECK (length ≤ 1000), result jsonb, created_at, updated_at)`; index `(status, created_at DESC)`, `(requester_id, created_at DESC)`.
  - `approval_policies (id, tenant_id, action_type, subject_type text CHECK IN ('user','role'), user_id uuid NULL, role_key text NULL, created_by, created_at)`; unique `(action_type, user_id)` and `(action_type, role_key)`; CHECK exactly one subject.
- Permissions: `templates.create` ('templates', 'Create templates; non-admins need approval'), `approvals.manage` ('approvals', 'Decide approval requests and set always-allow'). Grant both to owner/admin; `templates.create` to manager.
- Queries: `InsertApprovalRequest`, `GetApprovalRequestForUpdate`, `ListApprovalRequests (status narg, requester narg, keyset)`, `CountPendingApprovalRequests`, `DecideApprovalRequest`, `SetApprovalRequestResult`, `CancelApprovalRequest`, `ListApprovalPolicies`, `InsertApprovalPolicy`, `DeleteApprovalPolicy`, `ApprovalPolicyMatches (action_type, user_id, role_key) bool`.

- [ ] **Step 1:** Write up/down migration and queries.
- [ ] **Step 2:** `nice -n 15 make sqlc && nice -n 15 make migrations-lint` → succeed; `cd apps/backend && nice -n 15 go build ./... && nice -n 15 go vet -tags integration ./internal/platform/database/` → clean.
- [ ] **Step 3:** Commit `feat(approvals): approval request and policy tables`.

### Task 3: Approvals service and lead-derived permission

**Files:**
- Create: `apps/backend/internal/modules/approvals/approvals.go`, `policies.go`
- Modify: `apps/backend/internal/modules/identity/sessions.go` (after `UserPermissions`, apply extenders), `identity` service options
- Test: `apps/backend/internal/modules/approvals/approvals_test.go`, `apps/backend/internal/modules/identity/permext_test.go`

**Interfaces:**
- Produces `approvals.Service` with:
  - `New(pool *pgxpool.Pool, log *slog.Logger) *Service`
  - `type Action interface { Type() string; Execute(ctx context.Context, requester *principal.Principal, payload json.RawMessage) (json.RawMessage, error) }`; `Register(a Action)`
  - `Needed(ctx context.Context, p *principal.Principal, actionType string) (bool, error)` — false for role owner/admin, API keys holding `templates.manage`, or a matching policy.
  - `Request(ctx context.Context, tx pgx.Tx, p *principal.Principal, actionType, summary string, payload json.RawMessage) (db.ApprovalRequest, error)`
  - `Decide(ctx context.Context, p *principal.Principal, id uuid.UUID, approve bool, reason string) (db.ApprovalRequest, error)` — needs `approvals.manage`; approve runs `Execute` as the requester's current principal (via `identity.MemberPrincipal`); an execution error stores `status='failed'`, `result.error`, and is returned to the decider (never a silent success).
  - `SetPolicy(ctx, p, actionType string, subject PolicySubject) error`, `RemovePolicy(...)`.
- Produces in identity: `type PermissionExtender func(ctx context.Context, q *db.Queries, userID uuid.UUID) ([]string, error)`; `(*Service).AddPermissionExtender(f PermissionExtender)`; extra keys are merged, de-duplicated and sorted into `p.Permissions` (session and `MemberPrincipal`).

- [ ] **Step 1: Failing tests**
  - `TestNeededSkipsOwnerAdmin`: role `owner`/`admin` → false; role `manager` → true; manager with a role policy `manager` → false; agent with user policy → false.
  - `TestDecideRunsActionAsRequester`: fake action records the principal ID → equals requester; status `approved`, `decided_by` set.
  - `TestDecideExecutionErrorIsFailed`: action returns error → status `failed`, `Decide` returns that error.
  - `TestDecideTwiceConflicts`: second decision → `apperr` code `CONFLICT`.
  - `TestPermissionExtenderMerges`: extender returns `templates.create` for a user with role `agent` → principal permissions contain it once and stay sorted.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/approvals/ ./internal/modules/identity/ -run 'Needed|Decide|PermissionExtender'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5:** Commit `feat(approvals): generic approval service and permission extenders`.

### Task 4: Template creation through approval (API)

**Files:**
- Modify: `packages/openapi/openapi.yaml`, the templates service/handler holding `createTemplate` (`grep -rn "CreateTemplate(" apps/backend/internal/modules`)
- Create: `apps/backend/internal/modules/approvals/handler.go`, `apps/backend/internal/modules/approvals/template_action.go`
- Modify: `apps/backend/internal/app/server.go` (wire service, register action, routes)
- Test: `apps/backend/internal/app/approvals_integration_test.go`

**Interfaces:**
- OpenAPI:
  - `createTemplate` security becomes `[{session: [templates.manage]}, {session: [templates.create]}, {apiKey: [templates.manage]}]`; new response `202` → `ApprovalRequestResponse` (`{data: ApprovalRequest}`) when approval is needed. Description says so in English (the docs pipeline renders it; six-language docs text is produced by the docs translations).
  - `createTemplateDraft`, `listTemplateDrafts`, `getTemplateDraft`, `deleteTemplateDraft` also accept `templates.create`.
  - `GET /approvals` `listApprovalRequests` (session `approvals.manage`, or any user for `?mine=true`), `GET /approvals/{approvalId}` `getApprovalRequest`, `POST /approvals/{approvalId}/decision` `decideApprovalRequest` body `{approve: bool, reason?: string}`, `POST /approvals/{approvalId}/cancel` `cancelApprovalRequest` (requester only), `GET /approval-policies` `listApprovalPolicies`, `POST /approval-policies` `createApprovalPolicy`, `DELETE /approval-policies/{policyId}` `deleteApprovalPolicy`. All `x-mobile: true` except decision and policies.
  - Schemas `ApprovalRequest {id, action_type, status, summary, requester {id, name}, reason?, decided_by?, decided_at?, created_at, result?}`, `ApprovalPolicy {id, action_type, subject_type, user?, role_key?}`.
- `template_action.go`: `type TemplateCreate struct{ submit func(ctx context.Context, p *principal.Principal, in api.CreateTemplateRequest) (api.Template, error) }` implementing `Action` with type `template.create`.

- [ ] **Step 1: Failing tests** (integration)
  - `TestManagerTemplateNeedsApproval`: manager posts a template → 202, request `pending`, no Meta call recorded by the fake Graph server.
  - `TestAdminApprovesThenSubmitted`: admin decides approve → request `approved`, fake Graph received the template, requester's `GET /approvals/{id}` shows `approved`.
  - `TestRejectedShowsReason`: reject with reason "Wrong category" → requester sees `rejected` and the reason.
  - `TestAlwaysAllowRoleSkips`: policy role `manager` → manager's post returns 201 directly.
  - `TestAgentCannotCreateTemplates`: plain agent → 403.
- [ ] **Step 2:** `nice -n 15 make api` → generated; `cd apps/backend && nice -n 15 go vet -tags integration ./internal/app/` fails until implemented.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `nice -n 15 go vet -tags integration ./internal/app/` clean; `nice -n 15 make api-check api-docs-check` clean.
- [ ] **Step 5:** Commit `feat(templates): template creation through company approval`.

### Task 5: Approval notifications, webhooks, MCP; six-language notification texts

**Files:**
- Modify: `apps/backend/internal/modules/notify/catalog.go` (`Def` gains `DE, ES, FR, IT Words`; `Render` picks by locale prefix, EN fallback), `apps/backend/internal/modules/webhooks/events.go`, `apps/backend/internal/modules/mcp/tools.go`
- Test: `apps/backend/internal/modules/notify/notify_test.go`, `apps/backend/internal/modules/webhooks/webhooks_test.go`, `apps/backend/internal/modules/mcp/catalogue_test.go`

**Interfaces:**
- Notify kinds `approval.requested` (to every active owner/admin) and `approval.decided` (to the requester), both in a new category `approvals` appended to `Categories`. Defaults: in-app + mobile push + e-mail on.
- `var SixLanguageKinds = []Kind{…}` — every kind added by this plan is appended here (Tasks 5, 23, 25, 31, 33, 35).
- Webhook types `approval.requested`, `approval.decided` (Extension `extensions.KeyWebhook`); payload `ApprovalData {approval_id, action_type, status, requester {id, name}, decided_by?, reason?}`.
- MCP tools in pack `templates`: `list_approval_requests` (`listApprovalRequests`), `get_approval_request`. Deciding is not a tool (a person decides).

- [ ] **Step 1: Failing tests**
  - `TestSixLanguageKindsComplete`: for each kind in `SixLanguageKinds`, all six `Words.Title` non-empty and `Render("de-DE", …)` ≠ `Render("en", …)` title.
  - `TestRenderFallsBackToEnglish`: an old kind with empty `DE` renders the EN title for `de`.
  - `TestApprovalWebhookTypesKnown`: `Known("approval.requested")` and `Known("approval.decided")` true.
  - `TestApprovalToolsReadOnly`: both tools bound, `ReadOnly()` true; no tool binds `decideApprovalRequest`.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/notify/ ./internal/modules/webhooks/ ./internal/modules/mcp/ -run 'SixLanguage|FallsBack|Approval'` → FAIL.
- [ ] **Step 3:** Implement (emit in `Request` and `Decide` transactions).
- [ ] **Step 4:** Same → PASS.
- [ ] **Step 5:** Commit `feat(approvals): notifications, webhooks and assistant tools`.

---

## Phase 2 — Departments schema, membership, roles, packages (D1, D23)

### Task 6: Schema — departments core

**Files:**
- Create: `apps/backend/migrations/<n>_departments.sql`, `apps/backend/queries/app/departments.sql`
- Generated: `apps/backend/internal/db/*`

**Interfaces:**
- Tables (all tenant-scoped, forced RLS):
  - `departments (id, tenant_id, name text 1..80, code text CHECK ~ '^[a-z0-9][a-z0-9_-]{1,31}$', description text ≤ 500, is_default bool DEFAULT false, assignment_mode text CHECK IN ('pool','round_robin','least_busy') DEFAULT 'pool', member_cap int NULL CHECK > 0, business_hours jsonb NULL, reopen_rule text CHECK IN ('window','same','reroute') DEFAULT 'window', reopen_days int DEFAULT 7 CHECK 1..365, ai_profile_id uuid NULL → ai_profiles ON DELETE SET NULL, rr_cursor uuid NULL, status text CHECK IN ('active','archived') DEFAULT 'active', archived_at, created_at, updated_at)`; unique `(tenant_id, code)`; partial unique `(tenant_id) WHERE is_default`.
  - `department_members (department_id, user_id → users ON DELETE CASCADE, role text CHECK IN ('lead','member'), created_at)`, pk `(department_id, user_id)`.
  - `department_settings (tenant_id pk, transfer_visibility text CHECK IN ('nobody','transferrer','old_department') DEFAULT 'transferrer', ai_threshold numeric(3,2) DEFAULT 0.70, setup_completed_at timestamptz NULL, ai_reply_choice text NULL CHECK IN ('on','off'), updated_at)`.
  - On `conversations`: `department_id uuid NULL` (FK, `ON DELETE SET NULL`), `routing_state text NOT NULL DEFAULT 'none' CHECK IN ('none','pending','placed')`, `routing_reason text NULL CHECK IN ('sticky','number','tag','ai','external','default','manual','transfer','campaign','archive')`, `routing_started_at`, `routed_at`; index `(department_id, last_message_at DESC, id DESC)`, partial index `WHERE routing_state = 'pending'`.
  - On `messages`: `department_id uuid NULL`; `BEFORE INSERT` trigger `messages_department_fill` copying the thread's `conversations.department_id` (D25).
  - `conversation_transfers (id, tenant_id, conversation_id, contact_id, kind text CHECK IN ('route','transfer','archive'), from_department_id NULL, to_department_id NULL, reason text, actor_type text CHECK IN ('user','api_key','system','automation','ai'), actor_id NULL, note text ≤ 2000, result text CHECK IN ('done','failed'), error_code text NULL, detail jsonb, created_at)`; index `(conversation_id, created_at)`, `(contact_id, created_at DESC)`.
  - `conversation_access_grants (id, tenant_id, conversation_id, user_id NULL, department_id NULL, transfer_id, created_at, revoked_at NULL)`; CHECK one of user/department; index `(user_id) WHERE revoked_at IS NULL`, `(department_id) WHERE revoked_at IS NULL`.
  - `template_departments (template_id → message_templates ON DELETE CASCADE, department_id, created_by, created_at)`, pk both.
  - On `campaigns`: `reply_department_id uuid NULL`, `reply_window_hours int NOT NULL DEFAULT 72 CHECK 1..720`.
  - Permissions: `departments.read`, `departments.manage`, `conversations.transfer`, `conversations.route` (API answer of the external classifier). Owner/admin: all; manager: `departments.read`, `conversations.transfer`; agent: `departments.read`, `conversations.transfer`.
- Queries (names fixed): `CreateDepartment`, `UpdateDepartment`, `GetDepartment`, `GetDepartmentByCode`, `ListDepartments (include_archived bool)`, `SetDefaultDepartment` (clears others, same statement), `GetDefaultDepartment`, `ArchiveDepartment`, `RestoreDepartment`, `DeleteDepartmentIfUnused` (deletes only when no conversation, transfer, message or ticket references it; returns rows affected), `ReplaceDepartmentMembers`, `ListDepartmentMembers`, `ListUserDepartmentIDs (user_id) uuid[]` (active departments only), `IsDepartmentLead`, `IsDepartmentMember`, `UserIsAnyLead`, `GetDepartmentSettings`, `UpsertDepartmentSettings`, `SetConversationDepartment (id, department_id, routing_state, routing_reason)`, `StartConversationRouting`, `InsertConversationTransfer`, `ListConversationTransfers`, `ListContactDepartmentHistory (contact_id, lim)`, `InsertAccessGrant`, `RevokeAccessGrants (conversation_id)`, `HasLiveAccessGrant (conversation_id, user_id, department_ids)`, `ListGrantUserIDs (conversation_id)` (users of user-grants plus members of department-grants), `BackfillMessageDepartments (conversation_id, since)`.

- [ ] **Step 1:** Migration (up/down) and queries.
- [ ] **Step 2:** `nice -n 15 make sqlc && nice -n 15 make migrations-lint`; `cd apps/backend && nice -n 15 go build ./... && nice -n 15 go vet -tags integration ./internal/platform/database/` → clean.
- [ ] **Step 3:** Add to `tenancy_integration_test.go` `TestRowLevelSecurityIsolatesTenants` one assertion per new table family: tenant B cannot read A's `departments` row nor insert a `department_members` row pointing at A's department (compile only locally).
- [ ] **Step 4:** Commit `feat(departments): schema for departments, routing state, transfers and grants`.

### Task 7: Extension package manifests and privacy declarations

**Files:**
- Create: `extensions/departments/{extension.yaml,privacy.yaml,CHANGELOG.md,assets/icon.svg,locales/{tr,en,de,es,fr,it}.json,docs/{tr,en,de,es,fr,it}/guide.md}`; same set for `departments-tickets`, `departments-notes`, `departments-sla`, `mcp-departments`, `mcp-tickets`
- Create: `apps/backend/internal/modules/departments/lifecycle.go` (registration only; behaviour in Task 37)
- Test: `make extensions-check`; `apps/backend/internal/modules/departments/manifest_test.go`

**Interfaces:**
- Manifests: `kind: addon`, `runtime: builtin`, `publisher: messora`, `pricing: [{id: free, model: free}]` (price/trial fields empty — admin matrix sets **Dahil**); `requires`: tickets/notes/sla → `[departments]`; `mcp-departments` → `[mcp, departments]`; `mcp-tickets` → `[mcp, departments-tickets]`. Package grouping per the core's package field.
- `settings` declared for Market display with `sensitive`: `classifier_url` (true), `classifier_secret` (true), `classifier_send_phone` (true); `default_department`, `routing_order`, `assignment_mode`, `member_cap`, `sla_targets`, `reopen_rule`, `transfer_visibility` (false).
- `privacy.yaml` (`departments`): flows `message_text_to_ai_provider` (destination: Messora platform keys → listed sub-processors; own key → customer_chosen), `routing_request_to_classifier` (data: message text/type, conversation, contact id/name/phone (switchable)/tags/custom fields/language, previous departments, department list; destination customer_chosen); `stored_by_messora`: departments, memberships, routing rules, classifier secret (encrypted), classifier call log (30 days), presence history, transfer log; `not_done` list. Tickets/notes/SLA declare what they store; MCP packs declare data sent to the connected AI app (customer_chosen).
- `lifecycle.go`: `func Register(ext ExtensionHooks, s *Service)` where `type ExtensionHooks interface{ OnStateChange(key string, fn func(ctx context.Context, tx pgx.Tx, active bool) error) }`.

- [ ] **Step 1: Failing test** `TestManifestsDeclareSixLocales`: for each of the six extension dirs, every locale key used in `extension.yaml` and `privacy.yaml` exists in all six `locales/*.json`, and `docs/<lang>/guide.md` exists for all six.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/departments/ -run Manifests` → FAIL.
- [ ] **Step 3:** Write the files.
- [ ] **Step 4:** Test PASS; `nice -n 15 make extensions-check` → clean.
- [ ] **Step 5:** Commit `feat(departments): Departmanlar extension package manifests and privacy declarations`.

### Task 8: Departments service and API — CRUD, members, lead rules, settings

**Files:**
- Create: `apps/backend/internal/modules/departments/{departments.go,members.go,settings.go,handler.go}`
- Modify: `packages/openapi/openapi.yaml`, `apps/backend/internal/app/server.go`
- Test: `apps/backend/internal/modules/departments/departments_test.go`, `apps/backend/internal/app/departments_integration_test.go`

**Interfaces:**
- `departments.Service`: `New(pool *pgxpool.Pool, gate Gate, log *slog.Logger) *Service`; `Mode(ctx context.Context) (bool, error)` (Departments mode, cached per request context); `List(ctx, p, includeArchived bool) ([]Department, error)`; `Create(ctx, p, in Input) (Department, error)`; `Update(ctx, p, id uuid.UUID, in Input) (Department, error)`; `SetMembers(ctx, p, id uuid.UUID, members []Member) error`; `Settings(ctx) (Settings, error)`; `UpdateSettings(ctx, p, in SettingsInput) (Settings, error)`; `SetDefault(ctx, p, id uuid.UUID) error`.
- Rules: owner/admin (`departments.manage`) manage all; a lead may update their department's name/description/assignment/cap/hours/reopen rule and members (not `is_default`, not archive, not roles above lead); others 403. A lead cannot remove the last lead of a department.
- Identity extender (Task 3) registered here: `LeadPermissions` returns `["templates.create"]` when `Mode` is true and `UserIsAnyLead`.
- OpenAPI (all `x-messora-extension: departments`, tag `departments`, `x-mobile: true` for reads): `GET/POST /departments` (`listDepartments`, `createDepartment`), `GET/PATCH /departments/{departmentId}` (`getDepartment`, `updateDepartment`), `PUT /departments/{departmentId}/members` (`setDepartmentMembers`), `GET/PATCH /departments/settings` (`getDepartmentSettings`, `updateDepartmentSettings`), `POST /departments/{departmentId}/default` (`setDefaultDepartment`). Schemas `Department {id, name, code, description, is_default, assignment_mode, member_cap, business_hours, reopen_rule, reopen_days, ai_profile_id, status, member_count, my_role?}`, `DepartmentMember {user {id, name}, role, status?, open_count?}`, `DepartmentRef {id, name, code}`. API-key scopes `departments.read` / `departments.manage`.
- Webhooks `department.created|updated|archived` (Extension: departments + webhook) emitted in the same transactions.

- [ ] **Step 1: Failing tests**
  - Unit `TestLeadCannotChangeDefaultOrArchive`, `TestLastLeadCannotBeRemoved`, `TestCodeValidation` (`"Sales"` → validation error on `code`; `"sales_tr"` ok).
  - Integration `TestDepartmentsRequireExtension`: extension not installed → `GET /departments` 403 `EXTENSION_NOT_ACTIVE`; installed → 200.
  - Integration `TestLeadGetsTemplateCreate`: lead after setup → `GET /me` permissions contain `templates.create`; after uninstall → absent.
  - Integration `TestDepartmentEndpointsWithAPIKey`: key with `departments.read`, Public API inactive → 403 `EXTENSION_NOT_ACTIVE` (`extension: public-api`).
- [ ] **Step 2:** `nice -n 15 make api`; `cd apps/backend && nice -n 15 go test ./internal/modules/departments/ -run 'Lead|LastLead|Code'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Unit PASS; `nice -n 15 go vet -tags integration ./internal/app/` clean; `nice -n 15 make api-check api-docs-check mobile-api-check` clean.
- [ ] **Step 5:** Commit `feat(departments): departments, members, leads and settings API`.

---

## Phase 3 — One visibility rule (D26, D10, D22 safety)

### Task 9: `Viewer` and the SQL predicate (list, load, changed-since, widget, ops)

**Files:**
- Create: `apps/backend/internal/modules/conversations/visibility.go`
- Modify: `apps/backend/queries/app/conversations.sql` (`ListConversations` ~:57, `ListConversationsChangedSince` ~:142), `conversations.go` (`Visible`, `load`, `CanRead`, `ChangedSince`, `Filter.params`, `change` requires full access), `apps/backend/internal/modules/mobileapp/widget.go:79`, `apps/backend/internal/modules/ops/ops.go:169`, `ops/handler.go:176`
- Test: `apps/backend/internal/modules/conversations/visibility_test.go`

**Interfaces:**
- `type Viewer struct { UserID uuid.UUID; SeesAll, CanRead, DeptMode bool; Departments []uuid.UUID }`
- `func (s *Service) ViewerFor(ctx context.Context, q *db.Queries, p *principal.Principal) (Viewer, error)` — `DeptMode` from `SetDepartmentsMode(func(ctx context.Context) (bool, error))` (installed by departments wiring; nil = false).
- `type Access int` with `AccessNone`, `AccessReadOnly`, `AccessFull`; `func (v Viewer) Access(c db.Conversation, grant bool) Access`:
  - `SeesAll` → Full. `!CanRead` → None. Assigned to viewer → Full.
  - `!DeptMode` → today's rule (unassigned or own → Full).
  - `DeptMode`: `routing_state='pending'` → None; department ∈ `Departments` → Full; `len(Departments)==0` ∧ unassigned ∧ no department → Full; `grant` → ReadOnly; else None.
- `Visible(p, assignee)` is replaced by `(s *Service) access(ctx, q, p, c) (Access, error)`; `load(ctx, q, p, id, need Access)`; writes (`Reply`, `Assign`, `SetStatus`, `AddNote`, `HandOff`, …) need `AccessFull`, reads `AccessReadOnly`.
- SQL params added to both queries: `@dept_mode::bool`, `@my_departments::uuid[]`; predicate replaces `(@see_all OR c.assignee_id IS NULL OR c.assignee_id = @viewer_id)` with:
  `(@see_all OR c.assignee_id = @viewer_id OR (NOT @dept_mode AND c.assignee_id IS NULL) OR (@dept_mode AND c.routing_state <> 'pending' AND (c.department_id = ANY(@my_departments) OR (cardinality(@my_departments) = 0 AND c.assignee_id IS NULL AND c.department_id IS NULL) OR EXISTS (SELECT 1 FROM conversation_access_grants g WHERE g.conversation_id = c.id AND g.revoked_at IS NULL AND (g.user_id = @viewer_id OR g.department_id = ANY(@my_departments))))))`
- `Filter` gains `DepartmentID *uuid.UUID` (`department_id` query param on `listConversations`) and `Routing bool` (read_all only).
- List rows gain `department_id`, `department_name`, `routing_state`, `routing_reason`; API `Conversation` gains `department?: DepartmentRef`, `routing_state`, `routing_reason`, `access: full|read_only` — present only in Departments mode (D20).

- [ ] **Step 1: Failing tests** (unit, table-driven `TestViewerAccess`):
  - read_all → Full for pending, other department, no department.
  - Member of A: A conversation Full; B conversation None; B conversation assigned to them Full; B with grant ReadOnly; pending None.
  - No-department user in mode: unassigned no-department Full; unassigned department-A None; assigned to them in A Full.
  - Not in mode: unassigned Full, assigned to other None (today's rule).
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/conversations/ -run ViewerAccess` → FAIL.
- [ ] **Step 3:** Implement; `nice -n 15 make sqlc api`.
- [ ] **Step 4:** PASS; existing `conversations_test.go` PASS; `nice -n 15 go vet -tags integration ./internal/app/` clean.
- [ ] **Step 5:** Commit `feat(conversations): one visibility rule with departments and read-only grants`.

### Task 10: Realtime — department channels and grant audiences

**Files:**
- Modify: `apps/backend/internal/modules/realtime/{channels.go,events.go,sync.go,tokens.go}`, `apps/backend/internal/modules/conversations/conversations.go` (publish calls), `internal/app/server.go` (access wiring)
- Test: `apps/backend/internal/modules/realtime/realtime_test.go`, `routing_test.go`

**Interfaces:**
- `func DepartmentChannel(id uuid.UUID) string` → `"inbox:department:<id>"`.
- `ConversationEvent` gains `DepartmentID *uuid.UUID json:"department_id"`, `RoutingState string json:"routing_state"`.
- `func ConversationChannelsFor(c db.Conversation, deptMode bool, grantees []uuid.UUID) []string`:
  - always `InboxChannel`, `ConversationChannel(c.ID)`;
  - pending routing → nothing else;
  - assigned → `PersonalChannel(assignee)`; else department set and mode → `DepartmentChannel(dept)`; else `UnassignedChannel`;
  - plus `DepartmentChannel(dept)` when assigned and in mode (members see their department's assigned items), plus `PersonalChannel(g)` per grantee.
- `PublishConversationChangeFor(ctx, tx, before, after db.Conversation, deptMode bool, grantees []uuid.UUID) error` — previous audience channels (old department, old assignee, revoked grantees) get the new state once so clients drop it. `ConversationChannels`/`PublishConversationChange` stay as the non-mode wrappers.
- `type DepartmentAccess func(ctx context.Context, p *principal.Principal, id uuid.UUID) (bool, error)`; `authorize` accepts `inbox:department:<uuid>` for read_all or a member; `inbox:unassigned` in mode only for users with no department (needs `ModeCheck func(ctx) bool` and `MemberOfAny func(ctx, p) (bool, error)` on the issuer: `(*Issuer).WithDepartments(access DepartmentAccess, mode func(ctx context.Context) bool, inAny func(ctx context.Context, p *principal.Principal) (bool, error)) *Issuer`).
- `ConversationScope` gains `Department *uuid.UUID`; `Sync` maps `inbox:department:<id>`.

- [ ] **Step 1: Failing tests**
  - `TestChannelsPendingOnlyInboxAll`: pending conversation → exactly `[inbox:all, conversation:<id>]`.
  - `TestChannelsDepartmentUnassigned`: dept A, unassigned → contains `inbox:department:A`, not `inbox:unassigned`.
  - `TestTransferNotifiesOldDepartment`: before dept A, after dept B → channels include `inbox:department:A` and `inbox:department:B`.
  - `TestAuthorizeDepartmentChannel`: member of A → A allowed, B `ErrChannelForbidden`; read_all → both.
  - `TestUnassignedChannelRefusedForMemberInMode`.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/realtime/ -run 'Channels|Transfer|AuthorizeDepartment|UnassignedChannel'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS (old tests too).
- [ ] **Step 5:** Commit `feat(realtime): department inbox channels`.

### Task 11: Search — department and reader filters

**Files:**
- Modify: `apps/backend/internal/modules/search/{docs.go,engine.go,service.go,relay.go}`
- Test: `apps/backend/internal/modules/search/search_test.go`

**Interfaces:**
- Conversation and message docs gain `department` (`"none"`, `"pending"` or the UUID) and `readers` (grantee user IDs, members of department grants expanded at index time); filterable attributes `department`, `readers` added (index settings update path of `engine.go`).
- `visibility(p, k, v conversations.Viewer) []string`:
  - read_all → none;
  - not in mode → today's filter;
  - member → `assignee = "<me>" OR department IN [<mine>] OR readers = "<me>"` and `department != "pending"`;
  - no-department user in mode → `assignee = "<me>" OR (assignee = "none" AND department = "none")`.
- Route, transfer, archive and grant changes re-queue the conversation and its messages through the existing relay (`relay.go`).

- [ ] **Step 1: Failing tests** `TestVisibilityFilterDepartmentMember`, `TestVisibilityFilterNoDepartment`, `TestVisibilityFilterOutsideMode` asserting the exact filter strings above.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/search/ -run VisibilityFilter` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(search): department-aware visibility`.

### Task 12: Push previews, mentions, cross-surface isolation test

**Files:**
- Modify: `apps/backend/internal/modules/notify/{mobilepush.go,service.go}` (web push sender too), `apps/backend/internal/modules/conversations/notify.go` (`notifyMentions` uses `Viewer.Access`)
- Test: `apps/backend/internal/modules/notify/notify_test.go`, `apps/backend/internal/app/departments_visibility_integration_test.go`

**Interfaces:**
- `notify.Service.SetConversationCheck(fn func(ctx context.Context, userID, conversationID uuid.UUID) (bool, error))`; `HandleMobilePush` and web push: when `n.Data["conversation_id"]` is set and `fn` → false, send `neutral(locale)` title/body and drop `path`/`url` to `/inbox` (D22). Conversations service provides `CanUserRead(ctx, userID, conversationID uuid.UUID) (bool, error)` (loads `MemberPrincipal`, `Access ≥ ReadOnly`).
- `notifyMentions`: a mentioned user is notified only if `Access ≥ ReadOnly`.

- [ ] **Step 1: Failing tests**
  - Unit `TestPushWithoutAccessIsNeutral`: check returns false, previews on → title/body equal `neutral("tr")`.
  - Integration `TestDepartmentIsolationAcrossSurfaces` (Review Focus 1): tenant in mode; Sales member S, Support conversation X →
    `GET /conversations` excludes X; `GET /conversations/{X}` 404; `GET /realtime/sync?channel=inbox:department:<support>` 403; subscription token for `conversation:X` refused; `GET /search?q=<contact>` has no X; MCP `tools/call list_conversations` (S's `mca_` token) excludes X and `read_conversation` X → tool error `NOT_FOUND`; a note on X mentioning S → no notification for S; after transfer of X to Support from Sales with policy `transferrer` by S → S gets `access: read_only` and reply → 404/403.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/notify/ -run PushWithoutAccess` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Unit PASS; `nice -n 15 go vet -tags integration ./internal/app/` clean.
- [ ] **Step 5:** Commit `feat(notify): previews and mentions follow conversation visibility`.

---

## Phase 4 — Routing pipeline (D4–D6, D21, D25, D27)

### Task 13: Messaging routing hook and deferred inbound

**Files:**
- Modify: `apps/backend/internal/modules/messaging/{conversation.go,webhook.go,messaging.go}`
- Test: `apps/backend/internal/modules/messaging/routing_hook_test.go` (unit with a fake hook), `apps/backend/internal/app/routing_integration_test.go`

**Interfaces:**
- `recordNew(...) (db.Conversation, threadState, error)` with `type threadState struct{ Reopened bool; PrevClosedAt *time.Time }`.
- `type RoutingInput struct { Reopened bool; PrevClosedAt *time.Time; NewContact bool }`
- `type RoutingHook func(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, m db.Message, in RoutingInput) (deferred bool, err error)`; `(*Service).SetRoutingHook(h RoutingHook)`.
- In `handleInbound` (webhook.go ~:521): the hook runs right after `recordNew`, before `trigger.Emit(MessageReceived/NewContact)`, `engagementTriggers` and `inboundHook`; when `deferred`, those three are skipped for this message (consent, campaign hooks and `message.received` webhook still run).
- `(*Service).ResumeInbound(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, messageIDs []uuid.UUID, newContact bool) error` — emits the skipped triggers and calls `inboundHook` for each message in order, idempotent by the existing trigger keys (`msg:<wamid>`).
- `TypeRoute = "departments:route"` payload `RoutePayload{ConversationID, MessageID uuid.UUID; NewContact bool}` (defined in departments, Task 14).

- [ ] **Step 1: Failing tests**
  - Unit `TestDeferredSkipsTriggersAndAI`: fake hook returns true → no outbox `automation:evaluate`, inbound hook not called; `message.received` webhook still recorded.
  - Unit `TestResumeInboundEmitsOnce`: resume twice for the same message → one evaluate task (trigger key dedupe).
  - Unit `TestHookSeesReopen`: closed thread + inbound → `in.Reopened` true and `PrevClosedAt` = old `closed_at`.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/messaging/ -run 'Deferred|ResumeInbound|HookSeesReopen'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS; whole messaging package tests PASS.
- [ ] **Step 5:** Commit `feat(messaging): routing hook defers inbound automations and AI`.

### Task 14: Router — campaign, sticky/reopen, number, tag, default; `conversation.routed`

**Files:**
- Create: `apps/backend/internal/modules/departments/{router.go,methods.go}`, `apps/backend/queries/app/department_routing.sql`, `apps/backend/migrations/<n>_department_routing.sql`
- Modify: `apps/backend/internal/app/{server.go,worker.go}`, `apps/backend/internal/modules/webhooks/events.go`, `packages/openapi/openapi.yaml`
- Test: `apps/backend/internal/modules/departments/router_test.go`

**Interfaces:**
- Tables: `department_routing_methods (tenant_id, method text CHECK IN ('number','tag','ai','external'), position int, enabled bool DEFAULT false, updated_at)`, pk `(tenant_id, method)`; `department_number_rules (tenant_id, phone_number_id, department_id)` pk `(tenant_id, phone_number_id)`; `department_tag_rules (tenant_id, tag_id, department_id, position)` pk `(tenant_id, tag_id)`. Queries `ListRoutingMethods`, `ReplaceRoutingMethods`, `ListNumberRules`, `ReplaceNumberRules`, `ListTagRules`, `ReplaceTagRules`, `DepartmentForNumber`, `DepartmentForContactTags (contact_id)` (first by rule position), `LatestCampaignReplyDepartment (contact_id, phone_number_id)` (outbound message with `campaign_id` whose campaign has `reply_department_id` and `now() < sent + reply_window_hours`).
- `type RouteInput struct { Conversation db.Conversation; Message db.Message; Contact db.Contact; Reopened bool; PrevClosedAt *time.Time; Departments []db.Department }`
- `type Decision struct { DepartmentID uuid.UUID; Assignee *uuid.UUID; Note, Reason string; Detail map[string]any }`
- `type Method interface { Kind() string; Place(ctx context.Context, q *db.Queries, in RouteInput) (Decision, bool, error) }` — `bool` = matched; an error means "fall through" and is recorded in `Detail`.
- `type Router struct` with `NewRouter(s *Service, methods ...Method) *Router`; `HandleInbound` (the `messaging.RoutingHook`); `HandleRoute(ctx context.Context, raw []byte) error` (task `departments:route`); `place(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, d Decision) (db.Conversation, error)`.
- `HandleInbound` order (synchronous, in-tx, no network): not in mode → `false`. Conversation already `pending` → `true` (message joins the running route). Campaign rule (D21) → place, reason `campaign`. Open with department → `false` (keeps it). Reopened with department: rule `same`, or `window` and `PrevClosedAt` within `reopen_days` → place same, reason `sticky`. Otherwise mark `pending` (`StartConversationRouting`), write outbox `departments:route` and `departments:route_cap` (Task 15) → `true`.
- `HandleRoute`: chain by `position` over enabled methods (number → tag → ai → external by default), then the default department (reason `default`); `place` sets department, `routing_state='placed'`, reason, `routed_at`, writes a `conversation_transfers` row `kind='route'` with `detail` (tried methods and outcomes), backfills `messages.department_id` from `routing_started_at`, publishes realtime, emits webhook `conversation.routed` (`{conversation, department, routing_reason, detail}`), runs assignment (Task 26), then `msg.ResumeInbound` for inbound messages since `routing_started_at` unless the cap already resumed them. A conversation no longer `pending` (placed by watchdog or answer) → no-op.
- OpenAPI: `GET/PUT /departments/routing` (`getDepartmentRouting`, `updateDepartmentRouting`) body `{methods: [{method, enabled}], number_rules: [{phone_number_id, department_id}], tag_rules: [{tag_id, department_id}], ai_threshold}`; webhook schema `ConversationRoutedEvent`; `Campaign` and the campaign create/update bodies gain `reply_department_id?` and `reply_window_hours` (1–720, default 72), accepted only in Departments mode (422 `extension_inactive` otherwise).

- [ ] **Step 1: Failing tests** (unit with a pgx fake or the `db.Querier` fake used by conversations tests)
  - `TestCampaignReplyWinsOverSticky`: conversation in Support, campaign reply to Sales within 72 h → Sales, reason `campaign`.
  - `TestReopenWithinWindowSticks` / `TestReopenAfterWindowReroutes` (N=7: closed 3 days ago → same, 9 days → pending).
  - `TestChainFirstMatchWins`: number rule → Sales, tag rule → Support → Sales, reason `number`.
  - `TestNoMatchGoesDefault`: nothing matches → default, reason `default`, detail lists tried methods.
  - `TestPlaceIsIdempotent`: second `HandleRoute` on a placed conversation → no new transfer row.
- [ ] **Step 2:** `nice -n 15 make sqlc api`; `cd apps/backend && nice -n 15 go test ./internal/modules/departments/ -run 'CampaignReply|Reopen|Chain|NoMatch|PlaceIsIdempotent'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS; `nice -n 15 go vet -tags integration ./internal/app/` clean.
- [ ] **Step 5:** Commit `feat(departments): routing chain with campaign and sticky rules`.

### Task 15: Reply cap and routing deadline (never homeless)

**Files:**
- Modify: `apps/backend/internal/modules/departments/router.go`, `apps/backend/internal/app/worker.go`
- Test: `apps/backend/internal/modules/departments/router_deadline_test.go`

**Interfaces:**
- Constants: `RoutingReplyCap = 15 * time.Second`, `RoutingSlack = 30 * time.Second`, `RouteDeadline(cfg) = max(wait of external webhook mode if enabled, 10 s) + RoutingSlack`.
- `HandleReplyCap(ctx, raw []byte) error` (task `departments:route_cap`, delay `RoutingReplyCap`): still pending → `msg.ResumeInbound` (automations see no department; the AI uses the number's profile, D9) and mark `detail.resumed_at`; later placement does not resume again.
- `HandleRouteDeadline(ctx, raw []byte) error` (task `departments:route_deadline`, delay `RouteDeadline`): still pending → place in default with reason `default`, `detail.timed_out = true`.
- Worker crash: the deadline task is written in the same transaction as `pending`, so a lost `departments:route` task still ends at the deadline.

- [ ] **Step 1: Failing tests**
  - `TestReplyCapResumesInbound` (Review Focus 2): pending after cap → `ResumeInbound` called once with the burst's message IDs; after placement no second call.
  - `TestRouteDeadlinePlacesInDefault` (Review Focus 2): route task never runs → deadline places in default, transfer row `detail.timed_out = true`.
  - `TestDeadlineNoopWhenPlaced`.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/departments/ -run 'ReplyCap|RouteDeadline|DeadlineNoop'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(departments): reply cap and routing deadline`.

### Task 16: Setup completion and install backfill (D27)

**Files:**
- Create: `apps/backend/internal/modules/departments/backfill.go`
- Modify: `packages/openapi/openapi.yaml`, `departments/handler.go`, `apps/backend/queries/app/department_routing.sql`
- Test: `apps/backend/internal/modules/departments/backfill_test.go`, `apps/backend/internal/app/departments_integration_test.go`

**Interfaces:**
- `POST /departments/setup/complete` `completeDepartmentSetup` (`departments.manage`) body `{default_department_id, ai_reply: "on"|"off"}` → `{data: {placed: int, by_reason: {number, tag, default: int}}}`; refused with 422 when no active default department.
- `func (s *Service) Backfill(ctx context.Context) (BackfillResult, error)` — batches of 500 open conversations with `department_id IS NULL` (query `ListUnplacedOpenConversations (after_id, lim)`), number → tag → default only (never AI, never external), reason per method, transfer rows `kind='route'`, `detail.backfill = true`; closed conversations untouched. Runs as task `departments:backfill` (idempotent; the endpoint returns counts of the first synchronous batch and the rest continues in the task; the wizard polls `GET /departments/setup` `getDepartmentSetup` → `{completed_at, backfill: {pending, placed}}`).

- [ ] **Step 1: Failing tests**
  - Unit `TestBackfillNeverUsesAI`: AI and external methods enabled → never called; unmatched → default.
  - Unit `TestBackfillSkipsClosed`.
  - Integration `TestSetupCompleteEntersMode`: before completion members see today's inbox; after, D26 rule applies and open conversations have departments.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/departments/ -run Backfill` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS; `nice -n 15 go vet -tags integration ./internal/app/` clean.
- [ ] **Step 5:** Commit `feat(departments): setup completion and backfill of open conversations`.

---

## Phase 5 — AI routing, AI access gate, department profiles (D8, D9, D24)

### Task 17: AI access gate, purpose `route`, usage lines

**Files:**
- Create: `apps/backend/migrations/<n>_ai_route_usage.sql`
- Modify: `apps/backend/internal/modules/ai/{ai.go,usage.go,settings.go}`, `apps/backend/queries/app/ai.sql`, `packages/openapi/openapi.yaml` (`getAIUsageSummary` `group_by` enum + `department`; totals + `unsure_count`)
- Test: `apps/backend/internal/modules/ai/access_test.go`, `usage` tests

**Interfaces:**
- Migration: `ai_usage_purpose_check` re-created with `'route'` added (same `NOT VALID` + `VALIDATE` pattern as `00051_ai_assistant.sql`); `ai_usage.department_id uuid NULL`, `ai_usage.route_outcome text NULL CHECK IN ('matched','unsure','invalid')`.
- `ai.PurposeRoute = "route"`; `Call` gains `DepartmentID *uuid.UUID`.
- `type AccessState struct { OK bool; Reason string }` with reasons `extension_inactive`, `ai_off`, `no_channel`, `no_credits`, `key_failed`; `func (s *Service) Access(ctx context.Context) (AccessState, error)` — `ai-agents` active (via `SetExtensionGate(func(ctx context.Context, key string) (bool, error))`), `Settings.Enabled`, a default provider/model resolvable (own key or Messora AI with credits available).
- Usage: `group_by=department` and `purpose=route` filters; `UsageSummary` totals gain `unsure_count`.
- One admin notification `ai.access_lost` (six languages) on the first transition OK → not OK per day (Redis key `tenant.GlobalRedisKey("ai:access:lost:"+day)`).

- [ ] **Step 1: Failing tests** `TestAccessNeedsExtension`, `TestAccessAIOff`, `TestAccessNoCredits` (Messora AI, zero credits → `no_credits`), `TestUsageGroupByDepartment` (rows with department labels from department names).
- [ ] **Step 2:** `nice -n 15 make sqlc api`; `cd apps/backend && nice -n 15 go test ./internal/modules/ai/ -run 'Access|GroupByDepartment'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(ai): AI access gate and routing usage purpose`.

### Task 18: AI routing method

**Files:**
- Create: `apps/backend/internal/modules/departments/aimethod.go`, `apps/backend/internal/modules/ai/route.go`
- Test: `apps/backend/internal/modules/departments/aimethod_test.go`, `apps/backend/internal/modules/ai/route_test.go`

**Interfaces:**
- `ai.RouteInput{ ConversationID, ContactID uuid.UUID; Messages []Message; Departments []RouteDepartment{ID uuid.UUID; Code, Name, Description string}; Language Language }`; `ai.RouteResult{ DepartmentCode string; Confidence float64; UsageID *uuid.UUID }`; `func (s *Service) Route(ctx context.Context, in RouteInput) (RouteResult, error)` — company default provider/model (D8, no own choice), JSON schema `{department: enum(codes) | "unsure", confidence: 0..1}`, purpose `route`, timeout 8 s.
- `departments.AIMethod` (`Kind() = "ai"`): skipped (not an error) when `Access` not OK; matched when code known and `confidence ≥ ai_threshold`; writes `route_outcome` (`matched`/`unsure`/`invalid`) and `department_id` on the usage row.

- [ ] **Step 1: Failing tests** `TestAIMethodBelowThresholdFallsThrough` (0.5 < 0.7 → not matched, outcome `unsure`), `TestAIMethodUnknownCodeInvalid`, `TestAIMethodSkippedWithoutAccess` (no `Route` call), `TestRouteUsesCompanyDefault` (fake provider receives company default model).
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/departments/ ./internal/modules/ai/ -run 'AIMethod|RouteUses'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(departments): AI routing through the company's AI`.

### Task 19: Department AI profiles

**Files:**
- Modify: `apps/backend/internal/modules/ai/profiles.go` (`ProfileForDepartment`), `apps/backend/internal/modules/conversations/aireply.go` (`availability`), `apps/backend/queries/app/ai.sql`, `departments/departments.go` (`ai_profile_id` validation)
- Test: `apps/backend/internal/modules/conversations/aireply_department_test.go`

**Interfaces:**
- `func (s *Service) ProfileForDepartment(ctx context.Context, departmentID uuid.UUID) (Profile, error)` (ErrNotFound when none).
- `availability`: in Departments mode with `Access` OK → department profile, else number profile (`ProfileForNumber`), else none. Setting `ai_profile_id` on a department without AI access → 422 `ai_access_required`.
- Pending conversations: `OnInbound` is not reached (deferred, Task 13); after the cap the number's profile answers.

- [ ] **Step 1: Failing tests** `TestDepartmentProfileWins`, `TestFallsBackToNumberProfile`, `TestNoProfileWithoutAccess` (department profile set, access lost → no AI turn scheduled).
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/conversations/ -run 'DepartmentProfile|FallsBackToNumber|NoProfileWithoutAccess'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(ai): department AI profiles`.

---

## Phase 6 — External classifier (D7)

### Task 20: Direct-answer mode, signature, circuit breaker, call log

**Files:**
- Create: `apps/backend/migrations/<n>_department_classifier.sql`, `apps/backend/internal/modules/departments/classifier.go`, `apps/backend/queries/app/department_classifier.sql`
- Modify: `packages/openapi/openapi.yaml`
- Test: `apps/backend/internal/modules/departments/classifier_test.go`

**Interfaces:**
- Tables: `department_classifier (tenant_id pk, url text, secret_sealed bytea, prev_secret_sealed bytea NULL, prev_secret_expires_at NULL, mode text CHECK IN ('direct','webhook') DEFAULT 'direct', timeout_ms int DEFAULT 3000 CHECK 500..5000, wait_seconds int DEFAULT 60 CHECK 10..300, send_phone bool DEFAULT true, contact_fields text[] DEFAULT '{}', breaker_failures int DEFAULT 0, breaker_open_until NULL, updated_at)`; `department_classifier_calls (id, tenant_id, conversation_id NULL, mode, test bool, latency_ms int, outcome text CHECK IN ('ok','timeout','http_error','invalid_json','unknown_department','breaker_open','late','not_member'), http_status int NULL, department_id NULL, created_at)`, index `(created_at DESC)`; retention job deletes rows older than 30 days (log only).
- `type ClassifierRequest struct` — JSON fields exactly per D7: `messages [{id, text, type, media_type}]`, `conversation {id, receiving_number, reopened, last_closed_at}`, `contact {id, name, phone?, tags, custom_fields, language}`, `previous_departments [{department {id, code, name}, from, to}]`, `departments [{id, code, name}]`.
- `type ClassifierAnswer struct { Department string json:"department"; Assignee string json:"assignee,omitempty"; Note string json:"note,omitempty" }`; `func ParseAnswer(raw []byte, depts []db.Department, members func(uuid.UUID) []db.DepartmentMember) (Decision, string /*outcome*/, error)` — department by code or id; assignee by user id or e-mail, kept only if member (else outcome stays `ok`, assignee dropped, `detail.assignee_ignored`).
- `ExternalMethod` (`Kind() = "external"`), direct mode: POST via the SSRF-safe client (`internal/platform/safehttp`), headers `Messora-Signature: t=…,v1=…` from `webhooks.Sign(secret, ts, body, prevSecret…)`, `Content-Type: application/json`; timeout `timeout_ms`. Breaker: 5 consecutive failures → open 5 minutes (`breaker_open`), one admin notification `classifier.unavailable` per opening (six languages); success resets.
- OpenAPI (`departments.manage`, never MCP tools): `GET/PUT /departments/classifier` (`getDepartmentClassifier`, `updateDepartmentClassifier`; secret never returned, only `secret_set` and `secret_preview` last 4), `POST /departments/classifier/rotate-secret` (`rotateDepartmentClassifierSecret` → new secret once, previous valid 24 h), `GET /departments/classifier/calls` (`listDepartmentClassifierCalls`).

- [ ] **Step 1: Failing tests** (`httptest` server)
  - `TestClassifierTimeoutFallsThrough` (Review Focus 2): server sleeps 4 s, timeout 3 s → not matched, outcome `timeout`, latency logged; chain reaches default.
  - `TestClassifierBadJSONAndUnknownDepartment` → outcomes `invalid_json`, `unknown_department`.
  - `TestClassifierAssigneeMustBeMember` → decision without assignee, `detail.assignee_ignored`.
  - `TestClassifierSignatureVerifies`: `webhooks.Verify(secret, header, body, 5*time.Minute, now)` true; during rotation, verifying with the previous secret also true.
  - `TestBreakerOpensAfterFive`: 5 failures → 6th call not made, outcome `breaker_open`; one notification.
  - `TestPhoneOmittedWhenSwitchedOff`.
- [ ] **Step 2:** `nice -n 15 make sqlc api`; `cd apps/backend && nice -n 15 go test ./internal/modules/departments/ -run 'Classifier|Breaker|PhoneOmitted'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(departments): external classifier direct mode`.

### Task 21: Webhook → API mode and `POST /conversations/{id}/route`

**Files:**
- Modify: `departments/classifier.go`, `departments/router.go`, `apps/backend/internal/modules/webhooks/events.go`, `packages/openapi/openapi.yaml`
- Test: `apps/backend/internal/app/routing_integration_test.go`

**Interfaces:**
- Webhook type `conversation.routing_requested` (Extension: departments + webhook) with the `ClassifierRequest` body plus `answer_before` (RFC 3339).
- Webhook mode: `ExternalMethod.Place` emits the event, stores `detail.waiting_since`, and returns `ErrAwaitAnswer`; the router keeps the conversation `pending`, schedules `departments:route_resume` at `wait_seconds`; resume continues the chain after `external` (logged `timeout`).
- Mode needs `webhooks` and `public-api` active; otherwise the method is skipped with `detail.reason = "extension_inactive"` and the settings screen shows it disabled.
- `POST /conversations/{conversationId}/route` `routeConversation` (session or apiKey scope `conversations.route`, `x-messora-extension: departments`) body `ClassifierAnswer` → 200 `{data: {conversation, routing_reason: "external"}}`; 409 `ROUTING_NOT_PENDING` when already placed (logged `late`); 422 `unknown_department`.

- [ ] **Step 1: Failing tests** (integration) `TestWebhookModeAnswerPlaces`, `TestWebhookModeLateAnswerConflicts` (resume placed it in default → answer 409, call log `late`), `TestWebhookModeNeedsWebhookExtension`.
- [ ] **Step 2:** `nice -n 15 make api`; `nice -n 15 go vet -tags integration ./internal/app/` fails until implemented.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Clean vet; unit tests of the package PASS.
- [ ] **Step 5:** Commit `feat(departments): external classifier through webhook and API`.

### Task 22: Classifier test call

**Files:**
- Modify: `departments/classifier.go`, `departments/handler.go`, `packages/openapi/openapi.yaml`
- Test: `apps/backend/internal/modules/departments/classifier_test.go`

**Interfaces:**
- `POST /departments/classifier/test` `testDepartmentClassifier` (`departments.manage`) body `{text: string 1..1000, phone_number_id?}` → `{data: {outcome, latency_ms, http_status?, answer?: ClassifierAnswer, department?: DepartmentRef}}`; uses a synthetic contact (`"Test"`), logs with `test = true`, never touches a conversation or the breaker.

- [ ] **Step 1: Failing test** `TestClassifierTestDoesNotTripBreaker`: failing endpoint tested 6 times → `breaker_failures` stays 0; 6 log rows with `test=true`.
- [ ] **Step 2:** Run → FAIL; implement; → PASS (`go test ./internal/modules/departments/ -run ClassifierTest`).
- [ ] **Step 3:** Commit `feat(departments): classifier test with a sample message`.

---

## Phase 7 — Transfer, grants, log, message attribution (D10, D25)

### Task 23: Transfer service

**Files:**
- Create: `apps/backend/internal/modules/departments/{transfer.go,grants.go}`
- Modify: `apps/backend/internal/modules/conversations/conversations.go` (expose `LockForTransfer`, `PublishFor`), `notify/catalog.go`
- Test: `apps/backend/internal/modules/departments/transfer_test.go`

**Interfaces:**
- `type TransferInput struct { DepartmentID uuid.UUID; AssigneeID *uuid.UUID; Note string }` (note ≤ 2000).
- `type TransferResult struct { Transfer db.ConversationTransfer; Conversation db.Conversation }`
- `func (s *Service) Transfer(ctx context.Context, p *principal.Principal, conversationID uuid.UUID, in TransferInput, actor Actor) (TransferResult, error)`; `type Actor struct{ Type string; ID *uuid.UUID }` (`user`, `api_key`, `automation`, `ai`).
- In one transaction with `SELECT … FOR UPDATE` on the conversation: caller needs `conversations.transfer` and `AccessFull`; target active; assignee (optional) must be a member of the target; same department → 422 `same_department`. Then: set department (reason `transfer`), clear assignee unless given (then in-department assignment, Task 26), revoke previous grants, create grants per `department_settings.transfer_visibility` (`transferrer` → user grant; `old_department` → department grant revoked on close by `SetStatus`), update `ai_profile_id` to the target's profile (D9) with activity `ai_profile_changed`, transfer row `result='done'`, activity `transferred` (from, to, by, note), realtime to old and new audiences, webhook `conversation.transferred`, notify kind `conversation.transferred_in` to target leads (or the assignee), six languages. The note is also stored as a conversation note (core; visibility handled by Task 31 when notes are installed).
- Failure path: the transaction is rolled back and a separate transaction writes `result='failed'`, `error_code`, then the error is returned.

- [ ] **Step 1: Failing tests**
  - `TestTransferMovesAndLogs`: department, reason `transfer`, row `done`, previous assignee cleared.
  - `TestTransferGrantPolicies`: `nobody` → 0 grants; `transferrer` → 1 user grant; `old_department` → 1 department grant, revoked on close.
  - `TestTransferSwitchesAIProfile`.
  - `TestTransferNonMemberAssigneeRefused` → 422 `assignee_not_member`, failed row written.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/departments/ -run Transfer` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(departments): transfer with read-only grants and history`.

### Task 24: Transfer API, webhooks, real results

**Files:**
- Modify: `packages/openapi/openapi.yaml`, `departments/handler.go`, `webhooks/events.go`
- Test: `apps/backend/internal/app/transfer_integration_test.go`

**Interfaces:**
- `POST /conversations/{conversationId}/transfer` `transferConversation` (`conversations.transfer`, `x-messora-extension: departments`, `x-mobile: true`, idempotency key) body `{department_id, assignee_id?, note?}` → 200 `{data: {transfer: ConversationTransfer, conversation: Conversation}}`; errors 404, 409 `CONFLICT` (concurrent change), 422 (`same_department`, `department_archived`, `assignee_not_member`).
- `GET /conversations/{conversationId}/transfers` `listConversationTransfers` (`x-mobile: true`) → route + transfer + archive rows with actor names.
- Webhook `conversation.transferred` `{conversation, from: DepartmentRef, to: DepartmentRef, actor, note?}`.

- [ ] **Step 1: Failing tests** `TestTransferFailuresAreReported` (Review Focus 4): archived target → 422 and failed row; non-member assignee → 422; two parallel transfers with the same idempotency key → one `done`; different keys racing → one 200, other 409; after each failure the conversation's department is unchanged and no `conversation.transferred` event exists.
- [ ] **Step 2:** `nice -n 15 make api mobile-api`; vet fails until implemented.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `nice -n 15 go vet -tags integration ./internal/app/` clean; `nice -n 15 make api-check api-docs-check mobile-api-check` clean.
- [ ] **Step 5:** Commit `feat(departments): transfer API and events`.

---

## Phase 8 — Presence and in-department assignment (D11, D12)

### Task 25: Member status

**Files:**
- Create: `apps/backend/migrations/<n>_member_status.sql`, `apps/backend/internal/modules/departments/presence.go`, `apps/backend/queries/app/member_status.sql`
- Modify: `apps/backend/internal/app/scheduler.go`, `worker.go`, `packages/openapi/openapi.yaml`, `realtime/events.go`
- Test: `apps/backend/internal/modules/departments/presence_test.go`

**Interfaces:**
- Tables: `member_status (tenant_id, user_id, status text CHECK IN ('available','busy','break','offline') DEFAULT 'offline', back_at NULL, auto bool DEFAULT false, updated_at)` pk `(tenant_id, user_id)`; `member_status_history (id, tenant_id, user_id, status, started_at, ended_at NULL)`.
- `func (s *Service) SetStatus(ctx context.Context, userID uuid.UUID, status string, backAt *time.Time, auto bool) error` — closes the open history row, opens a new one, publishes `presence.updated` `{user_id, status, back_at}` on each of the user's `DepartmentChannel`s, and on `available` enqueues `departments:drain` for their departments.
- Scheduler job `departments:presence_sweep` every 1 minute: `available`/`busy`/`break` users whose newest live `user_sessions.last_seen_at` (panel or mobile) is older than `OfflineAfter = 10 * time.Minute` → `offline`, `auto = true`.
- OpenAPI (`x-mobile: true`): `GET/PUT /me/status` (`getMyStatus`, `setMyStatus`), `GET /departments/{departmentId}/presence` (`listDepartmentPresence` → members with status, back_at, open_count); `GET /departments/reports/presence` (`getPresenceReport` → per member seconds per status for a range; leads: own department only).

- [ ] **Step 1: Failing tests** `TestSetStatusWritesHistory`, `TestSweepMarksOffline` (last_seen 11 min ago → offline auto; 9 min → unchanged), `TestAvailableTriggersDrain`.
- [ ] **Step 2:** `nice -n 15 make sqlc api mobile-api`; run `go test ./internal/modules/departments/ -run 'SetStatus|Sweep|AvailableTriggers'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(departments): member status and presence history`.

### Task 26: Assignment inside a department

**Files:**
- Create: `apps/backend/internal/modules/departments/assign.go`
- Modify: `router.go`, `transfer.go`, `apps/backend/queries/app/departments.sql`, `packages/openapi/openapi.yaml`
- Test: `apps/backend/internal/modules/departments/assign_test.go`

**Interfaces:**
- `func (s *Service) AutoAssign(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, d db.Department, preferred *uuid.UUID) (*uuid.UUID, error)`:
  - `preferred` (classifier `assignee`, or the last assignee of a reopened conversation) wins if member and `available` and under cap;
  - `pool` → nil; `round_robin` → next available member after `rr_cursor` (ordered by user id), under cap, updates `rr_cursor`; `least_busy` → available member with fewest open conversations not waiting on the customer (`CountOpenNotWaiting`: open, assigned, last message inbound), ties by user id;
  - nobody → nil (stays in the pool).
- `HandleDrain(ctx, raw []byte) error` (task `departments:drain`, payload `{department_id}`): automatic modes assign the oldest pooled conversations while capacity exists; also enqueued when a conversation of the department closes.
- `POST /conversations/{conversationId}/take` `takeConversation` (`x-mobile: true`): member takes from their department's pool → assigned to self; 409 when already assigned.
- "Waiting on customer" is derived (D25): last message outbound.

- [ ] **Step 1: Failing tests** `TestRoundRobinSkipsUnavailableAndFull`, `TestLeastBusyIgnoresWaitingOnCustomer`, `TestPreferredAssigneeWins`, `TestReopenGoesToLastAssigneeWhenAvailable`, `TestDrainAssignsOldestFirst`, `TestTakeConflict`.
- [ ] **Step 2:** Run `go test ./internal/modules/departments/ -run 'RoundRobin|LeastBusy|Preferred|ReopenGoes|Drain|Take'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(departments): pool, round robin and least busy assignment`.

### Task 27: Automations — transfer step, department condition, assign refusal (D25)

**Files:**
- Modify: `apps/backend/internal/modules/automation/{program.go,engine.go,inbox.go}`, `apps/backend/internal/modules/conversations/automation.go`, `packages/openapi/openapi.yaml` (step schema), `apps/web` automation editor i18n keys (Task 42 adds UI)
- Test: `apps/backend/internal/modules/automation/engine_departments_test.go`, `program_test.go`

**Interfaces:**
- Step `transfer_to_department {department_id, note?}`; `Inbox` interface gains `AutomationTransfer(ctx context.Context, tx pgx.Tx, q *db.Queries, conversationID, departmentID uuid.UUID, note string) error` (implemented by conversations → departments `Transfer` with actor `automation`; inactive extension → step fails with reason `extension_inactive`, flow not disabled).
- Condition field `conversation.department` (operators `equals`/`not_equals`, value = department code); `condFields` regexp extended.
- `assign` step: in Departments mode with a conversation department, a non-member assignee → outcome `failed`, `detail.reason = "assignee_not_in_department"`, no change; activity `automation_refused`.

- [ ] **Step 1: Failing tests**
  - `TestAutomationAssignOutsideDepartmentRefused` (Review Focus 5): conversation in Support, assign to a Sales-only user → run step failed with that reason, `assignee_id` unchanged, no `conversation.assigned` webhook.
  - `TestTransferStepCompiles` and `TestDepartmentConditionMatches`.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/automation/ -run 'AssignOutside|TransferStep|DepartmentCondition'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS (`engine_p8_test.go` too).
- [ ] **Step 5:** Commit `feat(automation): department transfer step, condition and assign guard`.

---

## Phase 9 — Templates per department (D17)

### Task 28: Template assignment and the hard gate

**Files:**
- Create: `apps/backend/internal/modules/departments/templates.go`
- Modify: templates list handler (`listTemplates`), `conversations.Reply` (template sends), `packages/openapi/openapi.yaml`, `queries/app/departments.sql`
- Test: `apps/backend/internal/modules/departments/templates_test.go`, `apps/backend/internal/app/departments_integration_test.go`

**Interfaces:**
- `PUT /templates/{templateId}/departments` `setTemplateDepartments` (`departments.manage` or a lead for their own departments only) body `{department_ids: []}`; `Template` gains `departments?: DepartmentRef[]` in mode.
- `listTemplates` gains query `conversation_id`: in mode, when the conversation has a department and the caller is not owner/admin, only templates assigned to that department.
- `func (s *Service) TemplateAllowed(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation, templateID uuid.UUID) (bool, error)`; `Reply` with a template refused 422 `template_not_in_department` when false. Campaigns and conversations without department unchanged.

- [ ] **Step 1: Failing tests** `TestUnassignedTemplateHiddenInDepartment`, `TestAssignedToTwoDepartments`, `TestAdminSeesAllTemplates`, integration `TestReplyWithUnassignedTemplateRefused`.
- [ ] **Step 2:** `nice -n 15 make sqlc api`; unit run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Unit PASS; vet clean.
- [ ] **Step 5:** Commit `feat(departments): templates assigned to departments`.

---

## Phase 10 — API, scopes, webhooks, MCP, assistant (D3 revised by D23)

### Task 29: Department on payloads, event catalogue and scope gating

**Files:**
- Modify: `apps/backend/internal/modules/webhooks/events.go` (`ConversationData`, `MessageData`, `Catalogue` entries with `Extension`), `apps/backend/internal/modules/identity` (API key create/update), `packages/openapi/openapi.yaml`, `docs/WEBHOOKS.md`, `docs/API.md` (generated parts via `make api-docs`)
- Test: `apps/backend/internal/modules/webhooks/webhooks_test.go`, `apps/backend/internal/app/departments_api_integration_test.go`

**Interfaces:**
- `webhooks.SetDepartmentRef(fn func(ctx context.Context, q *db.Queries, conversationID uuid.UUID) (*DepartmentRef, string /*routing_reason*/, error))`; `ConversationData`/`MessageData` gain `Department *DepartmentRef json:"department,omitempty"`, `RoutingReason string json:"routing_reason,omitempty"`; the function returns nil unless departments and webhook are active (D20: field disappears).
- Catalogue entries with Extension: `conversation.routed`, `conversation.transferred`, `conversation.routing_requested`, `department.created`, `department.updated`, `department.archived` (departments), `ticket.created`, `ticket.updated`, `ticket.status_changed` (departments-tickets), `sla.warning`, `sla.breached` (departments-sla). `GET /webhooks/event-types` marks entries with `available: false, extension` when inactive; endpoints keep subscribed types (shown "paused").
- API keys: permissions with module `departments`, `tickets`, `sla` (and `conversations.transfer`, `conversations.route`) are grantable only when their extension is active → 422 `scope_requires_extension`; existing keys keep the scopes, calls are refused by the extension gate.

- [ ] **Step 1: Failing tests** `TestDepartmentFieldOnlyWhenActive` (inactive → JSON has no `department` key), `TestEventTypesMarkUnavailable`, integration `TestScopeNeedsExtension`.
- [ ] **Step 2:** Run unit tests → FAIL.
- [ ] **Step 3:** Implement; `nice -n 15 make api api-docs`.
- [ ] **Step 4:** PASS; `nice -n 15 make api-check api-docs-check` clean.
- [ ] **Step 5:** Commit `feat(webhooks): department on payloads and extension-gated event types`.

### Task 30: MCP packs `mcp-departments`, `mcp-tickets`; assistant limits

**Files:**
- Modify: `apps/backend/internal/modules/mcp/{tools.go,catalogue.go}`, `apps/backend/internal/modules/assistant/assistant.go` (instructions text), `docs/MCP.md`, `docs/ASSISTANT.md`
- Test: `apps/backend/internal/modules/mcp/catalogue_test.go`

**Interfaces:**
- `Categories` += `{Key: "departments", Extension: KeyMCPDepartments}`, `{Key: "tickets", Extension: KeyMCPTickets}`.
- Tools (`departments`): `list_departments`, `get_department`, `create_department`, `update_department` (body limited to name, description, assignment_mode, member_cap, business_hours, reopen_rule, reopen_days), `set_department_members`, `get_department_routing`, `transfer_conversation`, `take_conversation`, `get_my_status`, `set_my_status`, `list_department_presence`, `list_conversation_transfers`. Tools (`tickets`, Task 33 ops): `list_tickets`, `get_ticket`, `create_ticket`, `update_ticket`, `send_ticket_message`, `add_ticket_note`.
- Never tools: `updateDepartmentClassifier`, `rotateDepartmentClassifierSecret`, `testDepartmentClassifier`, `updateDepartmentRouting`, `completeDepartmentSetup`, `archiveDepartment`, `deleteDepartment`, `decideApprovalRequest`, `updateDepartmentSettings` (sensitive or company-wide).
- Assistant instructions: may recommend the Departmanlar package and link `/market/departments`; never installs/buys; changing tools keep the explicit approval step.

- [ ] **Step 1: Failing tests** `TestDepartmentPackTools` (exact sorted list), `TestSensitiveDepartmentOpsNeverTools` (operationIds above unbound), `TestPackNeedsExtension` (pack inactive → `Usable` false for its tools).
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/mcp/ -run 'DepartmentPack|SensitiveDepartment|PackNeeds'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(mcp): departments and tickets tool packs`.

---

## Phase 11 — Notes sub-extension (D15)

### Task 31: Department mentions, note audience, transfer note

**Files:**
- Create: `apps/backend/migrations/<n>_department_notes.sql`, `apps/backend/internal/modules/departments/notes.go`
- Modify: `apps/backend/internal/modules/conversations/{handoff.go,notify.go}`, `queries/app/conversation_ai.sql` (notes queries), `packages/openapi/openapi.yaml`, `notify/catalog.go`
- Test: `apps/backend/internal/modules/departments/notes_test.go`

**Interfaces:**
- `conversation_notes`: `audience text NOT NULL DEFAULT 'company' CHECK IN ('company','department')`, `department_id uuid NULL`; `note_mentions (id, tenant_id, note_kind text CHECK IN ('conversation','ticket'), note_id uuid, user_id NULL, department_id NULL, created_at)`.
- Person `@mentions` stay core (`notifyMentions`, unchanged behaviour). With `departments-notes` active: `@<department code>` mentions notify the department's members who can read the conversation (kind `note.department_mention`, six languages); `audience=department` notes are listed only to members of `department_id` and read_all users; a transfer note lands with `audience=department` for the receiving department.
- `createConversationNote` body gains `audience?` (ignored without the extension); `ConversationNote` gains `audience`, `department?`.
- Uninstall: notes keep `audience`; listing falls back to everyone who can read the conversation (nothing hidden is lost, nothing deleted); department mentions stop notifying.

- [ ] **Step 1: Failing tests** `TestDepartmentMentionNotifiesMembers`, `TestDepartmentNoteHiddenFromOthers`, `TestTransferNoteForReceivingDepartment`, `TestNotesWithoutExtensionUnchanged`.
- [ ] **Step 2:** `nice -n 15 make sqlc api`; run `go test ./internal/modules/departments/ -run 'DepartmentMention|DepartmentNote|TransferNote|NotesWithout'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(departments): department notes and mentions`.

---

## Phase 12 — Tickets sub-extension (D13)

### Task 32: Tickets schema and service

**Files:**
- Create: `apps/backend/migrations/<n>_tickets.sql`, `apps/backend/queries/app/tickets.sql`, `apps/backend/internal/modules/tickets/tickets.go`
- Test: `apps/backend/internal/modules/tickets/tickets_test.go`

**Interfaces:**
- Tables: `tickets (id, tenant_id, number bigint, subject text 1..200, status text CHECK IN ('open','waiting_customer','waiting_internal','resolved','closed') DEFAULT 'open', priority text CHECK IN ('low','normal','high','urgent') DEFAULT 'normal', department_id NULL, assignee_id NULL, contact_id NOT NULL, conversation_id NULL, created_by NULL, created_at, updated_at, resolved_at, closed_at)`, unique `(tenant_id, number)`; `ticket_counters (tenant_id pk, last_number bigint DEFAULT 1000)`; `ticket_messages (ticket_id, message_id, tenant_id, linked_by, created_at)` pk `(ticket_id, message_id)`; `ticket_notes (id, tenant_id, ticket_id, author_id, body 1..4000, audience, department_id, created_at)`; `ticket_events (id, tenant_id, ticket_id, kind, actor_type, actor_id, data jsonb, created_at)`. Permissions `tickets.read`, `tickets.manage` (owner/admin/manager/agent).
- `tickets.Service`: `Create(ctx, p, in CreateInput) (Ticket, error)` (number via `UPDATE ticket_counters … RETURNING last_number + 1` upsert, so first ticket is #1001), `Update(ctx, p, id, in UpdateInput)` (status transitions any→any except `closed` → only `open`), `Get`, `List(ctx, p, f Filter, cursor, limit)`, `LinkMessages(ctx, p, id, messageIDs []uuid.UUID)`.
- Visibility = conversation rule applied to tickets: read_all, assignee, member of `department_id`, else none (department-less tickets: creator, assignee, read_all).

- [ ] **Step 1: Failing tests** `TestTicketNumbersPerCompany` (two tenants each start at 1001), `TestTicketVisibilityByDepartment`, `TestSeveralTicketsPerConversation`, `TestLinkOnlyMessagesOfSameContact` (422 otherwise).
- [ ] **Step 2:** `nice -n 15 make sqlc`; run `go test ./internal/modules/tickets/` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS; `go vet -tags integration ./internal/platform/database/` clean.
- [ ] **Step 5:** Commit `feat(tickets): tickets with per-company numbers`.

### Task 33: Tickets API, messages from a ticket, webhooks, notifications

**Files:**
- Create: `apps/backend/internal/modules/tickets/{messages.go,handler.go}`
- Modify: `packages/openapi/openapi.yaml`, `apps/backend/internal/app/server.go`, `webhooks/events.go`, `notify/catalog.go`
- Test: `apps/backend/internal/app/tickets_integration_test.go`

**Interfaces:**
- OpenAPI (`x-messora-extension: departments-tickets`, `x-mobile: true`): `GET/POST /tickets` (`listTickets` filters status, priority, department_id, assignee, contact_id, conversation_id, q; `createTicket`), `GET/PATCH /tickets/{ticketId}`, `POST /tickets/{ticketId}/messages` `sendTicketMessage` body `SendInput`-compatible + `phone_number_id?` (required when the ticket has no conversation) → sends through `conversations.Reply` (template required outside the window: 422 `window_closed` with `template_required: true`) and links the message; `POST /tickets/{ticketId}/links` `linkTicketMessages`; `GET/POST /tickets/{ticketId}/notes` (POST needs `departments-notes`); `GET /tickets/{ticketId}/events`; `GET /conversations/{conversationId}/tickets`.
- Webhooks `ticket.created`, `ticket.updated`, `ticket.status_changed` `{ticket {id, number, subject, status, priority, department?, assignee_id?, contact, conversation_id?}}`. Notify kinds `ticket.assigned`, `ticket.customer_replied` (six languages).

- [ ] **Step 1: Failing tests** `TestTicketWithoutConversationStartsOne`, `TestTicketMessageOutsideWindowNeedsTemplate`, `TestTicketMessageLinked`, `TestTicketsNeedExtension` (403 `EXTENSION_NOT_ACTIVE`).
- [ ] **Step 2:** `nice -n 15 make api mobile-api`; vet fails until implemented.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Vet clean; `make api-check api-docs-check mobile-api-check` clean.
- [ ] **Step 5:** Commit `feat(tickets): API, ticket messages and events`.

---

## Phase 13 — SLA sub-extension (D14, 24-hour window)

### Task 34: Business hours arithmetic

**Files:**
- Create: `apps/backend/internal/modules/sla/hours.go`
- Test: `apps/backend/internal/modules/sla/hours_test.go`

**Interfaces:**
- `type Hours struct { Days map[time.Weekday][]Span }`, `type Span struct{ Start, End string }` ("HH:MM", end after start, at most 3 spans a day); JSON of `departments.business_hours`; nil = 24/7 (default; no company hours exist to reuse).
- `func ParseHours(raw []byte) (*Hours, error)`; `func (h *Hours) Add(from time.Time, d time.Duration, loc *time.Location) time.Time`; `func (h *Hours) Elapsed(from, to time.Time, loc *time.Location) time.Duration`. Time zone = workspace time zone (regional settings).

- [ ] **Step 1: Failing tests** `TestAddAcrossNight` (Mon 17:30 + 1 h with 09–18 → Tue 09:30), `TestAddAcrossWeekend`, `TestElapsedOutsideHoursZero`, `TestNilHoursIsWallClock`, `TestDSTDay` (Europe/Berlin 2027-03-28).
- [ ] **Step 2:** Run `go test ./internal/modules/sla/ -run 'Add|Elapsed|NilHours|DST'` → FAIL; implement; → PASS.
- [ ] **Step 3:** Commit `feat(sla): business hours arithmetic`.

### Task 35: Policies, clocks, warnings, breaches, window countdown

**Files:**
- Create: `apps/backend/migrations/<n>_sla.sql`, `apps/backend/queries/app/sla.sql`, `apps/backend/internal/modules/sla/{clocks.go,tick.go,handler.go}`
- Modify: `messaging/conversation.go` (hook call on inbound/outbound), `departments/transfer.go`, `conversations` status change, `internal/app/{scheduler.go,worker.go,server.go}`, `packages/openapi/openapi.yaml`, `notify/catalog.go`, `webhooks/events.go`
- Test: `apps/backend/internal/modules/sla/clocks_test.go`

**Interfaces:**
- Tables: `sla_policies (id, tenant_id, department_id, ticket_priority NULL, first_response_minutes NULL, next_response_minutes NULL, resolution_minutes NULL, warn_before_minutes int DEFAULT 15)` unique `(department_id, ticket_priority)`; `sla_clocks (id, tenant_id, subject_kind text CHECK IN ('conversation','ticket'), subject_id, kind text CHECK IN ('first_response','next_response','resolution'), department_id, target_minutes, started_at, business_elapsed_seconds bigint DEFAULT 0, running_since NULL, due_at NULL, warned_assignee_at, warned_lead_at, met_at, breached_at, state text CHECK IN ('running','paused','met','breached','stopped'))`, partial index on running; `sla_events (id, tenant_id, clock_id, kind text CHECK IN ('started','paused','resumed','warned','breached','met','stopped'), at, data)`; `conversations.window_warned_at timestamptz NULL`.
- `sla.Service` hooks (no-ops unless `departments-sla` active): `OnInbound(ctx, tx, q, c db.Conversation, m db.Message) error` (start first/next response clock; a reopen starts a fresh next-response clock, never breached at once), `OnOutbound(ctx, tx, q, c, m)` (human or AI reply from a person or the AI meets the running response clock; internal notes never count), `OnClosed`/`OnReopened` (pause/resume), `OnTransfer(ctx, tx, q, c, to uuid.UUID)` (first-response keeps running with original target; next-response re-targeted to the new department's policy from now), `OnTicket(…)` (resolution clock, per priority; pauses on `waiting_customer`, stops on resolved/closed).
- Tick (`sla:tick`, every 1 minute per tenant): recompute `due_at` with `Hours.Add`; warn assignee at `due_at - warn_before` (kind `sla.warning`), lead 5 minutes later if not met; breach → `breached_at` permanent, notify assignee + leads (`sla.breached`), webhooks `sla.warning`/`sla.breached`. Window: open conversation whose `last_inbound_at + 24h - 2h` passed and `window_warned_at` null → notify assignee `conversation.window_closing` (wall clock, no breach).
- API (`x-messora-extension: departments-sla`): `GET/PUT /departments/{departmentId}/sla-policies`, `GET /conversations/{conversationId}/sla` and `GET /tickets/{ticketId}/sla` (`x-mobile: true`; `{clocks: [{kind, state, due_at, breached}], window: {open, expires_at}}`), `GET /sla/report` (breach counts per department/member/day). List rows (`Conversation`, `Ticket`) gain `sla?: {next_due_at, breached}`.

- [ ] **Step 1: Failing tests** `TestFirstResponseMetByReply`, `TestNotesDoNotMeetSLA`, `TestClockPausesWhenClosed`, `TestReopenNeverBreachesAtOnce`, `TestTransferKeepsFirstResponse`, `TestWarnAssigneeThenLead`, `TestBreachIsPermanent`, `TestWindowClosingIsNotBreach`.
- [ ] **Step 2:** `nice -n 15 make sqlc api mobile-api`; `go test ./internal/modules/sla/` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS; vet clean.
- [ ] **Step 5:** Commit `feat(sla): response and resolution clocks with business hours`.

---

## Phase 14 — Archive, uninstall, reinstall (D19, D20)

### Task 36: Archive, restore, hard delete of unused

**Files:**
- Create: `apps/backend/internal/modules/departments/archive.go`
- Modify: `packages/openapi/openapi.yaml`, `departments/handler.go`
- Test: `apps/backend/internal/modules/departments/archive_test.go`

**Interfaces:**
- `POST /departments/{departmentId}/archive` `archiveDepartment` body `{target_department_id}` (`departments.manage`): target active and different; archiving the default needs a target, which becomes default; open conversations and non-closed tickets move to the target (transfer rows `kind='archive'`, reason `archive`, ticket events), routing rules pointing to it move to the target, memberships kept, `department.archived` webhook.
- `POST /departments/{departmentId}/restore` `restoreDepartment`; `DELETE /departments/{departmentId}` `deleteDepartment` → 409 `DEPARTMENT_IN_USE` unless `DeleteDepartmentIfUnused` affected 1 row.
- Closed conversations and reports keep showing the archived name (`DepartmentRef` resolves archived rows).

- [ ] **Step 1: Failing tests** `TestArchiveMovesOpenWork`, `TestArchiveDefaultNeedsTarget`, `TestDeleteRefusedWhenUsed`, `TestDeleteUnused`, `TestRestore`.
- [ ] **Step 2:** `nice -n 15 make api`; run → FAIL; implement; → PASS.
- [ ] **Step 3:** Commit `feat(departments): archive, restore and delete of unused departments`.

### Task 37: Lifecycle — deactivate keeps everything, reactivate restores and backfills

**Files:**
- Modify: `apps/backend/internal/modules/departments/lifecycle.go`, `backfill.go`, `router.go`
- Test: `apps/backend/internal/app/departments_lifecycle_integration_test.go`, `apps/backend/internal/modules/departments/lifecycle_test.go`

**Interfaces:**
- `func (s *Service) onDepartments(ctx context.Context, tx pgx.Tx, active bool) error` registered via `OnStateChange(KeyDepartments, …)`:
  - deactivate: every `pending` conversation → `routing_state='none'` and its deferred inbound resumed (outbox task `departments:release`); nothing else written; visibility, webhooks, scopes fall back by the gates.
  - activate with `setup_completed_at` set: enqueue `departments:backfill` (D27: open conversations without department placed by number/tag/default; closed untouched).
- Sub-extensions register no-op deactivation (data kept); `departments-sla` activation recomputes running clocks' `due_at` (time paused while inactive is not counted: clocks of the inactive span are `paused`).
- The core refuses uninstalling `departments` while a sub-extension is installed (`EXTENSION_REQUIRED_BY`).

- [ ] **Step 1: Failing tests**
  - `TestReinstallRestoresEverything` (Review Focus 3, integration): set up departments, members, routing rules, classifier, a ticket, an SLA clock, a department note, a grant, a webhook endpoint subscribed to `conversation.routed`; uninstall subs then main; row counts of every table unchanged; while uninstalled an inbound message on a new contact creates a conversation without department visible by today's rules and no `conversation.routed`; reinstall → same rows, the new open conversation backfilled to its number rule/default, endpoint still subscribed and receives the next `conversation.routed`.
  - `TestUninstallMainRefusedWithSubs` → 409 `EXTENSION_REQUIRED_BY`, `dependents` = `["departments-tickets"]`.
  - Unit `TestDeactivateReleasesPending`.
- [ ] **Step 2:** Unit run → FAIL; vet integration fails until implemented.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Unit PASS; vet clean.
- [ ] **Step 5:** Commit `feat(departments): uninstall keeps data, reinstall restores`.

---

## Phase 15 — Panel (`apps/web`)

Common to every panel task: server actions call the API through the existing panel client; all strings in `apps/web/src/i18n/messages/{tr,en,de,es,fr,it}/departments.ts` (and `tickets.ts`, `sla.ts`, `approvals.ts`), registered in `messages/index.ts` and `types.ts`; `src/i18n/messages.test.ts` enforces key parity; verify with `cd apps/web && nice -n 15 npm run test:unit` and `nice -n 15 make web-lint`. The Departments menu entries appear only when the extension is installed (core navigation rule).

### Task 38: Setup wizard

**Files:**
- Create: `apps/web/src/app/(panel)/departments/setup/{page.tsx,wizard-client.tsx,actions.ts}`, `apps/web/src/i18n/messages/*/departments.ts`, `apps/web/src/lib/departments.ts` + `departments.test.ts`

**Interfaces:**
- Steps: 1 AI auto-reply (on/off; disabled with link when `AccessState` not OK, D24) → 2 departments (name, code suggested from name, description) → 3 members and leads → 4 default department (required) → 5 routing chain (enable, drag order; AI step disabled without access; external opens Task 39's screen) → 6 review and "place open conversations" (calls `completeDepartmentSetup`, shows counts by reason, polls `getDepartmentSetup`).
- `suggestCode(name: string): string` (lower-case ASCII, Turkish letters folded, `[a-z0-9_-]`, ≤ 32); `canFinish(state: WizardState): boolean` (≥ 1 department, a default, every department ≥ 1 lead).

- [ ] **Step 1: Failing tests** in `departments.test.ts`: `suggestCode('Satış Ekibi') === 'satis-ekibi'`, `suggestCode('Müşteri Hizmetleri') === 'musteri-hizmetleri'`; `canFinish` false without default, true with default and leads.
- [ ] **Step 2:** `cd apps/web && nice -n 15 node --test src/lib/departments.test.ts` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS; `npm run test:unit` and `make web-lint` clean.
- [ ] **Step 5:** Commit `feat(web): departments setup wizard`.

### Task 39: Department settings, routing and external classifier screens

**Files:**
- Create: `apps/web/src/app/(panel)/departments/{page.tsx,departments-client.tsx,[id]/page.tsx,routing/page.tsx,routing/routing-client.tsx,classifier/page.tsx,classifier/classifier-client.tsx,actions.ts}`
- Modify: `apps/web/src/lib/departments.ts` (+ test)

**Interfaces:**
- List (active/archived), detail (name, description for AI, members with lead toggle, assignment mode, cap, business hours editor, reopen rule + N days, AI profile select disabled without access, templates assigned, archive with target picker, restore, delete when unused), company settings (default department, transfer visibility).
- Routing: draggable chain, default fixed last; number → department and tag → department tables; AI threshold slider (0.50–0.95).
- Classifier: URL, secret (copy once after rotate, preview otherwise), mode, timeout (0.5–5 s), wait (10–300 s), contact fields and phone switch, department codes table, "test with a sample message" (outcome, latency, answer), recent calls table with outcome badges; webhook mode disabled with explanation when Webhook or Public API inactive.
- `businessHoursValid(h: BusinessHours): string | null` (error key) mirrors `ParseHours` rules.

- [ ] **Step 1: Failing tests** `businessHoursValid` rejects end ≤ start and > 3 spans; accepts empty (24/7).
- [ ] **Step 2:** `node --test src/lib/departments.test.ts` → FAIL; implement; → PASS; lint clean.
- [ ] **Step 3:** Commit `feat(web): department settings, routing and classifier screens`.

### Task 40: Inbox — department sidebar, filter, badges, transfer sheet, status

**Files:**
- Modify: `apps/web/src/app/(panel)/inbox/{inbox-client.tsx,inbox-realtime.tsx,actions.ts,page.tsx}`, `apps/web/src/app/(panel)/topbar.tsx` (own status menu)
- Create: `apps/web/src/app/(panel)/inbox/{department-sidebar.tsx,transfer-sheet.tsx,routing-badge.tsx}`, `apps/web/src/lib/inbox-departments.ts` + test

**Interfaces:**
- Sidebar: my departments (read_all: all) → members with status dot and open count, "pool" count; selecting sets `department_id` filter. Rows: department badge, routing reason tooltip, "routing…" state (read_all only), read-only badge, "Take" in pool.
- Transfer sheet: department or person (members with status), note, submit shows the real result (error text from the API code), never optimistic.
- Realtime: subscribe to `inbox:department:<id>` per membership; `shouldDropRow(row, ev, me): boolean` drops a row whose new department/assignee/grant no longer matches.
- Own status: available / busy / on break (with "back at").

- [ ] **Step 1: Failing tests** `shouldDropRow` for: moved to other department (drop), assigned to me in other department (keep), pending (drop for non-read_all), read_all (keep).
- [ ] **Step 2:** `node --test src/lib/inbox-departments.test.ts` → FAIL; implement; → PASS; lint clean.
- [ ] **Step 3:** Commit `feat(web): department inbox, transfer sheet and member status`.

### Task 41: Tickets and SLA screens

**Files:**
- Create: `apps/web/src/app/(panel)/tickets/{page.tsx,tickets-client.tsx,[id]/page.tsx,ticket-client.tsx,actions.ts}`, `apps/web/src/app/(panel)/departments/[id]/sla/page.tsx`, `apps/web/src/app/(panel)/inbox/sla-badge.tsx`, `apps/web/src/lib/sla.ts` + test, i18n `tickets.ts`, `sla.ts`
- Modify: inbox conversation pane ("Open ticket", ticket list of the conversation)

**Interfaces:**
- Tickets list (filters), detail (status, priority, department, assignee, linked messages, notes when notes installed, "write to customer" with template picker outside the window, events).
- SLA: per-department policy editor (conversation targets; per priority when tickets installed), report page (breaches per department/member/day), row badges.
- `formatDue(dueAt: string, now: Date, locale: string): {label: string; tone: 'ok'|'warn'|'breach'}`; `windowLabel(expiresAt, now, locale)`.

- [ ] **Step 1: Failing tests** `formatDue` → `warn` inside 15 min, `breach` past due; `windowLabel` for 2 h left in `tr` and `de`.
- [ ] **Step 2:** `node --test src/lib/sla.test.ts` → FAIL; implement; → PASS; lint clean.
- [ ] **Step 3:** Commit `feat(web): tickets and SLA screens`.

### Task 42: Approvals, template assignment, campaign reply department, automation editor, usage line, gated webhooks/API keys

**Files:**
- Create: `apps/web/src/app/(panel)/settings/approvals/{page.tsx,approvals-client.tsx,actions.ts}`, i18n `approvals.ts`
- Modify: `apps/web/src/app/(panel)/templates/{templates-client.tsx,new/*}` (status of my requests, 202 handling, department assignment), `apps/web/src/app/(panel)/campaigns/*` (reply department + window), `apps/web/src/app/(panel)/automations/*` (transfer step, department condition), `apps/web/src/app/(panel)/settings/ai/*` (usage: "Routing" purpose line, group by department, unsure count), `apps/web/src/app/(panel)/settings/webhooks/*` (paused/unavailable event types), `apps/web/src/app/(panel)/settings/api-keys/*` (scopes greyed with "requires extension"), `apps/web/src/i18n/audit-actions.ts` (new audit actions)

**Interfaces:**
- Approvals: pending/decided tabs, approve / reject with reason, always-allow per person and per role.
- `templateSubmitOutcome(status: number, body): 'submitted' | 'awaiting_approval'`.

- [ ] **Step 1: Failing tests** `templateSubmitOutcome(202, …) === 'awaiting_approval'`; audit-actions test lists the new actions in six languages.
- [ ] **Step 2:** `node --test` on the two files → FAIL; implement; → PASS; `npm run test:unit`, `make web-lint` clean.
- [ ] **Step 3:** Commit `feat(web): approvals, template departments and gated settings`.

---

## Phase 16 — Mobile (`apps/mobile`, D22)

Common: strings in `apps/mobile/src/i18n/messages/{tr,en,de,es,fr,it}/departments.ts` (+ `tickets.ts`), parity enforced by `src/__tests__/i18n.test.ts`; types from `make mobile-api`; verify with `cd apps/mobile && nice -n 15 npm test -- <test path>` and `nice -n 15 npm run typecheck`. No native builds locally.

### Task 43: Department picker, badges, take, cache safety

**Files:**
- Create: `apps/mobile/src/features/departments/{api.ts,department-picker.tsx,status-sheet.tsx}`, `apps/mobile/src/__tests__/departments-logic.test.ts`
- Modify: `apps/mobile/src/features/inbox/{inbox-screen.tsx,conversation-list.tsx,list-logic.ts,live.ts,conversation-view.tsx}`

**Interfaces:**
- `list-logic.ts`: `visibleAfterEvent(row, ev, me: {id: string; departments: string[]; readAll: boolean}): boolean`; `purgeConversation(id: string)` removes the conversation, its messages and media from the local cache; called when an event says it left the member's scope or `GET /conversations/{id}` returns 404.
- Picker in the inbox header ("All my departments" + each), department badge on rows, "Take" on pool rows, own status sheet (available / busy / on break with back-at).

- [ ] **Step 1: Failing tests** `visibleAfterEvent` (moved out → false; assigned to me → true; pending → false unless readAll); `purgeConversation` removes cached messages.
- [ ] **Step 2:** `npm test -- src/__tests__/departments-logic.test.ts` → FAIL; implement; → PASS; typecheck clean.
- [ ] **Step 3:** Commit `feat(mobile): departments in the inbox and cache safety`.

### Task 44: Transfer sheet

**Files:**
- Create: `apps/mobile/src/features/departments/transfer-sheet.tsx`
- Modify: `apps/mobile/src/features/inbox/actions-sheet.tsx`, `apps/mobile/src/api/error-message.ts` (codes `same_department`, `department_archived`, `assignee_not_member`, `EXTENSION_NOT_ACTIVE`)
- Test: `apps/mobile/src/__tests__/departments-logic.test.ts`

**Interfaces:**
- Department or person (members with status dot), note, submit → shows the API's real result; on success the conversation is purged if no longer visible.
- `transferErrorKey(code: string): string` maps API codes to message keys.

- [ ] **Step 1: Failing test** `transferErrorKey('assignee_not_member') === 'departments.transfer.errors.assigneeNotMember'`, unknown → generic.
- [ ] **Step 2:** Run → FAIL; implement; → PASS; typecheck clean.
- [ ] **Step 3:** Commit `feat(mobile): transfer sheet with real results`.

### Task 45: Tickets, mentions, SLA/window badges, push kinds

**Files:**
- Create: `apps/mobile/src/features/tickets/{api.ts,tickets-screen.tsx,ticket-view.tsx,ticket-compose.tsx}`, `apps/mobile/src/__tests__/tickets-logic.test.ts`
- Modify: `apps/mobile/src/features/inbox/{mentions.ts,conversation-list.tsx}`, notification deep-link routing (`docs/DEEP_LINKS.md` paths `/tickets/<id>`), approvals: request status list under templates (deciding stays on the web)

**Interfaces:**
- Tickets list/open/change status/write to customer (template picker outside the window).
- `mentions.ts`: `mentionCandidates(users, departments)` adds department codes when `departments-notes` is installed.
- Row badges from `sla.next_due_at` / window; push kinds `conversation.transferred_in`, `note.department_mention`, `sla.warning`, `conversation.window_closing`, `ticket.assigned`, `approval.decided` open the right screen.

- [ ] **Step 1: Failing tests** `mentionCandidates` includes `@destek` only with notes installed; `ticketPath('…') === '/tickets/<id>'` deep-link mapping.
- [ ] **Step 2:** Run → FAIL; implement; → PASS; typecheck and `npm run lint` clean.
- [ ] **Step 3:** Commit `feat(mobile): tickets, department mentions and SLA badges`.

---

## Phase 17 — Staging verification and release

### Task 46: Docs, staging checklist, release

**Files:**
- Create: `docs/DEPARTMENTS.md` (model, visibility rule, routing chain and deadlines, classifier contract with signature example, transfer policies, assignment, SLA, uninstall behaviour)
- Modify: `docs/WEBHOOKS.md`, `docs/MCP.md`, `docs/ASSISTANT.md`, `docs/NOTIFICATIONS.md`, `docs/EXTENSIONS.md`, `docs/AUTOMATIONS.md`

- [ ] **Step 1:** Write docs; `nice -n 15 make check` (fast gate, no containers) → clean.
- [ ] **Step 2:** PRs into `feat/departments` as phases finish (English titles/bodies, no attribution), `gh pr merge <n> --auto --squash`; CI runs the integration suites. Final PR `feat/departments` → `main` only after Step 4.
- [ ] **Step 3:** Deploy the branch image to **staging only** through the Dokploy API (key from Keychain, never printed).
- [ ] **Step 4: Staging checklist** (test company, all with a phone and the panel; record result per line):
  1. Market shows the Departmanlar package with four members "Planınıza dahil"; installing Tickets before Departments is refused; uninstalling Departments with Tickets installed lists Tickets.
  2. Wizard: two departments, leads, default, number + tag + AI + external enabled; open conversations placed (counts match), closed ones untouched, no AI usage line created by the backfill.
  3. New message on the Sales number → Sales within seconds, reason `number`; AI greets with the Sales profile; automation with "department is sales" condition fires.
  4. External classifier (direct): sample test shows latency; endpoint stopped → conversations land in default, call log `timeout`, after 5 failures one admin notification; webhook mode: answer via `POST /conversations/{id}/route` places; late answer → 409.
  5. Sales member on web and phone never sees a Support conversation (list, search, push preview, MCP via Claude, assistant); read_all sees both with badges; "routing…" visible only to read_all.
  6. Transfer Sales → Support with note: Support lead notified, transferrer read-only, others lose it; phone of a Sales member drops the cached conversation; failed transfer (archived target) shows the error.
  7. Round robin with cap 1: second conversation waits in the pool, assigned when the member becomes available.
  8. Templates: manager creates a template → admin approval screen → approve → Meta draft submitted; lead creates → same; agent cannot; department conversation lists only assigned templates.
  9. Tickets from a conversation and without one; write to customer outside the window needs a template; `ticket.*` webhooks delivered.
  10. SLA: first-response warning to assignee then lead, breach flag stays after reply; window-closing push 2 h before.
  11. Six languages: switch panel and phone to de, es, fr, it — no missing keys on wizard, inbox, transfer, tickets, SLA, approvals, push texts, privacy declarations.
  12. Uninstall all four (subs first) → inbox back to today's rules, department fields gone from webhooks; new conversation arrives; reinstall → everything back, the new conversation backfilled.
- [ ] **Step 5:** Owner hand-over in Turkish (what to try, the staging checklist results, open items); merge to `main` only on the owner's go.
