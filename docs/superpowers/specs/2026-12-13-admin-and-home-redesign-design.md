# Platform admin cleanup and tenant home redesign — design

Date: 2026-12-13 · Status: choices approved by the owner in brainstorming (13.12); document awaiting approval ·
Queue item 3b, after the search/MCP/assistant coverage plan, before the
departments module.

Mockups (owner-approved choices marked): canvas
`https://claude.ai/artifact/WLwstZkwXZ42zQruvuQeB2` — page "Ana sayfa"
(option **A — Seni bekleyenler**, chosen) and page "Admin" (menu **Öneri A**,
chosen; the list pattern "Tek liste düzeni").

## 1. Why

- The owner finds the tenant home ("Genel bakış", `/`) messy, noisy about
  errors and not innovative: a 2FA alert, a sector card, **ten equal KPI
  tiles that are mostly 0**, a red warnings box, "Meta'dan gelenler", a
  campaigns block, an activity sparkline, conversation and automation lists —
  all at the same weight, nothing says "do this first".
- The platform admin (admin.messora.tech) is "çok karmakarışık": 76 pages in
  6 sidebar groups (43 items) plus 18 settings pages, names that collide
  (*Destek* is support-access grants, not tickets; *Ödemeler* vs *Kart
  ödemeleri*; *MCP bağlantıları* vs *Admin MCP*; two *Hatalar*), and list
  pages written four different ways.

Success: a customer opening the panel sees in five seconds what needs them
and can act in one click; the owner finds any admin page by its section
without thinking, and every admin list behaves the same way.

## 2. Goals, non-goals, anti-goals

Goals
- Tenant home = one ranked "waiting for you" list with one action per row,
  a summary sentence in the heading, four trend figures, then live campaign
  progress and Meta news. Same content on mobile.
- Admin = 7 sections aligned with the admin MCP groups, related pages merged
  as tabs, one list/detail/filter/action pattern on every list page, a
  "Bugün" home built the same way as the tenant home.

Non-goals
- Per-section admin roles (e.g. an accountant who only sees Revenue). Noted
  as a later item; today every platform admin sees everything.
- New admin features or new MCP tools. MCP tool groups stay as they are.
- Changing tenant pages other than the home, or the mobile tab bar.

Anti-goals (failure even if it "works")
- A zero shown as a tile ("0 failed runs"). Zeros are hidden.
- A red box for something that is not the user's to fix or not urgent.
- Any existing admin URL that 404s after the change (bookmarks, links in
  e-mails, audit entries, MCP replies).
- Home text that only works with AI on: the summary sentence is built from
  templates; AI is never required.

## 3. Constraints

- Theming: only the existing tokens in `apps/web/src/app/globals.css`
  (light/dark, `--primary` indigo, Geist) and the mobile theme in
  `apps/mobile/src/design`. No new colours outside tokens.
- i18n: every new string in TR, EN, DE, ES, FR, IT — web
  `apps/web/src/i18n/messages/<locale>/*.ts`, mobile
  `apps/mobile/src/i18n/messages/<locale>`. Typed keys (`MessageKey`).
- Spec-first API: `packages/openapi/openapi.yaml` then `make api`; SQL in
  `apps/backend/queries/app/` then `make sqlc`. Mobile reads its copy
  `apps/mobile/openapi.yaml` (keep in sync the way the repo already does).
- Permission filtering stays server-side: `/ops/overview` already leaves out
  sections the caller may not read (`internal/modules/ops/ops.go`
  `Permitted`); new data follows the same rule.
- Repo rules: no AI attribution anywhere; commit as
  `Furkan Meclis <71632315+furkanmeclis@users.noreply.github.com>`; nothing
  installed on the Mac; heavy commands one at a time with `nice -n 15`;
  integration suites run in CI.
- Do not touch the WhatsApp coexistence/BSUID areas or the departments work.

## 4. Approaches considered

1. **Piece by piece** — shared list kit first, then one PR per admin
   section, home in its own track. Small reviews, easy revert.
2. **One big PR** — everything on one branch, one PR, each part its own
   commit. **Chosen by the owner.**
3. **Old and new admin side by side behind a switch** — rejected: only the
   owner uses the admin, so a switch is cost without benefit.

Consequence of 2: one branch, ordered commits (home first, then admin), one
PR at the end with auto-merge; the e2e/visual suites must be green for the
whole change at once, so each commit keeps the suites passing.

## 5. Tenant home (web `/`)

Layout, top to bottom (mockup "A"):

1. **Heading**: date line, then `Günaydın {name}, {n} iş seni bekliyor`
   (or "her şey yolunda" when nothing waits) and one summary clause built
   from templates, e.g. "dün AI 212 sohbeti tek başına yanıtladı" /
   "Yılbaşı duyurusu %64'te". **n counts only danger and warning rows**;
   info rows (2FA, setup, sector guide) never count. Greeting by local time of day. Live badge (realtime
   state) stays at the right.
2. **Seni bekleyenler** — one list, ranked danger → warning → info, then by
   age. Each row: dot by tone, title sentence, one-line detail, **one**
   action button (primary on the first danger row, outline otherwise).
   Sources (all already in `/ops/overview` except where marked):
   - customers waiting for a person (`awaiting_human_total`, oldest age,
     unassigned count) → Inbox
   - unassigned waiting conversations → Inbox filtered
   - Meta account problems / token expiry / number quality / budget
     (`alerts`) → the existing fix pages
   - paused or failing campaigns (`campaigns`) → campaign
   - failed automation runs / failed jobs (`automations`, `alerts`) → list
   - **setup steps and 2FA** become info rows here instead of the separate
     alert and the sector card. 2FA row: shown until the user turns on 2FA,
     not dismissible. Setup row: shown while `setup_completed` is false
     (owners). Sector guide: one row "Sektörüne göre öneriler" opening the
     guide, shown while the workspace has no templates and the user can
     manage templates; dismissible, the dismissal kept on the device
     (web localStorage, mobile AsyncStorage) — no server field *(author's
     call)*.
   - The layout-wide `SetupBanner` stays on every other page and is hidden
     on the home only, where the setup row replaces it *(author's call)*.
   - The same event twice is one row with a count (mobile `attention.ts`
     already does this; web copies the rule).
   - Empty list → a calm state "Şu an seni bekleyen bir şey yok".
3. **Four trend figures** (7 days vs the 7 before), each hidden when the
   caller may not read its source or when both periods are 0:
   - incoming messages (count, % change)
   - first response time (median, faster/slower)
   - campaign read rate (messages sent by campaigns in the window)
   - conversations **answered only by AI** (when the workspace has AI) else
     conversations closed
4. Two cards side by side: **Şu an gönderilen** (running/scheduled campaigns
   with progress, pause action as today) and **Meta'dan haberler** (approved
   template, raised limit … today's "news" block).
5. Conversation and automation lists that are on the page today are
   removed from the home (their urgent parts are rows in 2; the rest lives
   on their own pages). The activity sparkline is removed.

Backend addition (new section `pulse` in `GET /ops/overview`):
- `pulse: { window_days: 7, inbound: Metric, first_response_seconds:
  Metric, campaign_read_rate: Metric (basis points, with sent counts),
  ai_only: Metric|null, closed: Metric }` where `Metric = { value,
  previous }`. Permissions: inbound/first response/closed/ai_only need
  conversations read-all; campaign read rate needs `campaigns.read`;
  ai_only only when the workspace has AI. Omitted fields = hidden figure.
- Definitions (builder may refine SQL, not meaning): *first response* =
  for each conversation, the first inbound message in the window that
  follows an outbound (or opens the conversation) and the next outbound
  after it; median of the gaps, gaps over 7 days ignored. *Answered only by AI*
  (owner-approved meaning; the AI never closes conversations, so "closed by
  AI" is not measurable) = conversations with at least one outbound message
  in the window tied to an AI usage (`messages.ai_usage_id`), **no**
  outbound in the window sent by a user, and no handoff raised in the
  window. All conditions over the window only. Timezone from the existing
  `tz` parameter.
- Cheap enough for a page load: bounded by the window, uses existing
  indexes or a new partial index if EXPLAIN shows a seq scan.

## 6. Mobile home

- Inbox stays the first tab. A one-line strip at the top of the inbox
  list: "{n} iş seni bekliyor ›" (hidden when 0; same count rule as web:
  danger + warning rows only) opens the home screen.
- The home screen (`features/dashboard`, route `(more)/overview`) is
  aligned with web: heading with summary sentence, the same ranked list
  (`attention.ts` already close), the four trend figures from `pulse`,
  running campaigns, Meta news. The "Glance" cards and activity block are
  replaced by the figures.
- Strip and home share one query (`features/dashboard/api.ts`) so the
  count matches.

## 7. Platform admin

### 7.1 Sections (sidebar, top to bottom)

Bölüm = section label; items; *(tab | tab)* = one sidebar item whose page
has tabs (nav.ts `pages`). MCP group in brackets.

| Section | Items (route today → stays unless noted) |
|---|---|
| **Bugün** | `/` (redesigned, 7.3) |
| **Müşteriler** [companies] | Şirketler `/tenants` · Kullanıcılar `/users` · Onboarding `/onboardings` (when techProvider) · Partnerler *(liste `/providers` \| rapor `/providers/report`)* |
| **Destek** [support] | Talepler `/tickets` · Geri bildirim `/feedback` · Gizlilik *(veri talepleri `/data-requests` \| hesap silme `/account-deletions`)* · Destek erişim kayıtları `/support` → **`/support-access`** |
| **Gelir** | Özet `/billing` · Abonelikler *(abonelikler `/subscriptions` \| plan talepleri `/plan-requests`)* · Tahsilat *(havale `/payments` \| kart `/card-payments` \| PayTR kayıtları `/paytr/callbacks`)* · Belgeler *(proforma `/proformas` \| fatura `/invoices`)* · Kampanya *(kodlar `/codes` \| referans `/referrals`)* |
| **Büyüme** [google] | Kazanım *(kaynak `/acquisition` \| kampanya dönüşümü `/google/conversions`)* · Ziyaretçiler `/google/analytics` · Arama `/google/search` · Etiketler `/google/tags` · Asistan kullanımı `/assistant-usage` |
| **Ürün** | Planlar `/plans` · Eklentiler `/extensions` · Fiyatlar *(Meta `/meta-rates` \| AI `/ai-prices`)* · Mobil uygulama *(sürümler `/mobile/versions` \| kaynak haritaları `/mobile/source-maps`)* |
| **Sağlık** [errors, mobile, system] | Sistem durumu `/system` · Hatalar *(sunucu `/errors` \| mobil `/mobile/errors`)* · Başarısız işler `/failed-jobs` · Durum sayfası `/status-incidents` · Denetim kaydı `/audit` · MCP *(admin `/admin-mcp` \| müşteri bağlantıları `/mcp-connections`)* |
| **Ayarlar** (gear, sidebar footer) | `/settings/*` as today, plus Döviz kuru: `/exchange-rate` → **`/settings/exchange-rate`** under the settings "Billing" group, labelled so it is not confused with the TL price-list rate |

- **Hesabım** (`/account`, passkeys) moves from the sidebar to the user menu
  in the header.
- Labels in the table are TR; EN/DE/ES/FR/IT translations follow the same
  meaning (e.g. EN: Today, Customers, Support, Revenue, Growth, Product,
  Health).
- Route changes are only the two in bold. Everything else keeps its URL;
  regrouping is done in `nav.ts`.
- Old addresses: the 7 redirect stubs (`/billing-settings`, `/email`,
  `/alerts`, `/paytr`, `/tech-provider`, `/sign-in`, `/ai-keys`) and the two
  moved routes become permanent redirects in one place (Next config or a
  single redirect map in the admin middleware — builder's call), and the
  stub `page.tsx` files are deleted.
- G-key shortcuts keep their letters where the page still exists; the
  shortcut help and ⌘K/search list follow `nav.ts` automatically.
- Breadcrumbs: Section › Item › Tab.

### 7.2 One list pattern (mockup "Tek liste düzeni")

Every list page uses one shell:
1. breadcrumb, title, primary action and secondary actions (CSV) right;
2. tabs when the nav item has `pages`;
3. filter bar: search box, status chips with counts, date range, extra
   selects, "clear filters" — all in the URL;
4. table: server-paged (`ServerTable`) where the API pages, else the client
   table — same look, same empty state, same paging footer;
5. row click → **detail side panel** (`DetailSheet`) with facts and the
   row's actions; a full detail page only for company, user, ticket, error
   group, mobile error, onboarding, plan editor and partner report, and
   those share one detail-page shell (header with status + actions, tabs,
   facts column).

Built from the existing `admin-table.tsx` toolkit (SearchBox, StatusChips,
DateRange, FilterSelect, ClearFilters, CsvButton, EmptyState, ServerTable,
DetailSheet, Facts). New: an `AdminListPage` shell that composes them, a
`AdminDetailPage` shell, and a `ConfirmReason` action used by every
destructive/reason action (replacing `billing-ui` `ReasonButton`).
Unused `FilterLinks` is deleted.

**No API changes for the list migration** *(author's call, follows the
"no new features" non-goal)*: every part of the shell is optional. A page
whose endpoint does not page uses the client table; chips show counts only
when the data is on the page or the API gives them; a date range only where
the API filters by date. The look and order of parts stay identical.

Pages to migrate (today custom or partial): tickets, errors, mobile/errors,
feedback, card-payments, codes, exchange-rate, paytr/callbacks,
acquisition, assistant-usage, extensions, referrals, mobile/source-maps,
account-deletions, status-incidents. Pages already on the kit only move
into the shell. Report pages (billing overview, Google pages, system,
admin MCP) keep their own body but use the same header/tabs.

### 7.3 Admin "Bugün"

Same structure as the tenant home:
1. Heading: "{n} iş seni bekliyor" + summary clause.
2. Ranked list from `PlatformOverview.attention`, with a new kind
   **`my_tickets`** (open tickets assigned to the signed-in admin, level
   `warning`, or `critical` when one is past its SLA) sorted first within
   its level, and a new kind **`mobile_errors`** (new or
   regressed mobile issues). Each row one action to its page, filtered.
3. Four figures with previous period (already in `metrics`): new sign-ups,
   revenue, messages, active companies.
4. System health line (one sentence, red only when a component is down) and
   recent events, as today but compact.

## 8. Tests (what must exist when done)

- Go: unit tests for the `pulse` calculations (first response median,
  closed-by-AI rules, permission omission); extend
  `internal/app/ops_integration_test.go`; platform overview tests for
  `my_tickets` and `mobile_errors`.
- Web unit (`node --test`): the ranking/merging of home rows, the summary
  sentence builder, hiding zero figures, `nav.ts` invariants (every route
  folder with a `page.tsx` is in nav or is a known detail/drill-down; no
  duplicate hrefs; every `pages` tab exists), redirect map.
- Playwright: update `ops.spec.ts` (home), `admin-panel.spec.ts` (sections,
  tabs, breadcrumbs, redirects of all 9 old addresses, list pattern on one
  server-paged and one client list), `visual-admin.spec.ts` baselines;
  feature specs that click sidebar items get their selectors updated.
- Mobile jest: `dashboard-model`, `dashboard-screen`, `inbox-screen`
  (strip shown/hidden, opens home).

## 9. Author's calls (made after the builder check, open to the owner)

- Info rows never count toward "{n} iş"; mobile strip uses the same rule.
- Sector-guide dismissal on the device only; no server field.
- `SetupBanner` stays on other pages, hidden on the home.
- Admin list migration changes no API; shell parts are optional.
- `my_tickets` level warning/critical, first within its level.

## 10. Left to the builder

- Exact SQL and indexes for `pulse`; the summary-sentence template set (at
  most ~6 patterns, all six languages).
- Icons per section/item (lucide, consistent).
- Where the redirect map lives.
- Whether a migrated page keeps a small custom part (e.g. codes' batch
  dialog) inside the shell.
