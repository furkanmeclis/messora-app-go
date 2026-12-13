# Search, command palette, MCP and assistant coverage — Design + Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every module the panel has today is reachable from global search, the command palette and the MCP/assistant tool catalogue, within the existing safety rules.

**Starts:** right after `docs/superpowers/plans/2026-12-13-whatsapp-coexistence-identity.md` is finished (owner's order, 2026-12-13).

**Architecture:** No new subsystem. Extend the four existing registries: search kinds (`apps/backend/internal/modules/search`), quick actions (`search/service.go` `actions`), palette pages/settings (`apps/web/src/lib/navigation.ts`, `settings-nav.ts`, `command-palette.tsx`), and the MCP catalogue (`apps/backend/internal/modules/mcp/tools.go`), which the assistant reuses as-is (`assistant.go` `ToolSet`), so one MCP change covers both.

**Tech Stack:** Go, Meilisearch-style engine behind `search/engine.go`, Postgres outbox triggers (`search_queue`), OpenAPI spec-first, Next.js.

## Why

The four surfaces were all built on 2026-11-29 and have not followed the product since. Modules added later (market/extensions, WooCommerce, partners, referrals/rewards, privacy, mobile app banner) are missing everywhere, and several older ones were never covered (groups, segments, presets, AI profiles in MCP, support tickets). The owner's example: the market is not in the assistant.

## Current coverage (audit 2026-12-13)

| Feature | Search | Commands | MCP / Assistant |
|---|---|---|---|
| Inbox, contacts, campaigns, automations, webhooks | yes | yes | yes |
| Templates | yes | yes | partial (no get / update draft / submit) |
| Offers | yes | yes (create link goes through an old `?new=1` redirect) | yes |
| Groups, segments | no | no | partial (list only) |
| Tags | only inside contacts | no | partial |
| Automation presets | no | no | yes |
| AI profiles | yes | yes | **no** |
| Library | yes | yes | read only (no upload) |
| Market / extensions, WooCommerce | no | page link only | **no** |
| Partners | no | **no (bug)** | no |
| Support tickets | no | page, no shortcut / action | no |
| Notifications feed | no | not in NAV | no |
| Phone numbers | no | page | list only |
| Consent, quiet hours, Meta rates/cost, referrals, privacy | no | settings links | no |
| Help center articles, recommendations | no | no | no |
| Connected apps | no | **no (bug)** | — (by design) |
| From the WhatsApp plan: quick replies, ad referrals, identity conflicts | — | — | — |

Bugs: `command-palette.tsx:408` and `components/shortcuts.tsx:77` call `visibleNav` without `features`, so the partner page never shows; settings items without `permission` are dropped from the palette (`command-palette.tsx:136-141`), so Connected apps never shows.

## Decisions (author's calls; owner may override)

- **Never exposed to MCP/assistant** (unchanged rule, enforced by `TestCatalogueExcludesCriticalOperations`): delete operations, members/roles, API keys/sessions, billing/plan/payments, security, workspace settings, exports, privacy erasure. **New:** buying or installing a *paid* extension, and partner credit purchases.
- **Market in the assistant:** read tools (browse catalogue, extension detail, installed list, extension status/logs) plus install/enable/disable of **free** extensions as approval-gated write tools; paid ones answer with a link to the market page.
- **Search gets new kinds** only where people look things up by name: groups, segments, tags, automation presets, extensions (catalogue + installed), support tickets, help articles, phone numbers, quick replies. Settings-only modules (consent, quiet hours, Meta rates, referrals, privacy) are reached through the palette's Settings section, not search.
- **Every new MCP tool** comes from an existing OpenAPI operation; a missing operation is added to the spec first, never hand-written.
- New MCP packs: `market`, `ai_profiles`, `support`; the rest extend existing packs. Each new pack gets an entitlement feature `MCP<Pack>` and is its OAuth scope.
- Keep the MCP schema budget (400 KB, `TestCatalogueBuildsFromTheSpec`); if exceeded, shorten descriptions before dropping tools.
- Assistant suggestions (`apps/web/src/lib/assistant.ts` `suggestionsFor`) get 2 TR/EN prompts per new pack.

## Global Constraints

- Follow the registration conventions listed in each task; the existing guard tests must stay green: `TestEverySchemaKindHasRulesAndLoader`, `TestHitURLs`, `TestQuickActions`, `TestCatalogueBuildsFromTheSpec`, `TestCatalogueExcludesCriticalOperations`, `TestToolAllowed`, `search-palette.test.ts`, e2e `search.spec.ts`, `mcp.spec.ts`, `assistant.spec.ts`.
- Permissions and plan features come from the existing `anyOf` / `feature` rules and the OpenAPI `session` security + `x-messora-feature`; no new permission model.
- Copy in TR and EN at least, other locales via the i18n files.
- Repo rules: no AI attribution; commit as `Furkan Meclis <71632315+furkanmeclis@users.noreply.github.com>`; one PR per task, `gh pr merge <n> --auto --squash`; nothing installed on the Mac; heavy commands with `nice -n 15`; full suites in CI.
- Migrations continue from the next free number at implementation time.

## Review Focus

1. A member without the permission or plan feature must not see a new search hit, quick action, palette page or MCP tool for it. Tests in each task.
2. A deleted/archived entity disappears from search (outbox trigger on delete/archive). Test in Task 2.
3. The assistant must never install a paid extension or reach an excluded operation, even if asked. Test in Task 5.
4. Palette items for feature-gated pages (partner, market) show for tenants with the feature and stay hidden otherwise. Test in Task 1.
5. Search in Turkish characters (`ı`, `ş`, `ğ`) finds groups/segments/help articles the same way contacts do. Test in Task 2.

---

### Task 1: Palette fixes and missing pages/actions

**Files:** `apps/web/src/app/(panel)/command-palette.tsx`, `apps/web/src/components/shortcuts.tsx`, `apps/web/src/lib/navigation.ts`, `apps/web/src/lib/settings-nav.ts`, `apps/backend/internal/modules/search/service.go` (`actions`), i18n `search.*`
**Test:** `apps/web/src/lib/search-palette.test.ts`, `apps/backend/internal/modules/search/search_test.go`

- [ ] **Step 1:** Failing tests: partner page in palette results when the tenant has `partner` (`visibleNav(..., features)`), hidden without; Connected apps in the Settings section (give the item `permission` used by its page); NAV gains `/automations/presets`, `/notifications`, `/market` (`goKey` `M`), `/support` (`goKey` `S` if free); quick actions `conversation.start` (new chat with template), `group.create`, `segment.create`, `support.ticket_create`, `market.open`, `offer.create` pointing at the new guide route `templates/offers/new`; each gated by its permission/feature (`TestQuickActions` cases).
- [ ] **Step 2:** Run `npm run test:unit` (web) and `nice -n 15 go test ./internal/modules/search -run QuickActions` — FAIL.
- [ ] **Step 3:** Implement; add `QUICK_ICONS` and i18n keys.
- [ ] **Step 4:** PASS; web typecheck/lint pass.
- [ ] **Step 5:** Commit `fix(palette): partner and connected apps entries; new pages and quick actions`; PR.

### Task 2: New search kinds — groups, segments, tags, phone numbers

**Files:** `search/engine.go` (`Kind`s, `AllKinds`, `indexSettings`), `docs.go` (loaders), `indexer.go` (`entityKinds`), `service.go` (`rules`), new migration `<next>_search_more_kinds.sql` (`search_queue` triggers on insert/update/delete of `contact_groups`, `segments`, `tags`, `phone_numbers` — use the real table names), `packages/openapi/openapi.yaml` (`SearchType` enum), web `TYPE_ICONS`, i18n `search.sections.*`, `contextActions` (group/segment → "send campaign to")
**Test:** `search/search_test.go`, `search/search_integration_test.go`

- [ ] **Step 1:** Failing tests: guard tests cover the four kinds; integration: create → found, rename → found under new name, delete → gone; Turkish `"Işık"` matches `"isik"`; viewer without contacts permission gets no group hits.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement; `make api sqlc`, web `npm run api:types`.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(search): groups, segments, tags and phone numbers`; PR.

### Task 3: New search kinds — presets, extensions, support tickets, help articles, quick replies

**Files:** same registries as Task 2; extensions: index both the registry catalogue (static, loaded at boot) and installed extensions per tenant; help articles from `apps/web/src/lib/help.ts` source (move the article index to a shared JSON the backend can load, or serve a static kind from the web side — pick the backend kind so the API stays the single source); quick replies from the WhatsApp plan's `quick_replies` table
**Test:** `search/search_test.go`, `search/search_integration_test.go`, web `search-palette.test.ts`

- [ ] **Step 1:** Failing tests: a free and a paid extension both found by name and category; installed extension hit links to its settings page; support ticket found by subject for its author/admins only; help article found by a TR and an EN keyword and links to the help page; quick reply found by shortcut; preset found by name.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(search): presets, market, support tickets, help articles and quick replies`; PR.

### Task 4: MCP/assistant — fill gaps in existing packs

**Files:** `apps/backend/internal/modules/mcp/tools.go`, `packages/openapi/openapi.yaml` (only if an operation is missing), `docs/MCP.md`, `docs/ASSISTANT.md` (tool count)
Tools (by operationId in the spec):
- contacts pack: groups create/get/update, add/remove members; segments create/preview/get; contact consent status (read); contact referrals and identity conflicts (from the WhatsApp plan, read)
- templates pack: get template, update draft, submit draft
- library pack: upload (from URL)
- messaging pack: phone number detail, quick replies list/create/update
- insights pack: Meta cost / rate card read, quiet hours read, notifications list
**Test:** `apps/backend/internal/modules/mcp/catalogue_test.go`, `assistant/assistant_test.go`

- [ ] **Step 1:** Failing tests: each tool exists with title/description/session permission; an agent role without the permission cannot use the write ones (`TestToolAllowed`); catalogue under 400 KB.
- [ ] **Step 2:** `nice -n 15 go test ./internal/modules/mcp ./internal/modules/assistant` — FAIL.
- [ ] **Step 3:** Add the `toolDef`s (and missing spec operations).
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(mcp): groups, segments, template submit, uploads, quick replies and cost reads`; PR.

### Task 5: MCP/assistant — new packs `market`, `ai_profiles`, `support`

**Files:** `mcp/tools.go` (`Categories`), `internal/entitlements` (`MCPMarket`, `MCPAIProfiles`, `MCPSupport` features + plan defaults: same plans that have the assistant), OAuth scope list/consent screen copy (`apps/web` connected-apps / consent page), `apps/web/src/lib/assistant.ts` (`suggestionsFor`: 2 TR/EN prompts per pack), `docs/MCP.md`, `docs/ASSISTANT.md`
Tools:
- market: list catalogue, get extension, list installed, extension status/logs, install/enable/disable **free** extension (write, approval-gated); install of a paid extension returns a refusal with the market link
- ai_profiles: list, get, update (write), assign to conversation (write)
- support: list my tickets, get, create, reply (tenant side)
**Test:** `mcp/catalogue_test.go`, `assistant/assistant_test.go`, e2e `assistant.spec.ts` (one market question)

- [ ] **Step 1:** Failing tests: packs exist with tools; `TestPaidExtensionInstallRefused`; `TestCatalogueExcludesCriticalOperations` extended with paid install and partner credit purchase; assistant suggestions include the new packs; e2e: "Hangi eklentiler var?" answered from the market tools.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(mcp): market, AI profiles and support in MCP and the assistant`; PR.

### Task 6: Partners, referrals, privacy, mobile app — palette and read tools

**Files:** `navigation.ts` / `settings-nav.ts` (entries already exist for some; ensure permissions and features), `search/service.go` actions (`partner.open` for partner tenants), `mcp/tools.go` insights pack: referral status read, partner credit balance read (partner tenants only), privacy request status read; docs
**Test:** `search-palette.test.ts`, `catalogue_test.go`

- [ ] **Step 1:** Failing tests: partner tenant sees partner actions and credit-balance tool; non-partner does not; privacy request status readable, erasure not exposed.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(search,mcp): partners, referrals and privacy requests`; PR.

### Task 7: Keep it from drifting again

**Files:** new test `apps/web/src/lib/coverage.test.ts` and `apps/backend/internal/modules/mcp/coverage_test.go`; `docs/MCP.md` "adding a module" checklist; `docs/FEATURE_MATRIX.md`
- [ ] **Step 1:** Failing tests: every NAV route is reachable from the palette (or listed in an explicit `PALETTE_EXCLUDED` with a reason); every OpenAPI tag with tenant operations is either covered by an MCP pack or listed in `MCP_EXCLUDED_TAGS` with a reason.
- [ ] **Step 2:** Run — FAIL until lists are filled.
- [ ] **Step 3:** Fill the lists; add the checklist to the docs ("new module → search kind? quick action? palette page? MCP pack?").
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `test: guard search, palette and MCP coverage for new modules`; PR.
