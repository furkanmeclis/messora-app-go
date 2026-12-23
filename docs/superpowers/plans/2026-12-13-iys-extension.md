# İYS Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** İYS compliance ships as a free built-in extension (`iys`) in the Market. A platform-admin "İYS required" rule (global, with per-company exceptions only the platform admin can make) makes every MARKETING template sent to a Turkish (+90) number without recorded marketing consent go through the extension; without it the company may only send to people who consented. With the extension, Messora checks each in-scope recipient's İYS status through the company's own İYS integrator (İleti Merkezi or NetGSM first, direct İYS access as an advanced option), blocks İYS refusals (RET), reports WhatsApp opt-outs to İYS as MESAJ RET within three business days (automatic or after approval), checks marketing templates for the sender identity and opt-out line, and exports the consent evidence. Every install, setting change and gate choice is audited.

**Architecture:** The extension is `runtime: builtin` (code in the main app, published by `messora migrate` like `webhooks`), so it needs no SDK hook: the core gets one Go extension point, `consent.MarketingGuard`, called from the two send paths that already apply consent — `messaging.Service.QueueTx` (inbox, API, partner, automations) and the campaign path (`campaigns.Service.Preflight`, `Start`, `Materialize`). The core decides scope and the requirement (pure `consent.DecideTurkey`); the new package `internal/modules/iys` implements the guard when the extension is active (`entitlements.Plan.Extension("iys") == ExtActive`), owns settings, the per-recipient status cache, the opt-out report queue, template checks and evidence export, and talks to integrators through a `Provider` interface. Opt-outs reach it through `consent.ObserveOptOuts`, which becomes a list of observers.

**Tech Stack:** Go (chi, kin-openapi, oapi-codegen, sqlc, goose, asynq outbox tasks and the scheduler), PostgreSQL with forced RLS, `platform/safehttp` for integrator calls, `platform/crypto.Sealer` for credentials, Next.js panel (`apps/web`, node:test), Expo app (`apps/mobile`, jest), Astro website (`apps/website`).

**Spec:** `docs/superpowers/specs/2026-12-13-iys-extension-design.md` (owner answers through the fourth round, 2026-12-13). Prerequisites, all merged on `main` before this plan starts: the extension core (`docs/superpowers/plans/2026-12-13-modules-as-extensions.md` Stage 1 and 2: `runtime: builtin`, matrix, `make builtins`, `versions.json` — merged as #177/#178) and the region plan (`docs/superpowers/plans/2026-12-13-tenant-user-region.md`: `tenants.country`).

**Delivery:** one PR. Branch `feat/iys-extension` from `main`; tasks are commits on it; `gh pr merge --auto --squash` after CI and the staging checklist (Task 16).

## Global Constraints

- **Six languages for every user-visible text:** tr, en, de, fr, it, es — panel (`apps/web/src/i18n/messages/<lang>/`), mobile (`apps/mobile/src/i18n/messages/<lang>/`), the extension's `locales/{tr,en,de,fr,it,es}.json` and `docs/{lang}/guide.md`, `privacy.yaml` locale keys, notification words (`internal/modules/notify/catalog.go`: if `Def` still has only `TR`/`EN` when this lands, add `DE`/`FR`/`IT`/`ES` `Words` and locale-prefix rendering with an English fallback in Task 12 — the departments plan's Task 5 does the same; whichever lands first owns it, the other rebases), API error texts the clients map (`apps/web/src/i18n/api-texts.ts`, mobile `errors.ts`), website phrase books (`apps/website/server/i18n/<lang>.mjs`). The help center is Turkish and English by design (`apps/website/src/data/routes.ts` `coreOnly`), so its İYS articles are TR/EN; the same steps are in the extension guide in all six languages.
- **Copy never promises compliance.** No text says or implies "you are now compliant / İYS'ye uygunsunuz / yasal olarak güvendesiniz". Texts say what is checked and that the sending business remains responsible for consent. `TestNoCompliancePromise` (Task 3) scans the extension's locales, guides and the panel's İYS messages for a forbidden-phrase list in six languages.
- **Scope is a hard line:** in scope = a contact whose `phone_e164` starts with `+90`, and a MARKETING template (`consent.MessageCategory(t.Category) == consent.Marketing`, which also catches unknown categories). Contacts without a phone (username/BSUID only) and UTILITY/AUTHENTICATION/service messages are out of scope. The company's region never widens or narrows the gate (owner, third round); it is read only to recommend the extension (Task 13).
- **No "send anyway".** With the requirement on, the only ways forward are "install the İYS extension" or "send only to people who consented". Exceptions are made only by the platform admin, globally or per company.
- **Spec-first API:** change `packages/openapi/openapi.yaml`, then `nice -n 15 make api sqlc api-docs mobile-api`; `nice -n 15 make api-check sqlc-check api-docs-check mobile-api-check` must pass. Never hand-edit generated code.
- **API changes are additive only.** The store mobile app 1.0.1 must not break: new response fields are optional and not added to `required`; new request fields optional; new refusals reuse existing statuses (409/422/503) with new `code` values, which 1.0.1 shows with its generic conflict text.
- **Tenancy:** every new tenant table has `tenant_id`, RLS enabled **and forced**, policy `tenant_isolation … USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id())` (pattern: `migrations/00049_mcp_server.sql`). The one platform table (`iys_exemptions`) is written by `messora_platform`, read by `messora_app`, and is added to `platformTables` in `internal/platform/database/tenancy_integration_test.go` with a comment.
- **Migrations:** next free number when written (`main` is at `00131` on 2026-12-22; the region plan and other in-flight work add more — renumber on rebase). `nice -n 15 make migrations-lint` after each.
- **No data deletion** on uninstall, pause or lapse: settings, status cache, reports and audit stay; reinstall picks them up. Sealed credentials stay sealed until the company deletes them in settings.
- **Secrets:** integrator credentials are sealed with `crypto.Sealer` (associated data `iys.credentials`), never returned by the API, never in audit `Changes`, never in logs (`audit.Entry` redacts defensively, but do not rely on it).
- **No real customers:** nothing to migrate for existing tenants; staging data may be deleted.
- **Commits:** author and committer `Furkan Meclis <71632315+furkanmeclis@users.noreply.github.com>`; no AI/assistant attribution anywhere (commits, PR text, branch names, code comments, docs).
- **Machine load:** every local command with `nice -n 15`, one heavy command at a time; integration suites (`//go:build integration`) in CI only, locally `nice -n 15 go vet -tags integration ./internal/app/ ./internal/platform/database/`. Install nothing on the Mac. Do not touch WhatsApp coexistence/BSUID code.

## Review Focus

1. **A marketing send to +90 without consent slips through a path.** With the requirement on and the extension not active, every path — campaign start, campaign materialisation, `POST /messages` (session and API key), `POST /partner/messages`, automation template steps — refuses an unconsented +90 recipient with `IYS_EXTENSION_REQUIRED`; UTILITY/AUTHENTICATION and non-+90/phoneless recipients pass. → `TestTurkeyRuleMatrix` (Task 4), `TestEverySendPathApplies` (Task 9), `TestCampaignStartNeedsIYS` (Task 10).
2. **An exemption or the global switch is changed by the wrong person, or not audited.** Only platform admins change the requirement and exemptions; every change is in the platform audit log with the company; companies have no endpoint for it. → `TestOnlyPlatformAdminChangesRequirement`, `TestExemptionAudited` (Task 5).
3. **İYS refusal ignored or İYS outage treated as consent.** RET → hard block (`iys_ret`); no İYS record → allowed with warning `iys_unknown` (decision below); provider error with no fresh cached status → never sent: campaign pauses `iys_unavailable`, a single send answers 503 `IYS_UNAVAILABLE`. → `TestRetBlocksUnknownWarns`, `TestOutageNeverSends` (Tasks 8 and 10).
4. **Opt-out not reported in time.** A WhatsApp opt-out of a +90 contact in a company with reporting on is queued with `due_at` three business days later (Istanbul calendar); automatic mode sends it; approval mode notifies and escalates the day before `due_at`; failures retry and notify. → `TestOptOutQueuedWithDueDate`, `TestDueSoonEscalates` (Task 11).
5. **Credentials leak.** Settings responses, audit entries, logs and the evidence export never contain the integrator secret. → `TestSettingsNeverReturnSecrets`, `TestAuditHasNoSecrets` (Task 7).

## Decisions taken in this plan

- **D1 — unknown İYS status = allow + warn** (the spec's open recommendation, adopted). When the integrator has no MESAJ record for a number (neither ONAY nor RET), the message is allowed and counted as a warning `iys_unknown` in preflight and recipient lists. RET blocks (cautious reading of the spec); ONAY is shown as a hint, never as WhatsApp consent.
- **D2 — "recorded marketing consent"** = the contact's own marketing consent is `opted_in` or `resubscribed` (`consent.StateOf`). İYS ONAY does not count as recorded consent.
- **D3 — paths covered:** the guard runs on every business-initiated MARKETING template send (campaigns, API, partner, automations, a member's single template from the inbox), the same paths where `consent.Decide` runs today. The spec names campaigns, API and partner bulk sends; a single send cannot be told apart from one message of a bulk run, so all are covered alike.
- **D4 — extension point (spec open question 4):** no SDK hook. İYS is `runtime: builtin`; the core defines `consent.MarketingGuard` and the main app wires `iys.Service` into it at start.
- **D5 — the opt-out phrase list:** the extension's settings page edits the **company's existing consent keyword lists** (`consent.Settings.Keywords`, Settings › Consent) instead of keeping a second list, and offers a one-click "add the suggested Turkish phrases" (istemiyorum, beni silin, dur, RET, …) that writes through `PUT /settings/consent` and is audited. Nothing is added silently at install.
- **D6 — İYS-side changes** pulled from an integrator (NetGSM consent-change webhook, İleti Merkezi status query) update only the İYS status cache and the contact's İYS badge; they never rewrite the contact's own consent.
- **D7 — business days** for the three-day report deadline: Monday–Friday in `Europe/Istanbul`, minus the dates in `iys.Holidays` (a Go table of official Turkish public holidays for 2026–2027, extended yearly; a test fails in December when next year is missing).
- **D8 — freshness:** a cached İYS status is used for 24 hours; older or missing statuses are fetched before sending.
- **D9 — the gate without the requirement:** when the requirement is off (globally or for the company), nothing is blocked; preflight still carries `iys.suggested = true` for campaigns with in-scope unconsented recipients so the panel can show the offer once per company (dismissal recorded in the audit log). This keeps the owner's original intent (Messora can show it offered the tool).
- **D10 — MCP:** the new tag `iys` is listed in `mcpExcludedTags` ("İYS credentials, reporting approvals and enforcement are a person's decision"); the assistant can only point to the Market page (`suggest_extension` exists for that).

## File map (new)

- `apps/backend/migrations/<n>_iys.sql`
- `apps/backend/queries/app/iys.sql`, `apps/backend/queries/app/iys_platform.sql`
- `apps/backend/internal/modules/consent/turkey.go`, `turkey_test.go`, `guard.go`
- `apps/backend/internal/modules/iys/` — `iys.go` (service, wiring), `settings.go`, `enforcement.go`, `status.go`, `guard.go`, `reports.go`, `days.go`, `templates.go`, `evidence.go`, `handler.go`, `platform_handler.go`, `*_test.go`
- `apps/backend/internal/modules/iys/provider/` — `provider.go` (interface), `iletimerkezi/`, `netgsm/`, `direct/`, `iysfake/` (fake server for tests)
- `extensions/iys/` — `extension.yaml`, `privacy.yaml`, `locales/{tr,en,de,fr,it,es}.json`, `docs/{tr,en,de,fr,it,es}/guide.md`, `assets/icon.svg`, `CHANGELOG.md`
- `apps/web/src/app/(panel)/settings/iys/` — `page.tsx`, `iys-settings.tsx`, `reports.tsx`, `templates.tsx`, `actions.ts`
- `apps/web/src/app/(panel)/campaigns/iys-gate.tsx`
- `apps/web/src/app/platform-admin/(console)/settings/iys/page.tsx`, `apps/web/src/app/platform-admin/(console)/tenants/[id]/tenant-iys.tsx`
- `apps/mobile/src/features/campaigns/iys-gate.tsx`, `apps/mobile/src/__tests__/iys-gate.test.ts`
- `apps/website/src/content/help/{tr,en}/iys-iletimerkezi.md`, `iys-netgsm.md`, `iys-scope-and-checks.md`
- `docs/IYS.md`

---

## Phase 0 — Prerequisites and provider verification

### Task 1: Check prerequisites; verify the integrators' live APIs

**Files:**
- Create: `docs/IYS.md` (sections: scope rule, enforcement, providers with the verified endpoints and limits, data stored, report deadline, what is not done)
- Create: `apps/backend/internal/modules/iys/provider/iysfake/testdata/*.json` (recorded response shapes from the providers' public docs)

- [ ] **Step 1:** On `main`, confirm the prerequisites exist: `grep -n "RuntimeBuiltin" apps/backend/internal/extensions/registry/registry.go`, `ls apps/backend/internal/extensions/builtin/versions.json`, `grep -n "func (p Plan) Extension" apps/backend/internal/platform/entitlements/extensions.go`, `grep -n "GetTenantCountry" apps/backend/queries/app/platform.sql` (region plan). If one is missing, stop and report — this plan does not build them.
- [ ] **Step 2:** Read the live API documentation of **İleti Merkezi** (consent create, consent check — batch size, the spec says up to 5,000 recipients per request — authentication, the panel toggle that enables API access, sandbox) and **NetGSM** (İYS address upload, result query, consent-change webhook and its signature/verification) and of **İYS** itself (`POST /oauth2/token` password grant, `iysCode` + `brandCode`, sandbox `https://api.sandbox.iys.org.tr`, production `https://api.iys.org.tr`, single/bulk consent add, status query, change pull). Record in `docs/IYS.md`: base URLs, auth, request/response shapes, batch limits, rate limits, error codes, what "no record" looks like. Mark anything not verifiable as unverified.
- [ ] **Step 3:** Re-check the two legal readings the spec flags (the 250,000-address threshold for direct access; Tebliğ Art. 7(1)/14 on SaaS acting for a brand) against İYS's own published material; write the finding in `docs/IYS.md`. If either reading makes the integrator path (option a) unlawful or impossible, stop and report to the owner before Task 6.
- [ ] **Step 4:** Commit `docs(iys): verified integrator APIs and scope`.

**Findings (2026-12-22):** recorded in `docs/IYS.md` §3–4. İleti Merkezi verified from its public docs (consent check is one recipient per request; create up to 5,000; no sandbox). NetGSM and direct İYS shapes come from open-source clients and are marked UNVERIFIED; the NetGSM consent-change webhook has no public format, so it is authenticated by a per-company URL token. The integrator path is lawful under Tebliğ Art. 7; the 250,000 threshold is unconfirmed. The plan continues; the platform switch stays off until the UNVERIFIED items are confirmed.

---

## Phase 1 — Schema, extension folder, core rule

### Task 2: Schema — settings, status cache, report queue, exemptions, permissions

**Files:**
- Create: `apps/backend/migrations/<n>_iys.sql`, `apps/backend/queries/app/iys.sql`, `apps/backend/queries/app/iys_platform.sql`
- Modify: `apps/backend/internal/platform/database/tenancy_integration_test.go` (`platformTables` gains `iys_exemptions`; `TestRowLevelSecurityIsolatesTenants` gains one assertion for `iys_settings`)
- Generated: `apps/backend/internal/db/*`

**Interfaces:**
- Tenant tables (forced RLS):
  - `iys_settings (tenant_id uuid PRIMARY KEY DEFAULT app_tenant_id() REFERENCES tenants ON DELETE CASCADE, provider text NOT NULL CHECK IN ('iletimerkezi','netgsm','direct'), iys_code text CHECK (iys_code ~ '^[0-9]{1,12}$'), brand_code text CHECK (brand_code ~ '^[0-9]{1,12}$'), sender_kind text NOT NULL DEFAULT 'company' CHECK IN ('company','sole_trader'), trade_name text CHECK (length ≤ 200), mersis text CHECK (mersis ~ '^[0-9]{16}$'), sole_trader_name text CHECK (length ≤ 120), sole_trader_id_enc bytea NULL, recipient_type text NOT NULL DEFAULT 'BIREYSEL' CHECK IN ('BIREYSEL','TACIR'), report_mode text NOT NULL DEFAULT 'approval' CHECK IN ('off','automatic','approval'), notify_user_ids uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality ≤ 20), credentials_enc bytea NULL, credentials_hint text NULL CHECK (length ≤ 40), verified_at timestamptz NULL, updated_by uuid REFERENCES users ON DELETE SET NULL, created_at, updated_at)`.
  - `iys_statuses (tenant_id, phone_e164 text CHECK (phone_e164 ~ '^\+90[0-9]{10}$'), message_status text NOT NULL CHECK IN ('ONAY','RET','NONE'), call_status text NULL CHECK IN ('ONAY','RET','NONE'), source text NOT NULL CHECK IN ('check','webhook','pull'), checked_at timestamptz NOT NULL, PRIMARY KEY (tenant_id, phone_e164))`; index `(tenant_id, checked_at)`.
  - `iys_reports (id uuid pk uuidv7, tenant_id, contact_id uuid NULL → contacts ON DELETE SET NULL, phone_e164 text NOT NULL, status text NOT NULL CHECK IN ('RET','ONAY'), channel text NOT NULL DEFAULT 'MESAJ' CHECK IN ('MESAJ'), recipient_type text NOT NULL, consent_at timestamptz NOT NULL, source text NOT NULL CHECK IN ('keyword','manual','import','api','automation','meta_user_preferences'), due_at timestamptz NOT NULL, state text NOT NULL CHECK IN ('awaiting_approval','queued','sent','failed','cancelled'), attempts int NOT NULL DEFAULT 0, last_error text NULL CHECK (length ≤ 1000), provider_ref text NULL, decided_by uuid NULL, decided_at timestamptz NULL, sent_at timestamptz NULL, created_at, updated_at)`; indexes `(state, due_at)`, `(contact_id, created_at DESC)`; partial unique `(tenant_id, phone_e164, status, consent_at)` so a retried observer does not double-queue.
- Platform table: `iys_exemptions (tenant_id uuid PRIMARY KEY REFERENCES tenants ON DELETE CASCADE, reason text NOT NULL CHECK (length BETWEEN 1 AND 500), created_by uuid REFERENCES users ON DELETE SET NULL, created_at)`; `REVOKE INSERT, UPDATE, DELETE … FROM messora_app; GRANT SELECT …` (pattern of `tax_rates` in `00104`).
- The global switch is not a table: `platformcfg` gets a new section (Task 5).
- Permissions: `iys.read` ('iys', 'See İYS settings, reports and checks'), `iys.manage` ('iys', 'Change İYS settings and decide İYS reports'). Owner/admin: both; manager: `iys.read`.
- Queries (`iys.sql`): `GetIysSettings`, `UpsertIysSettings`, `SetIysCredentials`, `ClearIysCredentials`, `MarkIysVerified`, `GetIysStatuses (phones text[])`, `UpsertIysStatus`, `InsertIysReport` (`ON CONFLICT DO NOTHING`), `ListIysReports (state narg, keyset)`, `GetIysReportForUpdate`, `DecideIysReport`, `SetIysReportResult`, `ListDueIysReports (state, due_before, lim)` (`FOR UPDATE SKIP LOCKED`), `CountIysReportsByState`, `ListMarketingTemplates (account)`, `ListIysEvidence (from, to, keyset)` (contacts × `consent_events` × `iys_reports`).
- Queries (`iys_platform.sql`): `IsIysExempt (tenant_id) bool`, `ListIysExemptions`, `InsertIysExemption`, `DeleteIysExemption`.

- [ ] **Step 1:** Write the up/down migration and queries.
- [ ] **Step 2:** `nice -n 15 make sqlc && nice -n 15 make migrations-lint` → clean; `cd apps/backend && nice -n 15 go build ./... && nice -n 15 go vet -tags integration ./internal/platform/database/` → clean.
- [ ] **Step 3:** Commit `feat(iys): settings, status cache, report queue and exemptions schema`.

### Task 3: The extension folder `extensions/iys/`

**Files:**
- Create: `extensions/iys/extension.yaml`, `privacy.yaml`, `locales/{tr,en,de,fr,it,es}.json`, `docs/{tr,en,de,fr,it,es}/guide.md`, `assets/icon.svg`, `CHANGELOG.md`
- Generated: `apps/backend/internal/extensions/builtin/registry/iys/` (`nice -n 15 make builtins`), `apps/backend/internal/extensions/builtin/versions.json` (`go test ./internal/extensions/builtin/ -run TestBuiltinVersionsArePinned -update`)
- Create: `apps/backend/internal/modules/iys/copy_test.go`

**Interfaces:**
- `extension.yaml` (modelled on `extensions/webhooks/extension.yaml`): `key: iys`, `version: 1.0.0`, `kind: addon`, `publisher: messora`, `categories: [addon]`, `runtime: builtin`, no `requires`, `pricing: [{ id: free, model: free }]` (free → offered `included` on every plan without a matrix row, `entitlements.DefaultOffer`), `permissions: []`, `links: { docs: docs/{lang}/guide.md, support: https://messora.tech/help }`.
- `privacy.yaml`: role (Messora processes on the company's instruction); flow `status_checks` (`messora_to_third_party`, data `[contact.phone]`, destination `customer_chosen` — the company's İYS integrator or İYS), flow `opt_out_reports` (data `[contact.phone, consent.marketing]`, optional — off when `report_mode = off`), flow `consent_changes_in` (`third_party_to_messora`, data `[contact.phone, consent.iys_status]`); `stored_by_messora`: `[iys.credentials]` encrypted `until_deleted`, `[iys.status]` plain `until_deleted`, `[iys.reports]` plain `until_deleted`; `not_done`: sell, train, send to anyone but the chosen integrator; `responsibility`: the company remains responsible for having consent; `subprocessor: false`.
- Guide (six languages): what is checked and when (scope rule +90 / MARKETING only), choosing İleti Merkezi or NetGSM, where to find the keys in their panels (from Task 1), report modes, what Messora does not do (it does not obtain consent for you, it does not make you compliant on its own).
- `copy_test.go` — `TestNoCompliancePromise`: forbidden phrases per language (e.g. tr "uyumlu hale", "yasal olarak güvende", "İYS uyumlusunuz"; en "you are compliant", "fully compliant", "guarantees compliance"; and equivalents in de/fr/it/es) do not appear in `extensions/iys/locales/*.json`, `extensions/iys/docs/*/guide.md` or `apps/web/src/i18n/messages/*/iys.ts` (read from the repo root by relative path, like `builtin_test.go` reads `extensions/`).

- [ ] **Step 1: Failing tests:** `nice -n 15 make extensions-check` (folder missing → the registry tests that list built-ins expect `iys` once you add it to the expected list in `internal/extensions/builtin/builtin_test.go`), `TestNoCompliancePromise`.
- [ ] **Step 2:** Add the folder; `nice -n 15 make builtins`; pin the version (`-update`).
- [ ] **Step 3:** `nice -n 15 make extensions-check`, `cd apps/backend && nice -n 15 go test ./internal/extensions/... ./internal/modules/iys/ -run 'Builtin|NoCompliance'` → PASS.
- [ ] **Step 4:** Commit `feat(iys): İYS as a free built-in extension`.

### Task 4: Core rule — Turkish scope and the requirement (`consent.DecideTurkey`)

**Files:**
- Create: `apps/backend/internal/modules/consent/turkey.go`, `turkey_test.go`, `guard.go`
- Modify: `apps/backend/internal/modules/consent/policy.go` (`ErrorCode`, `Explain`, new reasons)

**Interfaces:**
```go
// In scope: a +90 phone and a marketing message.
func InTurkeyScope(c db.Contact, category string) bool

// HasRecordedMarketingConsent: marketing opted_in or resubscribed (D2).
func HasRecordedMarketingConsent(s State) bool

// IYSStatus is what the company's İYS integrator says for the number.
type IYSStatus string // "ONAY", "RET", "NONE", "" (not looked up)

type TurkeyRule struct {
    Required        bool // the platform requirement applies to this company (global on, not exempt)
    ExtensionActive bool // iys installed, entitled, active and configured (verified credentials)
}

// DecideTurkey runs after Decide allowed the message, only for in-scope recipients:
//  - extension active: RET → hard block iys_ret; NONE → warn iys_unknown (D1); ONAY → allow;
//    "" (lookup failed, nothing fresh) → block iys_unavailable (never sent).
//  - extension not active, required: recorded consent → allow; else block iys_required.
//  - extension not active, not required: allow.
func DecideTurkey(s State, st IYSStatus, r TurkeyRule) Decision

// Reasons.
const (
    ReasonIYSRequired    = "iys_required"
    ReasonIYSRet         = "iys_ret"
    ReasonIYSUnknown     = "iys_unknown"
    ReasonIYSUnavailable = "iys_unavailable"
)
// ErrorCode: iys_required → IYS_EXTENSION_REQUIRED (409), iys_ret → IYS_REFUSED (422),
// iys_unavailable → IYS_UNAVAILABLE (503, retryable).
```
- `guard.go`:
```go
// MarketingGuard is the İYS extension point (D4). Rule and Statuses are called
// only for in-scope recipients of a marketing message.
type MarketingGuard interface {
    Rule(ctx context.Context, q *db.Queries) (TurkeyRule, error)
    // Statuses returns the İYS status per +90 number (cache ≤ 24 h, else a provider
    // call); a number missing from the map could not be looked up.
    Statuses(ctx context.Context, q *db.Queries, phones []string) (map[string]IYSStatus, error)
}
func SetMarketingGuard(g MarketingGuard) // one per process, like ObserveOptOuts
func Guard() MarketingGuard               // nil-safe: a no-op guard (Rule zero, no statuses)
```
- `ObserveOptOuts` becomes additive: `var optOutObservers []OptOutObserver`; `ObserveOptOuts(f)` appends; `notifyOptOut` calls each in order and returns the first error. `app/server.go:389` keeps its call.

- [ ] **Step 1: Failing tests** (pure)
  - `TestInTurkeyScope`: `+905321234567` + marketing → true; `+491701234567` → false; phoneless (BSUID) contact → false; `+90…` + utility/authentication/service → false.
  - `TestTurkeyRuleMatrix`: table over {required on/off} × {extension active/inactive} × {consent opted_in, unknown, resubscribed} × {ONAY, RET, NONE, ""} with the expected verdict and reason for each row (the rules above).
  - `TestTurkeyErrorCodes`: codes and HTTP statuses of the four reasons; `Explain` texts mention neither compliance nor legal safety.
  - `TestObserveOptOutsCallsAll`: two observers both called; the first error is returned.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/consent/ -run 'Turkey|ObserveOptOuts'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS (and the existing consent tests).
- [ ] **Step 5:** Commit `feat(consent): Turkish scope rule and the İYS extension point`.

---

## Phase 2 — Enforcement, providers, settings, statuses

### Task 5: Platform enforcement — the global switch and per-company exemptions

**Files:**
- Create: `apps/backend/internal/modules/iys/enforcement.go`, `platform_handler.go`, `enforcement_test.go`
- Modify: `apps/backend/internal/platform/platformcfg/platformcfg.go` (`KeyIYS = "iys"` in `Keys`; `Settings.IYS IYS`; `type IYS struct{ Required bool \`json:"required"\` }`, default `false`; `Decode` reads it), `packages/openapi/openapi.yaml`, `apps/backend/internal/app/server.go` (routes)
- Test: `apps/backend/internal/modules/iys/enforcement_test.go`, `apps/backend/internal/app/iys_integration_test.go`

**Interfaces:**
- OpenAPI (tag `platform`, platform admin security as the neighbouring `/platform/*` operations):
  - `GET /platform/iys` `getPlatformIysSettings` → `{required: bool, exemptions: int}`; `PUT /platform/iys` `updatePlatformIysSettings` `{required: bool, reason: string 1..500}`.
  - `GET /platform/iys/exemptions` `listPlatformIysExemptions` → `[{tenant {id, name, slug}, reason, created_by {id, name}, created_at}]`.
  - `PUT /platform/tenants/{tenantId}/iys-exemption` `setPlatformTenantIysExemption` `{reason}`; `DELETE /platform/tenants/{tenantId}/iys-exemption` `deletePlatformTenantIysExemption` `{reason}` (body allowed as the suspend endpoints do, or `?reason=`).
  - `PlatformTenantDetail.iys {required: bool, exempt: bool, extension_state: string}` (optional).
- `iys.Enforcement`: `Required(ctx context.Context, tenantID uuid.UUID) (bool, error)` = `platformcfg.Source.Get(ctx).IYS.Required && !IsIysExempt(tenantID)`, cached 30 s per tenant (invalidated on the replica that writes, like `platformcfg.Source`).
- Audit: `iys.requirement_update` (`{required: [old,new], reason}`) and `iys.exemption_add` / `iys.exemption_remove` (`{reason}`, `Tenant: &id`) to the platform audit log (`audit.Record`); the exemption is also written to the company's own audit log (`audit.RecordInTenant`, action `iys.exemption_add|remove`, actor the platform admin) so the company can see the decision.
- Companies have **no** operation that changes either.

- [ ] **Step 1: Failing tests**
  - `TestRequiredFollowsSwitchAndExemption` (unit with a fake source/querier): off → false; on → true; on + exempt → false.
  - `TestOnlyPlatformAdminChangesRequirement` (integration): a tenant owner's session calling `PUT /platform/iys` → 401/403; platform admin → 200 and one platform audit row with the reason.
  - `TestExemptionAudited` (integration): add and remove → two platform rows and two tenant rows; `PlatformTenantDetail.iys.exempt` follows.
- [ ] **Step 2:** `nice -n 15 make api sqlc api-docs mobile-api`; `cd apps/backend && nice -n 15 go test ./internal/modules/iys/ ./internal/platform/platformcfg/ -run 'Required|IYS'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS; `nice -n 15 go vet -tags integration ./internal/app/`; `nice -n 15 make api-check api-docs-check mobile-api-check`.
- [ ] **Step 5:** Commit `feat(iys): platform requirement switch and per-company exemptions`.

### Task 6: Provider interface, İleti Merkezi, NetGSM, direct İYS, fake

**Files:**
- Create: `apps/backend/internal/modules/iys/provider/provider.go`, `iletimerkezi/client.go`, `iletimerkezi/client_test.go`, `netgsm/client.go`, `netgsm/client_test.go`, `netgsm/webhook.go`, `direct/client.go`, `direct/client_test.go`, `iysfake/server.go`

**Interfaces:**
```go
package provider

type Credentials map[string]string // field → value; fields per provider below

type Recipient struct{ Phone string; Type string } // Type BIREYSEL|TACIR
type Status struct{ Phone, Message, Call string }  // ONAY|RET|NONE; "" = not answered
type Change struct {
    Phone, Status, Type string // Status RET|ONAY, channel MESAJ
    At                  time.Time
    Source              string
}
type Result struct{ Phone, Ref, Error string }

type Provider interface {
    Key() string                 // "iletimerkezi" | "netgsm" | "direct"
    Fields() []Field             // what the settings form asks for (labels are locale keys)
    MaxBatch() int               // İleti Merkezi 5000 (verify in Task 1), others from their docs
    Test(ctx context.Context, c Credentials, ids Identity) error
    Check(ctx context.Context, c Credentials, ids Identity, rs []Recipient) ([]Status, error)
    Report(ctx context.Context, c Credentials, ids Identity, cs []Change) ([]Result, error)
}
type Identity struct{ IYSCode, BrandCode string }
type Field struct{ Key, Label string; Secret bool }

func Lookup(key string) (Provider, bool) // registry; adding an integrator = one package + one line
```
- Every client uses a `*safehttp.Client` passed in (`safehttp.New(...)` as other outbound integrations do), a 10 s timeout per request, and maps HTTP/API errors to `provider.ErrAuth`, `provider.ErrRateLimited{RetryAfter}`, `provider.ErrUnavailable`.
- `direct` implements İYS's OAuth2 password grant (`POST /oauth2/token`), caches the token until expiry, uses sandbox/production base URL by a `sandbox` field.
- `netgsm/webhook.go`: `func ParseConsentChange(r *http.Request, secret string) ([]Status, error)` — verification as NetGSM documents it (Task 1).
- `iysfake`: an `httptest.Server` that speaks all three APIs from `testdata/` (status per number configurable, failure injection).
- Endpoints, field names and limits come from `docs/IYS.md` (Task 1); do not guess them.

- [ ] **Step 1: Failing tests** per client against `iysfake`: `TestCheckBatchesAtMax` (10,001 numbers → three requests for MaxBatch 5000), `TestCheckMapsStatuses` (ONAY/RET/none), `TestReportReturnsRefs`, `TestAuthErrorIsErrAuth`, `TestRateLimitedCarriesRetryAfter`, `TestDirectTokenCached`, `TestNetgsmWebhookRejectsBadSignature`.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/iys/provider/...` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5:** Commit `feat(iys): integrator clients for İleti Merkezi, NetGSM and direct İYS`.

### Task 7: Settings service and company API

**Files:**
- Create: `apps/backend/internal/modules/iys/iys.go`, `settings.go`, `handler.go`, `settings_test.go`
- Modify: `packages/openapi/openapi.yaml`, `apps/backend/internal/app/server.go` (construct `iys.New(pool, Options{Sealer, HTTP, Entitlements, Platform, Logger})`, register routes, `consent.SetMarketingGuard(iysSvc)`), `apps/backend/internal/modules/mcp/coverage_test.go` (`mcpExcludedTags["iys"]`, D10)
- Test: `apps/backend/internal/modules/iys/settings_test.go`, `apps/backend/internal/app/iys_integration_test.go`

**Interfaces:**
- OpenAPI (tag `iys`; every operation except `getIysStatus` answers 403 `EXTENSION_NOT_ACTIVE` with `state` when `iys` is not active — `entitlements.ErrExtension("iys", st)`):
  - `GET /iys/status` `getIysStatus` — `x-mobile: true`, security `session: []` (any member): `{required: bool, exempt: bool, extension: {state, configured: bool}, suggested: bool}` (`suggested` = the company's region is TR or it has +90 contacts and the extension is not installed).
  - `GET /iys/settings` `getIysSettings` (`iys.read`) → `IysSettings {provider, iys_code, brand_code, sender_kind, trade_name, mersis, sole_trader_name, recipient_type, report_mode, notify_user_ids, credentials: {set: bool, hint?: string}, verified_at?, providers: [{key, name, fields: [{key, label, secret}]}]}` — never a secret value; `sole_trader_id` is write-only too.
  - `PUT /iys/settings` `updateIysSettings` (`iys.manage`) — body `IysSettingsInput` with optional `credentials: {<field>: value}` (replaces all) and `clear_credentials: bool`; any change to provider or credentials resets `verified_at`.
  - `POST /iys/settings/test` `testIysConnection` (`iys.manage`) → `{ok: bool, error_code?: string, message?: string}`; success sets `verified_at`.
- Validation: MERSİS 16 digits; trade name required for `company`, name + 11-digit TCKN (check digits as `billing.CheckTaxNumber` does for individuals) for `sole_trader`; `iys_code`/`brand_code` digits; `notify_user_ids` active members.
- "Configured" = settings row + credentials + `verified_at` not null. An active but unconfigured extension counts as **not active** for the guard (`TurkeyRule.ExtensionActive = false`) and `getIysStatus` says `configured: false`; the panel shows a setup banner.
- Audit (tenant log): `iys.settings_update` with changed field names and non-secret old/new values; credential changes as `{"credentials": "replaced"|"cleared"}`; `iys.connection_test` `{ok}`. Install/uninstall are already audited by the extensions module (`extension.install` / `extension.uninstall`); verify the action names and add nothing.

- [ ] **Step 1: Failing tests**
  - `TestSettingsNeverReturnSecrets`: after saving credentials `{api_key: "s3cr3t"}` the GET body does not contain `s3cr3t`, `credentials.set == true`, hint is the last four characters only when the provider marks the field as hintable.
  - `TestAuditHasNoSecrets`: the audit row of the change contains `"credentials": "replaced"` and not the value.
  - `TestProviderChangeResetsVerification`.
  - `TestSoleTraderNeedsValidTCKN`, `TestMersisFormat`.
  - `TestSettingsNeedActiveExtension` (integration): not installed → 403 `EXTENSION_NOT_ACTIVE` state `not_installed`; `getIysStatus` still 200.
  - `TestEveryTenantTagHasAPackOrAReason` (existing guard) stays green with the `iys` entry.
- [ ] **Step 2:** `nice -n 15 make api sqlc api-docs mobile-api`; `cd apps/backend && nice -n 15 go test ./internal/modules/iys/ ./internal/modules/mcp/ -run 'Settings|Audit|Provider|SoleTrader|Mersis|EveryTenantTag'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS; `nice -n 15 go vet -tags integration ./internal/app/`; `nice -n 15 make api-check sqlc-check api-docs-check mobile-api-check`.
- [ ] **Step 5:** Commit `feat(iys): settings, connection test and status API`.

### Task 8: Status lookup with a 24-hour cache; the guard implementation

**Files:**
- Create: `apps/backend/internal/modules/iys/status.go`, `guard.go`, `status_test.go`

**Interfaces:**
- `(*Service).Rule(ctx, q) (consent.TurkeyRule, error)` — `Required` from `Enforcement.Required(tenant.ID(ctx))`; `ExtensionActive` = plan extension state `active` (via the entitlements provider already used by the extensions module) ∧ configured.
- `(*Service).Statuses(ctx, q, phones) (map[string]consent.IYSStatus, error)` — reads `GetIysStatuses`; numbers with `checked_at` older than 24 h (D8) or missing are fetched with `provider.Check` in `MaxBatch` chunks, written with `UpsertIysStatus (source 'check')`; a provider error leaves those numbers out of the map (→ `iys_unavailable` in `DecideTurkey`) and returns no error, so callers decide per recipient; `ErrAuth` additionally clears `verified_at` and notifies the company (`iys.connection_failed`, Task 12).
- `iys.Holidays` and `BusinessDaysAfter(t time.Time, n int) time.Time` live in `days.go` (D7), tested here because Task 11 needs them.

- [ ] **Step 1: Failing tests** (fake provider, fake querier)
  - `TestRetBlocksUnknownWarns`: statuses RET/NONE/ONAY → `DecideTurkey` block `iys_ret` / warn `iys_unknown` / allow.
  - `TestFreshCacheSkipsProvider`: a status checked 2 h ago → no provider call; 25 h ago → one call.
  - `TestOutageNeverSends`: provider down, no cache → the number is absent → `iys_unavailable` block.
  - `TestAuthFailureUnverifies`.
  - `TestBusinessDaysAfter`: Friday 18:00 + 3 → Wednesday 18:00 (Istanbul); across a holiday in `Holidays` skips it; `TestHolidaysCoverNextYear` fails when the table lacks next year after 1 December.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/iys/ -run 'Ret|Cache|Outage|AuthFailure|BusinessDays|Holidays'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5:** Commit `feat(iys): status lookup with a day's cache and the marketing guard`.

---

## Phase 3 — Send paths

### Task 9: Single sends — inbox, API, partner, automations

**Files:**
- Modify: `apps/backend/internal/modules/messaging/consent.go` (`checkConsent` and `recheckConsent` apply `consent.DecideTurkey` after `Decide` allowed, for in-scope recipients, with `consent.Guard()`), `apps/backend/internal/modules/messaging/messaging.go` (`QueueTx` passes the contact and category it already has), `packages/openapi/openapi.yaml` (`sendMessage` and `POST /partner/messages` descriptions list `409 IYS_EXTENSION_REQUIRED`, `422 IYS_REFUSED`, `503 IYS_UNAVAILABLE`; no schema change)
- Test: `apps/backend/internal/modules/messaging/messaging_test.go` (unit), `apps/backend/internal/app/iys_integration_test.go`

**Interfaces:**
- In `QueueTx` the existing order stays: window check → `checkConsent` (now Decide, then DecideTurkey) → address. A warn `iys_unknown` is stored like other warnings (the message's consent detail, if the row has one; otherwise only counted in campaigns).
- `recheckConsent` (right before Meta) re-applies the Turkish rule with the cached status only (no provider call on the hot path; a status older than 24 h is still used here because the queue-time check fetched it — document in the function comment). A new RET since queueing blocks.
- Partner sends get the same errors (`partners/sending.go` calls `messaging.QueueTx`); add the codes to `docs/PARTNERS.md`.

- [ ] **Step 1: Failing tests**
  - `TestEverySendPathApplies` (integration, requirement on, extension not installed, a +90 contact with unknown consent and a MARKETING template): `POST /messages` (session) → 409 `IYS_EXTENSION_REQUIRED`; the same with an API key → 409; `POST /partner/messages` → 409; an automation template step → the run fails at the step with that code; a UTILITY template → 202; a `+49` contact → 202; a phoneless contact → unchanged behaviour.
  - `TestRecheckBlocksNewRet` (unit): queued while NONE, cache now RET → `recheckConsent` blocks `iys_ret`.
  - `TestGuardOffIsToday` (unit): `consent.Guard()` default → no behaviour change (all existing messaging tests stay green).
- [ ] **Step 2:** `nice -n 15 make api api-docs`; `cd apps/backend && nice -n 15 go test ./internal/modules/messaging/ -run 'Recheck|GuardOff'` → FAIL; integration compiles.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS; `nice -n 15 go vet -tags integration ./internal/app/`; `nice -n 15 make api-check api-docs-check`.
- [ ] **Step 5:** Commit `feat(messaging): İYS rule on every marketing template send to +90`.

### Task 10: Campaigns — preflight, start, "send only to people who consented", materialisation, gate choices

**Files:**
- Modify: `apps/backend/internal/modules/campaigns/consent.go` (`sendRules` gains `turkey consent.TurkeyRule`; `decide`/`decideGroup` apply `DecideTurkey`; `Preflight` fills the İYS block), `apps/backend/internal/modules/campaigns/campaigns.go` (`Audience.ConsentedOnly`; `Start` refuses; `Materialize` looks up statuses per page and skips with reasons; pauses `iys_unavailable`), `apps/backend/internal/modules/campaigns/pauses.go` (`PauseReasonIYSUnavailable = "iys_unavailable"`), `apps/backend/internal/modules/contacts` (`ConsentGroups` gains `TurkeyPhone bool` in the group key so preflight can count in-scope recipients without loading rows), `apps/backend/internal/modules/campaigns/handler.go` (`apiReasons`, preflight mapping), `packages/openapi/openapi.yaml`, `apps/backend/internal/modules/iys/handler.go` (gate choice)
- Test: `apps/backend/internal/modules/campaigns/check_test.go` / new `iys_test.go`, `apps/backend/internal/app/campaigns_integration_test.go`

**Interfaces:**
- OpenAPI (all additive):
  - `CampaignAudience.consented_only: boolean` (default false) — "Send only to people who have marketing consent recorded in Messora (Turkish +90 numbers; others are unaffected)".
  - `CampaignPreflight.iys` (optional): `{required: bool, extension_active: bool, in_scope: int, unconsented: int, ret: int, unknown: int, unavailable: int, suggested: bool, text_version: string}`.
  - `startCampaign` documents 409 `IYS_EXTENSION_REQUIRED` with `details` `{unconsented, in_scope, text_version}` and 503 `IYS_UNAVAILABLE`.
  - `POST /iys/gate-choices` `recordIysGateChoice` — `x-mobile: true`, security `session: [campaigns.start]` (the same as `startCampaign`), body `{campaign_id?: uuid, choice: enum[install, consented_only, dismissed], text_version: string}` → 204. Not gated by the extension (it records the choice that leads to it).
  - The pause reason `iys_unavailable` is a new value of the free-string `paused_reason` / `CampaignPause.reason` (not an enum): add it to both descriptions. Confirm that 1.0.1's `apps/mobile/src/features/campaigns/pills.tsx` renders an unknown reason with its fallback (it must, as `license_restricted` was added the same way); if it does not, report it before merging.
- Rules:
  - `Preflight` with requirement on and extension not active: `unconsented` = in-scope recipients without recorded consent; they are counted as **blocked** with reason `iys_required` unless `audience.consented_only` (then skipped with `iys_no_consent`, same count, not an error).
  - `Start`: requirement on ∧ extension not active ∧ `unconsented > 0` ∧ `!consented_only` → 409 `IYS_EXTENSION_REQUIRED`. With the extension active, `Start` does not call the provider (that is materialisation's job); it only checks `configured`.
  - `Materialize`: per page, collect in-scope phones, `Guard().Statuses`; RET → skipped `iys_ret`; NONE → pending (warn counted); missing (outage) → stop the page, `recordPauseChange(kind: iys_unavailable)`, notify (`campaign` pause notification already exists), resume retries from the cursor.
  - `text_version` is the version string of the dialog text (`iys-gate-2026-12`), defined once in `iys` and returned by preflight so the client sends back what it showed.
- Audit: `iys.gate_choice` (tenant log) `{choice, campaign_id, text_version, unconsented}` with the member as actor; `consented_only` saved on the campaign is also in the campaign's existing update audit.

- [ ] **Step 1: Failing tests**
  - `TestCampaignStartNeedsIYS` (integration): requirement on, no extension, 3 +90 unknown + 2 +90 opted_in + 1 +49 unknown → preflight `in_scope 5, unconsented 3`; start → 409 `IYS_EXTENSION_REQUIRED`; set `consented_only` → start ok; recipients: 3 skipped `iys_no_consent`, 3 pending.
  - `TestCampaignWithExtension` (integration with `iysfake`): statuses RET, NONE, ONAY → 1 skipped `iys_ret`, 2 pending, preflight `ret 1, unknown 1`.
  - `TestCampaignPausesOnIYSOutage` (integration): fake down → status `paused` reason `iys_unavailable`; fake back + resume → completes, no duplicate recipients.
  - `TestRequirementOffSuggestsOnly` (unit): requirement off, extension absent → nothing blocked, `iys.suggested == true`.
  - `TestGateChoiceAudited` (integration).
- [ ] **Step 2:** `nice -n 15 make api sqlc api-docs mobile-api`; `cd apps/backend && nice -n 15 go test ./internal/modules/campaigns/ -run 'IYS|RequirementOff'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS; `nice -n 15 go vet -tags integration ./internal/app/`; `nice -n 15 make api-check sqlc-check api-docs-check mobile-api-check`.
- [ ] **Step 5:** Commit `feat(campaigns): İYS gate, consented-only audiences and İYS-aware materialisation`.

---

## Phase 4 — Reporting, templates, evidence, notifications

### Task 11: Opt-out reports to İYS (automatic or after approval), consent changes in

**Files:**
- Create: `apps/backend/internal/modules/iys/reports.go`, `reports_test.go`
- Modify: `apps/backend/internal/app/server.go` (`consent.ObserveOptOuts(iysSvc.OnOptOut)` next to the campaigns observer; the NetGSM webhook route at the hooks host next to `billing.PaytrCallbackPath`, path `/webhooks/iys/netgsm/{tenantToken}`), `apps/backend/internal/app/scheduler.go` (job `iys:reports` every 15 minutes, tenant fan-out as the existing jobs), `apps/backend/internal/app/worker.go` (outbox task `iys:report` handler), `packages/openapi/openapi.yaml`

**Interfaces:**
- `(*Service).OnOptOut(ctx, tx, q, contactID, at) error` — if the extension is active and configured, `report_mode != off`, and the contact's phone is +90: `InsertIysReport` (`status RET`, `source` from the contact's latest consent change source, `due_at = BusinessDaysAfter(at, 3)`, state `queued` for automatic or `awaiting_approval` for approval; automatic also writes outbox `iys:report`). Always (mode not off or off) notifies `notify_user_ids` (or owners/admins when empty) with `iys.opt_out` — the spec's "the company is notified when one arrives".
- Outbox task `iys:report` and scheduler job: send `queued` reports in `MaxBatch` chunks with `provider.Report`; success → `sent`, `provider_ref`; error → `attempts+1`, `last_error`, backoff (5 min, 30 min, 2 h, then every 6 h); after 3 failures notify `iys.report_failed`; approval reports due within one business day → notify `iys.report_due` once.
- OpenAPI (tag `iys`, gated): `GET /iys/reports` `listIysReports` (`iys.read`, filters `state`, keyset), `POST /iys/reports/{reportId}/approve` `approveIysReport` (`iys.manage`) → `queued` + outbox, `POST /iys/reports/{reportId}/cancel` `cancelIysReport` (`iys.manage`, reason required) → `cancelled`. Audit `iys.report_approve`, `iys.report_cancel`.
- NetGSM webhook (no session; the per-tenant token is a random 32-byte value stored sealed in `iys_settings` and shown in the NetGSM setup step): `ParseConsentChange` → `UpsertIysStatus (source 'webhook')` (D6). İleti Merkezi has no push (verify in Task 1): the 15-minute job refreshes statuses of contacts messaged in the last 30 days whose status is older than 24 h only if the provider offers a change pull; otherwise nothing.

- [ ] **Step 1: Failing tests**
  - `TestOptOutQueuedWithDueDate`: keyword opt-out Friday 18:00 → one report `awaiting_approval`, `due_at` Wednesday 18:00; automatic mode → `queued` and one outbox row; a +49 contact → no report; mode off → no report but the notification is sent.
  - `TestObserverIdempotent`: the observer called twice for the same change → one report.
  - `TestDueSoonEscalates`: approval report due tomorrow → one `iys.report_due` notification, not repeated on the next run.
  - `TestReportRetriesThenNotifies`: fake fails 3× → `failed`, one `iys.report_failed`.
  - `TestNetgsmWebhookUpdatesStatusOnly`: a RET change → status cache RET; the contact's `marketing_consent` unchanged.
- [ ] **Step 2:** `nice -n 15 make api sqlc api-docs`; `cd apps/backend && nice -n 15 go test ./internal/modules/iys/ -run 'OptOut|Observer|DueSoon|Retries|Webhook'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS; `nice -n 15 make api-check sqlc-check api-docs-check`.
- [ ] **Step 5:** Commit `feat(iys): report WhatsApp opt-outs to İYS within three business days`.

### Task 12: Marketing template checks, evidence export, notifications in six languages

**Files:**
- Create: `apps/backend/internal/modules/iys/templates.go`, `evidence.go`, `templates_test.go`, `evidence_test.go`
- Modify: `apps/backend/internal/modules/notify/catalog.go` (kinds `iys.opt_out`, `iys.report_due`, `iys.report_failed`, `iys.connection_failed`; category `compliance` appended to `Categories`; words in six languages — see Global Constraints), `apps/backend/internal/modules/campaigns/consent.go` (preflight `iys.template_findings` when the extension is active), `packages/openapi/openapi.yaml`
- Test: `apps/backend/internal/modules/notify/notify_test.go`

**Interfaces:**
- `func CheckTemplate(t db.MessageTemplate, s Settings) []Finding` — `Finding{Code string}` with codes `missing_trade_name` (neither the trade name nor the sole trader's name appears in body/footer), `missing_mersis` (company sender: the 16-digit MERSİS does not appear), `missing_opt_out` (no line matching the company's stop keywords or "RET"/"iptal" + a keyword hint in body/footer/quick-reply buttons), `missing_contact` (no phone/URL/address in body, footer or a button). Only MARKETING templates. Warnings, never blocks.
- OpenAPI (tag `iys`, gated): `GET /iys/templates` `listIysTemplateChecks` (`iys.read`) → `[{template {id, name, language}, findings: [code]}]`; `CampaignPreflight.iys.template_findings: [code]` (optional).
- `GET /iys/evidence` `exportIysEvidence` (`iys.read`, query `from`, `to`, max 366 days) → `text/csv` stream: contact phone, name, marketing consent status, consent source, consent time, consent note/wording, channel `whatsapp`, latest İYS status and time, reports (status, state, sent time, provider ref). Audit `iys.evidence_export` `{from, to, rows}`. Never includes credentials.
- Notifications: defaults in-app + e-mail on; mobile push on for `iys.report_due` and `iys.report_failed`.

- [ ] **Step 1: Failing tests**
  - `TestCheckTemplateFindings`: a template with trade name, MERSİS, "İptal için RET yazın" footer and a URL button → no findings; one without footer → `missing_opt_out`; sole trader without MERSİS → no `missing_mersis`.
  - `TestEvidenceCSV`: header row and one row per contact with the fields above; a 400-day range → 422.
  - `TestIYSKindsSixLanguages`: all four kinds have non-empty titles in tr, en, de, fr, it, es and `Render("de-DE", …)` returns the German title.
- [ ] **Step 2:** `nice -n 15 make api api-docs`; `cd apps/backend && nice -n 15 go test ./internal/modules/iys/ ./internal/modules/notify/ -run 'CheckTemplate|Evidence|IYSKinds'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS; `nice -n 15 make api-check api-docs-check`.
- [ ] **Step 5:** Commit `feat(iys): template checks, evidence export and notifications`.

---

## Phase 5 — Panel, platform admin, mobile

### Task 13: Panel — İYS settings page, reports, template checks, campaign gate dialog, Market recommendation

**Files:**
- Create: `apps/web/src/app/(panel)/settings/iys/{page.tsx,iys-settings.tsx,reports.tsx,templates.tsx,actions.ts}`, `apps/web/src/app/(panel)/campaigns/iys-gate.tsx`, `apps/web/src/lib/iys.ts`, `apps/web/src/lib/iys.test.ts`, `apps/web/src/i18n/messages/{tr,en,de,fr,it,es}/iys.ts`
- Modify: `apps/web/src/lib/settings-nav.ts` (entry `/settings/iys`, shown when the extension is installed — `palette-guard.test.ts` then covers it), `apps/web/src/app/(panel)/settings/settings-tabs.tsx`, `apps/web/src/i18n/messages/*/settings-nav.ts`, `apps/web/src/app/(panel)/campaigns/preflight.tsx` and `wizard.tsx` (İYS block, `consented_only` toggle, gate dialog on 409), `apps/web/src/app/(panel)/campaigns/actions.ts` (`recordIysGateChoice`), `apps/web/src/app/(panel)/market/[key]/page.tsx` (installed `iys` → "Open İYS settings" link), `apps/web/src/app/(panel)/recommendations/` (recommend `iys` when `getIysStatus.suggested`), `apps/web/src/i18n/api-texts.ts` (`IYS_EXTENSION_REQUIRED`, `IYS_REFUSED`, `IYS_UNAVAILABLE`, `IYS_NOT_CONFIGURED`), `apps/web/src/i18n/messages/*/index.ts` (register `iys`)

**Interfaces:**
- Settings page sections: provider choice (cards from `providers`), credentials form (fields from the provider; secrets write-only with "set" state), sender identity (company/sole trader), recipient type, report mode, who is notified, the consent keyword lists (D5: reads/writes `GET/PUT /settings/consent`, with "Add the suggested Turkish phrases"), connection test, reports table (approve/cancel with reason), template findings list, evidence export (date range → download).
- `iys.ts`: `gateChoices(preflight): Array<'install' | 'consented_only'>` (never a third), `gateText(lang, counts)` picks the six-language text keyed by `text_version`.
- The gate dialog explains in plain language (six languages): the rule (Turkish +90 numbers, marketing templates, recorded consent), the two choices, that the business remains responsible for consent; "Install İYS (free)" opens `/market/iys` and records `install`; "Send only to people who consented" sets `consented_only` and records it. No "send anyway".

- [ ] **Step 1: Failing tests** (`node --test`): `gateChoices` returns exactly `['install','consented_only']` when required and inactive, `[]` when not required; `gateText` has all six languages for the current `text_version`; message parity test covers `iys`; `palette-guard.test.ts` passes with the new route in `settings-nav.ts`.
- [ ] **Step 2:** `cd apps/web && nice -n 15 npm run test:unit` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS; `nice -n 15 npm run typecheck && nice -n 15 npm run lint` clean.
- [ ] **Step 5:** Commit `feat(panel): İYS settings, reports, template checks and the campaign gate`.

### Task 14: Platform admin — requirement switch, exemptions, company İYS state

**Files:**
- Create: `apps/web/src/app/platform-admin/(console)/settings/iys/page.tsx`, `apps/web/src/app/platform-admin/(console)/tenants/[id]/tenant-iys.tsx`
- Modify: `apps/web/src/app/platform-admin/(console)/settings/settings-nav.tsx` (İYS entry), `apps/web/src/app/platform-admin/(console)/tenants/[id]/tenant-client.tsx` (İYS card: required/exempt/extension state; add/remove exemption with `confirm-reason.tsx`), `apps/web/src/app/platform-admin/admin-actions.ts` (or a new `iys-actions.ts`), `apps/web/src/i18n/messages/{tr,en,de,fr,it,es}/platform.ts`
- Test: `apps/web/src/app/platform-admin/nav.test.ts` (the new settings route is reachable)

- [ ] **Step 1: Failing test** `nav.test.ts` lists `/settings/iys` in the admin settings navigation.
- [ ] **Step 2:** `cd apps/web && nice -n 15 npm run test:unit` → FAIL.
- [ ] **Step 3:** Implement: the switch needs a reason and shows how many companies are exempt; turning it on warns that marketing to +90 numbers without consent stops for every company without the extension.
- [ ] **Step 4:** → PASS; typecheck and lint clean.
- [ ] **Step 5:** Commit `feat(platform-admin): İYS requirement and company exemptions`.

### Task 15: Mobile — campaign gate, consented-only, error texts

**Files:**
- Create: `apps/mobile/src/features/campaigns/iys-gate.tsx`, `apps/mobile/src/features/campaigns/iys.ts` (same `gateChoices` rule as the web), `apps/mobile/src/__tests__/iys-gate.test.ts`
- Modify: `apps/mobile/src/features/campaigns/wizard-review.tsx` (İYS counts from preflight; the gate sheet on 409 `IYS_EXTENSION_REQUIRED` with "Send only to people who consented" and "Open İYS in the Market" → `features/market/extension-detail.tsx` for `iys`, where the free extension can be installed), `apps/mobile/src/features/campaigns/api.ts` (`recordIysGateChoice`, `consented_only`), `apps/mobile/src/features/campaigns/pills.tsx` (`iys_unavailable` pause reason, unknown reasons keep falling back), `apps/mobile/src/i18n/messages/{tr,en,de,fr,it,es}/{campaigns,errors}.ts`
- Generated: `apps/mobile/openapi.yaml`, `apps/mobile/src/api/schema.gen.ts`

- [ ] **Step 1: Failing jest tests** `gateChoices` (two choices, never three), error code `IYS_EXTENSION_REQUIRED` maps to the gate, `IYS_UNAVAILABLE` to a retry message; six-language keys present.
- [ ] **Step 2:** `cd apps/mobile && nice -n 15 npx jest src/__tests__/iys-gate.test.ts` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS; `nice -n 15 npm run typecheck && nice -n 15 npm run lint`; `nice -n 15 make mobile-api-check` clean.
- [ ] **Step 5:** Commit `feat(mobile): İYS gate in the campaign wizard`.

---

## Phase 6 — Help center, website, docs, release

### Task 16: Help articles, website feature, docs, staging, PR

**Files:**
- Create: `apps/website/src/content/help/{tr,en}/iys-iletimerkezi.md` ("İleti Merkezi ile İYS bağlama"), `iys-netgsm.md` ("NetGSM ile İYS kontrolü"), `iys-scope-and-checks.md` (what is checked and when; the scope rule: only Türkiye, only +90 numbers; what Messora does not do)
- Modify: `apps/website/src/data/help.ts` (register the three slugs), `apps/website/src/data/features.tr.ts`, `features.en.ts` (feature "İYS izinleri desteklenir" / "İYS consent support", stating plainly that it applies only in Türkiye and only to the phone numbers of customers in Türkiye (+90), linking the help articles), `apps/website/server/i18n/{de,fr,it,es}.mjs` (phrase-book entries for the feature strings; the build fails on a missing one), `docs/IYS.md` (complete), `docs/CONSENT.md` (the Turkish rule after `Decide`), `docs/EXTENSIONS.md` §15 (İYS as a free built-in; the `MarketingGuard` extension point), `docs/PARTNERS.md`, `docs/NOTIFICATIONS.md`, `docs/FEATURE_MATRIX.md`
- Run: `nice -n 15 make help-articles` (search list of help articles)

- [ ] **Step 1:** Write the articles and docs; `nice -n 15 make check` (fast gate) → clean; the website build runs in CI (`make links-check`).
- [ ] **Step 2:** Push `feat/iys-extension`, open the PR (English title "feat: İYS as a free extension with a platform requirement", body: summary, the decisions D1–D10, the review-focus items with their tests, the staging checklist; no attribution), `gh pr merge <n> --auto --squash` once CI is green and Step 4 is done.
- [ ] **Step 3:** Deploy the branch image to **staging only** (Dokploy, key from the Keychain, never printed). Use the integrators' sandboxes; never a production İYS account.
- [ ] **Step 4: Staging checklist** (test company with +90 and non-+90 contacts; record each result):
  1. Market shows İYS as free on every plan for a TR and a DE company; installing writes the tenant audit entry; the settings page is reachable from the Market and from Settings.
  2. Platform admin turns the requirement on (reason) → platform audit row. Campaign with a MARKETING template to unconsented +90 contacts → dialog with exactly two choices; "only consented" → campaign starts, unconsented +90 skipped `iys_no_consent`, the +49 contact gets the message; gate choice in the audit log with the text version.
  3. `POST /messages` with an API key (MARKETING, unconsented +90) → 409 `IYS_EXTENSION_REQUIRED`; UTILITY → 202; Partner API → 409.
  4. Exempt the company (reason) → sends go through; both audit logs show the exemption; remove it → blocked again.
  5. Configure İleti Merkezi sandbox, test connection → verified. Campaign → RET number skipped `iys_ret`, unknown numbers sent with the warning count in preflight and recipients.
  6. Stop the sandbox (wrong key) → campaign pauses `iys_unavailable`, admins notified; fix the key, resume → completes without duplicates.
  7. Customer writes "istemiyorum" (after adding the suggested phrases) → opted out, notification, report `awaiting_approval` with the due date three business days later; approve → sent to the sandbox; automatic mode → sent without approval.
  8. NetGSM sandbox webhook with a RET → status badge on the contact; consent unchanged.
  9. Template checks list a template without an opt-out line; evidence export downloads a CSV without secrets.
  10. Phone (new build): campaign wizard shows the gate; "only consented" works; store app 1.0.1 against staging shows a readable error for the 409 and does not crash on the new pause reason.
  11. Six languages: panel and phone in de, fr, it, es — no missing keys on the İYS settings, reports, gate dialog, platform admin İYS pages, notifications; no text promises compliance.
- [ ] **Step 5:** Owner hand-over in Turkish: what to try, the checklist results, the decisions D1–D10 for confirmation, open items (legal readings from Task 1, holidays table upkeep).

---

## Notes for the executor

- Order matters: Task 1 can stop the plan (legal reading, provider APIs); Tasks 4–8 make the rule testable without any UI; Tasks 9–10 change send behaviour only when the platform switch is on (it defaults to off), so merging mid-way does not change production behaviour.
- The guard must be cheap when nothing applies: `DecideTurkey` is only reached for +90 recipients of marketing messages, and `Rule` is cached 30 s per tenant; the provider is never called from `recheckConsent`.
- `consent.MessageCategory` treats unknown template categories as marketing: keep that, it is the strictest reading.
- Reuse, do not duplicate: consent keyword matching stays in `consent.Keywords` (D5); opt-out detection stays in `messaging/keywords.go`; İYS only observes the outcome through `consent.ObserveOptOuts`.
- The İYS extension never installs itself and is never installed by the assistant (`MARKET_ONLY`, `docs/EXTENSIONS.md` §15.2).
- Contacts reached only by username/BSUID are out of scope by construction (no `phone_e164`); do not touch the coexistence/BSUID code.
- If the region plan's `GetTenantCountry` is named differently on `main`, only `getIysStatus.suggested` changes.
