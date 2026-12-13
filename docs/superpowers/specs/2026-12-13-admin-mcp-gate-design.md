# Admin MCP gate: design

Date: 2026-12-13. Status: approved by the owner in conversation (scope,
send policy, approach and the calls listed under "Decided").

## Intent

The owner wants to do the platform admin's daily work from an MCP client
(Claude Desktop, claude.ai, Claude Code, …) instead of the admin panel:
triage server, panel and mobile app errors, work the support inbox, and look
up companies, users, system health, failed jobs, Google (Search Console,
Analytics) and acquisition figures. The client signs in with OAuth, as the
existing workspace MCP server does (docs/MCP.md), but as a **platform admin**
on the admin host.

## Goals

- An MCP endpoint at the admin host, `https://admin.<base>/mcp`
  (self-hosted: `<admin URL>/mcp`), with its own OAuth 2.1 authorization
  server on that host: discovery, dynamic registration and client ID
  metadata documents, PKCE S256, refresh rotation and revocation, exactly
  as the workspace server does them.
- Tools (below) that call existing `/platform/...` operations in-process,
  through the API guard, as the signed-in platform admin, so the
  operation's validation, handlers' rules and audit entries apply as in the
  panel.
- Every tool call, reads included, recorded in the platform audit log.
- A page in the admin panel listing the admin connections with
  disconnect, and short connection instructions in docs.

## Non-goals

- New platform features: the tools only expose operations that already
  exist.
- Billing, payments, invoices, plan changes, AI credits, admin accounts,
  settings of any kind (platform, support, Google, sign-in), secrets and
  tokens: no tools, read or write.
- MCP resources, prompts, sampling/elicitation, client credentials grant
  (as on the workspace server).
- A separate "send to customer" permission or a draft-only mode for support
  replies (owner chose to let the client send replies directly).

## Anti-goals (failure even if it works)

- A workspace token working at the admin gate, or an admin token working at
  a workspace address or on any non-MCP route.
- Weakening the row-level security of the workspace OAuth tables (no
  "tenant_id IS NULL means admin" rows).
- A connection that outlives the admin role, 2FA, or a disabled account.
- A destructive or account-level action reachable through a tool
  (suspend, disable, force password reset, support access, merge, delete,
  publish, sync).

## Approaches considered

1. **Separate admin tables and gate, shared OAuth code (chosen).** New
   `platform_oauth_grants`, `platform_oauth_codes`, `platform_oauth_tokens`
   (no tenant, no RLS tenant policy; reachable only by the platform role),
   `oauth_clients` shared, a token prefix of its own, endpoints and consent
   on the admin host. The code exchange, PKCE, refresh rotation, reuse
   detection, revocation and client metadata handling are factored so the
   workspace and admin servers share them behind a small store interface.
   Clean separation; costs a migration and some refactoring.
2. Reuse the workspace tables with a nullable tenant. Less code, but puts
   admin power in the tables whose isolation is per tenant and opens an
   exception in their policies. Rejected for risk.
3. A long-lived personal admin key pasted into the client. Simplest, but
   the owner asked for OAuth, MCP clients' connector flow expects OAuth, and
   a leaked key stays valid. Rejected.

## Decided

Owner's decisions:

- Scope: errors and support read+write; companies, users, system health,
  failed jobs, Google (Search Console, Analytics, conversions, index,
  sitemaps, tags) and acquisition read-only; no billing, payments, plan
  changes or admin accounts.
- Support replies go to the customer directly (reply and internal note are
  the same tool, as in the API).
- Approach 1.

Calls the assistant made and the owner accepted:

- Every platform admin with confirmed 2FA can connect. The role, 2FA and
  the account's state are checked on every MCP request (as the workspace
  server reads the role each request), so revoking the admin role,
  disabling the account or removing 2FA stops the connection at once.
- Access tokens live 1 hour, refresh tokens **7 days** (workspace: 30),
  rotating on every use; reuse of a used refresh token revokes the whole
  connection.
- Every tool call is audited as `platform.mcp_tool_call` (admin, client
  name, tool, operation, status, target id), reads included. Connection
  events: `platform.mcp_connection_create`, `platform.mcp_connection_revoke`,
  `platform.mcp_refresh_reuse`. Changes made through a tool keep their own
  platform audit entries, marked `via = 'mcp'` and `via_client` (migration:
  `platform_audit_logs` gets these two columns). The platform MCP principal
  uses a marker of its own, **not** the workspace `p.MCP` marker: entries a
  platform action writes into a company's own audit log (e.g.
  `support.ticket_answer` via `audit.RecordInTenant`) stay plain admin
  actions with no via/client, so customers never see that staff used an AI
  client (consistent with `audit/hideai.go`). (Assistant's call after the
  builder check.)
- Write tools are not separately consented: the consent screen grants one
  admin scope. (Revisit only if the owner asks.)

## Design

### Endpoint and hosts

- `/mcp` and the OAuth paths are already routed to the API on every host
  by Caddy (`deployments/caddy/routes.caddy`); today
  `WorkspaceHostsOnly` answers 404 on the admin host. The API dispatches by
  host kind: workspace hosts → existing server, admin host
  (`tenant.HostAdmin`) → admin server, every other host (marketing, hooks,
  …) → 404 as now.
- Metadata on the admin host: `/.well-known/oauth-protected-resource[/mcp]`
  with `resource = https://admin.<base>/mcp` and the single scope;
  `/.well-known/oauth-authorization-server` with the admin host as issuer.
- `/oauth/register`, `/oauth/token`, `/oauth/revoke` on the admin host
  serve the admin authorization server. `/oauth/authorize` on the admin
  host is the admin panel's consent page.

### Tokens and storage

- Prefix of its own (e.g. `mpa_` for access, its own for refresh and
  codes), distinct from `mca_…` and from platform sessions `msp_`. Stored
  as SHA-256, opaque. Bound to `resource = https://admin.<base>/mcp`
  (RFC 8707): the admin server refuses any other resource, and the
  workspace server refuses `mpa_` tokens on sight (prefix check before any
  lookup).
- Migration: `platform_oauth_grants` (user_id, client_id → oauth_clients,
  scopes, created/last_used/revoked, call counter), `platform_oauth_codes`
  (code hash, grant, redirect_uri, PKCE challenge, resource, expiry, used),
  `platform_oauth_tokens` (hash, kind access/refresh, grant, expiry,
  rotated/revoked). RLS enabled with a policy only for `messora_platform`,
  following the existing platform tables. Unique live grant per
  (user, client).
- `oauth_clients` is shared: registration is the same and a client
  registered once can connect to either gate. Rate limit of registration
  per address as now.

### Consent

- Admin panel route `/oauth/authorize` on the admin host
  (`apps/web/src/app/platform-admin/...`): requires a platform session
  with 2FA done (unauthenticated → admin sign-in, then back). Shows the
  client exactly as the workspace consent does (recognised brand,
  unverified warning, impersonation warning, metadata document host), the
  admin's account, and a plain list of what the client will be able to do
  (the tool list grouped as below, with "reads" and "changes"). Approve /
  deny. Backend operations for preview and decision mirror
  `POST /oauth/consent/preview` and `POST /oauth/consent` under
  `/platform/oauth/consent...` (platform scheme, admin host, panel only).
- Support sessions and other non-admin sessions cannot reach it.

### Calling operations

- Each MCP request: authenticate the bearer (`mpa_`), load the grant and
  the user; refuse unless the user is a platform admin, enabled, with
  2FA confirmed. Build the platform principal and call the operation
  in-process through the API guard with a delegate marker for platform
  work (extend `apiguard.WithDelegate` / `authorizeDelegate` so a
  delegated platform principal satisfies `security: [{ platform: [] }]`
  operations with `x-messora-host: platform`, and nothing else; a
  delegated workspace member must still never reach a platform operation,
  and a platform delegate never a workspace one). The context carries
  `tenant.Platform` and host kind admin as a real admin request does.
- Operations that require the platform step-up (2FA re-entry) are never
  tools; the catalogue test asserts it.
- Rate limit per connection (a fixed budget suitable for one human admin,
  e.g. 120 calls/minute) and on `/mcp` itself; idempotency keys as on the
  workspace server where the operation takes them.
- Results and errors as on the workspace server (JSON text + structured
  content; 800 KB cap; tool errors carry the API code and message).

### Tools (catalogue)

Input schemas derived from the OpenAPI spec at start-up, as the workspace
catalogue does; a spec change that breaks a tool fails the build/tests.

| Group | Reads | Changes |
|---|---|---|
| Errors | list_errors (`listErrorGroups`), get_error (`getErrorGroup`) | update_error (`updateErrorGroup`: resolve / ignore / reopen) |
| Mobile app | list_mobile_errors (`listMobileErrorIssues`), get_mobile_error (`getMobileErrorIssue`), get_mobile_versions (`getPlatformMobileVersions`), get_mobile_version_impact (`getPlatformMobileVersionImpact`), list_mobile_source_maps (`listMobileSourceMaps`) | update_mobile_error (`updateMobileErrorIssue`) |
| Support | list_tickets (`listPlatformSupportTickets`), get_ticket (`getPlatformSupportTicket`), list_canned_responses (`listPlatformCannedResponses`), list_support_admins (`listPlatformSupportAdmins`), list_feedback (`listPlatformFeedback`), get_support_message_html (`getPlatformSupportMessageHTML`) | update_ticket (`updatePlatformSupportTicket`: status, priority, category, assignee), reply_to_ticket (`replyPlatformSupportTicket`: reply to the customer or internal note), update_feedback (`updatePlatformFeedback`), convert_feedback_to_ticket (`convertPlatformFeedback`) |
| Companies & users | get_overview (`getPlatformOverview`), list_companies (`listPlatformTenants`), get_company (`getPlatformTenant`), get_company_insight (`getPlatformTenantInsight`), list_users (`listPlatformUsers`), get_user (`getPlatformUser`) | — |
| System | get_system_health (`getPlatformSystemHealth`), list_failed_jobs (`listPlatformFailedJobs`), list_status_incidents (`listStatusIncidents`) | — |
| Google & acquisition | get_analytics (`getPlatformGoogleAnalytics`), get_analytics_realtime (`getPlatformGoogleRealtime`), get_search_console (`getPlatformGoogleSearch`), get_search_query (`getPlatformGoogleSearchQuery`), get_search_page (`getPlatformGoogleSearchPage`), get_conversions (`getPlatformGoogleConversions`), get_index_status (`getPlatformGoogleIndex`), list_sitemaps (`listPlatformGoogleSitemaps`), get_tags (`getPlatformGoogleTags`), get_google_sync_status (`getPlatformGoogleSync`), get_acquisition (`getPlatformAcquisition`) | — |

Never tools (a test keeps the catalogue that way): anything under
billing, plans, prices, invoices, payments, AI credits/keys, admins,
settings (platform, sign-in, support, inbound, Google), source map token,
support sessions/access, suspend/unsuspend, user disable/enable/password
reset, tenant create/update/domains/subdomain/owner invitations, failed job
retry/delete, ticket merge, attachments upload/download, canned response
writes, incidents writes, mobile version writes, Google sync/publish/
submit/refresh/inspect/test, exports (CSV), MCP connection management.

Attachments (upload/download) are left out of v1: binary bodies do not fit
the JSON tool result; the ticket view lists attachment names.

### Admin panel and API

- New page in the admin panel (next to "MCP connections"): **Admin MCP**
  with the address, how to connect each client, and the admin connections
  (admin, client, created, last used, calls) with Disconnect. Each admin
  sees all admin connections (admins are equally trusted).
- API (panel only, platform scheme, admin host):
  `GET /platform/admin-mcp/connections`,
  `DELETE /platform/admin-mcp/connections/{id}`, plus the consent
  preview/decision.

### Docs

- `docs/MCP.md`: a section "Admin gate" (address, OAuth differences,
  tools, never tools, audit). Short Turkish connection instructions for
  the owner in the PR/hand-over, not in the repo.

## Constraints

- Go backend, OpenAPI spec-first (spec → generated types → handlers),
  sqlc, goose migrations (next number after the latest on main), official
  MCP Go SDK already in use, stateless Streamable HTTP.
- Don't touch the WhatsApp coexistence/BSUID areas another session is
  designing.
- Suites run in CI; local commands with `nice -n 15`, one heavy job at a
  time. No new system installs.

## Tests (minimum)

- Catalogue: every tool maps to an existing `/platform/` operation;
  never-tool list excluded; no step-up operation; schemas build.
- Isolation: `mca_` token at the admin gate → 401; `mpa_` token at a
  workspace `/mcp` → 401; `mpa_` token as a bearer on `/api/v1/...` → 401;
  admin OAuth endpoints on a workspace host serve the workspace server and
  vice versa; resource mismatch at token exchange → `invalid_target`.
- Guard: a delegated platform principal reaches a platform operation and
  not a workspace one; a delegated member never a platform one.
- Lifecycle: code single use (second use revokes), PKCE S256 only, refresh
  rotation and reuse → revoke all, 7-day refresh expiry, revocation.
- Liveness: admin role revoked / account disabled / 2FA removed → next
  call 401.
- Audit: a read and a write tool call each produce `platform.mcp_tool_call`;
  a reply produces the support module's platform entry with `via = 'mcp'`
  and a tenant entry without via/client.

## Left to the builder

- Exact token/code prefixes, table column names, the refactor shape of the
  shared OAuth code, the per-connection rate figure, how the consent page
  reuses the workspace consent components, migration number.
