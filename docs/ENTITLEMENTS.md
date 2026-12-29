# Plans and entitlements (quota hooks)

Every workspace (tenant) belongs to a plan. The plan sets **limits** (request
budgets, monthly quotas, how many of something a workspace may create) and
**feature flags** (docs/PHASE-17.md §1.5). Phase 17 WP4 introduced the
interface and enforced the API-related parts; WP8 added the plan catalogue,
the per-company overrides, the AI credits and wired every remaining hook
(§5.12). Billing (subscriptions, payments, the trial's end, read-only mode)
is WP9: docs/BILLING.md.

Code: `apps/backend/internal/platform/entitlements` (plans, checks), `apps/backend/internal/modules/plans`
(plan pages, platform panel), `apps/backend/internal/modules/credits` (AI credits).

## The interface

```go
type Provider interface {
    Limits(ctx context.Context, tenantID uuid.UUID) (Plan, error)
}
```

`Limits` is asked on **every API request** of a workspace principal (session
or API key) and whenever the webhook module creates an endpoint, fans out an
event or sends a delivery. Implementations must therefore be cheap
(in-process cache) and safe for concurrent use. An error fails the request
(`entitlements.ErrPlanUnavailable` is a 503 `PLAN_UNAVAILABLE` to retry,
anything else a 500); prefer returning the last known plan over an error.

`entitlements.For(ctx, provider)` returns the plan of the context's tenant
and the built-in default for platform work (no tenant: the admin panel and
platform jobs are not metered).

```go
type Plan struct {
    Key string                       // the plan's key; "default" without a plan

    SessionRequestsPerMinute   int   // GCRA budget of one panel session
    APIKeyRequestsPerMinute    int   // GCRA budget of one API key
    APICallsPerMonth           int64 // all API keys together, per calendar month (UTC)

    WebhookEndpoints           int   // endpoints that may be registered
    WebhookDeliveriesPerMinute int   // delivery attempts of all endpoints together

    Contacts                   int64
    Users                      int
    PhoneNumbers               int
    AIAgents                   int
    AutomationFlows            int   // active flows at once (WP8)
    AICreditsPerMonth          int64 // included AI credits per month (WP8)
    StorageBytes               int64
    CampaignMessagesPerSecond  int

    Features map[Feature]bool        // missing key = not included
}
```

`0` (`entitlements.Unlimited`) means "no limit" for every count and quota. A
resource a plan does not include at all is switched off by its **feature
flag**, never by a zero count. The two request budgets cannot be unlimited:
a value `<= 0` falls back to the default (600 and 300 per minute).

Features (the keys are part of the API, see the error details below):

| Feature | Meaning | Enforced |
|---|---|---|
| `public_api` | the workspace's API keys may call the API; creating keys | WP4 (guard) |
| `webhooks` | registering, changing, testing, rotating and redelivering endpoints; new deliveries | WP4 (guard + fan-out) |
| `custom_smtp` | sending through the company's own SMTP server | WP8 (`settings.Mail`, `PUT /settings/smtp`, test send) |
| `byo_ai_keys` | no effect any more: every company uses Messora AI (docs/AI.md) | – |
| `custom_domain` | adding a custom domain | WP8 (platform panel, `POST /platform/tenants/{id}/domains`) |
| `ai_agents` | AI replies, AI steps, AI profiles | WP8 (`ai.Service.resolve`, `CreateProfile`) |
| `mcp_server` | AI clients through the MCP endpoint (docs/MCP.md) | P10 (`/mcp`, consent, API guard for connected apps) |
| `mcp_contacts` … `mcp_insights`, `mcp_market`, `mcp_ai_profiles`, `mcp_support` | the MCP tool packs | P10 (tool listing and calls); market, AI profiles and support since migration 00125 |
| `ai_assistant` | the in-panel AI assistant (docs/ASSISTANT.md); its tools are the plan's MCP packs | P11 (`POST /assistant/threads/{id}/messages` and decisions, `ai.Service.Assist`, the API guard for its tool calls) |

Helpers on `Plan`: `Has(f)`, `Require(f) error` (403 below), `Count(r)`,
`Limited(r)`, `Allow(r, current) error` (409 below when `current` already
reaches the limit, i.e. creating one more would exceed it) and
`AllowAdd(r, current, n)` (adding `n` at once: numbers of a WhatsApp
account, bytes of an upload). `entitlements.Check(ctx, q, provider, r, count)`
and `CheckAdd` do the whole check inside the creating transaction: without a
cap nothing is counted; with one they take the tenant's advisory lock for the
resource (`messora.plan:<tenant>:<resource>`), count and allow, so two
concurrent creations cannot both take the last slot.

The 409 names the resource, the limit and the current count:
`error.details` = `[{"field": "limit", "code": "<resource>", "message": "<limit>"},
{"field": "current", "code": "<resource>", "message": "<current>"}]`.
Resources: `users`, `phone_numbers`, `ai_agents`, `automation_flows`,
`contacts`, `webhook_endpoints`, `storage_bytes`.

## Providers

**`entitlements.DBProvider`** (the application's provider since WP8) reads a
tenant's plan from the catalogue: `tenants.plan_key` → `plans.limits` (a JSON
object with the field names above) and `plans.features` (exactly the features
listed as `true`; a feature the catalogue does not name is **off**, so a new
feature is never switched on by accident), then the tenant's own overrides
`tenants.plan_overrides` (same field names plus an optional `features`
object; the keys present replace the plan's — the enterprise plan's custom
limits). Plans are cached per tenant for 30 seconds; the platform panel
invalidates this replica's cache at once when it assigns a plan
(`Invalidate(id)`) or edits a catalogue plan (`InvalidateAll()`), other
replicas follow within the 30 seconds. A re-read gets 2 seconds; failed or
slower, it keeps the last known plan. A first read has nothing to fall back
on: it waits as long as the caller does (at most 15 seconds) and, failing,
answers 503 `PLAN_UNAVAILABLE` (a slow database delays a request; it never
refuses it or changes what the plan allows, such as the address of its
links). `Describe` also
returns what the panel shows (key, names, overrides, subscription status).

The admin panel edits the overrides in a dialog (company → plan → own
limits): a row that is off follows the plan. **Limit templates**
(`plan_limit_templates`, `/platform/limit-templates`) are named, reusable
sets of overrides. A template is copied into the company, never linked, so
changing or deleting one changes no company.

A tenant **without a plan** (`plan_key` NULL: only tenants inserted by hand,
e.g. E2E fixtures) gets the fallback: **`entitlements.NewSettingsProvider(pool)`**,
`entitlements.Default()` overlaid with the platform setting
`platform_settings.default_plan` (a JSON object with the field names above;
missing fields keep the default, `features` keys replace only those
features). The value is read at most every 30 seconds; a failed read keeps
the last good value. The default is generous and switches every feature on:

| Limit | Default |
|---|---|
| session / API key requests per minute | 600 / 300 |
| API calls per month | unlimited |
| webhook endpoints | 50 (the former hard limit) |
| webhook deliveries per minute | 1200 |
| contacts, users, phone numbers, AI agents, flows, storage, campaign msg/s, AI credits | unlimited |
| features | all on |

Example (staging): `UPDATE platform_settings SET value = '{"api_calls_per_month": 100000, "features": {"custom_smtp": false}}' WHERE key = 'default_plan'`.

## The plan catalogue (WP8)

Migration 00034 seeds four plans (docs/design/rakip-fiyat-analizi.md; prices
in US dollars since migration 00105, the master list; buyers in Türkiye pay them in TL at the TL price rate since 00106, docs/BILLING.md "Currency"). `0` = no limit.

| | Başlangıç (`starter`) | Büyüme (`growth`) | Pro (`pro`) | Kurumsal (`enterprise`) |
|---|---|---|---|---|
| Monthly / yearly list price | $29 / $290 | $69 / $690 | $149 / $1,490 | from $349, per offer |
| Users (seats) | 2 | 5 | 12 | 0 (custom via overrides) |
| WhatsApp numbers | 1 | 1 | 3 | 0 |
| AI agents (profiles) | 1 | 3 | 10 | 0 |
| Active automation flows | 3 | 20 | 0 | 0 |
| AI credits / month | 300 | 2.000 | 8.000 | 20.000 (custom pool) |
| API calls / month | — (no `public_api`) | 100.000 | 1.000.000 | 0 |
| Webhook endpoints / deliveries per min | 3 / 300 | 10 / 600 | 25 / 1200 | 50 / 1200 |
| Storage | 5 GiB | 20 GiB | 100 GiB | 0 |
| Campaign messages / second | 20 | 50 | 80 | 0 (fairness setting) |
| Contacts | 0 (fair use) | 0 | 0 | 0 |
| `webhooks`, `ai_agents` | ✓ | ✓ | ✓ | ✓ |
| `public_api` | – | ✓ | ✓ | ✓ |
| `custom_domain` (own sub-domain and custom domain) | – | – | – | ✓ |
| `custom_smtp`, `byo_ai_keys` | – | – | – | ✓ |

Own sub-domain and custom domain are **enterprise only** (owner's decision,
2026-11-28): migration 00034 seeded `custom_domain` on pro too; migration
00036 takes it off pro (and drops "a custom domain" from pro's description)
only where the plan still has the seeded features, so a platform admin's
edits stay. Every other plan and every trial is used at the shared app
host `app.<base>` (Phase 17 WP10, PHASE-17 §5.14): `custom_domain` is the
one gate of **own addresses**, the sub-domain and custom domains alike
(`entitlements.OwnHosts`). Without it they are kept but not served (pages
redirect to `app.`, the API answers `404 TENANT_HOST_NOT_IN_PLAN`, no
certificate, no Traefik route) and answer again on re-upgrade; the
sub-domain is turned on by the platform admin
(`PUT /platform/tenants/{id}/subdomain`).

Session and API key budgets are 600 / 300 per minute on every plan. Who gets
what:

- **New companies** (sign-up, platform panel) start their 14-day trial on
  the **growth** plan (`entitlements.TrialPlan`); a company opened without a
  trial gets **starter**. At the trial's end an unpaid company turns
  read-only (docs/BILLING.md).
- **Companies from before plans** (migration 00034): on trial → growth,
  every other → **enterprise**, so none loses a feature it had; the platform
  admin reassigns.
- The platform admin edits plans (Plans page; `PATCH /platform/plans/{key}`,
  `plan.update` in the platform audit log), assigns a plan with the company's
  own limits (`PUT /platform/tenants/{id}/plan`; `tenant.plan_change` in the
  platform log and `plan.change` in the company's) and grants AI credits.
  `active = false` plans cannot be assigned; `public = false` plans are not
  in the workspaces' comparison (`GET /plan/catalog`) nor in the public
  catalogue (`GET /plans`, below).
- Workspaces see their plan, limits, usage and credits on Settings → Plan
  (`GET /plan`) and ask for another plan (`POST /plan/change-requests`, one
  open request, the platform admins get a `plan_change_request` e-mail; the
  request inbox can assign the plan in the same step). `GET /me` carries
  `tenant.plan` (key, names, included features, `ai_credits_exhausted`) so
  the panel hides what the plan lacks; the backend checks stay
  authoritative.

## Moved features: modules as extensions

Seventeen features moved to built-in extensions (docs/EXTENSIONS.md §15;
`entitlements.ExtensionOf`): `public_api` → `public-api`, `webhooks` →
`webhooks`, `ai_agents` → `ai-agents`, `mcp_server` → `mcp`,
`ai_assistant` → `ai-assistant`, each `mcp_<pack>` → `mcp-<pack>`
(contacts, inbox, messaging, templates, campaigns, automations, webhooks,
library, ai_profiles). `mcp_insights`, `mcp_market` and `mcp_support`
**ride on `mcp`**: they are on with an active `mcp`, and only the company's
override `false` turns one off (`Plan.RidersBlocked`); they have no matrix
row of their own.

- **Which plans.** Only a tenant on a catalogue plan has the extension
  system (`Plan.Extensions != nil`). Tenants without a plan, `Default` and
  `Static` plans keep `Extensions == nil`, and features decide as before.
- **Has / Require.** On a plan with extensions, `Has(f)` for a moved
  feature is "its extension is active"; `Require(f)` answers 403
  `EXTENSION_NOT_ACTIVE` (`CodeExtensionNotActive`) with the details
  `feature` (first, for store app 1.0.1), `extension` and `state`, built by
  `ErrExtension`. `FEATURE_NOT_IN_PLAN` stays for the other features and
  for plans without extensions. Automation steps answer the run code
  `extension_not_active`; the AI reply loop hands over with
  `extension_inactive`.
- **States.** `active`, `not_installed`, `not_entitled`, `paused`,
  `requires_inactive` (`ExtState`). Entitled = the plan matrix cell is
  `included` (or the manifest's default without a row) ∨ a right valid now
  (`tenant_extension_rights`) ∨ an active `tenant_feature_grants` row of
  the moved feature ∨ `plan_overrides.features[f] = true`; an override
  `false` makes it `not_entitled` whatever else gives it.
- **The plans' features stay**, frozen: `plans.features` keeps the moved
  keys (the public pricing, the platform plan list and partner approval
  overlay the matrix, `plans.Service.PlanFeatures`), but no gate reads them
  for moved features. The plan editor no longer edits them; `PATCH /plans`
  ignores them. The hand-install report reads them as "what the workspace
  had" (docs/EXTENSIONS.md §15.4).
- **Cache.** Plans are cached 30 s per tenant and the matrix with the live
  manifests' `requires` 30 s for every tenant; the cache also ends at the
  first grant or right that ends or starts. Install, uninstall and restore
  call `Invalidate(tenant)` in the API process; workers follow within 30 s.
  An SQL edit of `extension_plan_rules` is seen within 30 s until Stage 3's
  matrix editor calls `InvalidateAll`.
- `/me`: `tenant.plan.features` is still `Has`-based (store app 1.0.1 locks
  modules from it) and `tenant.plan.extensions` gives each built-in's state.

## The entitlement catalogue (Phase 18 P2)

`entitlements.FeatureCatalogue` and `LimitCatalogue` list every feature
(with its group, and whether it is planned for a later package) and every
plan limit (with its group and unit). The platform admin's plan editor
reads them from `GET /platform/entitlements/catalogue`, so a new feature
or limit appears there without a panel change. `PlanFeatures` and
`PlanFeaturesInput` allow further boolean keys: a feature added to
`AllFeatures` and the catalogue is stored and returned without a schema
change; a key outside the catalogue (or a planned feature) is refused with
`422`. Adding a feature: a `Feature` constant, `AllFeatures`, a
`FeatureCatalogue` entry, its enforcement, and its name and hint under
`plans.features.<key>` in the panel's dictionaries
(`TestCatalogueCoversThePlan` keeps the lists in step).
## Contact tiers and quota

Phase 18 P1 (owner's decision, docs/PHASE-18.md §1). A plan may be sold in
contact tiers (docs/BILLING.md "Contact tiers"); the company's tier sets
the plan's `contacts` limit.

**What counts: the unique contacts of the billing period**, not the
contacts that exist now. The period is the paid billing period while one
runs, otherwise the calendar month (Istanbul). It counts the contacts that
existed when the period opened plus every contact created during it,
**whether or not it was deleted since**: "import 20,000, send, delete,
import another 20,000" stops at the limit. A number deleted and created
again counts once (members are sha256 digests of the phone number). A new
period starts from the contacts that exist then.

- Contacts imported from a phone (`contacts.counted = false`,
  docs/WHATSAPP.md "Phone app data") do not count until a message to or
  from them goes through Messora; then they count like a new contact, and
  writing to one first is refused at the limit in the same way. Answering a
  message of the last 24 hours is not. A CSV row that updates one counts
  them too, and fails at the limit.
- **Campaigns** count them as well. Starting one is refused when the
  period's count plus the uncounted people of its audience is over the limit
  (`details.new_contacts` says how many they are); the preflight shows the
  same (`new_contacts`, `contacts_used`, `contact_limit`). They are counted
  batch by batch when they are queued. If the limit is reached on the way, those
  who count already are still written to; with only new contacts left
  (and no message deferred, held or waiting for another try), the campaign pauses with the reason `contact_limit` and cannot be resumed until
  there is room. It does not resume by itself.
- Storage: `contact_quota_periods` (the open period, opened on first use and
  seeded with the existing contacts; older ones are dropped) and
  `contact_quota_members`. A trigger on `contacts` adds every new contact
  to the newest period, whatever created it, so no path is missed.
- **Refused at the limit** (409 `PLAN_LIMIT_REACHED`, resource `contacts`,
  details `limit` and `current` = the period's count): creating a contact
  (panel, API), imports (rows that would add a contact fail with "the
  plan's contact limit is reached (n of m this period)", updates of
  existing contacts pass, and the import's `last_error` says how many rows
  were left out and why), sends that would create a contact for a new
  number (API, automations: `messaging` contact gate). Checks run under the
  tenant's contacts lock, so concurrent creations cannot both take the last
  slot (`entitlements.ReserveContacts`).
- **Never refused: inbound customers.** A customer writing in is stored and
  counted; the quota may then be exceeded, and so may a lower tier. Over
  the quota a **campaign cannot start** (409 `PLAN_LIMIT_REACHED`
  contacts): its audience would reach contacts beyond the quota.
- The plan page (`GET /plan`) shows the period's count with
  `period_start`/`period_end` on the contacts usage and the tier in effect
  (`contact_tier`).

## Public catalogue

`GET /api/v1/plans` serves the plans to the marketing website (messora.tech)
and anyone else, on any host (app, admin, a workspace's), without
authentication: only plans that are `active` **and** `public`, by sort
order. Each plan has `key`, `name` / `description` (`tr`, `en`), `prices`
(`monthly_try`, `yearly_try` VAT excluded, `vat_rate` from the billing
pricing setting, 0.2 by default, `currency`, `custom_pricing`: priced per
offer, `monthly_try` is the starting price), `contact_tiers` (key, first
and last contact (`null` = no limit), monthly and yearly price added to the
plan's; empty without tiers), `limits` (phone numbers, users,
AI agents, active automation flows, AI credits per month, API calls per
month, webhook endpoints, storage bytes, campaign messages per second;
`null` = no limit or set per offer, `0` = the plan lacks the feature, e.g.
API calls without `public_api`) and `features`; plus `updated_at`, the last
change of any plan. Overrides, tenants, request budgets and the
`active`/`public` flags are never part of it.

Caching: `ETag` (digest of the body) and `Last-Modified`, `304 Not
Modified` on `If-None-Match` (or, without it, `If-Modified-Since`),
`Cache-Control: public, max-age=300, stale-while-revalidate=600`,
`Access-Control-Allow-Origin: *`, 60 requests per minute per client
address. The server keeps no cache of its own: a platform admin's edit is
served by the next request; a browser or CDN shows it within the cache
lifetime (at most 5 minutes, 15 with stale-while-revalidate).

It is the spec operation `listPublicPlans` (`security: []`,
`x-messora-public: true`, `x-messora-host: any`,
`x-messora-unlisted: true`): anonymous and documented in the spec, but left
out of the public API document, the reference at `/docs/api` and
docs/API.md, since integrations have no use for it. The API guard accepts such marked
operations in the spec but never serves them; `apps/backend/internal/app` serves the
route outside the guard like the Meta rate card.

## Downgrades: nothing is deleted

A lower plan (or lower overrides) never deletes or switches off anything:

- **Counts** (users, numbers, AI agents, active flows, webhook endpoints,
  contacts, storage): what exists keeps working; only creating more is
  refused (409). The plan page marks the bar `over` and says so. Existing
  members keep their access, extra numbers stay connected **and keep
  sending**, flows that are on stay on (and stay editable; switching another
  one on is refused), AI profiles keep answering, existing files stay
  downloadable. Open invitations hold a seat; accepting one past the limit
  is refused (409), so a downgrade cannot grow the team further.
- **Features:** `custom_smtp` off → mail goes through the platform sender
  (the stored server is kept);
  `custom_domain` off → existing domains keep working, new ones are refused;
  `public_api` / `webhooks` off → as WP4 (API keys get 403, no new
  deliveries; lists, reads and deletes stay).

Rationale: a plan change is a business decision that must never break a
running inbox or lose data; the platform admin or the company resolves the
overage. Unpaid plans are a different matter: 7 days of grace, then
read-only mode (docs/BILLING.md).

## What is enforced where (WP8, complete)

| Hook | Where | Answer |
|---|---|---|
| users | `identity.invite` (seats = active members + open invitations; the platform's owner invitation is not capped) and `AcceptInvitation` (active members) | 409 `users` |
| contacts | the period's unique contacts (Phase 18 P1, "Contact tiers and quota"): `contacts.Create`, `contacts.UpsertBatch` and imports (rows past the quota fail; existing ones still update), sends creating a contact for a new number, campaign starts over the quota | 409 `contacts` |
| phone numbers | `channels.Connect` (all numbers of the WABA, numbers of disabled accounts do not count) and Tech Provider `StartOnboarding` (one number) | 409 `phone_numbers` |
| AI agents | `ai.CreateProfile` (also needs `ai_agents`) | 409 `ai_agents` / 403 |
| active flows | creating a flow switched on, switching a flow on (`PATCH active: true`); presets install switched off | 409 `automation_flows` |
| storage | contact import upload, logo upload, AI knowledge base upload, media library upload (Phase 18 P9; content already stored is not counted again); the meter is `StorageBytesUsed` (stored media, import files, finished exports, knowledge base files, library files once per stored object with their previews). Inbound customer media is always stored (never lose a customer's message) and counts | 409 `storage_bytes` |
| `knowledge_sources`, `knowledge_pages`, `knowledge_text_bytes` | adding a source, reading a website, keeping text (docs/KNOWLEDGE.md §5) | 409 `PLAN_LIMIT_REACHED` when adding; while reading, the problems `plan_pages` and `plan_text` |
| campaign msg/s | `campaignCap` in `apps/backend/internal/app/server.go`: the lower of `platform_settings.fairness.tenant_campaign_mps` and the plan's `campaign_messages_per_second` | paced |
| API calls / month | API guard; every API key call is now counted (the plan page shows it), only a plan with a quota refuses | 429 `QUOTA_EXCEEDED` |
| `custom_smtp` | `PUT /settings/smtp`, `POST /settings/smtp/test` (`x-messora-feature`), `settings.Mail` | 403 |
| `custom_domain` | platform `AddDomain` | 403 |
| `ai_agents` | `ai.Service.resolve` (every AI call), `CreateProfile` | 403 / `not_in_plan` |
| AI credits | `ai.Service.Generate` with Messora's keys (docs/AI.md "AI credits") | `AI_CREDITS_EXHAUSTED` (409), reply loop handoff `ai_credits`, AI steps `ai_credits_exhausted` |

## API budgets, quota and API features (WP4)

**Request budgets.** The API guard takes the session and API key budgets
from the plan (`messora:t:{<tenant>}:rl:api:<principal>`, GCRA, burst =
rate). Every response carries `RateLimit-Limit`, `RateLimit-Remaining`,
`RateLimit-Reset` and `RateLimit-Policy`; over the budget the answer is
`429 RATE_LIMITED` with `Retry-After`. Platform sessions keep the fixed
default.

**Monthly API quota.** With `api_calls_per_month > 0`, every API key call
increments `messora:t:{<tenant>}:quota:api:<yyyymm>` (expires a day after
the month). Responses carry `X-Messora-Quota-Limit` and
`X-Messora-Quota-Remaining`. Past the quota: `429 QUOTA_EXCEEDED`,
`Retry-After` until the first of the next month (UTC), the `RateLimit-*`
headers describe the monthly window, and `error.details` is
`[{"field": "limit", "code": "api_calls_per_month", "message": "<limit>"}]`.
Panel sessions are not counted. Redis outages fail open, like the rate
limiter.

**Feature flags.** API keys need `public_api` for every operation. An
operation can name the feature it needs in the OpenAPI spec with
`x-messora-feature: <feature>` (checked when the guard starts: unknown
features are a spec error); today `createApiKey` (`public_api`) and the
webhook operations that create or change something (`webhooks`). Without
the feature: `403 FEATURE_NOT_IN_PLAN`, `error.details` =
`[{"field": "feature", "code": "<feature>"}]`. Lists, reads and deletes stay
available, so a downgraded workspace can still see and clean up.

**Counts.** Creating a webhook endpoint beyond `webhook_endpoints` answers
`409 PLAN_LIMIT_REACHED`, `error.details` =
`[{"field": "limit", "code": "webhook_endpoints", "message": "<limit>"}]`.

**Webhook deliveries.** `webhook_deliveries_per_minute` is a GCRA budget per
tenant (`messora:t:{<tenant>}:rl:webhook:deliveries`) shared by every
worker. Over it, a delivery task is deferred (`queue.RetryAfterError`: no
attempt and no retry budget is spent). A plan without `webhooks` creates no
deliveries.

## Tests

`apps/backend/internal/platform/entitlements` (unit: overlay, catalogue composition,
cache and invalidation, stale-on-failure, `AllowAdd`), `apps/backend/internal/platform/apiguard`
(`TestPlanFeatures`), `apps/backend/internal/modules/credits` (credit math),
`apps/backend/internal/app/wp4_integration_test.go` (`TestPlanEnforcement` with a fake
provider per tenant) and `apps/backend/internal/app/wp8_integration_test.go`
(`TestPlansAndEntitlements`: catalogue, trial → growth, every count and
feature, downgrade, numbers, campaign cap, plan edit audit, change requests,
public rate card, isolation; `TestAICreditsAndKeys`; `TestEmailSendersByPlan`).
