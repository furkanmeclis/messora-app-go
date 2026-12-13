# Modules as extensions: plan-included and paid extensions — design

Date: 2026-12-13 · Status: approved by the owner ("tamam", 2026-12-13). No code yet.

## 1. Intent

Businesses should use only the modules they want, and Messora should earn
from the ones that are worth paying for. Until now the platform admin
switched modules on and off per plan (`plans.features`). From now on a set of
those modules become **Market extensions** in an **extension pool**; on each
plan's detail page the admin marks which extensions are **included free** in
that plan. Everything else in the pool can be bought from the Market
(subscription or one-time), or is not offered on that plan at all. The aim is
an ecosystem: the same path serves today's modules, the new free extensions
(Departments, İYS) and integrations (WooCommerce).

Owner's framing (answer C): both a simpler panel (a business sees only what it
installed) and revenue (some extensions are paid unless the plan includes
them).

## 2. Goals, non-goals, anti-goals

**Goals**
- One pool of extensions with one rule per (plan × extension): included,
  purchasable, or not offered.
- The admin plan detail page sets that rule; the public pricing page and the
  panel/mobile Market show it ("Planınıza dahil", "Satın alınabilir",
  "Üst planda").
- Paid extensions are billed on the plan's own proforma/invoice.
- Removing or pausing an extension never deletes data.
- Extensions can depend on a main extension (MCP packs, Departments family).

**Non-goals**
- Turning core modules into extensions (campaigns, automations, offers,
  library, quiet hours, recommendations/ops centre, referrals stay core —
  owner's decision).
- Third-party publishers (only Messora publishes; marketplace decision of
  2026-12-06).
- Usage-based billing of extensions (AI usage stays on AI credits).
- Purchasing inside the mobile app (mobile has no billing; see §9).

**Anti-goals** (would make it a failure even if it works)
- Charging a business without its decision (e.g. silently turning a
  plan-included extension into a paid one after a downgrade).
- Losing data when an extension is removed, paused or downgraded (the Odoo
  anti-pattern).
- Two sources of truth for "may this company use X" (plan flag *and*
  installation).
- Reinstall loopholes: a fresh trial or a free period by uninstalling and
  reinstalling.

## 3. What becomes what (owner's decisions)

### 3.1 Plan features → extensions or stay plan features

| Today's plan feature | Decision |
|---|---|
| `public_api` | Extension **Public API** |
| `webhooks` | Extension **Webhook** |
| `mcp_server` | Main extension **MCP** |
| `mcp_insights` | Part of MCP itself: always free with MCP (owner: "basit bir araç ücretsiz") |
| `mcp_contacts`, `mcp_inbox`, `mcp_messaging`, `mcp_templates`, `mcp_library`, `mcp_campaigns`, `mcp_automations`, `mcp_webhooks` | Sub-extensions of MCP (tool packs), bought one by one from the MCP detail page; the page shows a running subtotal |
| `ai_assistant` | Sub-extension of MCP **AI asistanı**; it may only use the tool packs the company has (owner: prevents unfair use) |
| `ai_agents` | Extension **AI ajanları** |
| `byo_ai_keys` | Stays a plan feature |
| `custom_smtp` | Stays a plan feature |
| `custom_domain` | Stays a plan feature |
| `partner` | Stays as is (admission only) |

Numeric limits stay on the plan (my call): e.g. with the AI agents extension
active, `ai_agents` (how many) still comes from the plan; `webhook_endpoints`,
`webhook_deliveries_per_minute`, `api_calls_per_month` and the rate limits
likewise. An extension gives the *right to use*, the plan gives the *amount*.

### 3.2 Modules with no gate today

All stay core: campaigns, automations, offers, media library, quiet hours,
recommendations / ops centre, referral programme (owner rejected offers as
an extension).

### 3.3 Automations (owner, 2026-12-13)

The automations module stays core; some of its steps belong to extensions:

| Steps | Where |
|---|---|
| Tag, group, send template, delay, branch/condition, assign, close, note, notify | Core, every plan |
| AI steps (`ai_analyze_message`, `ai_auto_reply`, `ai_build_profile`, `ai_classify_segment`, `ai_detect_intent`, `ai_extract_fields`, `ai_generate_message`, `ai_route_to_agent`, `handoff_to_ai`) | Need the **AI ajanları** extension; shown locked without it |
| `http_request` | Needs the **Webhook** extension |
| `extension_event` / `extension_action` nodes (WooCommerce…) | Come with their own extension (as today) |
| Number of flows | Plan limit `automation_flows` (unchanged) |

A flow that uses a step whose extension is paused keeps running up to that
step and fails it with a clear reason (builder: same path as
`subscription_read_only`); the flow itself is not deleted or disabled.

**Ready automations move to the Market** (owner): the built-in presets
(`internal/modules/automation/presets/*.json`: welcome, follow_up,
campaign_follow_up, collect_info, handoff, ai_reply, positive, negative,
silent, unsubscribe) become free content extensions on a "Hazır
otomasyonlar" shelf, **on web and mobile** — the mobile preset pool
(`apps/mobile/src/features/automations/presets.tsx`) is replaced by that
Market shelf, and the panel's preset picker opens it. My calls: one content
extension per preset (installed one by one, like today's pool); presets
with AI steps declare `requires: [ai-agents]`; install keeps the content
pack rule (automations installed disabled); the "create from preset"
entry points in the automation screens link to the shelf.

### 3.4 Extension packages and privacy declarations (owner, 2026-12-13)

- A main extension together with its sub-extensions is an **extension
  package** ("eklenti paketi"), e.g. the MCP package, the Departments
  package. The Market shows the package on one detail page with its
  members; each member is still its own extension (own matrix row, price,
  trial, `requires`).
- **Every extension gets its privacy declaration now, not later**
  (`privacy.yaml`: flows, what Messora stores, retention, what it never
  does, sub-processors), with texts in **all six languages**, as part of
  this work: Public API, Webhook, AI ajanları, MCP and each pack, AI
  asistanı, every ready-automation pack, and later Departments and İYS.
  Examples of what they must say: AI ajanları and AI asistanı send
  conversation text to the AI provider (Messora's platform keys = listed
  sub-processors; the company's own key = customer-chosen); MCP sends the
  pack's data to the AI app the company connects (customer-chosen third
  party); Webhook and HTTP steps send event data to the company's own URLs.
  A package shows its members' declarations together; installing a member
  accepts that member's declaration.

### 3.5 Resulting pool at launch

```
MCP (main; "Raporlar/özet" tools always included)
 ├ Kişiler · Gelen kutusu · Mesaj gönderme · Şablonlar · Medya
 │ Kampanyalar · Otomasyonlar · Webhook yönetimi        (tool packs)
 └ AI asistanı                                          (uses only active packs)
Public API · Webhook · AI ajanları
WooCommerce (exists) · Departmanlar (+ Tickets, notes, SLA…; designed separately) · İYS (designed separately)
ecommerce-starter (content pack, exists)
```

## 4. Approaches considered

1. **Real Market extensions with one entitlement table (chosen by the
   owner: "1 kesinlikle").** Built-in extensions are registry entries like
   WooCommerce whose code runs in the main app. One table says, per company
   and extension, *why* the company may use it (plan, purchase, trial, admin,
   promo). Every gate that asked "is the feature in the plan" asks "is the
   extension active for this company". One rule, one screen; Departments,
   İYS and every later extension take the same path. Cost: every existing
   feature gate moves.
2. **Market façade over the old flags.** Installing flips the plan flag
   behind the scenes. Fast, but two truths; trials, period-end pauses and
   dependencies would live in two places and drift. Rejected.
3. **A separate "add-ons" page outside the Market.** Rejected: the owner
   wants the Market.

## 5. The model

### 5.1 Plan × extension matrix (admin)

Each extension has, per plan, one of three states (owner approved):

- **Dahil (included)** — free for companies on that plan.
- **Satın alınabilir (purchasable)** — can be bought from the Market.
- **Görünmez (not offered)** — not sold on that plan. In the Market it is
  shown locked with "Büyüme planında dahil — Planı yükselt" (my call, for
  upsell; owner may switch to fully hidden).

Sub-extensions have their own row (MCP packs, AI asistanı, Departments'
sub-modules). A sub-extension can be included only where its main extension
is included or purchasable (validation in the editor).

The matrix replaces the manifest's `plans.visible` / `plans.included` for
built-in extensions; the manifest keeps them only as the *default* the admin
starts from when a new extension or plan appears (my call: new plan → every
extension "purchasable" unless the manifest default says otherwise; new
extension → manifest defaults).

Per-company overrides (my call, uses the existing `plan_overrides` idea): the
admin can mark an extension included for one company (enterprise deals,
goodwill). Rewards and promo codes, which today grant time-limited features
(`tenant_feature_grants`), grant time-limited extension rights instead.

### 5.2 Install model

Plan-included extensions are **not** auto-installed (owner: B). The Market
shows them with the "Planınıza dahil — ücretsiz" badge; one click installs.
The menu shows only installed extensions. Install still requires the
privacy declaration and `extensions.manage` (owner/admin), as today.

Existing data: there are no production customers (owner: only test
companies under the owner's control), so no usage-based auto-install. The
migration only builds the matrix from today's `plans.features` (true →
included, false → purchasable) and leaves existing test companies to be
installed by hand.

### 5.3 Price types and prices

- Types (already in the manifest schema): free, one-time, subscription
  (monthly/yearly), with optional trial days.
- **Amounts are set by the admin**, not in the repo (my call, matches
  docs/EXTENSIONS.md §8): a USD price per type/cycle, like plans; Turkish
  companies pay in TL at the admin-set rate (`try_price_rates`), foreign
  companies in USD, exactly as plans do (docs/BILLING.md "Currency"). The
  region work queued separately decides who counts as Turkish.
- Yearly defaults to ten monthly prices unless the admin sets one, as plans.

### 5.4 Billing (owner: A)

- **Subscriptions follow the plan's cycle and period** and appear as lines
  on the plan's proforma and invoice (like contact tiers). Bought
  mid-period: a prorated proforma for the days left, same formula as plan
  upgrades: `price × days left ÷ period days`. The extension becomes active
  when that proforma is paid.
- **Company trial** (my calls): during Messora's 14-day trial the company
  is on the growth plan, so growth's matrix applies. The first plan proforma
  may carry extension lines (plan + extensions together). An extension
  bought during the trial starts with the first paid period; until then its
  own trial covers it, otherwise it waits for that payment. If the trial
  ends on a plan that does not include an extension, the extension pauses
  at the trial's end; the last-3-days trial banner lists such extensions.
- **One-time** extensions: a separate proforma at purchase; active on
  payment; never renewed.
- Renewal proformas carry every active paid extension. A yearly plan's
  extension is yearly too.
- New proforma kind `extension` (prorated purchase or one-time); renewals
  stay kind `subscription` with extra lines.

### 5.5 Trials (owner: admin sets the length)

- Trial days per extension, set by the admin (0 = no trial).
- Once per company per extension, recorded on the entitlement, so
  uninstalling and reinstalling never restarts it.
- No card. When the trial ends unbought, the extension is paused (data kept).

### 5.6 Downgrade, cancel, unpaid (owner: A)

- **Plan downgrade** (scheduled to the period's end, as today): before the
  period ends the company is told which installed extensions the new plan no
  longer includes — "buy it or it will be paused". At the period's end, an
  extension not bought is **paused**; nothing is deleted; buying or
  upgrading again resumes it as it was.
- A newly not-offered extension (Görünmez on the new plan) is paused the
  same way; only a plan upgrade resumes it.
- **One-time purchases are permanent** (owner: A): a one-time extension
  stays with the company whatever plan it moves to, including a plan where
  the extension is not offered. Plan changes, downgrades and matrix changes
  never pause it (unpaid plan → read-only still applies to everything).
- **Cancelling a paid extension**: it stays active to the period's end, then
  pauses. No refunds of the current period (my call, as Shopify/respond.io).
- **Unpaid** (my call): a renewal stays one proforma paid as a whole;
  extensions follow the plan's own timeline — past due with 7 days of grace,
  then paused when the plan goes read-only. A company that does not want an
  extension cancels it before or during the renewal window; the renewal is
  re-issued without that line (the existing re-issue mechanic). A separate
  `extension` proforma (prorated purchase, one-time) that is not paid by its
  due date simply lapses: the extension never becomes active.
- **Upgrade to a plan that includes a paid extension** (my call, from the
  anti-goal "never pay twice"): the unused days of that extension's line are
  credited to `subscriptions.account_credit_kurus` and applied to the next
  proforma; the subscription line ends.
- The admin changing the matrix (e.g. included → purchasable) works like a
  downgrade for the affected companies: active until their period's end,
  with the same notice (my call: never mid-period).

### 5.7 What "paused" means per built-in extension (my calls)

| Extension | Paused |
|---|---|
| Public API | API key calls get 403 (new code `EXTENSION_NOT_ACTIVE`); keys are kept |
| Webhook | no new deliveries are queued; endpoints and history kept |
| AI ajanları | AI does not answer; conversations go to people (new handoff reason); profiles kept |
| MCP / packs | connected apps are refused for the missing packs; grants kept |
| AI asistanı | threads readable, no new messages |
| WooCommerce etc. | existing `paused` installation status |

### 5.8 Dependencies and uninstall

- The manifest gets `requires: [<extension key>]`. Installing a
  sub-extension needs its main one installed; the main one cannot be
  uninstalled while a sub-extension is installed (remove the subs first —
  same rule as Departments).
- Uninstall never deletes data (built-in extensions keep all rows;
  content packs keep today's "unchanged and unused only" rule).
- Uninstalling a paid subscription extension cancels it at the period's
  end; reinstalling within the paid period costs nothing (the right belongs
  to the company, not to the installation row).
- AI asistanı's tools = MCP's always-included tools + the active packs,
  further limited by the user's role (unchanged). AI asistanı **requires
  MCP** (owner: "önce MCP'yi kurmak gerekir"); on a plan where MCP is only
  purchasable the assistant therefore needs MCP bought too. The admin sets
  the matrix accordingly.
- Extension installation tokens (WooCommerce and later integrations) are
  not API keys: they never require the Public API extension (my call).

### 5.9 Where built-in extensions are defined (my call)

Built-in extensions (`runtime: builtin`) live in the same registry folder
but are published by the **main app** at start (or by migration), not only
by the optional `messora-extensions` service, so a missing or failed
extensions service can never switch off Public API, Webhook, AI agents or
MCP. Gates read the database, never the service.

### 5.10 Discount codes, referral invites, enterprise prices

- **Percent / amount codes on the plan apply to the plan only** (owner),
  not to extension lines, and extension lines do not count toward a code's
  minimum price.
- **Codes can carry an extension benefit** (owner): a discount code or a
  referral invite may give a chosen extension **free** (for a period, or
  for a one-time extension permanently) or **at a discount** (percent or
  amount off that extension's line). The code editor gets "extension
  benefit: extension, free | percent | amount, duration"; redeeming it
  creates the extension right with source `promo` / `referral`.
- **Enterprise custom price** (my call): extensions are billed **on top** of
  the custom price; to give an enterprise customer an extension free, the
  admin marks it included for that company (§5.1 per-company override).

### 5.11 The AI assistant and the Market (owner, 2026-12-13)

In its base mode (from the first conversation on, whatever packs are
active) the assistant knows the extension pool:

- **Recommends**: when a user describes a need ("I want X"), it may say
  "the Y extension could help your setup — shall I take you to its page?"
  and give a link to the Market detail page. It explains included /
  purchasable / trial status for the company's plan.
- **Never installs, activates, buys or uninstalls** an extension; those
  stay with a person in the Market (owner/admin).
- **Sees** which extensions are installed, active, paused or in trial.
- **Reads and edits an installed extension's settings except fields marked
  sensitive.** Every settings field in a manifest gets `sensitive: bool`
  (default true for secrets, credentials, connection fields and anything
  that changes billing or data sharing; the builder marks the built-ins).
  Edits go through the same permission check as the user's own role and
  are audited as made by the assistant on the user's behalf.
- New assistant/MCP tools for this (e.g. `list_extensions`,
  `get_extension_settings`, `update_extension_settings`,
  `suggest_extension`) belong to the always-included part of MCP, so the
  assistant has them without extra packs.

## 6. Data (outline for the builder)

- `extension_plan_rules (plan_key, extension_key, state included|purchasable|hidden)`
  — the matrix (platform table).
- `extension_prices (extension_key, model, interval, price_cents, …)` —
  admin prices (or columns on `extension_settings`).
- `tenant_extension_entitlements (tenant_id, extension_key, source
  plan|purchase|trial|admin|promo, starts_at, ends_at, cancel_at_period_end,
  trial_used, proforma_id, …)` — one truth for "may use". `plan` rows are
  derived, not stored, or refreshed on plan change (builder's choice).
- `extension_installations` gains nothing essential; its `status` keeps
  active/paused/disabled; "active for the company" = installed ∧ entitled ∧
  not paused.
- Manifest: `runtime: builtin` (code in the main app) next to `service` and
  `none`; `requires`; `kind` stays (`addon` for the built-ins).
- `tenant_feature_grants` either keeps serving the four remaining plan
  features or grows an `extension_key` (builder's choice).

## 7. Gates to move

- `apiguard.entitled()` (`internal/platform/apiguard/guard.go:784-810`):
  `public_api`, `mcp_server`, `ai_assistant`, `x-messora-feature`.
- `x-messora-feature` in `packages/openapi/openapi.yaml`: `webhooks` (5 ops),
  `ai_assistant` (2), `public_api` (1) become an extension key (e.g.
  `x-messora-extension`); `byo_ai_keys`, `custom_smtp`, `partner` stay.
- In-code checks: `ai_agents` (`modules/ai/profiles.go`), MCP pack filtering
  (`modules/mcp/tools.go` `Categories`, assistant uses the same filter),
  search filters by `ai_agents`/`webhooks`.
- Panel: `apps/web/src/lib/plan.ts` `PLAN_FEATURES`/`hasFeature`,
  `components/plan-hint.tsx` (`UpgradeHint` → "install / buy from the Market"),
  `lib/navigation.ts` (menu shows installed extensions). Mobile:
  `api/error-message.ts` plus Market screens.
- Entitlements catalogue (`internal/platform/entitlements/catalogue.go`):
  remove the moved features; the admin plan editor gets the matrix instead.

## 8. Screens

**Admin plan detail** — the matrix (sketch approved):

```
Plan: Büyüme                                    [Kaydet]
Eklenti                Bu planda
Public API             (●) Dahil   ( ) Satın alınabilir   ( ) Görünmez
AI asistanı            ( ) Dahil   (●) Satın alınabilir   ( ) Görünmez
MCP                    (●) Dahil   ( ) Satın alınabilir   ( ) Görünmez
  └ Kampanya araçları  ( ) Dahil   (●) Satın alınabilir   ( ) Görünmez
WooCommerce            ( ) Dahil   (●) Satın alınabilir   ( ) Görünmez
```

Admin extension detail: price type(s), USD prices, trial days, manifest
defaults.

**Public pricing page** (website, six languages) — an "included extensions"
block under the plan comparison, generated from the matrix. **No amounts**
(owner): ✓ included · "Satın alınabilir" · — not offered; a link to the
Market showcase. Each extension's own showcase page says "Pro ve Kurumsal'da
dahil" and may show its price.

**Panel Market** — badges: "Planınıza dahil — ücretsiz", "Satın alınabilir
— ₺/ay", "Deneyin: N gün", "Üst planda". Detail page for a main extension
lists its sub-extensions with checkboxes and a running subtotal (MCP packs).
Settings → Plan shows installed extensions and their costs.

**Mobile** — Market shows the same badges and installs included or already
bought extensions; no purchase button (§9).

## 9. Constraints

- Mobile has no billing (earlier decision); store rules also forbid selling
  digital features in-app without in-app purchase. Purchases happen in the
  web panel; mobile may say "Satın almak için web panelini kullanın" without
  a link (store rules differ by country — builder checks current rules).
- Meta fees are never part of this (customers pay Meta themselves).
- Six languages for every text (tr, en, de, fr, it, es).
- One code agent at a time; heavy commands through heavy.sh (house rules).

## 10. Research notes (2026-12-13)

HubSpot ties add-ons to eligible tiers ("included in Pro, add-on below,
unavailable below Starter"); respond.io/HubSpot keep features to the
period's end on cancel; Freshdesk gives trials once per account; Shopify
never bills trial usage and has an uninstall/reinstall loophole (avoided by
tying rights to the company); Odoo deletes data on uninstall (avoided);
Freshdesk/HubSpot have add-ons that require other add-ons (our `requires`).

## 11. Left to the builder

- Exact table shapes and whether plan-derived rights are stored or computed.
- Error codes and audit event names.
- Migration order relative to Departments/İYS (both need `requires` and the
  matrix; this work should land first or together).
- Proforma line texts in six languages.
