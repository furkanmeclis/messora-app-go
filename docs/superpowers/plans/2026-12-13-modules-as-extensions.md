# Modules as Extensions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Public API, Webhook, AI agents, MCP (with its tool packs and the AI assistant) into Market extensions whose use is decided by one per-company rights model, with a plan × extension matrix, paid extensions billed on the plan's proforma, and the screens that show "Planınıza dahil" / "Satın alınabilir".

**Architecture:** Built-in extensions are registry folders (`runtime: builtin`) published by the main app. A company may use an extension when it is installed, entitled (the plan's matrix says *included*, or a valid row in `tenant_extension_rights`), not paused, and everything it `requires` is active. `entitlements.DBProvider` computes this into `Plan.Extensions`; for the moved features `Plan.Has(f)` / `Plan.Require(f)` read it, so most call sites keep their code and only the source of truth changes.

**Tech Stack:** Go (chi, sqlc, pgx, goose migrations, OpenAPI spec-first with oapi-codegen), PostgreSQL with RLS, Next.js panel (`apps/web`), Expo app (`apps/mobile`), Astro website (`apps/website`), registry folders in `extensions/`.

**Spec:** `docs/superpowers/specs/2026-12-13-modules-as-extensions-design.md` (owner-approved 2026-12-13). Read it first; this plan argues from it.

**Delivery:** four stage PRs (owner's decision). Each stage leaves staging consistent on its own; merge in order. The **Departments** extension package (`docs/superpowers/specs/2026-12-13-departments-module-design.md`) depends on **Stage 1** (`requires`, the matrix, `runtime: builtin`, `sensitive`, the rights table) and must not start before Stage 1 is merged; İYS likewise.

## Global Constraints

- Every user-facing text in six languages: tr, en, de, fr, it, es (panel `apps/web/src/i18n`, mobile i18n, registry `locales/*.json`, website).
- Every extension folder ships `privacy.yaml` with texts in all six languages in the PR that adds it (owner: "şimdiden hazırla").
- Migrations take the next free number when the PR is written (main is at `00108`; other work adds more). Run `make migrations-lint` (squawk). New tenant tables: RLS `tenant_isolation`, `FORCE ROW LEVEL SECURITY`; platform tables: written by `messora_platform`, read by `messora_app`.
- Spec-first API: change `packages/openapi/openapi.yaml`, then `make api`, `make sqlc`, `make api-docs`, `make mobile-api`; `make api-check sqlc-check api-docs-check mobile-api-check` must pass.
- Removing, pausing or losing the right to an extension never deletes data.
- Numeric limits stay on the plan (`users`, `ai_agents`, `webhook_endpoints`, `api_calls_per_month`, …); extensions give the right to use, the plan the amount.
- Plan features that stay plan features: `byo_ai_keys`, `custom_smtp`, `custom_domain`, `partner`.
- Prices are USD cents set by the admin; Turkish companies pay TL at `try_price_rates`, as plans (docs/BILLING.md "Currency").
- Mobile has no purchase button and no purchase link.
- Meta fees are out of scope.
- Commits as `Furkan Meclis <71632315+furkanmeclis@users.noreply.github.com>`; no AI/Claude attribution anywhere; branch names without "claude".
- Heavy work (integration tests, E2E, builds) runs in CI, not on the Mac; nothing is installed on the Mac. Local: `go test` of the touched packages without Docker, `make lint`-free checks only when the owner has freed the Mac.
- Existing automations with AI or HTTP steps keep working after the move (Task 1.6).

## Review Focus

1. **A plan-included extension that is not installed.** An API key call returns 403 `EXTENSION_NOT_ACTIVE` with `state: not_installed` (not `FEATURE_NOT_IN_PLAN`), and the panel hint links to `/market/public-api`. Test: Task 1.3 `TestRequireExtensionNotInstalled`, Task 1.5 web hint test.
2. **Stale cache after a rights change.** Installing, buying, paying or a right expiring must take effect within the provider's TTL; every write path calls `DBProvider.Invalidate(tenantID)`. Test: Task 1.4 `TestInstallInvalidatesPlan`, Task 2.2 `TestPaymentActivatesExtension`.
3. **The extensions service is down.** Built-ins stay published and active, because the main app publishes them at start. Test: Task 1.2 `TestPublishBuiltinsAtStart`.
4. **A main extension lapses while sub-extensions are still entitled.** Example: MCP purchase ended but packs are still paid. Packs and the assistant must read as inactive (`state: requires_inactive`), and resume when MCP comes back. Test: Task 1.3 `TestRequiresChain`.
5. **Uninstall/reinstall loopholes.** Reinstalling never restarts a trial, never re-charges inside a paid period, and never revives an expired right. Test: Task 2.3 `TestTrialOncePerCompany`, `TestReinstallWithinPaidPeriod`.

---

## Stage 1 — Core (PR 1)

Branch: `feat/extensions-core`. After merge: built-ins are in the Market, the matrix is seeded from today's plan features, every gate reads extension activity, current users keep everything, and purchasable extensions cannot be installed yet (Stage 2).

### Task 1.1: Schema — matrix, rights, manifest fields

**Files:**
- Create: `apps/backend/migrations/<next>_extension_rights.sql`
- Modify: `extensions/schema/extension.schema.json`, `apps/backend/internal/extensions/registry/registry.go` (manifest struct, `runtime` enum, validation)
- Create: `apps/backend/queries/extension_rights.sql` (sqlc)
- Test: `apps/backend/internal/extensions/registry/registry_test.go`, migration test in the existing migrations test package

**Interfaces:**
- Produces tables:
  - `extension_plan_rules(plan_key text REFERENCES plans(key) ON UPDATE CASCADE ON DELETE CASCADE, extension_key text CHECK (key regex as extension_versions), state text CHECK (state IN ('included','purchasable','hidden')), updated_at, updated_by, PRIMARY KEY (plan_key, extension_key))` — platform table.
  - `tenant_extension_rights(id uuid pk, tenant_id, extension_key, source text CHECK (source IN ('purchase','trial','admin','promo','referral','migration','grace')), starts_at timestamptz NOT NULL, ends_at timestamptz NULL /* NULL = permanent */, cancel_at_period_end bool NOT NULL DEFAULT false, model text NULL CHECK (model IN ('one_time','subscription')), proforma_id uuid NULL, discount jsonb NOT NULL DEFAULT '{}', note text, created_by uuid NULL, created_at)` — RLS; `messora_app` SELECT only; `messora_platform` SELECT/INSERT/UPDATE. Unique partial index `(tenant_id, extension_key) WHERE source = 'trial'`.
- Produces manifest fields: `runtime: builtin` (enum `service|none|builtin`), `requires: [string]` (keys), `settings[].sensitive: bool` (default `true` when the field `type` is `secret`/`password` or under `connection`, else `false`), `package: string` (the main extension's key on sub-extensions; equals `requires[0]` when set).
- Produces sqlc queries: `ListPlanRules(plan_key)`, `UpsertPlanRule`, `ListRightsAt(tenant_id, at)` (rows with `starts_at <= at AND (ends_at IS NULL OR ends_at > at)`), `InsertRight`, `TrialUsed(tenant_id, key) bool`.

- [ ] **Step 1: Failing registry tests** `TestManifestRequiresUnknownKey` (a folder whose `requires` names a missing key fails `Load` with an error naming both keys), `TestManifestBuiltinRuntime` (accepts `runtime: builtin`, rejects `runtime: other`), `TestSensitiveDefault` (a `secret` field without `sensitive` loads as `Sensitive == true`).
- [ ] **Step 2: Run** `cd apps/backend && go test ./internal/extensions/registry/ -run 'TestManifest|TestSensitive'` — expect FAIL.
- [ ] **Step 3: Implement** schema + struct fields; `Load` checks `requires` against the loaded set and rejects cycles.
- [ ] **Step 4: Migration** with the matrix seed: for each plan and each moved feature, `included` when `plans.features ->> f = 'true'`, else `purchasable`. Mapping (feature → extension key): `public_api→public-api`, `webhooks→webhooks`, `ai_agents→ai-agents`, `mcp_server→mcp`, `ai_assistant→ai-assistant`, `mcp_contacts→mcp-contacts`, `mcp_inbox→mcp-inbox`, `mcp_messaging→mcp-messaging`, `mcp_templates→mcp-templates`, `mcp_campaigns→mcp-campaigns`, `mcp_automations→mcp-automations`, `mcp_webhooks→mcp-webhooks`, `mcp_library→mcp-library`. `mcp_insights` gets no row (always part of `mcp`). Remove the moved keys from `plans.features` in the same migration (they live in the matrix now). Down: restore them from the matrix.
- [ ] **Step 5: Run** `make migrations-lint sqlc` and the registry tests — PASS.
- [ ] **Step 6: Commit** `feat(extensions): plan matrix, extension rights and manifest requires/builtin/sensitive`

### Task 1.2: Built-in extension folders, published by the main app

**Files:**
- Create: `extensions/public-api/`, `extensions/webhooks/`, `extensions/ai-agents/`, `extensions/mcp/`, `extensions/mcp-{contacts,inbox,messaging,templates,campaigns,automations,webhooks,library}/`, `extensions/ai-assistant/` — each with `extension.yaml` (`kind: addon`, `runtime: builtin`, `publisher: messora`, `requires`: packs and `ai-assistant` → `[mcp]`), `privacy.yaml`, `locales/{tr,en,de,fr,it,es}.json`, `docs/`, `assets/icon.svg`, `CHANGELOG.md`
- Create: `apps/backend/internal/extensions/registry/builtin.go`
- Modify: `apps/backend/internal/app/` start-up wiring (where the app's services start), `apps/backend/Dockerfile` (`COPY extensions /usr/share/messora/extensions`, `ENV EXTENSIONS_REGISTRY_DIR`)
- Test: `apps/backend/internal/extensions/registry/builtin_test.go`

**Interfaces:**
- Produces `func PublishBuiltins(ctx context.Context, pool *pgxpool.Pool, dir string) ([]Result, error)` — loads the registry, keeps `runtime == "builtin"`, publishes them with state `live` (a new version of a built-in goes live at once), idempotent.
- Privacy content (all six languages), what each must state: Public API / Webhook — data leaves only to systems and URLs the company sets (customer-chosen); AI ajanları and AI asistanı — conversation text goes to the AI provider: with Messora's keys the providers in `platform_ai_providers` are sub-processors; with the company's own key, the company's chosen provider; MCP and each pack — the pack's data goes to the AI app a member connects (customer-chosen third party); `not_done` includes "no training on your data by Messora", "no selling".

- [ ] **Step 1: Failing test** `TestPublishBuiltinsAtStart`: with only the main app (no extensions service) and the repo's `extensions/` dir, after `PublishBuiltins` every built-in key has a `live` version; a second call reports `unchanged`; `service`/`none` folders are not published.
- [ ] **Step 2: Run** `go test ./internal/extensions/registry/ -run TestPublishBuiltins` — FAIL (integration test, runs in CI).
- [ ] **Step 3: Implement** `PublishBuiltins`; call it at app start before the HTTP server accepts traffic; a failure logs and keeps the previously published versions (never blocks start).
- [ ] **Step 4: Add the folders** and run `make extensions-check` — PASS (six locales complete).
- [ ] **Step 5: Commit** `feat(extensions): built-in extensions published by the main app`

### Task 1.3: Entitlements read extension activity

**Files:**
- Create: `apps/backend/internal/platform/entitlements/extensions.go`
- Modify: `apps/backend/internal/platform/entitlements/entitlements.go` (`Plan`, `Has`, `Require`), `db.go` (`read`/`readPlan`), `catalogue.go` (moved features leave `FeatureCatalogue`), `apps/backend/internal/shared/apperr` (new code)
- Test: `apps/backend/internal/platform/entitlements/extensions_test.go`, `db_test.go`

**Interfaces:**
- Produces:
  ```go
  type ExtState string // "active", "not_installed", "not_entitled", "paused", "requires_inactive"
  var ExtensionOf map[Feature]string // the mapping of Task 1.1; MCPInsights → "mcp"
  // Plan.Extensions: nil = no extension system (Default/Static plans: features decide, as today).
  Extensions map[string]ExtState `json:"-"`
  func (p Plan) Extension(key string) ExtState // "not_installed" when absent and Extensions != nil
  func ErrExtension(key string, st ExtState) error // 403 EXTENSION_NOT_ACTIVE, details {extension, state}
  ```
- `Has(f)`: when `Extensions != nil` and `f` is in `ExtensionOf`, true iff `Extension(ExtensionOf[f]) == "active"`; otherwise unchanged. `Require(f)` returns `ErrExtension` in that case.
- `DBProvider` computes `Extensions` per tenant: installed rows of `extension_installations` × entitlement (matrix row `included` for the tenant's plan, or a right valid now) × `status = 'active'` × every `requires` key active. Cached with the plan (same TTL, same `Invalidate`).

- [ ] **Step 1: Failing tests** (pure, no DB): `TestRequireExtensionNotInstalled` (`Extensions{}` → `Require(PublicAPI)` is `EXTENSION_NOT_ACTIVE`, state `not_installed`), `TestRequiresChain` (`mcp` not entitled, `mcp-campaigns` entitled → `Has(MCPCampaigns) == false`, state `requires_inactive`; `Has(MCPInsights)` follows `mcp`), `TestNilExtensionsKeepsFeatures` (`Default()` → `Has(PublicAPI)` true), `TestStayingFeatures` (`Has(CustomSMTP)` still reads `Features`).
- [ ] **Step 2: Run** `go test ./internal/platform/entitlements/ -run 'TestRequireExtension|TestRequiresChain|TestNilExtensions|TestStaying'` — FAIL.
- [ ] **Step 3: Implement** `extensions.go` and the `Has`/`Require` change; `func computeStates(installed []Installation, rules map[string]string, rights []Right, requires map[string][]string) map[string]ExtState` is the pure core (unit-tested); `DBProvider.read` feeds it.
- [ ] **Step 4: DB test** `TestDBProviderExtensions` (CI): plan `growth`, installed `public-api` with matrix `included` → active; matrix `purchasable` and no right → `not_entitled`; a `purchase` right with `ends_at` in the past → `not_entitled`; installation `status = 'paused'` → `paused`.
- [ ] **Step 5: Run** the unit tests — PASS; commit `feat(entitlements): extension activity decides the moved features`

### Task 1.4: Install, uninstall and Market rules

**Files:**
- Modify: `apps/backend/internal/modules/extensions/extensions.go` (replace the `plans.visible` check at `visible()` ~363-370 with the matrix), `install.go` (`Install`, `Uninstall`), `handler.go`, `packages/openapi/openapi.yaml` (`Extension`/`ExtensionDetail` gain `offer`)
- Test: `apps/backend/internal/modules/extensions/extensions_test.go`

**Interfaces:**
- Produces API field `offer: {state: included|purchasable|hidden|owned, included_in: [plan_key], requires: [key], package: key|null}` on list and detail (`owned` = a valid right exists).
- Produces errors: 409 `EXTENSION_REQUIRES` `{missing: [key]}`; 409 `EXTENSION_HAS_DEPENDENTS` `{dependents: [key]}`; 403 `EXTENSION_NOT_OFFERED` (hidden); 409 `EXTENSION_PURCHASE_REQUIRED` (purchasable without a right; Stage 2 adds buying).
- `Install`/`Uninstall`/status changes call `entitlements.DBProvider.Invalidate(tenantID)` (inject an `Invalidator` interface into `extensions.Options`).
- Uninstall of a `builtin` extension deletes nothing (it has no items) and keeps the company's rights.

- [ ] **Step 1: Failing tests** `TestInstallRequiresMain`, `TestUninstallMainWithDependents`, `TestInstallHiddenRefused`, `TestInstallPurchasableWithoutRight`, `TestInstallIncludedOK`, `TestInstallInvalidatesPlan` (a fake invalidator records the tenant id), `TestHiddenListedLocked` (hidden extensions are listed with `offer.state = hidden` and `included_in` set — the owner's "Üst planda" upsell).
- [ ] **Step 2: Run** `go test ./internal/modules/extensions/` — FAIL (DB tests in CI).
- [ ] **Step 3: Implement**; spec + `make api`.
- [ ] **Step 4: Run** — PASS; commit `feat(extensions): matrix-driven offers, requires and dependents on install`

### Task 1.5: Gates, errors and hints follow extensions

**Files:**
- Modify: `apps/backend/internal/platform/apiguard/guard.go:784-810` (keep the calls; errors now come from `Require`), `apps/backend/internal/modules/mcp/consent.go`, `catalogue.go`, `server.go` (pack filtering unchanged in code; verify `mcp_insights` follows `mcp`), `apps/backend/internal/modules/plans/plans.go:120-122` (`PlanFeatures` for moved keys report extension activity), `apps/backend/internal/modules/search` (filters by `ai_agents`/`webhooks` keep working via `Has`)
- Modify: `apps/backend/internal/modules/ai/platform.go:533` and the AI reply loop — when `ai-agents` is inactive the conversation goes to a person with a new handoff reason `extension_inactive` (migration widens `conversation_handoffs_reason_check`); `apps/backend/internal/modules/webhooks/webhooks.go:504` — no new deliveries are queued while `webhooks` is inactive, endpoints and history stay
- Modify (web): `apps/web/src/lib/plan.ts` (`EXTENSION_OF` map mirroring Go; `hasFeature` unchanged), `apps/web/src/components/plan-hint.tsx` (`UpgradeHint`: for a moved feature render "Market'ten kurun" linking to `/market/<key>`; for `EXTENSION_NOT_ACTIVE` errors `planErrorText` uses the state), i18n six languages
- Modify (mobile): `apps/mobile/src/api/error-message.ts` (`EXTENSION_NOT_ACTIVE`, `EXTENSION_REQUIRES`, `EXTENSION_HAS_DEPENDENTS`, `EXTENSION_NOT_OFFERED`, `EXTENSION_PURCHASE_REQUIRED`)
- Test: `apps/backend/internal/platform/apiguard/guard_test.go`, `apps/web` unit test next to `plan-hint.tsx`

- [ ] **Step 1: Failing tests** `TestAIInactiveHandsOff` (reason `extension_inactive`), `TestWebhooksInactiveQueuesNothing`, `TestGuardAPIKeyExtensionNotInstalled` (403 `EXTENSION_NOT_ACTIVE`, `state: not_installed`), `TestGuardMCPPackRequiresMCP`, `TestAssistantUsesOnlyActivePacks` (assistant tool list = `mcp` always-included tools + active packs); web: `UpgradeHint feature="public_api"` renders a link to `/market/public-api`.
- [ ] **Step 2: Run** `go test ./internal/platform/apiguard/ ./internal/modules/mcp/ ./internal/modules/assistant/` and `cd apps/web && npx vitest run plan-hint` — FAIL.
- [ ] **Step 3: Implement**; texts in six languages.
- [ ] **Step 4: Run** — PASS; commit `feat: gates, errors and hints read extension activity`

### Task 1.6: Current users keep everything (backfill) and automation steps

**Files:**
- Create: `apps/backend/internal/modules/extensions/backfill.go`
- Modify: `apps/backend/internal/modules/automation/engine.go` (`case "http_request"` ~807 and the AI-step path: fail the step, not the flow, with reason `extension_not_active` and the extension key), `program.go` (validation unchanged: saving a flow with locked steps is allowed)
- Test: `apps/backend/internal/modules/extensions/backfill_test.go`, `apps/backend/internal/modules/automation/engine_p8_test.go` (or a new `extension_steps_test.go`)

**Interfaces:**
- Produces `func (s *Service) BackfillV1(ctx context.Context) error` — runs once at start after `PublishBuiltins`, guarded by `platform_settings` key `extensions_backfill_v1`; for every tenant:
  1. Each built-in whose old feature was on for the tenant (plan features before Task 1.1's migration — read them from the matrix `included` rows, plus `tenants.plan_overrides.features`, plus active `tenant_feature_grants`) gets an `extension_installations` row (`status active`, `language` = tenant default, consent recorded with actor = system and the extension's privacy version).
  2. Overrides that switched a moved feature on → right `source = 'admin'`, `ends_at NULL`; active grants of a moved feature → right `source = 'promo'`, `ends_at = grant.expires_at`.
  3. A tenant with an automation that uses `http_request` or an AI step but no entitlement to `webhooks` / `ai-agents` → right `source = 'migration'`, `ends_at NULL`, and the installation.
- `rewards` grants of moved features after this release create rights instead of `tenant_feature_grants` rows (`rewards.Grant` branches on `entitlements.ExtensionOf`).

- [ ] **Step 1: Failing tests** `TestBackfillInstallsUsedFeatures` (growth tenant with `public_api` → `public-api` installed and active; starter tenant → not installed), `TestBackfillOverrides`, `TestBackfillGrants`, `TestBackfillAutomationSteps` (starter-like plan without `webhooks`, active flow with `http_request` → `webhooks` right `migration` + installed), `TestBackfillRunsOnce`; automation: `TestHTTPStepWithoutWebhooks` (step fails with `extension_not_active`, flow stays active, earlier steps ran), `TestAIStepWithoutAIAgents`.
- [ ] **Step 2: Run** `go test ./internal/modules/extensions/ ./internal/modules/automation/ -run 'Backfill|WithoutWebhooks|WithoutAIAgents'` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS; update `docs/EXTENSIONS.md` (§4 manifest fields, new §15 "Built-in extensions and rights") and `docs/ENTITLEMENTS.md` (moved features); commit `feat(extensions): backfill current users and gate automation steps`

---

## Stage 2 — Billing (PR 2)

Branch: `feat/extensions-billing`. Depends on Stage 1. After merge: purchasable extensions can be bought, tried and cancelled through the API; renewals carry them; codes can give them.

### Task 2.1: Prices and trial days (admin)

**Files:**
- Create: `apps/backend/migrations/<next>_extension_prices.sql` (columns on `extension_settings`: `price_model text NOT NULL DEFAULT 'free' CHECK (price_model IN ('free','one_time','subscription'))`, `price_month_cents bigint`, `price_year_cents bigint` (NULL = ten months), `price_once_cents bigint`, `trial_days int NOT NULL DEFAULT 0 CHECK (trial_days BETWEEN 0 AND 60)`)
- Modify: `apps/backend/internal/modules/extensions/platform.go` (`UpdateSettings`), openapi `UpdatePlatformExtensionRequest`/`PlatformExtension`, `PATCH /platform/plans/{key}/extensions` (matrix edit; validation: a sub-extension cannot be `included` where its main is `hidden`)
- Test: `platform_test.go` in the extensions module

- [ ] **Step 1: Failing tests** `TestUpdatePrices` (subscription without a monthly price → 422), `TestMatrixSubNeedsMain`, `TestMatrixChangeNotice` (included → purchasable creates a `grace` right until each affected installed tenant's `period_end` — spec §5.6, never mid-period).
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(extensions): admin prices, trial days and matrix edits`

### Task 2.2: Buying — prorated proforma, first proforma, renewal lines

**Files:**
- Create: `apps/backend/internal/modules/billing/extensions.go`
- Modify: migration `<next>_extension_billing.sql` (`proformas.kind` adds `'extension'`; `subscriptions.pending_extensions text[] NOT NULL DEFAULT '{}'`), `proformas.go` (`issue` adds lines), `subscription.go` (renewal, payment, past due), `billing.go` (`pay` creates/extends rights and invalidates the plan), openapi `POST /extensions/{key}/purchase {cycle?}` → proforma, `POST /extensions/{key}/cancel`, `DELETE /extensions/{key}/cancel`
- Test: `apps/backend/internal/modules/billing/extensions_test.go`

**Interfaces:**
- Produces `func extensionLine(key string, model string, price int64, start, end time.Time) line` (texts in six languages from the extension's locales) and `func prorate(price int64, start, end, now time.Time) int64` (reuse the upgrade formula: `price × days left ÷ period days`, whole days, half up).
- Rules (spec §5.4–5.6, §5.10): subscription follows the plan's cycle; paid period → `extension` proforma prorated to `period_end`, right `purchase` from payment to `period_end`; no paid period (company trial) → key goes to `pending_extensions` and becomes a line of the first plan proforma; one-time → `extension` proforma, right `ends_at NULL`; renewal adds a line per purchase right with `cancel_at_period_end = false` whose extension is not `hidden` on the next plan; paying the renewal extends those rights to the new `period_end`; entering `past_due` extends them to `grace_ends_at`; an unpaid `extension` proforma lapses at its due date; plan-only discount codes do not touch extension lines; enterprise custom price excludes extension lines (billed on top); upgrade to a plan that includes a purchased extension credits the unused days to `account_credit_kurus` and ends the right.

- [ ] **Step 1: Failing tests** `TestPurchaseProrated` (30-day period, 10 days left, $30/month → $10.00), `TestPurchaseDuringCompanyTrial` (pending, then a line on the first proforma), `TestOneTimePermanent` (right survives a plan change to a plan where it is hidden), `TestRenewalCarriesLines`, `TestCancelSkipsRenewal`, `TestPastDueExtendsToGrace`, `TestPaymentActivatesExtension` (plan invalidated; `Extension(key) == active`), `TestPlanCodeSkipsExtensionLines`, `TestCustomPriceExtensionsOnTop`, `TestUpgradeCreditsIncludedExtension`, `TestTRYPrice` (a Turkish company pays the USD price × `try_price_rates`).
- [ ] **Step 2–4:** run `go test ./internal/modules/billing/ -run Extension` (FAIL), implement, PASS.
- [ ] **Step 5: Commit** `feat(billing): extension purchases, renewal lines and credits`

### Task 2.3: Trials, downgrade notices, codes and referrals

**Files:**
- Modify: `apps/backend/internal/modules/billing/extensions.go` (`POST /extensions/{key}/trial`), the billing job (`billing:tick`: notice before a scheduled downgrade lists installed extensions the next plan does not include and that have no purchase right — `billing_events` kind `extension_pause_notice`, e-mail + panel notification), the company-trial end (extensions not included by the chosen plan pause at once; the last-3-days banner lists them), `codes.go`/`codes_platform.go` + migration (code fields `extension_key`, `extension_benefit IN ('free','percent','amount')`, `extension_value`, `extension_months NULL`), `referrals.go` (invite reward may carry the same benefit)
- Test: `apps/backend/internal/modules/billing/extensions_test.go`, `codes_test.go`

- [ ] **Step 1: Failing tests** `TestTrialOncePerCompany` (second trial → 409 `EXTENSION_TRIAL_USED`, also after uninstall/reinstall), `TestTrialEndsPauses`, `TestReinstallWithinPaidPeriod` (no new proforma, active at once), `TestDowngradeNotice`, `TestCodeGivesExtensionFree` (right `promo`, `ends_at = now + months`), `TestCodeDiscountsExtension` (the extension's line is discounted, the plan's is not), `TestReferralExtensionBenefit`.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(billing): extension trials, downgrade notices and code benefits`; update `docs/BILLING.md` (new "Extensions" section).

---

## Stage 3 — Screens (PR 3)

Branch: `feat/extensions-screens`. Depends on Stage 2. After merge: the owner can set the matrix and prices in the admin, companies see badges and buy in the panel, mobile shows badges and installs, the website shows the included-extensions block, ready automations live in the Market.

### Task 3.1: Admin — matrix, prices, company override

**Files:**
- Modify: `apps/web/src/app/platform-admin/(console)/plans/[key]/` (`plan-editor.tsx`: replace the moved feature switches with the matrix — rows = extensions grouped by package, radio Dahil / Satın alınabilir / Görünmez), `platform-admin/(console)/extensions/` (price model, monthly/yearly/once USD, trial days), the companies page (grant an extension to one company: right `admin`, optional end date) + openapi `POST /platform/tenants/{id}/extension-rights`
- Test: web unit tests next to the editors; Go test for the new platform endpoint

- [ ] **Step 1: Failing tests** matrix editor renders a sub-extension indented under its main and disables `Dahil` when the main is `Görünmez`; price form rejects subscription without monthly price; `TestPlatformGrantRight`.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS). Texts six languages.
- [ ] **Step 5: Commit** `feat(admin): plan extension matrix, extension prices and company grants`

### Task 3.2: Panel Market, plan page and menu

**Files:**
- Modify: `apps/web/src/app/(panel)/market/` (`market-client.tsx` badges: "Planınıza dahil — ücretsiz", "Satın alınabilir — ₺/ay", "Deneyin: N gün", "Üst planda" with "Planı yükselt"; `[key]/` package page: members with checkboxes and running subtotal, Buy / Start trial / Cancel at period end, privacy per member), `apps/web/src/app/(panel)/settings/plan` (installed extensions, source, cost, renewal date), `apps/web/src/lib/navigation.ts` (an `extension:` key on nav items; Webhook, API keys, AI profiles, Assistant, Connected apps show only when that extension is installed), automation editor (AI / HTTP steps locked with a Market link when inactive)
- Test: web unit tests (`market-client`, subtotal, navigation filter)

- [ ] **Step 1: Failing tests** subtotal of two monthly packs at $5 and $8 shows $13/ay (TL for a Turkish company); hidden extension shows "Üst planda" and no Buy; nav hides `settings/webhooks` when `webhooks` is not installed.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(web): Market badges, package page and extension-aware menu`

### Task 3.3: Mobile Market

**Files:**
- Modify: `apps/mobile/src/features/market/` (`market-screen.tsx`, `extension-detail.tsx`, `parts.tsx`: same badges; install for `included`/`owned`; for `purchasable` a plain text "Satın almak için web panelini kullanın" with no link or button), mobile i18n six languages, `make mobile-api`
- Test: mobile unit tests next to the screens

- [ ] **Step 1: Failing tests** purchasable detail renders no pressable purchase element and no URL; included renders Install.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(mobile): Market badges and installs without purchase`

### Task 3.4: Ready automations move to the Market

**Files:**
- Create: `extensions/automation-{welcome,follow-up,campaign-follow-up,collect-info,handoff,ai-reply,positive,negative,silent,unsubscribe,window-reminder}/` (content packs from `apps/backend/internal/modules/automation/presets/*.json`; `kind: content`, `runtime: none`, category `automation-recipes`, matrix default `included` on every plan, `requires: [ai-agents]` for presets that use AI steps, six-language locales and `privacy.yaml`)
- Modify: `apps/mobile/src/features/automations/presets.tsx` and `apps/mobile/src/app/(app)/(tabs)/(more)/automations/presets.tsx` (replace the pool with the Market shelf filtered by `automation-recipes`), the panel's preset picker (opens the shelf), `apps/backend/internal/modules/automation/handler_presets.go` + `presets.go` (remove the endpoints `listAutomationPresets`/`installAutomationPreset` and the embedded presets), `apps/backend/internal/modules/mcp/tools.go:136-137` (remove `list_automation_presets`, `install_automation_preset`: the assistant may not install extensions — owner rule; Task 4.1's `suggest_extension` replaces them), openapi
- Test: registry test that every preset folder loads; content install test that an AI preset without `ai-agents` → 409 `EXTENSION_REQUIRES`

- [ ] **Step 1: Failing tests** `TestPresetPacksLoad` (11 folders), `TestAIPresetRequiresAIAgents`, mobile shelf test.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat: ready automations as Market content packs on web and mobile`

### Task 3.5: Website pricing block and showcase lines

**Files:**
- Modify: `GET /api/v1/plans` (public; add `extensions: [{key, name (by lang), state}]` per plan — no prices), `apps/website/src/lib/plans` loader, `apps/website/src/views/Pricing.astro` (block "Dahil eklentiler": ✓ / "Satın alınabilir" / —, link to the Market showcase), extension showcase pages ("Pro ve Kurumsal'da dahil"), six languages
- Test: `apps/backend/internal/modules/plans/public_test.go` (`TestPublicPlansExtensions`: no price fields in the payload), website build check in CI (`make links-check` runs in CI)

- [ ] **Step 1: Failing test** `TestPublicPlansExtensions`.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(website): included extensions on the pricing page`

---

## Stage 4 — Assistant tools and privacy (PR 4)

Branch: `feat/extensions-assistant-privacy`. Depends on Stage 3.

### Task 4.1: Assistant and MCP extension tools

**Files:**
- Modify: `apps/backend/internal/modules/mcp/tools.go` (new always-included category `market`, served whenever `mcp` is active), the operations in openapi (`listExtensionsForAssistant`, `getExtensionSettings`, `updateExtensionSettings`, `suggestExtension`), `apps/backend/internal/modules/extensions/` (settings read/write filtered by `sensitive`), `apps/backend/internal/modules/assistant` (system prompt: recommend, never install), audit (`extension.settings_updated` with `via: assistant`)
- Test: `apps/backend/internal/modules/extensions/settings_test.go`, `apps/backend/internal/modules/mcp/tools_test.go`

**Interfaces:**
- `suggest_extension {key}` returns `{name, summary, offer, url: "/market/<key>"}` and performs no write.
- `update_extension_settings {key, values}` rejects any sensitive field with 403 `EXTENSION_SETTING_SENSITIVE`, applies the caller's role permissions, never changes installation status, price, trial or rights.
- No tool installs, uninstalls, buys, starts a trial or cancels.

- [ ] **Step 1: Failing tests** `TestAssistantCannotInstall` (the tool catalogue contains no operation that writes `extension_installations`, `tenant_extension_rights` or proformas), `TestSensitiveSettingRefused`, `TestSettingsReadHidesSensitive`, `TestSuggestReturnsMarketURL`, `TestMarketToolsNeedOnlyMCP` (no pack required).
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(assistant): recommend extensions and edit non-sensitive settings`

### Task 4.2: Privacy declarations across packages

**Files:**
- Modify: `apps/backend/internal/extensions/registry/registry_test.go` (completeness), `apps/web/src/app/(panel)/market/[key]/` and `apps/mobile/src/features/market/extension-detail.tsx` (a package shows every member's declaration; installing a member accepts that member's), website showcase pages (privacy section in six languages), review of every built-in and preset `privacy.yaml` against spec §3.4
- Test: registry test

- [ ] **Step 1: Failing test** `TestPrivacyComplete`: every folder's `privacy.yaml` locale keys exist in all six `locales/*.json` with non-empty text; built-ins with AI (`ai-agents`, `ai-assistant`) declare `subprocessor: true`.
- [ ] **Step 2–4:** run (FAIL), fix declarations, run (PASS).
- [ ] **Step 5: Commit** `feat(extensions): privacy declarations shown per package, six languages complete`

---

## Notes for the executor

- Stage boundaries are PR boundaries: one branch and one PR per stage, merged in order with `gh pr merge --auto --squash` (house rule); the next stage branches from main after the previous one merged.
- The Departments plan builds on Stage 1: its packages use `requires`, `package`, `sensitive`, matrix rows (`included` on every plan) and six-language `privacy.yaml` from this plan.
- `docs/EXTENSIONS.md`, `docs/ENTITLEMENTS.md`, `docs/BILLING.md` are updated in the stage that changes their subject.
