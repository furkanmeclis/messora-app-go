# Region for Every Company and User Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every company (tenant) and every user has a region (ISO 3166-1 alpha-2 country). The company's region decides how it is billed (TR → PayTR, TL and KDV; every other country → the dollar path) and is the region İYS reads; the user's region decides the defaults of language and time zone and which legal texts the person is shown (KVKK for TR, the privacy policy otherwise). Every other feature stays open to every region.

**Architecture:** Two new columns, `tenants.country` and `users.country`, are the single source of truth. A small pure package `internal/platform/region` validates codes, suggests a region from a locale/time zone and names the legal set and defaults of a region. Billing stops deriving the currency from `billing_profiles.country` and reads the company's region (`billing.CurrencyOf(tenants.country)`); a billing profile in another country than the region is refused. The company's region is set at sign-up (the panel suggests it, the person confirms), changed by the owner/admin in Settings › Language and time until the first billing document exists, and after that only by the platform admin (audited in both logs). Users are global (`users` has no `tenant_id` since `00031`), so the user's region is the person's own and defaults to the company they signed up with or were invited to.

**Tech Stack:** Go (chi, kin-openapi, oapi-codegen, sqlc, goose), PostgreSQL with forced RLS, Next.js panel (`apps/web`) with node:test, Expo app (`apps/mobile`) with jest.

**Spec:** `docs/superpowers/specs/2026-12-13-tenant-user-region-design.md` (owner answers 2026-12-13). Read it first; this plan argues from it. It is item 3 of the agreed order and must be merged before the İYS plan (`docs/superpowers/plans/2026-12-13-iys-extension.md`) starts.

**Delivery:** one PR. Branch `feat/tenant-user-region` from `main`; tasks are commits on it; `gh pr merge --auto --squash` after CI and the staging checklist (Task 10).

## Global Constraints

- **Six languages for every user-visible text:** tr, en, de, fr, it, es — panel (`apps/web/src/i18n/messages/<lang>/`), mobile (`apps/mobile/src/i18n/messages/<lang>/`), API error messages that the clients map to texts (`apps/web/src/i18n/api-texts.ts`, mobile `errors.ts`), e-mails. Country names come from `Intl.DisplayNames` in the user's language (web `apps/web/src/lib/countries.ts`, mobile the same helper), never from hand-written lists. A task that adds a text adds it in all six or its test fails (`apps/web/src/i18n/messages.test.ts` checks key parity).
- **Spec-first API:** change `packages/openapi/openapi.yaml`, then `nice -n 15 make api sqlc api-docs mobile-api`; `nice -n 15 make api-check sqlc-check api-docs-check mobile-api-check` must pass before every commit that touches the spec or queries. Never hand-edit generated code (`internal/api/api.gen.go`, `internal/db/*`, `apps/web/src/lib/api/schema.d.ts`, `apps/mobile/src/api/schema.gen.ts`, `apps/mobile/openapi.yaml`).
- **API changes are additive only.** The store mobile app 1.0.1 must keep working: no removed or renamed field, operation or enum value; new request fields are optional; new response fields are **not** added to `required` lists of schemas that the mobile subset exposes (`User`, `Me`, `Me.tenant`); new error codes reuse existing HTTP statuses (409/422).
- **No real customers:** no grandfathering and no compatibility path for existing tenants. The backfill in Task 1 is only so that staging rows satisfy `NOT NULL`; staging data may be deleted instead if that is simpler. There is no review queue of old companies beyond the admin filter of Task 8.
- **Region limits touch only payment and İYS** (owner, 2026-12-13). Do not hide or switch off any other feature by region; do not change phone number parsing, message templates, campaign rules or plan offers by region in this plan.
- **Migrations:** next free number when written (`main` is at `00131` on 2026-12-22; the extensions, departments, İYS and other in-flight plans add more — renumber on rebase). Squawk rules: new constraints `NOT VALID` then `VALIDATE`, `lock_timeout`/`statement_timeout` as the neighbours. `nice -n 15 make migrations-lint` after each.
- **Audit:** the company's region change writes `tenant.region_update` to the tenant audit log (`audit.RecordInTenant`) and, when the platform admin makes it, also to the platform audit log (`audit.Record` with `Tenant`). The user's region change rides on the existing `user.profile_update` entry.
- **Commits:** author and committer `Furkan Meclis <71632315+furkanmeclis@users.noreply.github.com>`; no AI/assistant attribution anywhere (commits, PR text, branch names, code comments, docs).
- **Machine load:** every local command with `nice -n 15`, one heavy command at a time. Integration suites (`//go:build integration`) run in CI only; locally compile them with `nice -n 15 go vet -tags integration ./internal/app/ ./internal/platform/database/`. Install nothing on the Mac.

## Review Focus

1. **Currency follows the company, not the invoice address.** A company whose region is `TR` is never quoted, invoiced or charged in USD, whatever its billing profile or member languages say; a company whose region is `DE` is never quoted in TL. → `TestCurrencyFollowsTenantRegion` (Task 6), `TestBillingProfileCountryMustMatchRegion` (Task 6), integration `TestRegionDecidesProformaCurrency` (Task 6).
2. **Region locked after the first billing document.** The owner/admin cannot change the company region once a proforma or invoice exists (409 `REGION_LOCKED`); the platform admin can, with a reason, and both audit logs record old/new value and reason. → `TestRegionLockedAfterDocuments`, `TestPlatformRegionChangeAudited` (Task 4).
3. **Mobile 1.0.1 compatibility.** `PATCH /me` without `country` leaves the region unchanged; `GET /me` still validates against the 1.0.1 subset; no x-mobile schema gains a required field. → `TestUpdateMeWithoutCountryKeepsIt` (Task 5), `make mobile-api-check` (every task touching the spec).
4. **Sign-up never fails for want of a region.** A request without `country` (old cached web bundle, scripted sign-up) opens the company with a region derived from its locale and `country_source = 'derived'`, visible in the admin filter; an invalid code is a 422 on `country`. → `TestSignupWithoutCountryDerives`, `TestSignupInvalidCountry` (Task 3).
5. **User region never changes billing.** A TR user in a DE company sees dollar prices; the user region only picks language/time-zone defaults and legal links. → `TestViewPricesIgnoreUserRegion` (Task 6), web `legalLinksFor` tests (Task 7).

## File map (new)

- `apps/backend/migrations/<n>_region.sql`
- `apps/backend/internal/platform/region/region.go`, `region_test.go`
- `apps/backend/internal/modules/settings/region.go`, `region_test.go` (company region service + handler methods)
- `apps/backend/internal/platform/database/region_integration_test.go`
- `apps/backend/internal/app/region_integration_test.go`
- `apps/web/src/lib/region.ts`, `apps/web/src/lib/region.test.ts`
- `apps/web/src/app/(panel)/settings/regional/company-region.tsx`
- `apps/web/src/app/(panel)/account/profile/region-field.tsx`
- `apps/web/src/app/platform-admin/(console)/tenants/[id]/tenant-region.tsx`
- `apps/mobile/src/features/settings/country-sheet.tsx`, `apps/mobile/src/features/settings/region.ts`, `apps/mobile/src/__tests__/region.test.ts`

---

## Task 1: Schema — `tenants.country`, `users.country`

**Files:**
- Create: `apps/backend/migrations/<n>_region.sql`
- Modify: `apps/backend/queries/app/platform.sql` (`CreateTenant`, `GetTenant`, `UpdateTenant`), `apps/backend/queries/app/identity.sql` (`CreateUser`, `GetUserByID`, `UpdateProfile`), `apps/backend/queries/app/billing.sql`
- Generated: `apps/backend/internal/db/*`
- Test: `apps/backend/internal/platform/database/region_integration_test.go`

**Interfaces:**
- `tenants.country text NOT NULL CHECK (country ~ '^[A-Z]{2}$')`, `tenants.country_source text NOT NULL CHECK (country_source IN ('signup','derived','owner','admin','backfill'))`, `tenants.country_changed_at timestamptz NULL`. Index `tenants_country_idx (country)` for the admin filter (`CREATE INDEX CONCURRENTLY` is not possible inside goose's transaction; the table is small — use `-- squawk-ignore require-concurrent-index-creation` as `00098` does).
- `users.country text NOT NULL CHECK (country ~ '^[A-Z]{2}$')`.
- Backfill (staging only, see Global Constraints): `tenants.country` = `billing_profiles.country` of the tenant when it is a two-letter code, else `'TR'`, `country_source = 'backfill'`; `users.country` = the country of the tenant of the user's oldest active `tenant_memberships` row, else `'TR'`. Add columns nullable → `UPDATE` → `CHECK … NOT VALID` + `VALIDATE` → `SET NOT NULL` (the pattern of `00026_tenant_not_null.sql`). Down drops the columns.
- Queries:
  - `CreateTenant` gains `country`, `country_source` params; `GetTenant`/`GetTenantForUpdate` return them (sqlc picks them up from `t.*`).
  - New `GetTenantCountry :one` (`SELECT country FROM tenants WHERE id = app_tenant_id()`), `SetTenantCountry :one (id, country, country_source)` setting `country_changed_at = now()`.
  - New `TenantHasBillingDocuments :one` in `billing.sql`: `SELECT EXISTS (SELECT 1 FROM proformas) OR EXISTS (SELECT 1 FROM invoices)` under the tenant's RLS.
  - `CreateUser` gains `country`; `UpdateProfile` gains `country narg` (`coalesce(sqlc.narg(country), country)`).

- [ ] **Step 1: Failing integration test** `TestRegionColumnsBackfill` (CI): before the migration a tenant with a `billing_profiles.country = 'DE'` row and one without; after `goose up` the first reads `DE/backfill`, the second `TR/backfill`; a member of the first reads `users.country = 'DE'`; inserting `country = 'tr'` violates the check.
- [ ] **Step 2:** Write the up/down migration and the queries.
- [ ] **Step 3:** `nice -n 15 make sqlc && nice -n 15 make migrations-lint` → clean; `cd apps/backend && nice -n 15 go build ./... && nice -n 15 go vet -tags integration ./internal/platform/database/` → clean (every `CreateTenant`/`CreateUser` call site now fails to compile until Task 3; pass `"TR"`/`"backfill"` temporarily in `identity/signup.go` only if needed to keep the build green, and replace it in Task 3).
- [ ] **Step 4:** Commit `feat(region): country on companies and users`.

## Task 2: `internal/platform/region` — codes, suggestion, legal set, defaults

**Files:**
- Create: `apps/backend/internal/platform/region/region.go`, `region_test.go`
- Modify: `apps/backend/internal/modules/billing/tax.go` (`ValidCountry` delegates to `region.Valid`; `HomeCountry` becomes `region.Turkey`)

**Interfaces:**
```go
package region

const Turkey = "TR"

// Valid reports whether c is an ISO 3166-1 alpha-2 country code in canonical
// upper case (golang.org/x/text/language region, IsCountry, as billing.ValidCountry does today).
func Valid(c string) bool

// Normalize upper-cases and trims; "" when not Valid.
func Normalize(c string) string

// FromLocale derives a region from a locale tag ("tr" → TR, "de-AT" → AT,
// "en" → ""): the tag's region when it has one, TR for bare "tr", else "".
func FromLocale(tag string) string

// FromTimezone derives a region from an IANA zone ("Europe/Istanbul" → TR,
// "Europe/Berlin" → DE) using the zone1970.tab country of the zone; "" when
// the zone spans several countries or is unknown.
func FromTimezone(tz string) string

// Legal is which legal texts a person of the region is shown.
type Legal struct{ KVKK bool } // TR: KVKK disclosure + privacy policy; others: privacy policy (GDPR wording)
func LegalFor(country string) Legal

// Defaults are the suggested language and time zone of a region.
type Defaults struct{ Locale, Timezone string }
// DefaultsFor: TR → tr, Europe/Istanbul; DE/AT/CH → de, the country's zone;
// FR → fr; IT → it; ES → es; any other → en, UTC (the panel's languages only).
func DefaultsFor(country string) Defaults
```
- Embed a small `zone → country` table generated from Go's `time/tzdata` source (`zone1970.tab` copied into `region/zones.go` by a `go:generate` comment; no runtime file access).

- [ ] **Step 1: Failing tests** `TestValid` (`TR`, `DE` true; `tr`, `XX`, `EU`, `""` false), `TestFromLocale` (`tr`→TR, `tr-TR`→TR, `de-AT`→AT, `en`→""), `TestFromTimezone` (`Europe/Istanbul`→TR, `Europe/Berlin`→DE, `UTC`→""), `TestLegalFor` (TR KVKK true, DE false), `TestDefaultsFor` (TR → tr/Europe/Istanbul; US → en/UTC), `TestBillingValidCountryDelegates` in `billing/tax_test.go`.
- [ ] **Step 2:** `cd apps/backend && nice -n 15 go test ./internal/platform/region/ ./internal/modules/billing/ -run 'Valid|From|Legal|Defaults'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5:** Commit `feat(region): region codes, suggestions, legal set and defaults`.

## Task 3: Sign-up, admin-created companies and invitations set the region

**Files:**
- Modify: `packages/openapi/openapi.yaml` (`SignupRequest.country`, `CreatePlatformTenantRequest.country`, `Signup.tenant` stays `TenantRef`), `apps/backend/internal/modules/identity/signup.go` (`NewTenant`, `createTenant`, `Signup`), `apps/backend/internal/modules/identity/users.go` (`AcceptInvitation` → new account gets the inviting company's region), `apps/backend/internal/modules/platform/platform.go` (`CreateTenant`), OAuth sign-up path in `identity/oauth.go` (passes the form's country through the ticket flow)
- Test: `apps/backend/internal/modules/identity/identity_test.go`, `apps/backend/internal/app/region_integration_test.go`

**Interfaces:**
- `SignupRequest.country`: optional, `type: string, pattern: '^[A-Z]{2}$'`, description "The company's country (ISO 3166-1 alpha-2). It decides how the company is billed: TL with KDV in Türkiye, US dollars elsewhere. When omitted it is derived from `locale` and flagged for the platform admin."
- `CreatePlatformTenantRequest.country`: optional, same pattern; default `TR` with `country_source = 'admin'` (the admin form always sends it).
- `identity.NewTenant` gains `Country string` and `CountrySource string`. `createTenant` validates with `region.Valid` (422 `country` "Choose a country") and, when the locale was not given explicitly, uses `region.DefaultsFor(country)` for the new workspace's `DefaultLocale`/`DefaultTimezone` (today: `tr` → `Europe/Istanbul`, else `UTC` — replace that branch with `DefaultsFor`).
- `Signup`: country given → `signup`; omitted → `region.FromLocale(req.Locale)`, else `TR`, with source `derived`. The owner's `users.country` = the company's.
- `AcceptInvitation`: a **new** account gets `users.country` = the inviting tenant's country; an existing account keeps its own.

- [ ] **Step 1: Failing tests**
  - `TestSignupStoresCountry` (unit with the identity test DB fake used by `identity_test.go`, or integration if the existing sign-up tests are integration): `country: "DE"` → tenant `DE/signup`, owner `DE`, workspace default timezone `Europe/Berlin`, locale as requested.
  - `TestSignupWithoutCountryDerives`: no `country`, `locale: "tr"` → `TR/derived`; `locale: "en"` → `TR/derived`.
  - `TestSignupInvalidCountry`: `country: "XX"` → 422, field `country`.
  - `TestInvitedNewUserTakesCompanyRegion`: invite into a `FR` company, accept with a new account → `users.country = 'FR'`; an existing `TR` account accepting stays `TR`.
  - `TestPlatformCreateTenantCountry`: admin creates with `country: "US"` → `US/admin`, defaults `en`/`UTC`.
- [ ] **Step 2:** `nice -n 15 make api sqlc api-docs mobile-api`; `cd apps/backend && nice -n 15 go test ./internal/modules/identity/ -run 'Signup|Invited'` → FAIL; `nice -n 15 go vet -tags integration ./internal/app/` compiles.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Tests → PASS; `nice -n 15 make api-check sqlc-check api-docs-check mobile-api-check` → clean.
- [ ] **Step 5:** Commit `feat(region): sign-up, admin-created companies and invitations set the region`.

## Task 4: Company region API, the lock after billing documents, platform admin change and filter

**Files:**
- Create: `apps/backend/internal/modules/settings/region.go`, `region_test.go`
- Modify: `packages/openapi/openapi.yaml`, `apps/backend/internal/modules/settings/handler.go` (new handler methods), `apps/backend/internal/modules/identity/login.go` (`Me` fills `tenant.country`), `apps/backend/internal/modules/platform/platform.go` (`TenantPatch.Country`, `UpdateTenant`, `tenantView`, `Tenant`), `apps/backend/internal/modules/platform/lists.go` (`TenantPage` filters, `cols` and `Scan`), `apps/backend/internal/app/server.go` (routes are generated; wire the region service into the settings handler)
- Test: `apps/backend/internal/modules/settings/region_test.go`, `apps/backend/internal/modules/platform/catalogue_test.go` (filter), `apps/backend/internal/app/region_integration_test.go`

**Interfaces:**
- OpenAPI (tag `settings`, so `mcp/coverage_test.go` needs no new entry):
  - `GET /settings/region` `getWorkspaceRegion` — `x-mobile: true`, security `session: [settings.read]`; → `WorkspaceRegionResponse {data: WorkspaceRegion}`.
  - `PUT /settings/region` `updateWorkspaceRegion` — security `session: [settings.update]`, no `x-messora-read-only` marker (read-only support sessions cannot change it); body `{country}`; 409 `REGION_LOCKED` when `TenantHasBillingDocuments`; 422 on an invalid code.
  - `WorkspaceRegion {country, source: enum[signup, derived, owner, admin, backfill], locked: bool, billing: {currency: BillingCurrency, provider: enum[paytr], tax_included_name?: string}}` — `billing` is what the region means for payment, read from `billing.CurrencyOf` and the current tax rate (so the panel never re-implements the rule).
  - `Me.tenant.country` (optional, not in `required`).
  - `PlatformTenant.country`, `PlatformTenant.country_source` (optional); `listPlatformTenants` query params `country` (pattern `^[A-Z]{2}$`) and `country_source` (enum); `UpdatePlatformTenantRequest.country` + `country_reason` (1..500, required when `country` is given).
- `settings.RegionService`:
  - `Get(ctx) (api.WorkspaceRegion, error)`
  - `Set(ctx, p *principal.Principal, country string) (api.WorkspaceRegion, error)` — in one tenant tx: `TenantHasBillingDocuments` → `REGION_LOCKED` (message: "The region decides billing and this company already has billing documents; ask Messora support to change it."); `SetTenantCountry(…, 'owner')`; `audit.RecordInTenant` `tenant.region_update` `{country: [old, new]}`; `entitlements` cache is not involved; call `billing` cache invalidation if billing caches the buyer (it reads per request today — verify, else nothing).
- `platform.Service.UpdateTenant`: `Country` set → `SetTenantCountry(…, 'admin')`, changes `{country: [old,new], reason}` written to both audit logs (the function already writes both entries; add the keys). Allowed with documents (the admin's call; documents already issued keep their currency, `docs/BILLING.md` "a proforma's amounts are fixed").

- [ ] **Step 1: Failing tests**
  - `TestRegionLockedAfterDocuments` (integration): owner changes `TR`→`DE` with no documents → 200, source `owner`, audit row; after a proforma exists → 409 `REGION_LOCKED`, region unchanged.
  - `TestPlatformRegionChangeAudited` (integration): admin sets `DE` with reason "Moved HQ" on a company with documents → 200; tenant audit and platform audit both carry `country: [TR, DE]` and the reason; without `country_reason` → 422.
  - `TestWorkspaceRegionBilling`: `TR` → `{currency: TRY, provider: paytr}`; `DE` → `{currency: USD, provider: paytr}`.
  - `TestTenantPageCountryFilter`: the where-builder of `TenantPage` adds `t.country = $1` and `t.country_source = $2` (unit test on the generated SQL as `catalogue_test.go` does for other filters, or integration).
  - `TestMeCarriesTenantCountry`.
- [ ] **Step 2:** `nice -n 15 make api sqlc api-docs mobile-api`; `cd apps/backend && nice -n 15 go test ./internal/modules/settings/ ./internal/modules/platform/ -run 'Region|CountryFilter'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Tests → PASS; `nice -n 15 go vet -tags integration ./internal/app/`; `nice -n 15 make api-check sqlc-check api-docs-check mobile-api-check` → clean.
- [ ] **Step 5:** Commit `feat(region): company region in settings, locked after billing documents; admin change and filter`.

## Task 5: User region on the profile; legal links by region

**Files:**
- Modify: `packages/openapi/openapi.yaml` (`User.country`, `UpdateMeRequest.country`, the public auth capabilities' links gain `kvkk`), `apps/backend/internal/modules/identity/login.go` (`UpdateMe`, `Me`), `apps/backend/internal/modules/identity/shared.go` or wherever `User` is mapped to the API (`grep -n "api.User{" apps/backend/internal/modules/identity`), `apps/backend/internal/platform/platformcfg/platformcfg.go` (`Legal.KVKKURL`, default `https://messora.tech/legal/kvkk-notice`, validated like the other links), `apps/backend/internal/modules/identity/runtime.go` (fills `c.Links` from `rt.Legal`; add `c.Links.KVKK`), `apps/backend/internal/modules/platform/platform.go` (`userView`: `PlatformUser.country`)
- Test: `apps/backend/internal/modules/identity/identity_test.go`, `apps/backend/internal/platform/platformcfg/platformcfg_test.go`

**Interfaces:**
- `User.country` optional string; `UpdateMeRequest.country` optional, pattern `^[A-Z]{2}$`. `UpdateMe` validates with `region.Valid`, passes `Country` to `UpdateProfile`, and adds `"country": {before, after}` to the existing `user.profile_update` diff. Changing the region does **not** change `locale`/`timezone` on the server: the clients offer `region.DefaultsFor` as a suggestion the person accepts (the person may live in Germany and read Turkish).
- `AuthCapabilities.links.kvkk` (optional URL). `platformcfg.Legal{…, KVKKURL string \`json:"kvkk_url"\`}`.
- The rule which links a person sees lives in the clients (`legalLinksFor`, Tasks 7 and 9), fed by `region.LegalFor` semantics: TR → KVKK disclosure and privacy policy; others → privacy policy. The backend exposes `User.country` and the URLs only.

- [ ] **Step 1: Failing tests**
  - `TestUpdateMeSetsCountry`: `{country: "DE"}` → `Me.user.country == "DE"`, audit diff contains `country`.
  - `TestUpdateMeWithoutCountryKeepsIt`: `{name: "Ayşe"}` → country unchanged (the 1.0.1 request shape).
  - `TestUpdateMeInvalidCountry`: `"de"` → 422 `country`.
  - `TestLegalKVKKDefault` in `platformcfg_test.go`: `Defaults().Legal.KVKKURL` set; an invalid URL fails `Legal.Validate`.
- [ ] **Step 2:** `nice -n 15 make api api-docs mobile-api`; `cd apps/backend && nice -n 15 go test ./internal/modules/identity/ ./internal/platform/platformcfg/ -run 'UpdateMe|LegalKVKK'` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS; `nice -n 15 make api-check api-docs-check mobile-api-check` → clean.
- [ ] **Step 5:** Commit `feat(region): user region on the profile and the KVKK link`.

## Task 6: Billing follows the company region

**Files:**
- Modify: `apps/backend/internal/modules/billing/currency.go` (`buyerPrices`, `ViewPrices`), `apps/backend/internal/modules/billing/tax.go` (`buyerTax`), `apps/backend/internal/modules/billing/billing.go` or the file holding `UpdateBillingProfile` (`grep -n "func (s \*Service) UpdateBillingProfile\|UpsertBillingProfile(" apps/backend/internal/modules/billing/*.go`), `apps/backend/internal/modules/billing/pdf.go` (the `p.Country != HomeCountry` branches keep reading the profile snapshot — documents print the buyer's address country; only the rule source changes), `packages/openapi/openapi.yaml` (`updateBillingProfile` documents 409 `BILLING_COUNTRY_MISMATCH`; `BillingProfile.country` description)
- Test: `apps/backend/internal/modules/billing/currency_test.go`, `tax_test.go`, `apps/backend/internal/app/billing_usd_integration_test.go`

**Interfaces:**
- `func tenantCountry(ctx context.Context, q *db.Queries) (string, error)` — `q.GetTenantCountry`.
- `buyerPrices`: currency = `CurrencyOf(tenantCountry)`; still requires a billing profile before the first proforma (`409 BILLING_PROFILE_REQUIRED` unchanged).
- `ViewPrices`: currency = `CurrencyOf(tenantCountry)`; the branch that reads the member's locale (`strings.HasPrefix(u.Locale, "tr")`) is removed — the company region is always known now.
- `buyerTax`: `p.TaxFor(tenantCountry, now)`.
- Billing profile save: `profile.country != tenantCountry` → `409 BILLING_COUNTRY_MISMATCH` ("The invoice country must be the company's region (%s). Change the region in Settings › Language and time first; once billing documents exist only Messora support can change it."). The panel pre-fills and locks the field (Task 7). `CheckTaxNumber(country, …)` keeps using the profile's country (equal now).
- Card payments: PayTR stays the provider for both currencies (it already charges `TL` or `USD`, `cards.go` `Checkout`); nothing else changes. Bank accounts per currency unchanged.

- [ ] **Step 1: Failing tests**
  - `TestCurrencyFollowsTenantRegion` (unit with a `db.Querier` fake as `currency_test.go` uses): tenant `TR` with a profile in `DE` (legacy row) → `TRY`; tenant `DE`, no profile, member locale `tr` → `USD`.
  - `TestViewPricesIgnoreUserRegion`: tenant `DE`, user region `TR` → USD prices.
  - `TestBuyerTaxByRegion`: tenant `TR` → the TR rate; tenant `FR` → the "other countries" rate.
  - `TestBillingProfileCountryMustMatchRegion`: tenant `TR`, profile `country: "DE"` → 409 `BILLING_COUNTRY_MISMATCH`; `country: "TR"` → saved.
  - Integration `TestRegionDecidesProformaCurrency` in `billing_usd_integration_test.go`: a `US` company's first proforma is USD with the foreign tax; a `TR` company's is TRY with KDV.
- [ ] **Step 2:** `nice -n 15 make api api-docs`; `cd apps/backend && nice -n 15 go test ./internal/modules/billing/ -run 'Region|ViewPrices|BuyerTax|CountryMustMatch'` → FAIL.
- [ ] **Step 3:** Implement; update `docs/BILLING.md` "Who pays in which currency" (the company's region decides; the invoice country must equal it) and "Buyer".
- [ ] **Step 4:** → PASS; `nice -n 15 go vet -tags integration ./internal/app/`; `nice -n 15 make api-check api-docs-check` → clean.
- [ ] **Step 5:** Commit `feat(billing): currency, tax and invoice country follow the company region`.

## Task 7: Panel — sign-up, Settings › Language and time, profile, billing, legal links

**Files:**
- Create: `apps/web/src/lib/region.ts`, `apps/web/src/lib/region.test.ts`, `apps/web/src/app/(panel)/settings/regional/company-region.tsx`, `apps/web/src/app/(panel)/account/profile/region-field.tsx`
- Modify: `apps/web/src/app/(auth)/forms.tsx` (sign-up form: country select), `apps/web/src/app/(auth)/actions.ts` (sends `country`), `apps/web/src/app/(auth)/signup/page.tsx` (legal links by the chosen country), `apps/web/src/app/(panel)/settings/regional/page.tsx` (renders `CompanyRegion` above `GeneralForm`), `apps/web/src/app/(panel)/settings/actions.ts` (`updateWorkspaceRegion`), `apps/web/src/app/(panel)/account/profile/profile-form.tsx` (region field + "use the defaults of this region?" suggestion for language/time zone), `apps/web/src/app/(panel)/settings/billing/billing-client.tsx` (country pre-filled from the region and read-only, hint links to `/settings/regional`), `apps/web/src/lib/countries.ts` (reuse; add `countryName(code, lang)` if missing), `apps/web/src/i18n/api-texts.ts` (`REGION_LOCKED`, `BILLING_COUNTRY_MISMATCH`), `apps/web/src/i18n/messages/{tr,en,de,fr,it,es}/{auth,settings,account,billing}.ts`
- Test: `apps/web/src/lib/region.test.ts`, `apps/web/src/i18n/messages.test.ts` (parity, existing)

**Interfaces:**
- `region.ts`:
  - `suggestRegion(navigatorLanguages: readonly string[], timeZone: string): string | null` — the same rules as `region.FromTimezone`/`FromLocale` on the server (time zone first, then the first language with a region, bare `tr` → `TR`). The sign-up form pre-selects it; the person must confirm (the select is required and shows the billing consequence text below it).
  - `legalLinksFor(country: string | null, links: {privacy: string; terms: string; kvkk?: string}): {kind: 'kvkk' | 'privacy' | 'terms'; href: string}[]` — TR: terms, privacy, KVKK; others: terms, privacy.
  - `regionDefaults(country: string): {locale: string; timezone: string}` mirroring `region.DefaultsFor`.
- `CompanyRegion` card: country, "Billing: TL with KDV through PayTR" / "Billing: US dollars" from `WorkspaceRegion.billing`, edit for `settings.update` when `locked == false`; when locked, read-only with the support link. Texts in six languages.

- [ ] **Step 1: Failing tests** (`node --test`): `suggestRegion(['tr-TR'], 'Europe/Istanbul') === 'TR'`; `suggestRegion(['en-US'], 'Europe/Berlin') === 'DE'`; `suggestRegion(['en'], 'UTC') === null`; `legalLinksFor('TR', …)` contains `kvkk`, `legalLinksFor('DE', …)` does not; `regionDefaults('TR')` → `tr`/`Europe/Istanbul`.
- [ ] **Step 2:** `cd apps/web && nice -n 15 npm run test:unit -- src/lib/region.test.ts` → FAIL.
- [ ] **Step 3:** Implement the helpers and the screens; regenerate nothing by hand (`schema.d.ts` came from `make api`).
- [ ] **Step 4:** Tests → PASS; `nice -n 15 npm run typecheck && nice -n 15 npm run lint` clean; `nice -n 15 npm run test:unit` (message parity) clean.
- [ ] **Step 5:** Commit `feat(panel): choose the company region at sign-up; company and user region in settings`.

## Task 8: Platform admin — region column, filter, change with reason, review of derived regions, KVKK link setting

**Files:**
- Create: `apps/web/src/app/platform-admin/(console)/tenants/[id]/tenant-region.tsx`
- Modify: `apps/web/src/app/platform-admin/(console)/tenants/tenant-list.tsx`, `tenants-client.tsx` (column + filters `country`, `country_source`; a "Needs review" preset = `country_source` in `derived`, `backfill`), `apps/web/src/app/platform-admin/(console)/tenants/[id]/company-facts.tsx` (shows region + source), `apps/web/src/app/platform-admin/actions.ts` (`updatePlatformTenant` with `country`, `country_reason`; reuse `confirm-reason.tsx`), `apps/web/src/app/platform-admin/(console)/users/` detail (shows the user's region), `apps/web/src/app/platform-admin/(console)/settings/legal/` (KVKK URL field), `apps/web/src/i18n/messages/{tr,en,de,fr,it,es}/platform.ts`
- Test: `apps/web/src/app/platform-admin/nav.test.ts` (unchanged routes), a unit test for the filter → query mapping in `apps/web/src/app/platform-admin/(console)/table-params.ts` if the mapping lives there (`table-params.test.ts`)

**Interfaces:**
- Admin changes the region only through the dialog that requires a reason and warns: "Existing documents keep their currency; new proformas use the new region's currency and tax."
- Confirming a derived/backfilled region without changing it sets `country_source = 'admin'` (same `PATCH` with the same country and a reason "confirmed").

- [ ] **Step 1: Failing test** `tableParams` maps `{country: 'DE', countrySource: 'derived'}` to `?country=DE&country_source=derived`.
- [ ] **Step 2:** `cd apps/web && nice -n 15 npm run test:unit` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS; typecheck and lint clean.
- [ ] **Step 5:** Commit `feat(platform-admin): company region column, filter and audited change`.

## Task 9: Mobile — user region on the profile, company region read-only, legal links

**Files:**
- Create: `apps/mobile/src/features/settings/country-sheet.tsx` (modelled on `language-sheet.tsx`/`time-zone-sheet.tsx`), `apps/mobile/src/features/settings/region.ts` (`legalLinksFor`, `regionDefaults` — same rules as the web helper), `apps/mobile/src/__tests__/region.test.ts`
- Modify: `apps/mobile/src/features/settings/profile.tsx` (region row → sheet → `PATCH /me {country}`; after a change, offer "Use Türkçe and İstanbul time?" built from `regionDefaults`), `apps/mobile/src/features/settings/workspace.tsx` (company region and billing currency from `GET /settings/region`, read-only — changing it stays on the web), `apps/mobile/src/features/settings/about.tsx` (legal links by the user's region), `apps/mobile/src/i18n/messages/{tr,en,de,fr,it,es}/settings.ts`
- Generated: `apps/mobile/openapi.yaml`, `apps/mobile/src/api/schema.gen.ts` (`make mobile-api` and the app's own generator as the README of `apps/mobile` says)

**Interfaces:**
- The app treats `user.country` and `tenant.country` as optional (older servers never send them; new servers always do).

- [ ] **Step 1: Failing jest tests** `legalLinksFor('TR', links)` includes KVKK; `legalLinksFor(undefined, links)` falls back to privacy + terms; `regionDefaults('DE')` → `de`/`Europe/Berlin`.
- [ ] **Step 2:** `cd apps/mobile && nice -n 15 npx jest src/__tests__/region.test.ts` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** → PASS; `nice -n 15 npm run typecheck && nice -n 15 npm run lint` clean; `nice -n 15 make mobile-api-check` clean.
- [ ] **Step 5:** Commit `feat(mobile): user region on the profile and the company region`.

## Task 10: Docs, staging checklist, PR

**Files:**
- Modify: `docs/BILLING.md` (Task 6 parts, re-read), `docs/DATABASE_DESIGN.md` (the two columns), `docs/FEATURE_MATRIX.md` (region: payment and İYS only), `docs/CONSENT.md` (one line: İYS scope follows the recipient, not the region — pointer to the İYS plan), `apps/website/src/content/help/{tr,en}/billing-and-plans.md` (the company region decides TL or dollars; help center is TR/EN by design, `apps/website/src/data/routes.ts` `coreOnly`), `apps/website/src/content/help/{tr,en}/settings-tour.md` (Language and time shows the region)
- Run: `nice -n 15 make help-articles` if the help article list changed

- [ ] **Step 1:** Write the docs; `nice -n 15 make check` (fast gate, no containers) → clean.
- [ ] **Step 2:** Push `feat/tenant-user-region`, open the PR (English title "feat: region for every company and user", body: what changes, the five review-focus items with their tests, the staging checklist below; no attribution), `gh pr merge <n> --auto --squash` once CI is green and Step 4 is done.
- [ ] **Step 3:** Deploy the branch image to **staging only** (Dokploy, key from the Keychain, never printed). Staging data may be wiped before the run if the backfill is in the way.
- [ ] **Step 4: Staging checklist** (record the result per line):
  1. Sign up from a browser in Turkish → country pre-selected TR, billing text "TL + KDV"; company default time zone Europe/Istanbul.
  2. Sign up with the browser in German / Berlin time → DE pre-selected; prices on Settings › Plan in USD.
  3. Settings › Language and time: owner changes TR → DE (no documents) → works, audit log entry; create a proforma → the region is read-only with the support hint.
  4. Settings › Billing: invoice country is the region and cannot be changed.
  5. Platform admin: filter companies by DE, by "needs review"; change a company's region with a reason → both audit logs show it; next proforma uses the new currency, old ones unchanged.
  6. Profile (web and phone): change own region to DE → language suggestion appears, nothing changes until accepted; legal links switch from KVKK + privacy to privacy.
  7. Store app 1.0.1 against staging: sign in, profile edit (name), workspace screen, campaigns — no errors.
  8. Six languages: switch the panel and the phone to de, fr, it, es — no missing keys on sign-up, regional settings, profile, billing, platform admin tenant screens.
- [ ] **Step 5:** Owner hand-over in Turkish: what to try, the checklist results, open items.

---

## Notes for the executor

- **Decision — billing provider:** "TR → PayTR + TRY + KDV; others → the USD path" is implemented as: currency and tax from the company region; PayTR stays the card provider for both currencies (it already supports USD; `docs/BILLING.md` "Card payments"), bank transfer per currency as today. No second card provider is part of this plan.
- **Decision — the region is the source of truth for billing,** not the billing profile: the profile's country must equal the region (409 otherwise). This removes the case "Turkish company with a foreign invoice address" that the CFO rule (no USD invoices to Turkish customers) forbids.
- **Decision — the lock:** "after it has invoices" is read as "after any proforma or invoice exists" (both carry a currency).
- **Decision — no geo-IP:** the stack has no IP-to-country source (no Cloudflare country header is passed through `platform/edge`). The sign-up suggestion uses the browser's time zone and languages; the server derives from the locale only when the client sent no country, and flags it (`derived`).
- **Decision — user region effects:** suggestions for language/time zone (never applied silently) and the legal links. It never affects billing, plans or İYS.
- **Decision — review of existing companies:** no real customers, so the spec's review list shrinks to the admin filter "needs review" (`derived`, `backfill`) and a confirm action; no e-mail, no blocking banner.
- `billing.HomeCountry` stays as an alias of `region.Turkey` so callers outside billing (`plans/public.go` uses it for the website's TL price) keep compiling; do not widen its meaning.
- The İYS plan reads `tenants.country` only to recommend the extension; its gate follows the recipient's +90 number (owner answer). Do not add region checks to campaigns here.
- Do not touch WhatsApp coexistence/BSUID code.
