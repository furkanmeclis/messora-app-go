# Admin Cleanup and Tenant Home Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tenant home that ranks what waits for the user with one action per row and four trend figures (web and mobile), and a platform admin regrouped into 7 sections with one list/detail pattern and a "Bugün" home built the same way.

**Architecture:** Backend adds a `pulse` section to `GET /ops/overview` and two attention kinds to `GET /platform/overview`. Shared pure logic for ranking rows and building the summary sentence lives in `apps/web/src/lib/` (node tests) with a mobile twin in `apps/mobile/src/features/dashboard/`. Shared presentational pieces (`AttentionList`, `TrendFigure`) serve both the tenant home and the admin "Bugün". The admin is regrouped in `nav.ts` (single source for sidebar, breadcrumbs, shortcuts) with tabs via `pages`; list pages move into an `AdminListPage` shell built from the existing `admin-table.tsx` toolkit.

**Tech Stack:** Go (chi, oapi-codegen, sqlc, pgx), PostgreSQL, Next.js App Router + shadcn/ui, node:test, Playwright, Expo (expo-router, jest).

**Spec:** `docs/superpowers/specs/2026-12-13-admin-and-home-redesign-design.md` (read it first; section numbers below refer to it). Mockups: canvas `https://claude.ai/artifact/WLwstZkwXZ42zQruvuQeB2` (home option A, admin "Öneri A", "Tek liste düzeni"). Admin route inventory: spec §7.1 table.

## Global Constraints

- **One branch, one PR** (owner's choice). Branch from `origin/main`: `feat/admin-home-redesign`. One commit per task, in task order; every commit keeps `make check`-level gates green. Open the PR after Task 12; enable `gh pr merge --auto --squash`. Do not poll CI from the session.
- No AI/assistant attribution anywhere (commits, PR title/body, branch, files, comments). Commit as `Furkan Meclis <71632315+furkanmeclis@users.noreply.github.com>` (`git -c user.name="Furkan Meclis" -c user.email="71632315+furkanmeclis@users.noreply.github.com" commit …`). In a cloud session: strip any tool-added footer and never use a `claude/` branch name.
- Install nothing system-wide (no brew, JDK, Android SDK). Project dependency installs from lockfiles only (`npm ci`). Heavy commands one at a time with `nice -n 15`; integration suites (`//go:build integration`, Docker) and full Playwright run in CI — locally only compile them (`go vet -tags integration ./internal/app/`).
- Spec-first: edit `packages/openapi/openapi.yaml`, then `make api`, `make mobile-api` (the ops operation is `x-mobile`), `cd apps/web && npm run api:types`. SQL in `apps/backend/queries/app/`, then `make sqlc`.
- Every new user-facing string in **tr, en, de, es, fr, it**: web `apps/web/src/i18n/messages/<locale>/*.ts` (typed `MessageKey`), mobile `apps/mobile/src/i18n/messages/<locale>`. Labels in the spec are TR; EN section names: Today, Customers, Support, Revenue, Growth, Product, Health, Settings.
- Theming: only existing tokens (`apps/web/src/app/globals.css`, `apps/mobile/src/design`); light and dark must both work.
- Zeros are never shown as tiles; "{n} iş" counts danger + warning rows only (spec §5, §6, §9).
- No existing admin URL may 404 after the change (spec §2 anti-goals).
- Do not touch WhatsApp coexistence/BSUID code or the departments work.

## Review Focus

1. **Caller without `conversations.read_all`** (agent role) opens the home: no `pulse` fields leak (inbound/first response/ai_only/closed omitted), the page still renders with only the rows they may act on → Task 1 test `TestPulsePermissions`, Task 3 e2e "agent home".
2. **Brand-new workspace** (no messages, no campaigns, both periods 0): no figure tiles at all, calm empty state, setup + 2FA info rows present, heading says nothing waits → Task 2 `hidesFiguresWhenBothPeriodsZero`, Task 3 e2e "fresh workspace".
3. **Old admin bookmark** (`/support`, `/exchange-rate`, `/billing-settings`, `/email`, `/alerts`, `/paytr`, `/tech-provider`, `/sign-in`, `/ai-keys`, with a query string) → 308 to the new path with the query kept → Task 6 unit `redirect map keeps query` + e2e loop over all nine.
4. **Admin with no assigned tickets** and **one ticket past SLA**: `my_tickets` absent vs `critical` and listed before other critical rows → Task 5 integration test.
5. **Phone width (390px)** on the new home and on an admin list with tabs + filter bar: nothing overflows horizontally, tabs scroll, table scrolls inside its box → Task 3 and Task 7 e2e viewport checks; `visual-admin.spec.ts` covers the rest.

---

## Track A — Tenant home

### Task 1: `pulse` section in `GET /ops/overview`

**Files:**
- Modify: `packages/openapi/openapi.yaml` (`OpsOverview`, new `OpsPulse`, `OpsMetric`; `sections` enum of `/ops/overview` gains `pulse`)
- Modify: `apps/backend/queries/app/ops.sql` (new queries)
- Modify: `apps/backend/internal/modules/ops/ops.go` (`SectionPulse`, `Permitted`, `PulseSection`)
- Modify: `apps/backend/internal/modules/ops/handler.go` (wire section, `pulseToAPI`)
- Test: `apps/backend/internal/modules/ops/ops_test.go`, `apps/backend/internal/app/ops_integration_test.go`
- Generated: `internal/api`, `internal/db`, `apps/mobile/openapi.yaml`, `apps/web/src/lib/api/schema.d.ts`

**Interfaces:**
- Produces schema `OpsMetric { value: int64, previous: int64 }` (both required) and `OpsPulse { window_days: int (=7), inbound?: OpsMetric, first_response_seconds?: OpsMetric, campaign_read_rate?: OpsMetric /* basis points 0..10000 */, campaign_sent?: OpsMetric, ai_only?: OpsMetric, closed?: OpsMetric }`; `OpsOverview.pulse?: OpsPulse`.
- Produces Go: `const SectionPulse = "pulse"` appended to `AllSections`; `func (s *Service) PulseSection(ctx context.Context, p *principal.Principal, now time.Time, loc *time.Location) (Pulse, error)`; `type Pulse struct { Inbound, FirstResponse, ReadRate, Sent, AIOnly, Closed *Metric }`, `type Metric struct{ Value, Previous int64 }`.
- sqlc queries (names fixed): `OpsPulseInbound(from, mid, to)`, `OpsPulseFirstResponse(from, mid, to)` (returns two medians in seconds, nullable), `OpsPulseCampaignRead(from, mid, to)` (sent + read per period), `OpsPulseAIOnly(from, mid, to)`, `OpsPulseClosed(from, mid, to)`. Window: `to = now`, `mid = to − 7d`, `from = mid − 7d`.

- [ ] **Step 1: Write failing unit tests in `ops_test.go`**
  - `TestPermittedPulse`: user with only `conversations.read` → `Permitted(p, "pulse")` true; `PulseSection` result has `Inbound == nil && FirstResponse == nil && AIOnly == nil && Closed == nil`; with `conversations.read_all` they are non-nil. `campaigns.read` alone → only `ReadRate`/`Sent` set.
  - `TestPulseAIOnlyNilWithoutAI`: `Deps.AIEnabled` returns false → `AIOnly == nil`, `Closed != nil`.
  - `TestPulseWindowBounds`: for `now = 2026-12-13T10:00Z`, `mid = 2026-12-06T10:00Z`, `from = 2026-11-29T10:00Z` (helper `pulseWindow(now) (from, mid, to time.Time)`).
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/modules/ops/ -run 'Pulse' ` → FAIL (undefined).
- [ ] **Step 3: Spec + queries.** Add schemas and the `pulse` enum value; mark nothing else. Write the five queries with the meanings of spec §5 "Definitions" (first response: inbound that opens a waiting period → next outbound, gaps > 7 days ignored, `percentile_cont(0.5)`; ai_only: conversations with ≥1 outbound in the period with `ai_usage_id IS NOT NULL`, none with `sent_by IS NOT NULL` in the period, no handoff created in the period). Run `nice -n 15 make api sqlc mobile-api` and `cd apps/web && npm run api:types`.
- [ ] **Step 4: Implement** `Permitted` case (`SectionPulse`: any of conversations read / read-all / `campaigns.read`), `pulseWindow`, `PulseSection` (fields filled per permission; `AIOnly` only when `Deps.AIEnabled(ctx)` — add `AIEnabled func(ctx context.Context) bool` to `Deps`, wired from `ai.Service.Enabled` where `Deps` is built), handler goroutine + `pulseToAPI`.
- [ ] **Step 5:** run the unit tests → PASS; `nice -n 15 go build ./... && go vet -tags integration ./internal/app/`.
- [ ] **Step 6: Integration test** in `ops_integration_test.go`: seed a workspace with 3 inbound + 2 outbound replies (gaps 60s and 180s) in the current window and 1 inbound in the previous; one AI-only conversation; assert `pulse.inbound == {3,1}`, `first_response_seconds.value == 120`, `ai_only.value == 1`; an agent token gets `pulse` without `inbound`. Compile-check only locally.
- [ ] **Step 7: EXPLAIN** each query on the e2e seed (`docker compose` stack if available, else note "checked in CI"); add a partial index migration only if a seq scan over `messages` appears.
- [ ] **Step 8: Commit** `feat(ops): weekly pulse figures in the overview`.

### Task 2: Home logic (web, pure)

**Files:**
- Create: `apps/web/src/lib/home.ts`
- Test: `apps/web/src/lib/home.test.ts`

**Interfaces:**
- Consumes: `Schemas['OpsOverview']` (with `pulse`) from Task 1.
- Produces:
  - `type HomeRow = { key: string; tone: 'danger'|'warning'|'info'; kind: 'people'|'unassigned'|'account'|'quality'|'budget'|'campaign'|'runs'|'jobs'|'setup'|'mfa'|'sector'; title: MessageKey; params: Record<string,string|number>; detail?: { key: MessageKey; params: … }; href: string; action: MessageKey; count?: number; at?: string }`
  - `function homeRows(o: OpsOverview, ctx: { mfaEnabled: boolean; setupCompleted: boolean | null; showSector: boolean; now: number }): HomeRow[]` — ranked danger → warning → info, then oldest `at` first; same event twice → one row with `count`.
  - `function waitingCount(rows: HomeRow[]): number` — danger + warning only.
  - `type Figure = { key: 'inbound'|'firstResponse'|'readRate'|'aiOnly'|'closed'; value: number; previous: number; better: 'up'|'down' }`
  - `function homeFigures(p: OpsPulse | undefined): Figure[]` — at most 4, order inbound, firstResponse, readRate, aiOnly-or-closed; drops a figure absent or with `value === 0 && previous === 0`.
  - `function summaryClause(o: OpsOverview, rows: HomeRow[]): { key: MessageKey; params: Record<string,string|number> } | null` — first match of: running campaign with progress; AI-only count of yesterday (from `pulse.ai_only` when > 0); oldest waiting customer; else null. At most 6 message patterns.

- [ ] **Step 1: Write failing tests** (`node:test`, `assert/strict`), fixtures built from a minimal `OpsOverview`:
  - `ranksDangerBeforeWarningBeforeInfo`
  - `mergesSameEventWithCount` (two identical account events → one row, `count: 2`)
  - `infoRowsDoNotCount` (`mfa` + `setup` + one warning → `waitingCount === 1`)
  - `mfaRowOnlyWhenDisabled`, `setupRowOnlyWhenNotCompleted`, `sectorRowOnlyWhenShown`
  - `hidesFiguresWhenBothPeriodsZero` (inbound {0,0} → no `inbound` figure)
  - `aiOnlyReplacesClosed` (both present → `aiOnly`, not `closed`; ai absent → `closed`)
  - `firstResponseBetterIsDown`
  - `summaryPrefersRunningCampaign`, `summaryNullWhenNothing`
- [ ] **Step 2:** `cd apps/web && node --test src/lib/home.test.ts` → FAIL.
- [ ] **Step 3: Implement** `home.ts`; reuse the event grouping idea of `apps/mobile/src/features/dashboard/attention.ts` (same keys) and `@/lib/meta-texts` for account problems as `ops-center.tsx` does today. Add the message keys (`overview.home.*`) in all six locales.
- [ ] **Step 4:** tests PASS; `npm run typecheck`.
- [ ] **Step 5: Commit** `feat(web): home ranking, figures and summary logic`.

### Task 3: Tenant home page (web)

**Files:**
- Create: `apps/web/src/components/attention-list.tsx`, `apps/web/src/components/trend-figure.tsx`
- Create: `apps/web/src/app/(panel)/home/` → `home-client.tsx` (live updates, replaces `ops-center.tsx` usage), `sector-row.tsx` (localStorage dismissal key `messora.home.sector.dismissed.<tenantId>`)
- Modify: `apps/web/src/app/(panel)/page.tsx`, `apps/web/src/app/(panel)/layout.tsx` (hide `SetupBanner` on `/` only)
- Delete: parts of `ops-center.tsx` no longer used (sparkline, conversations and automations sections); keep the realtime/refetch logic, moved into `home-client.tsx`
- Modify: i18n `overview` namespace ×6
- Test: `apps/web/e2e/ops.spec.ts`

**Interfaces:**
- Consumes: Task 2 functions.
- Produces (reused by Task 11):
  - `AttentionList({ rows, title, emptyTitle, emptyBody }: { rows: AttentionItem[]; title: string; emptyTitle: string; emptyBody: string })` where `type AttentionItem = { key: string; tone: 'danger'|'warning'|'info'; title: string; detail?: string; href: string; action: string; count?: number }` (already translated strings); first danger row's action is the primary button, others outline; `data-testid="attention-row"`.
  - `TrendFigure({ label, value, change, tone }: { label: string; value: string; change?: string; tone: 'good'|'bad'|'neutral' })`, `data-testid="trend-figure"`.

- [ ] **Step 1: Update e2e first** in `ops.spec.ts`:
  - `home ranks waiting work`: seeded escalation → first `attention-row` text contains the waiting sentence and its link opens `/inbox`; heading matches `/\d+ (iş|thing)/`.
  - `fresh workspace`: no `trend-figure`, calm empty text visible, 2FA row present, heading says nothing waits.
  - `agent home`: agent user sees no `trend-figure` for inbound.
  - `phone width`: at 390×844 `document.documentElement.scrollWidth <= 390`.
  - Remove assertions on the removed sections (`Overview sections` nav, conversations/automations lists, sparkline).
- [ ] **Step 2: Build** the page per spec §5 order: heading (greeting by local hour, `waitingCount`, `summaryClause`, realtime badge) → `AttentionList` → `TrendFigure` grid (4 columns ≥1024px, 2 below) → two cards "Şu an gönderilen" (existing campaign progress + pause action, moved from `ops-center.tsx`) and "Meta'dan haberler" (existing news block). Request `/ops/overview` with all sections; refetch on the same realtime events as today, plus `pulse` on `ops.updated`.
- [ ] **Step 3:** `npm run typecheck && npm run lint && node --test "src/**/*.test.ts"` → pass; run `ops.spec.ts` only if a local e2e stack is already up, else leave to CI.
- [ ] **Step 4: Commit** `feat(web): tenant home ranks what waits, with weekly figures`.

### Task 4: Mobile home and inbox strip

**Files:**
- Modify: `apps/mobile/src/features/dashboard/model.ts` (pulse types), `attention.ts` (info kinds `mfa`/`setup`, `waitingCount`), `dashboard-screen.tsx` (heading + summary, figures replace `Glance` and `Activity`)
- Create: `apps/mobile/src/features/dashboard/figures.ts` (same rules as web `homeFigures`)
- Create: `apps/mobile/src/features/inbox/waiting-strip.tsx`; Modify: `inbox-screen.tsx` (strip above the list)
- Modify: mobile i18n ×6 (`dashboard.*`, `inbox.waitingStrip`)
- Test: `apps/mobile/src/__tests__/dashboard-model.test.ts`, `dashboard-screen.test.tsx`, `inbox-screen.test.tsx`

**Interfaces:**
- Consumes: `OpsPulse` from regenerated `apps/mobile/openapi.yaml`; the existing dashboard query in `features/dashboard/api.ts` (strip and screen share it → same count).
- Produces: `waitingCount(items: AttentionItem[]): number`, `homeFigures(p?: OpsPulse): Figure[]` (mobile copies, same names and rules as web).

- [ ] **Step 1: Failing jest tests:** `waitingCount ignores info rows`; `figures hide zero periods`; `aiOnly replaces closed`; screen renders 4 figures from a pulse fixture and none for an all-zero pulse; inbox shows `waiting-strip` with "3" when count 3, hides it at 0, and pressing it navigates to `/(app)/(tabs)/(more)/overview`.
- [ ] **Step 2:** `cd apps/mobile && nice -n 15 npx jest src/__tests__/dashboard-model.test.ts src/__tests__/dashboard-screen.test.tsx src/__tests__/inbox-screen.test.tsx` → FAIL.
- [ ] **Step 3: Implement**; keep `ModuleGate module="overview"`; the strip respects the same gate (hidden when the module is off).
- [ ] **Step 4:** tests PASS; `npm run typecheck && npm run lint`.
- [ ] **Step 5: Commit** `feat(mobile): home aligned with web and a waiting strip in the inbox`.

## Track B — Platform admin

### Task 5: `my_tickets` and `mobile_errors` in the platform overview

**Files:**
- Modify: `packages/openapi/openapi.yaml` (`PlatformAttention.kind` enum + `my_tickets`, `mobile_errors`)
- Modify: `apps/backend/queries/app/insight.sql` (`OverviewAttention` gains `my_tickets`, `my_tickets_overdue`, `open_mobile_errors`, `last_mobile_error_at`; takes `admin_id uuid`)
- Modify: `apps/backend/internal/modules/platform/overview.go` (`attention`, `Overview(ctx, adminID uuid.UUID)`), `handler.go` (pass `principal.From(r.Context()).UserID`)
- Test: `apps/backend/internal/modules/platform/overview_test.go` (create if absent), `apps/backend/internal/app/platform_overview_integration_test.go`

**Interfaces:**
- Produces: `func (s *Service) Overview(ctx context.Context, adminID uuid.UUID) (api.PlatformOverview, error)`; its only caller is `platform/handler.go` `GetPlatformOverview` (admin MCP reaches it through the same handler, so the delegated admin's id arrives via `principal.From`).
- Rules: `my_tickets` = open/pending tickets with `assignee_id = admin_id`; level `critical` when any of them is past `first_response_due_at`/`resolution_due_at` (same condition as `overdue_tickets`), else `warning`; appended **first within its level**. `mobile_errors` = `mobile_error_issues.status = 'open'`, level `warning`, `at = max(last_seen)`.

- [ ] **Step 1: Failing unit test** on `attention()`: row with `MyTickets=2, MyTicketsOverdue=1, FailedCards=1` → first item `my_tickets/critical`, second `failed_cards`; `MyTickets=0` → no `my_tickets`; `OpenMobileErrors=3` → `mobile_errors/warning` with `At`.
- [ ] **Step 2:** `nice -n 15 go test ./internal/modules/platform/ -run Attention` → FAIL.
- [ ] **Step 3: Implement**; `make api sqlc`; web `npm run api:types`; add the two kinds' labels/links to the admin home i18n (used in Task 11).
- [ ] **Step 4:** PASS; extend the integration test (ticket assigned to the signed-in admin appears, another admin's does not); `go vet -tags integration ./internal/app/`.
- [ ] **Step 5: Commit** `feat(platform): my tickets and mobile errors in the admin overview`.

### Task 6: Seven sections, tabs and redirects

**Files:**
- Modify: `apps/web/src/app/platform-admin/(console)/nav.ts` (NAV per spec §7.1; `pages` tabs; SETTINGS_NAV gains exchange rate under Billing)
- Modify: `sidebar.tsx` (Settings as footer gear item; no "Account" item), `admin-header.tsx` (user menu gains "Hesabım" → `/account`; breadcrumbs Section › Item › Tab)
- Move: `support/` → `support-access/`; `exchange-rate/` → `settings/exchange-rate/` (fix relative imports)
- Create: `apps/web/src/app/platform-admin/redirects.ts` exporting `ADMIN_REDIRECTS: Record<string, string>` (9 entries: the 7 stubs + `/support`→`/support-access`, `/exchange-rate`→`/settings/exchange-rate`); apply it in `apps/web/src/proxy.ts` where admin-host requests are rewritten (one place, 308, query kept)
- Delete: the 7 stub folders (`billing-settings`, `email`, `alerts`, `paytr/page.tsx` only — keep `paytr/callbacks`, `tech-provider`, `sign-in`, `ai-keys`)
- Modify: i18n `platform.nav.*` ×6 (section labels, renamed items: "Destek erişim kayıtları", "Tahsilat", "Belgeler", "Kampanya", "Kazanım", "Ziyaretçiler", "Fiyatlar", "Mobil uygulama", "Sistem durumu", "MCP")
- Test: `apps/web/src/app/platform-admin/nav.test.ts` (create), `apps/web/e2e/admin-panel.spec.ts`, feature specs whose sidebar selectors change (grep `getByRole('link', { name:` in `e2e/*` for renamed labels)

**Interfaces:**
- Produces: `NAV` groups with ids `today, customers, support, revenue, growth, product, health`; `SETTINGS_NAV` unchanged shape; `ADMIN_REDIRECTS`; `function adminRedirect(pathname: string, search: string): string | null` in `redirects.ts`.

- [ ] **Step 1: Failing unit tests** `nav.test.ts` (node:test; if importing `nav.ts` drags `lucide-react` and fails under node, move the plain data to `nav-data.ts` and keep icons in `nav.ts`):
  - `everyRouteIsReachable`: walk `(console)/**/page.tsx`; each route is a NAV href, a `pages` tab, a SETTINGS_NAV href, `/account`, or matches an allowed detail pattern (`[id]`, `[key]`, `/google/search/query`, `/google/search/url`).
  - `noDuplicateHrefs`, `sevenSectionsInOrder` (ids above), `goKeysUnique`.
  - `redirectsKeepQuery`: `adminRedirect('/support', '?status=active') === '/support-access?status=active'`; all 9 keys resolve; unknown path → `null`.
  - `noRedirectTargetIsAnotherRedirect`.
- [ ] **Step 2:** `node --test "src/app/platform-admin/**/*.test.ts"` → FAIL. (Add the glob to `test:unit` if the current glob misses it.)
- [ ] **Step 3: Implement** nav, moves, redirects, sidebar/header changes, i18n.
- [ ] **Step 4: e2e** in `admin-panel.spec.ts`: sidebar shows the 7 section labels in order; Tahsilat shows tabs Havale/Kart/PayTR and each tab changes the URL; breadcrumb "Gelir › Tahsilat › Kart"; loop over the 9 old paths with `?x=1` → final URL is the target with `?x=1`; "Hesabım" reachable from the user menu. Update other specs' selectors.
- [ ] **Step 5:** unit PASS; `npm run typecheck && npm run lint`.
- [ ] **Step 6: Commit** `feat(admin): seven sections with tabs, old addresses redirect`.

### Task 7: List and detail shells

**Files:**
- Create: `apps/web/src/app/platform-admin/(console)/list-page.tsx`, `detail-page.tsx`, `confirm-reason.tsx`
- Modify: `billing-ui.tsx` (delete unused `FilterLinks`; `ReasonButton` becomes a thin wrapper or is replaced at its call sites by `ConfirmReason`)
- Test: `apps/web/e2e/admin-panel.spec.ts`

**Interfaces:**
- Consumes: `admin-table.tsx` exports (`SearchBox`, `StatusChips`, `DateRange`, `FilterSelect`, `ClearFilters`, `CsvButton`, `EmptyState`, `ServerTable`, `DetailSheet`, `Facts`), `heading.tsx` `Heading`, `nav.ts` `pages`.
- Produces:
  - `AdminListPage({ title, description?, actions?, tabs?: 'auto'|false, filters?: { search?: { placeholder: string }; chips?: Chip[]; dateRange?: boolean; selects?: ReactNode }; children }: …)` — renders header → tabs (from the current nav item's `pages` when `'auto'`) → filter bar (only given parts; ClearFilters when any filter exists) → `children` (the table). Every part optional (spec §7.2 "No API changes").
  - `AdminDetailPage({ title, status?: ReactNode, actions?: ReactNode, tabs?: { href: string; label: string }[], facts?: ReactNode, children })`.
  - `ConfirmReason({ label, title, reasonLabel, minLength = 3, destructive?: boolean, onConfirm: (reason: string) => Promise<ActionResult<unknown>> })`.
- [ ] **Step 1: e2e** (written now, pages adopt in 8–10): on `/tenants` (server-paged) and `/payments` (client) the order header → filter bar → table holds (`data-testid="admin-list-header" | "admin-filter-bar" | "admin-table"` in DOM order); "clear filters" resets the URL; at 390px `scrollWidth <= 390` and the table box scrolls.
- [ ] **Step 2: Implement** the three components; adopt them on `/tenants` and `/payments` so the e2e has targets.
- [ ] **Step 3:** typecheck + lint pass.
- [ ] **Step 4: Commit** `feat(admin): one list and detail shell`.

### Task 8: Migrate Support and Health lists

**Files (each page's `page.tsx` + its client file):** `tickets`, `feedback`, `data-requests` (header/tabs only — shared tenant component stays), `account-deletions`, `support-access`, `errors`, `mobile/errors`, `failed-jobs`, `audit`, `status-incidents`, `mobile/source-maps`, `admin-mcp` + `mcp-connections` (header/tabs only)
**Test:** `apps/web/e2e/support.spec.ts`, `platform-ops.spec.ts`, `account-deletion.spec.ts`, `mcp.spec.ts` (selectors only)

- [ ] **Step 1:** For each page: wrap in `AdminListPage`, replace hand-rolled `Select`/`Input` filters with `FilterSelect`/`SearchBox`/`StatusChips` (URL params keep their current names so links from emails and MCP keep working), raw `ui/table` → client table, row click → `DetailSheet` where the page has no detail route. `account-deletions` status links become `StatusChips`.
- [ ] **Step 2:** `npm run typecheck && npm run lint`; update listed specs' selectors.
- [ ] **Step 3: Commit** `refactor(admin): support and health lists on the shared shell`.

### Task 9: Migrate Revenue, Growth and Product lists

**Files:** `billing` (header only), `subscriptions`, `plan-requests`, `payments`, `card-payments`, `paytr/callbacks`, `proformas`, `invoices`, `codes`, `referrals`, `acquisition`, `google/conversions` (header/tabs only), `google/*` (header only), `assistant-usage`, `plans`, `extensions`, `meta-rates`, `ai-prices`, `mobile/versions` (header/tabs only), `settings/exchange-rate`, `tenants`, `users`, `onboardings`, `providers`, `providers/report`
**Test:** `billing.spec.ts`, `card-payments.spec.ts`, `codes.spec.ts`, `referrals.spec.ts`, `google.spec.ts`, `plans.spec.ts`, `partners.spec.ts`, `tech-provider.spec.ts` (selectors only)

- [ ] **Step 1:** Same rules as Task 8. `card-payments` gains `StatusChips`/`SearchBox`/`DateRange` only for fields its API already returns (filter client-side otherwise). `codes` keeps its batch dialog inside the shell. Reason actions use `ConfirmReason`.
- [ ] **Step 2:** typecheck + lint; update specs.
- [ ] **Step 3: Commit** `refactor(admin): revenue, growth and product lists on the shared shell`.

### Task 10: Detail pages on the detail shell

**Files:** `tenants/[id]`, `users/[id]`, `tickets/[id]`, `errors/[id]`, `mobile/errors/[id]`, `onboardings/[id]`, `plans/[key]`, `providers/report/[id]`
**Test:** `admin.spec.ts`, `support.spec.ts`, `plan-editor.spec.ts` (selectors only)

- [ ] **Step 1:** Wrap each in `AdminDetailPage` (status badge + actions in the header, existing tabs as `tabs`, facts column); keep bodies. `plans/[key]` keeps `useUnsavedGuard`.
- [ ] **Step 2:** typecheck + lint; update specs.
- [ ] **Step 3: Commit** `refactor(admin): detail pages share one shell`.

### Task 11: Admin "Bugün"

**Files:**
- Modify: `apps/web/src/app/platform-admin/(console)/page.tsx`, `overview-client.tsx`
- Create: `apps/web/src/lib/admin-home.ts` + `admin-home.test.ts`
- Modify: i18n `adminHome.*` ×6
- Test: `apps/web/e2e/platform-ops.spec.ts`

**Interfaces:**
- Consumes: `AttentionList`, `TrendFigure` (Task 3); `PlatformOverview` with Task 5 kinds.
- Produces: `adminRows(o: PlatformOverview): AttentionItemSpec[]` (kind → `{ title key, href with filter, action key }`, order as API), `adminWaitingCount(o) = count of critical + warning kinds`, `adminFigures(o): Figure[]` (signups, revenue, messages, companies_with_messages; same zero rule).
- [ ] **Step 1: Failing unit tests:** every `PlatformAttention.kind` has a mapping (loop over the enum from `schema.d.ts`); `my_tickets` href is `/tickets?assignee=me`; info kinds excluded from the count; zero figures hidden.
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3: Page:** heading "{n} iş seni bekliyor" + summary → `AttentionList` → 4 `TrendFigure` → one-line system health (red only when a component is down) + compact recent events. `/tickets` already understands `assignee=me`.
- [ ] **Step 4: e2e** in `platform-ops.spec.ts`: a ticket assigned to the signed-in admin → first row "Sana atanan" links to tickets filtered; health line not red on a healthy stack.
- [ ] **Step 5: Commit** `feat(admin): Today page ranks what waits`.

### Task 12: Visual pass, docs, PR

**Files:** `apps/web/e2e/visual-admin.spec.ts` (route list: new paths, tabs), `CHANGELOG.md` (Unreleased: Changed — tenant home, admin sections), `docs/` admin guide if one lists admin pages (grep `platform-admin` in `docs/` and `apps/website` help pages)

- [ ] **Step 1:** Update the visual spec's route list; grep the repo for links to the moved paths (`/support"`, `/exchange-rate`, the 7 stubs) in web, mobile, backend e-mails and MCP replies — point them at the new paths.
- [ ] **Step 2:** `nice -n 15 make check` (fast gate, no containers) → pass.
- [ ] **Step 3: Commit** `docs: admin sections and new home in changelog`.
- [ ] **Step 4:** push `feat/admin-home-redesign`, open the PR (title `feat: tenant home and platform admin redesign`, body: summary per track, the spec path, the Review Focus list, screenshots from CI's visual run if available), then `gh pr merge --auto --squash`. No AI attribution in title, body or commits.
