# Admin MCP Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An OAuth-protected MCP endpoint at `https://admin.<base>/mcp` through which a platform admin's AI client triages errors, works support tickets and reads company, system, Google and acquisition data.

**Architecture:** The existing `internal/modules/mcp` package gains an admin gate next to the workspace one: same client registry (`oauth_clients`), new `platform_oauth_*` tables, `mpa_`/`mpr_`/`mpc_` tokens, a second catalogue bound to `/platform/...` operations, and host dispatch (admin host → admin gate). Tools run in-process through the API guard as a delegated platform principal; every call is written to `platform_audit_logs`.

**Tech Stack:** Go (chi, kin-openapi, oapi-codegen, sqlc, goose, MCP Go SDK v1.8), PostgreSQL RLS, Next.js panel (admin host rewrite), node:test.

**Spec:** `docs/superpowers/specs/2026-12-13-admin-mcp-gate-design.md`

## Global Constraints

- Access token 1 hour, refresh token **7 days**, code 10 minutes, single use; refresh rotates, reuse revokes the whole connection.
- Only users with `is_platform_admin`, status `active` and `totp_confirmed_at IS NOT NULL` — checked at consent, at token exchange/refresh and on **every** `/mcp` request.
- Admin tokens bound to `resource = <admin origin>/mcp`; never accepted at a workspace address or on `/api/v1`; workspace `mca_` tokens never accepted at the admin gate.
- Every admin tool call (reads included) → `platform_audit_logs` action `platform.admin_mcp_tool_call`, `via='mcp'`, `via_client=<client name>`. Tenant audit entries written by platform actions carry **no** via/client.
- Workspace OAuth tables, their RLS policies and the workspace gate's behaviour stay unchanged.
- Tools are exactly the spec's table; never tools per the spec's list.
- Spec-first: change `packages/openapi/openapi.yaml`, then `make api`; queries in `apps/backend/queries/app/`, then `make sqlc`.
- No AI/assistant attribution anywhere (commits, PR, branch, files). Commit as `Furkan Meclis <71632315+furkanmeclis@users.noreply.github.com>`.
- Machine load: local commands with `nice -n 15`, one heavy command at a time; integration suites (`//go:build integration`, need Docker) run in CI, locally only compile them (`go vet -tags integration ./internal/app/`). Install nothing on the Mac.
- Do not touch WhatsApp coexistence/BSUID areas.

## Review Focus

1. A platform admin whose role is revoked while a token is still live → the next `/mcp` call is 401 (test in Task 6).
2. An `mca_` token sent to the admin `/mcp`, an `mpa_` token sent to a workspace `/mcp` or as a bearer to `/api/v1/platform/...` → 401 (Task 6).
3. A delegated workspace member hitting a platform operation, or a delegated platform admin hitting a workspace operation, through `Invoke` → 403 (Task 3).
4. Admin consent page opened without a platform session → admin login, then back to the same consent URL with all OAuth params intact; a `next` that is not a same-site path (`//evil`, `https://…`) is ignored (Task 7).
5. A tool whose operation answers 4xx (e.g. reply to an unknown ticket) still produces a `platform.admin_mcp_tool_call` audit row with the status (Task 6).

---

### Task 1: Schema — admin OAuth tables and platform audit via columns

**Files:**
- Create: `apps/backend/migrations/00108_admin_mcp.sql` (next free number on main at execution time)
- Create: `apps/backend/queries/app/admin_mcp.sql`
- Modify: `apps/backend/queries/app/` file holding `InsertPlatformAuditLog` (add `via`, `via_client`)
- Generated: `apps/backend/internal/db/*` via `make sqlc`

**Interfaces:**
- Produces tables `platform_oauth_grants (id uuid pk uuidv7, user_id → users ON DELETE CASCADE, client_id → oauth_clients ON DELETE CASCADE, scopes text[], resource text, created_at, last_used_at, last_ip inet, tool_calls bigint default 0, revoked_at, revoked_by text CHECK IN ('user','admin'))` with unique live index `(user_id, client_id) WHERE revoked_at IS NULL`; `platform_oauth_codes (code_hash bytea pk, grant_id, redirect_uri, code_challenge, scopes, resource, expires_at, used_at)`; `platform_oauth_tokens (id, grant_id, kind CHECK IN ('access','refresh'), token_hash bytea unique, scopes, expires_at, used_at, revoked_at, created_at)`. RLS enabled + forced, single policy `platform_access … TO messora_platform USING (true) WITH CHECK (true)` — copy the grants/ownership pattern of existing platform-only tables (e.g. `platform_sessions`).
- Produces `platform_audit_logs.via text NULL CHECK (via IN ('mcp'))`, `via_client text NULL`.
- Produces sqlc queries (names fixed): `UpsertPlatformOAuthGrant`, `InsertPlatformOAuthCode`, `GetPlatformOAuthCodeForUpdate`, `UsePlatformOAuthCode`, `GetPlatformOAuthGrant`, `InsertPlatformOAuthToken`, `GetPlatformOAuthAccessToken` (joins grant, client and user; returns `grant_id, scopes, resource, user_id, user_name, email, is_platform_admin, user_status, totp_confirmed_at, client_key, client_name`; filters live token + live grant), `GetPlatformOAuthTokenForUpdate`, `UsePlatformOAuthRefreshToken`, `RevokePlatformOAuthToken`, `RevokePlatformOAuthGrantTokens`, `RevokePlatformOAuthGrant`, `TouchPlatformOAuthGrant`, `CountPlatformOAuthGrantToolCall`, `DeleteExpiredPlatformOAuthTokens`, `DeleteExpiredPlatformOAuthCodes`, `GetLivePlatformOAuthGrant`, `ListPlatformOAuthAdminGrants` (all admins' grants with user name/email, client key/name/uri/redirects, newest first).
- Mirror the workspace queries in `queries/app/mcp.sql` one for one; drop `tenant_id` everywhere.

- [ ] **Step 1:** Write the migration (up + down) and queries.
- [ ] **Step 2:** `nice -n 15 make sqlc && nice -n 15 make migrations-lint` → both succeed, `internal/db` has the new methods.
- [ ] **Step 3:** `cd apps/backend && nice -n 15 go build ./...` → builds.
- [ ] **Step 4:** Commit `feat(mcp): admin gate tables and platform audit via columns`.

### Task 2: Platform MCP marker in the principal and the platform audit log

**Files:**
- Modify: `apps/backend/internal/shared/principal/principal.go`
- Modify: `apps/backend/internal/modules/audit/audit.go` (`recordPlatform`)
- Test: `apps/backend/internal/modules/audit/audit_test.go` (create if absent; unit test with a fake `db.Querier` capturing params)

**Interfaces:**
- Produces `principal.Principal.PlatformMCP *principal.MCP` (reuses the `MCP` struct; `GrantID` = platform grant). The workspace field `MCP` stays nil for admin calls.
- `recordPlatform` sets `Via = "mcp"`, `ViaClient = PlatformMCP.ClientName` when the actor has `PlatformMCP`.
- `RecordInTenant` unchanged (it reads only `p.MCP`), so tenant copies stay plain.

- [ ] **Step 1: Failing tests**
  - `TestRecordPlatformMarksAdminMCP`: actor `{Kind: user, Platform: true, PlatformMCP: &MCP{ClientName: "Claude"}}`, ctx `tenant.Platform(...)` → captured `InsertPlatformAuditLogParams.Via == "mcp"`, `ViaClient == "Claude"`.
  - `TestRecordInTenantIgnoresPlatformMCP`: same actor via `RecordInTenant` → captured `InsertAuditLogParams.Via == nil && ViaClient == nil`.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/audit/ -run 'PlatformMCP|PlatformMarks'` → FAIL (field missing).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5:** Commit `feat(audit): mark platform actions made through the admin MCP gate`.

### Task 3: API guard — delegated platform principals

**Files:**
- Modify: `apps/backend/internal/platform/apiguard/guard.go` (`authorizeDelegate`, doc comment of `WithDelegate`)
- Test: `apps/backend/internal/platform/apiguard/delegate_test.go`

**Interfaces:**
- `authorizeDelegate(p, reqs)`: if `p.Platform` → pass iff some requirement is exactly `{platform: []}`-style (contains `SchemePlatform`, alone or with `SchemePanel`); otherwise `Forbidden("FORBIDDEN", "This operation is not available to connected apps")`. If `!p.Platform` → current behaviour, and a requirement containing `SchemePlatform` never satisfies it.
- Host check is unchanged: the delegated call carries the admin request's host kind, so `checkHost` still rejects workspace ops on the admin host.

- [ ] **Step 1: Failing tests** (extend the existing table in `delegate_test.go`, reusing its spec fixture):
  - platform delegate on `security: [{platform: []}]` op, admin host → 200 path reaches handler.
  - platform delegate on a `session`-secured op → 403 `FORBIDDEN`.
  - workspace delegate (`Platform: false`, all permissions) on a `platform` op at the admin host → 403.
  - platform delegate with `MFAPending: true` → 403 `MFA_SETUP_REQUIRED` (existing check must still apply).
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/platform/apiguard/ -run Delegate` → new cases FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command → PASS (old cases too).
- [ ] **Step 5:** Commit `feat(apiguard): delegated calls of platform admins reach platform operations only`.

### Task 4: Admin tool catalogue

**Files:**
- Create: `apps/backend/internal/modules/mcp/admintools.go`
- Modify: `apps/backend/internal/modules/mcp/catalogue.go` (`NewCatalogue` → thin wrapper over `newCatalogue(spec, defs []toolDef, categoryOf func(string) (Category, bool))`)
- Test: `apps/backend/internal/modules/mcp/admintools_test.go`

**Interfaces:**
- Produces `AdminScope = "admin"`, `AdminGroups = []string{"errors","mobile","support","companies","system","google"}` (consent grouping), `adminToolDefs []toolDef` (field `Category` holds the group), `func NewAdminCatalogue(spec *openapi3.T) (*Catalogue, error)`.
- Admin `Category` values carry no plan feature (`Feature: ""`); admin tools are never checked with `Allowed`/`Usable` (the gate checks the principal itself).
- Tool names, groups and operationIds: exactly the spec's Tools table (37 tools: get_support_message_html left out, it answers HTML; get_overview left out after review, it carries revenue and payment alerts). Titles in English, short. Descriptions: operation summary (default) except `reply_to_ticket`: "Reply to the customer (they receive it by e-mail) or add an internal note the customer never sees. Check the ticket first with get_ticket."
- `list_*` tools expose all query params except export/format params.

- [ ] **Step 1: Failing tests**
  - `TestAdminCatalogueBuilds`: `NewAdminCatalogue(spec)` (spec loaded as in `catalogue_test.go`) → no error, 37 tools, names unique.
  - `TestAdminCatalogueExactTools`: sorted tool names equal the literal list from the spec table.
  - `TestAdminCatalogueOnlyPlatformOps`: every tool's path starts with `/platform/` and its security contains only the `platform` scheme.
  - `TestAdminCatalogueExcludesNeverOps`: none of these operationIds is bound: `suspendPlatformTenant, unsuspendPlatformTenant, disablePlatformUser, enablePlatformUser, forcePlatformUserPasswordReset, startSupportSession, startPlatformSupportTicketAccess, mergePlatformSupportTicket, uploadPlatformSupportAttachment, downloadPlatformSupportAttachment, retryPlatformFailedJob, deletePlatformFailedJob, rotateMobileSourceMapToken, syncPlatformGoogle, publishPlatformGoogleTags, submitPlatformGoogleSitemap, refreshPlatformGoogleIndex, inspectPlatformGoogleUrl, exportPlatformAcquisition, exportPlatformGoogleConversions, setPlatformTenantPlan, grantPlatformTenantAICredits, applyPlatformBillingAction, getPlatformTenantBilling` and no path under `/platform/billing`, `/platform/admins`, `/platform/settings`, `/platform/plans`.
  - `TestWorkspaceCatalogueUnchanged`: existing workspace tests still pass (no edit needed, run them).
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/mcp/ -run 'AdminCatalogue|Catalogue'` → admin tests FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5:** Commit `feat(mcp): admin tool catalogue`.

### Task 5: Admin authorization server (consent API, token, revoke, metadata)

**Files:**
- Modify: `packages/openapi/openapi.yaml` — new operations (all `security: [{ platform: [] }]`, `x-messora-host: platform`, tag `platform`):
  - `POST /platform/oauth/consent/preview` `previewPlatformOAuthConsent` body `OAuthAuthorizationRequest` → `PlatformOAuthConsentResponse`
  - `POST /platform/oauth/consent` `decidePlatformOAuthConsent` body `OAuthConsentDecision` (its `categories` ignored) → `{data: {redirect_url}}`
  - `GET /platform/admin-mcp/info` `getPlatformAdminMCPInfo` → `{endpoint, tools: [PlatformAdminMCPTool]}`
  - `GET /platform/admin-mcp/connections` `listPlatformAdminMCPConnections` → `PlatformAdminMCPConnection[]`
  - `DELETE /platform/admin-mcp/connections/{connectionId}` `revokePlatformAdminMCPConnection` → 204
  - Schemas: `PlatformAdminMCPTool {name, title, group, read_only}`; `PlatformOAuthConsent {client: MCPClientInfo, resource, admin {name, email}, tools: PlatformAdminMCPTool[], existing?}`; `PlatformAdminMCPConnection {id, client: MCPClientInfo, admin {id, name, email}, created_at, last_used_at?, tool_calls, revoked_at?, revoked_by?, mine}`.
- Create: `apps/backend/internal/modules/mcp/admin_oauth.go`, `admin_consent.go`
- Modify: `oauth.go` (host dispatch in `ResourceMetadata`, `AuthorizationServerMetadata`, `Register` scope, `Token`, `Revoke`; replace `WorkspaceHostsOnly` with `GateHosts` that also lets `tenant.HostAdmin` through), `handler.go` (five handler methods), `mcp.go` (constants, `Options.Admins`)
- Modify: `apps/backend/internal/app/server.go` (mount: `GateHosts` instead of `WorkspaceHostsOnly`; pass `AdminCatalogue`, `Admins`)
- Test: `apps/backend/internal/modules/mcp/admin_oauth_test.go` (unit: prefixes, dispatch), `apps/backend/internal/app/admin_mcp_integration_test.go` (lifecycle)

**Interfaces:**
- Constants: `adminAccessPrefix = "mpa_"`, `adminRefreshPrefix = "mpr_"`, `adminCodePrefix = "mpc_"`, `adminRefreshTTL = 7 * 24 * time.Hour`; actions `platform.admin_mcp_connection_create`, `platform.admin_mcp_connection_revoke`, `platform.admin_mcp_refresh_reuse`, `platform.admin_mcp_tool_call`; entity `admin_mcp_connection`.
- `Options.Admins Admins` with `type Admins interface { PlatformAdminPrincipal(ctx context.Context, userID uuid.UUID) (*principal.Principal, error) }` — implemented in `identity` (new func in `platformauth.go`): loads the user under `tenant.Platform`, returns `ErrNotPlatformAdmin`-style `apperr.Unauthorized` unless admin + active + TOTP confirmed; principal `{Kind: user, Platform: true, ID, Name, Email}` (no SessionID, `ReauthAt` nil).
- `Options.AdminCatalogue *Catalogue`.
- Admin variants are separate methods (`adminExchangeCode`, `adminRefresh`, `adminIssue`, `adminRevokeToken`, `AdminPreview`, `AdminDecide`, `AdminConnections`, `AdminRevokeConnection`) on the platform queries, all under `tenant.Platform(ctx)`; shared helpers stay shared (`authenticateClient`, `pkceMatches`, `lookupClient`, `redirectMatches`, `clientInfo`, `recognise`, `redirectURL`). Admin tokens are `crypto.NewToken(prefix)` — no tenant segment.
- `checkAdminAuthorization` = `checkAuthorization` with scope rule: absent or exactly `admin` (anything else → `invalid_scope`), resource must equal `<admin origin>/mcp`.
- Admin consent refuses a principal that is not `Platform` or has `MFAPending` (403); revoke by any admin is allowed (`revoked_by = 'user'` if own, else `'admin'`).
- Metadata on the admin host: `scopes_supported: ["admin"]`, `resource_name: "Messora Admin"`; registration response `scope` = `"admin"` on the admin host.

- [ ] **Step 1: Failing tests**
  - Unit `TestGateHosts`: HostTenant, HostShared, HostAdmin → next called; HostPlatform/other → 404.
  - Unit `TestAdminTokenPrefixesDistinct`: `mpa_`/`mpr_`/`mpc_` ≠ workspace prefixes and ≠ `apiguard.PlatformTokenPrefix`.
  - Integration `TestAdminMCPOAuthLifecycle` (admin host, `h.platformSession()`): register client → preview (has tools, admin email) → decide → code `mpc_…` in redirect with `iss` = admin origin → token exchange gives `mpa_`/`mpr_`, `expires_in` 3600 → second use of the code → `invalid_grant` and the first access token now fails at `/mcp` → refresh rotates → reused refresh → `invalid_grant` and connection revoked + `platform.admin_mcp_refresh_reuse` row → resource mismatch at exchange → `invalid_target`.
  - Integration `TestAdminMCPConsentNeedsAdmin`: workspace session to `/api/v1/platform/oauth/consent/preview` on admin host → 401; a workspace-host `/oauth/token` with an `mpc_` code → `invalid_grant`.
  - Integration `TestAdminMCPRefreshExpiry`: refresh token row `expires_at` ≈ now + 7 days (±1 min).
- [ ] **Step 2:** `nice -n 15 make api` then `cd apps/backend && nice -n 15 go test ./internal/modules/mcp/ -run 'GateHosts|AdminTokenPrefixes'` → FAIL; `nice -n 15 go vet -tags integration ./internal/app/` compiles only after implementation.
- [ ] **Step 3:** Implement (spec, generated code, identity func, mcp files, mount).
- [ ] **Step 4:** Unit tests PASS; `nice -n 15 go vet -tags integration ./internal/app/` clean; `nice -n 15 make api-check api-docs-check` clean (platform ops are not public: confirm `docs/API.md` unchanged).
- [ ] **Step 5:** Commit `feat(mcp): admin gate authorization server and consent`.

### Task 6: Admin `/mcp` endpoint, tool calls, audit

**Files:**
- Create: `apps/backend/internal/modules/mcp/admin_server.go`
- Modify: `server.go` (`Handler()` dispatches by host kind to `adminHandler()`), `mcp.go` (constants `adminCallsPerMinute = 120`)
- Test: `apps/backend/internal/app/admin_mcp_integration_test.go`, `apps/backend/internal/modules/mcp/admin_server_test.go`

**Interfaces:**
- `adminAuthenticate(w, r) (*callSession, error)`: bearer must start with `mpa_` (else 401 challenge with `resource_metadata` = admin origin + `/.well-known/oauth-protected-resource/mcp`); `GetPlatformOAuthAccessToken`; resource must equal admin origin + `/mcp`; `Admins.PlatformAdminPrincipal` (failure → 401 `invalid_token` "Not a platform admin any more"); principal gets `PlatformMCP = &principal.MCP{GrantID, ClientID: client_key, ClientName}`; rate limit `ratelimit.PerMinute(adminCallsPerMinute)` on `tenant.GlobalRedisKey("rl:pmcp:"+grantID)`; `TouchPlatformOAuthGrant`; session values = `apiguard.WithDelegate(principal.With(tenant.Platform(ctx), p), p)`.
- Admin server: own `instructions` text (what Messora admin is; replies reach customers by e-mail; ids are UUIDs, look them up with list tools first); every admin tool listed (no per-tool filtering); annotations: `ReadOnlyHint` for GET, `OpenWorldHint` true for `reply_to_ticket`; separate server cache key prefix `admin:` so it never collides with workspace tool sets.
- `adminCall`: `Invoke`; `CountPlatformOAuthGrantToolCall` when status ≠ 0; **always** `audit.Record` under `tenant.Platform` with action `platform.admin_mcp_tool_call`, entity `admin_mcp_connection`, id = grant, changes `{tool, operation, status, client, target_id?}` — for reads and errors too.
- Workspace `authenticate` untouched (an `mpa_` token already fails `tokenTenant`).

- [ ] **Step 1: Failing tests** (integration unless noted)
  - `TestAdminMCPToolsList`: `tools/list` with a fresh `mpa_` token at admin `/mcp` → 37 tools, includes `reply_to_ticket`, excludes `search_contacts`.
  - `TestAdminMCPReadAndWrite`: `list_errors` → result has `data`; seed an error group, `update_error` with `status: resolved` → group resolved; `reply_to_ticket` on a seeded ticket (`internal: false`) → customer message stored; platform audit has `platform.admin_mcp_tool_call` rows for all three with `via='mcp'`, `via_client` = client name; the tenant audit row `support.ticket_answer` has `via IS NULL`.
  - `TestAdminMCPFailedCallAudited`: `get_ticket` with a random UUID → tool error `NOT_FOUND` and a `platform.admin_mcp_tool_call` row with `status: 404`.
  - `TestAdminMCPIsolation`: `mca_` token at admin `/mcp` → 401; `mpa_` token at workspace `/mcp` → 401; `mpa_` as bearer to `GET /api/v1/platform/errors` on admin host → 401.
  - `TestAdminMCPLiveness`: revoke the admin role (direct SQL `is_platform_admin=false`) → next call 401; restore, clear `totp_confirmed_at` → 401; set user status disabled → 401.
  - Unit `TestAdminServerAnnotations`: server built from the admin catalogue marks GET tools read-only and `reply_to_ticket` open-world.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/mcp/ -run AdminServer` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Unit PASS; `nice -n 15 go vet -tags integration ./internal/app/` clean; `nice -n 15 make lint` clean.
- [ ] **Step 5:** Commit `feat(mcp): admin MCP endpoint with audited tool calls`.

### Task 7: Admin panel — consent page, sign-in return, Admin MCP page

**Files:**
- Create: `apps/web/src/app/platform-admin/oauth/authorize/page.tsx`, `actions.ts`, `admin-consent-card.tsx` (served at `admin.<base>/oauth/authorize` through the admin host rewrite; reuse the client block of `app/oauth/authorize/consent-card.tsx` by extracting it to `app/oauth/authorize/client-block.tsx` if it is not already separable)
- Modify: `apps/web/src/app/platform-admin/(auth)/login/page.tsx` and the sign-in action(s) in `apps/web/src/app/platform-admin/sign-in-actions.ts` (honour `next`), MFA step of the same flow
- Create: `apps/web/src/lib/safe-next.ts` + `safe-next.test.ts`
- Create: `apps/web/src/app/platform-admin/(console)/admin-mcp/page.tsx`, `admin-mcp-client.tsx`, `admin-mcp-actions.ts`
- Modify: `apps/web/src/app/platform-admin/(console)/nav.ts` (entry next to `/mcp-connections`), `apps/web/src/i18n/messages/{tr,en}/…` (all locales that the messages test requires), `apps/web/src/i18n/audit-actions.ts` (the four `platform.admin_mcp_*` actions, TR/EN)

**Interfaces:**
- `safeNext(next: string | null | undefined): string` → returns `next` only if it starts with `/` and not `//` or `/\`, length ≤ 2000; else `'/'`.
- Consent page: `requirePlatformMe()` (proxy already sends unauthenticated visitors to `/login?next=…`); `papi('/platform/oauth/consent/preview', POST)`; shows client (brand / unverified / impersonation warning / metadata host), admin name+email, the tools grouped by `group` with "reads"/"changes" badges, a warning line "Replies sent by this app reach customers by e-mail", Approve / Deny → `decidePlatformOAuthConsent` → `window.location` to `redirect_url`.
- Admin MCP page: address from `getPlatformAdminMCPInfo`, client instructions (Claude, Claude Code `claude mcp add --transport http messora-admin https://admin.<base>/mcp`, Cursor, VS Code), connections table with Disconnect.

- [ ] **Step 1: Failing tests**
  - `safe-next.test.ts`: `'/oauth/authorize?client_id=x'` → same; `'//evil.com'`, `'https://evil.com'`, `'/\\evil'`, `''`, `undefined` → `'/'`.
  - audit-actions test (existing) fails until the four actions are named.
- [ ] **Step 2:** `cd apps/web && nice -n 15 node --test src/lib/safe-next.test.ts src/i18n/audit-actions.test.ts` (use the repo's test runner invocation from `package.json`) → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Tests PASS; `nice -n 15 make web-lint` clean.
- [ ] **Step 5:** Commit `feat(platform-admin): admin MCP consent and connections`.

### Task 8: Docs, PR, staging

**Files:**
- Modify: `docs/MCP.md` (section "Admin gate": address, differences from the workspace server, tool table, never tools, audit, liveness)
- Modify: `apps/backend/migrations` nothing; `deployments/caddy/routes.caddy` nothing (paths already routed — verify `/mcp` and OAuth paths are matched on the admin host block; if the admin host is a separate site block, add the same `@api` matcher there)

- [ ] **Step 1:** Write the docs section; verify Caddy routing by reading the admin site block.
- [ ] **Step 2:** `nice -n 15 make check` (fast gate, no containers) → clean.
- [ ] **Step 3:** Push branch `feat/admin-mcp`, open PR (English title/body, no attribution), `gh pr merge <n> --auto --squash`; CI runs the integration suites.
- [ ] **Step 4:** After merge, deploy staging through the Dokploy API (key from Keychain `messora/staging/dokploy-api-key`, never printed); verify on staging: `curl -s https://<staging admin host>/.well-known/oauth-protected-resource/mcp` lists `"scopes_supported":["admin"]`, `curl -si -X POST https://<staging admin host>/mcp` → 401 with `WWW-Authenticate` `resource_metadata`.
- [ ] **Step 5:** Owner hand-over in Turkish: address, how to add it in Claude (Settings → Connectors → Add custom connector) and Claude Code, what the tools can do, how to disconnect.
