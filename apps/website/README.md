# Messora website (messora.tech)

Marketing site: Turkish at `/`, English under `/en/`. Static pages built with
Astro, served by a small Node server (`server/`) that also handles the forms.

**Every public path is English** (docs/PHASE-18.md): a Turkish page and its English
version share the slug, the English one under `/en` (`/legal/privacy-policy` ↔
`/en/legal/privacy-policy`). Retired Turkish paths answer **301** from
`server/redirects.mjs` (query kept, with or without a trailing slash); add an entry
there whenever a path changes. The build fails if a page lives at a retired path, a
redirect target is not a page, or a path contains a Turkish route word.

## Structure

```
src/
  config/company.ts      tokens of the legal texts (company details come from the API)
  data/                  routes, page meta, plan fallback, features, solutions, ad landing pages
  lib/plans.ts           build-time plan data (API → fallback), see "Plans and prices"
  content/
    blog/{tr,en}/*.md    articles (file name = URL slug)
    legal/{tr,en,de,fr,it,es}/*.md   legal documents (see "Legal texts")
    pages/{tr,en}/*.md   long-form pages (WhatsApp Business API guide)
    help/{tr,en}/*.md    help center articles (see "Help center")
  assets/help/{tr,en}/   help center screenshots (make help-screenshots)
  views/                 page templates shared by both languages
  pages/                 thin route files (TR and /en)
  pages/og/[slug].png.ts OpenGraph images (satori + resvg, at build)
  components/            header, footer, icons (icons.ts), product mock-ups, hero visual, forms
  styles/global.css      design tokens (colour, type scale, motion), components, page styles
  scripts/ui.ts          header states, mega menu, mobile sheet, reveals, spotlight,
                         FAQ animation, sticky feature story, hero animation, reading progress
  scripts/site.ts        consent + Google tag, attribution cookie + signup links, forms
  scripts/consent.ts     what may load and receive events for a consent choice (pure; consent.test.ts)
  scripts/attribution.ts first/last-touch attribution (pure; attribution.test.ts)
  scripts/year.ts        the copyright line's year: written by the build, brought up to date in the
                         browser (year.test.ts)
scripts/postbuild.mjs    sitemaps with hreflang, robots.txt, llms.txt, favicons, link check, gzip/brotli
scripts/llms.mjs         robots.txt, llms.txt and llms-full.txt from the built pages (src/scripts/llms.test.ts)
scripts/linkcheck.mjs    link checker: dist/ (links, anchors, hreflang, redirects) or a live crawl
server/server.mjs        static server, www → apex redirect, 301s, /api/forms/<type>, /api/config.js
server/redirects.mjs     retired path → new path (301)
server/associations.mjs  the mobile app's passkey files under /.well-known (docs/SIGN_IN.md)
server/tags.mjs        measurement settings from the environment and the CSP that goes with them
server/forms-spec.mjs    form fields (used by the page markup and the server validation)
server/plans-core.mjs    plan data shape check, formatting and HTML blocks (build + server)
server/live-pages.mjs    live plans and company details, page re-rendering
server/company-core.mjs  company details: shape check and HTML
server/mail.mjs          notification and confirmation e-mails
```

## Develop

```
npm ci
npm run dev           # http://localhost:4321 (forms need the server, see below)
npm run build         # dist/ + postbuild (fails on broken links/anchors, see Link check)
npm test              # unit tests (attribution, consent, CSP, help search, provider form, legal texts)
PORT=4321 RESEND_API_KEY=… FORMS_TO=… npm start
```

## Link check

`npm run build` checks `dist/`: every internal link and `#anchor` resolves, hreflang
pairs link back, canonicals are pages, redirects point at pages, paths are English; the
sitemaps list exactly the indexable pages under their canonical address, each with the date
its text last changed; every indexable page can be reached by links and has its own title
(30 to 60 characters) and description (70 to 160).
`npm run linkcheck:serve` starts the server on `dist/` and crawls it;
`npm run linkcheck:crawl -- <url>` crawls a running server
from `/`, `/en`, the sitemaps and the ad landing pages: every internal answer must be 200,
every retired path must answer 301 to its new address. Add `--external` to request links
to other sites (one request per host at a time, 4xx/5xx are warnings; `--strict-external`
makes them errors). CI runs the crawl on every change of `apps/website/`; after a deploy run it
against `https://messora.tech`.

## Attribution

`src/scripts/attribution.ts` keeps the first touch (90 days) and the last touch of a
visitor in the first-party cookie `msr_attr`: `utm_source/medium/campaign/term/content`,
the landing path, the referring site's host name and times. Ad click IDs (`gclid`,
`gbraid`, `wbraid`, `fbclid`) are kept only with marketing consent; rejecting all optional
cookies deletes the cookie. Two more things go with a sign-up link, each only with its consent:
`mc=1` (marketing; the app stores click IDs only with it) and `cid`/`sid` (analytics; Google
Analytics' visitor and session id, asked from the tag, for one `sign_up` event sent by the
app's server: docs/GOOGLE.md "Conversions"). Every link to `https://app.messora.tech/signup` carries the last
touch as `utm_*`, click IDs, `lp`, `ref`, `at` and the first touch as `ft_*`; the app stores
both on the new workspace (admin panel → Edinim). KVKK reasoning: docs/PHASE-18.md §5.

## Links into the panel

Use `appUrls(lang)` (`src/data/routes.ts`; `panelUrl()` in `server/i18n.mjs` for the server's
HTML) for every link to the login, the sign-up and the support page. They add `?lang=<code>`,
so the panel opens in the language the visitor was reading. The attribution script keeps the
parameter and adds its own.

## Names and numbers in the illustrations

The people, cities, masked phone numbers and amounts in the drawn screens come from
`src/data/personas.ts`, one set per language. Everything there is invented: keep e-mail
addresses on `example.com` and phone numbers masked.

## "Works with" strip

`src/data/brands.ts` lists the products Messora connects to, with the source of every logo.
Add a brand only when the code supports it, never an infrastructure vendor or a customer, and
follow its brand rules on colour and clear space.

## Add a blog post

1. Create `src/content/blog/tr/<slug>.md` (the file name becomes `/blog/<slug>`; use an
   English slug, the same as the English version's if there is one).
2. Front matter:
   ```yaml
   ---
   title: "Başlık (H1)"
   seoTitle: "20–50 karakter <title>"   # + " | Messora"
   description: "140–160 karakter meta açıklama"
   date: 2026-12-01
   updated: 2026-12-01
   translationKey: "unique-key"   # same key on the English version → hreflang pair
   tags: ["WhatsApp Business API"]
   faq:                           # optional; rendered at the end + FAQPage JSON-LD
     - q: "Soru?"
       a: "Yanıt."
   ---
   ```
3. Write the body with `##`/`###` headings (no `#`). Internal links use the
   paths in `src/data/routes.ts`. The OG image, sitemap entry and article
   JSON-LD are generated automatically.
4. Optional English version: `src/content/blog/en/<slug>.md` with the same `translationKey`.

## Help center

`/help` (TR) and `/en/help` (EN): categories in `src/data/help.ts`, articles in
`src/content/help/{tr,en}/<slug>.md` (the file name is the English slug of both
languages, so `/help/<slug>` ↔ `/en/help/<slug>` pair for hreflang). Front matter:
`title`, `seoTitle?`, `description`, `category` (a key of `helpCategories`), `order`,
`updated`, optional `howto: { name, steps[] }` (HowTo JSON-LD) and `faq` (FAQPage).
Panel labels are written in **bold** as the panel shows them.

- **Screenshots:** a paragraph `{{shot:<name>|<caption>}}` becomes a responsive
  AVIF/WebP picture of `src/assets/help/<lang>/<name>.webp` (click to enlarge); a
  missing file fails the build (`HELP_MISSING_SHOTS=1` shows a placeholder while
  writing). The images are real panel screenshots taken against the E2E stack with
  invented demo data: `make help-screenshots` regenerates all of them
  (`apps/web/e2e-content/help-screenshots.spec.ts`, not part of the E2E suite).
- **Search:** `/help/search-index.json` and `/en/help/search-index.json` are built
  from the articles; `src/scripts/help-search.ts` matches in the browser
  (`help-match.ts`, every word as a word prefix, Turkish letters folded). `/` focuses it.
- **The panel** links the help center from its help menu and empty states
  (`apps/web/src/lib/help.ts`; the link check fails if an article it names is gone).
  E-mails link `/help` in their footer.

## Plans and prices

Plans, prices and limits come from the app: `GET https://app.messora.tech/api/v1/plans`
(public, CORS open, 5-minute cache, ETag). Nothing about prices is hard-coded in pages.

- **Build:** `src/lib/plans.ts` fetches the API (6 s timeout) and checks the shape
  (`server/plans-core.mjs` → `normalize`). If the API is unreachable or the shape is
  unexpected, it uses `src/data/plans-fallback.json` (same shape as the API). Prices must be
  US dollars (`currency: USD`); anything else is refused. The data
  the build used is written to `dist/plans-snapshot.json`.
- **Currencies:** the Turkish pages show the TL prices (`monthly_try`, `yearly_try`) with
  "+ KDV" and the tax of buyers in Türkiye (`tax_rate_try`); every other language shows the
  dollar list with the tax of buyers abroad (`tax_rate`, normally 0). When any plan lacks a
  TL price (no TL price rate set in the admin yet), the Turkish pages show dollars too. A
  view never mixes the two currencies.
- **Pages:** the pricing cards, the comparison table, the tax note, the home teaser, the
  `SoftwareApplication`/`Product`/`Offer` JSON-LD and the price phrases in copy (meta
  description, "starts at …", yearly discount, FAQ tax example, ad landing pages) are all
  rendered by `plans-core.mjs`, so prices are in the HTML.
- **Extensions:** each plan's `extensions` (the plan × extension matrix: included,
  purchasable, hidden; names in all six languages; never a price) fill the pricing page's
  "Included extensions" table (✓ / "Available to buy" / —, a row only for extensions some plan
  offers, MCP packs under MCP, each linking to its Market page in the panel) and the
  extension lines of the feature pages that are about an extension (AI agents: `ai-agents`;
  API and webhooks: `public-api`, `webhooks`), e.g. "Included in Growth, Pro and Enterprise."
  Both are re-rendered live (`exts:<lang>`, `inc.<key>…:<lang>` slots). A response without
  `extensions` shows neither.
- **Server:** `server/live-pages.mjs` fetches the API in the background (5 minutes,
  stale-while-revalidate, `If-None-Match`; one-minute retry after an error). When the live
  data differs from the snapshot, it re-renders those blocks in the affected pages
  (marked with `data-ps` / `data-plans-ld`) and caches the result with gzip/brotli. Requests
  never wait for the API; if it is down or returns an unexpected shape, the snapshot is served.
- **Rules:** labels and limit formatting are the site's own (TR/EN) in `plans-core.mjs`;
  unknown limit or feature keys are ignored. A `null` limit means unlimited; storage is
  counted in units of 1024, as in the panel. The "Recommended" badge goes to `growth`; support levels per
  plan are in `SUPPORT`. Plan structure changes (a new plan) appear live too, since the
  whole card list and table are re-rendered.
- **Local:** `PLANS_API_URL=file:src/data/plans-fallback.json npm run build` builds from the
  fixture; `PLANS_API_URL=off npm start` disables live fetching.

## Company details

The legal entity's details are entered in the platform admin (Settings → Billing, the fields
marked "On the website") and read from the public API, `GET /api/v1/company`
(docs/BILLING.md). Nothing is kept in this repository and no rebuild is needed.

- **Build:** `src/lib/company.ts` fetches the API (6 s timeout). Without a usable answer every
  field is unset. What the build used is in `dist/company-snapshot.json`.
- **Server:** `server/live-pages.mjs` asks the API every two minutes (5 s timeout,
  `If-None-Match`; one-minute retry after an error). When the details differ from the snapshot
  it renders the affected pages again, together with the live plans, with their own ETag and
  gzip/brotli copies. If the API is down or the answer is unexpected, the last good copy stays.
  A field that is emptied in the admin disappears from the site.
- **Places** (`server/company-core.mjs`, every value escaped): the tokens of the legal texts
  and the data request page (`data-co`), the footer line (`data-co-line`), the company card
  (`data-co-card`) and the Organization node of the structured data (`data-co-ld`).
- **Unset fields** show as a highlighted placeholder (e.g. "[Şirket unvanı]") in the legal texts
  and on the data request page; the other places leave them out.
- **Tokens:** `unvan`, `mersis`, `ticaretSicil` (office / number), `vergiDairesi`, `vergiNo`,
  `adres`, `sehir`, `kep`, `telefon`, `temsilci`. The values go in after Markdown is rendered, so
  a `|` or `*` in a value cannot change a text. `src/config/company.ts` has the site's own tokens.
- **Versions:** entering details does not change a legal text's version, date or the sitemap's
  `lastmod`; only an edit of the text does.
- **Local:** `COMPANY_API_URL=file:<path> npm run build` builds from a JSON file with the API's
  shape; `COMPANY_API_URL=off` builds with placeholders and turns live details off on the server.

The site publishes no general e-mail address: people write through the contact form, and the
`{{eposta}}` token renders its address. `{{kvkkEposta}}` (kvkk@messora.tech) is the address for
data protection requests; the support inbox records them (docs/SUPPORT.md).

The legal texts must be reviewed by a lawyer before they are relied on.

## Legal texts

`src/content/legal/<lang>/<key>.md`, one file per document and language; the paths are in
`src/data/routes.ts` (`legalRoutes`). The Turkish text prevails; the English one is its
translation, and German, French, Italian and Spanish are translated from the English text
and checked against the Turkish one. Change all six together, with the same `updated` and
`version`: `src/scripts/legal.test.ts` compares headings, clause numbers, tables, company
tokens, numbers and links of the languages. Texts about Turkish law (KVKK, distance sales)
stay about Turkish law in every language.

Hosting is described as "AWS Europe" / "in the European Union", never by region, and
database internals are not named. `{{eposta}}` appears only where the law or a formal notice
needs an address (seller details, withdrawal, notices); everything else points to the
contact or data request form.

## Environment

| Variable | Purpose |
|---|---|
| `RESEND_API_KEY` | Resend API key for form e-mails |
| `FORMS_TO` | Inbox that receives submissions (never shown on the site) |
| `FORMS_FROM` | Sender, default `Messora <no-reply@messora.tech>` |
| `GTAG_ID` | GA4 measurement ID (`G-…`); empty → no Google tag at all |
| `GTM_ID` | Google Tag Manager container (`GTM-…`) for pixels of other companies; empty → no container |
| `ADS_ID` | Google Ads ID (`AW-…`) |
| `ADS_LEAD_LABEL` | Conversion label for `generate_lead` (contact/demo/partner/landing forms) |
| `ADS_SIGNUP_LABEL` | Conversion label for `sign_up_click` (links to app.messora.tech/signup) |
| `GTAG_CONSENT_MODE` | `basic` (default: tag loads only after consent) or `advanced` |
| `PLANS_API_URL` | Plans API (build and server). Default `https://app.messora.tech/api/v1/plans`; `file:<path>` at build; `off` on the server |
| `COMPANY_API_URL` | Company details API (build and server). Default `https://app.messora.tech/api/v1/company`; `file:<path>` at build; `off` disables it |
| `PARTNER_API_URL` | Where the provider programme form is forwarded. Default `https://app.messora.tech/api/v1/partner-applications`; `off` refuses the form |
| `MOBILE_APPLE_APP_IDS`, `MOBILE_ANDROID_PACKAGE`, `MOBILE_ANDROID_CERT_SHA256` | Passkeys in the mobile app: `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`. The same values as the panel's (docs/SIGN_IN.md); empty answers 404 |

Consent Mode v2 defaults everything to `denied`; the cookie banner appears only
when a tag ID is configured. Signup links carry the attribution (see Attribution) and
use the cross-domain linker for app.messora.tech.

## Measurement and consent

- **What loads when** (`src/scripts/consent.ts`, basic mode): GA4 with analytics consent,
  Google Ads and the GTM container with marketing consent, nothing before a choice. An
  event before consent is dropped, not queued. Withdrawing a category switches its tags
  off and deletes its Google cookies (with a GTM container loaded, the page reloads).
- **Events:** `sign_up_click` (links to the app's sign-up) and `generate_lead` (a form was
  accepted; parameter `form_type`; not the data protection request form). A completed sign-up
  is `sign_up`, sent by the app's server and never by a page (docs/GOOGLE.md "Conversions").
- **GA4 is loaded by the site's own tag, never by GTM.** The container has its own data
  layer (`gtmLayer`) and its Google tag and GA4 event tags are blocked there
  (`gtm.blocklist`), so GA4 cannot be counted twice. Triggers in the container can use
  the custom events `sign_up_click` and `generate_lead`.
- **Adding a pixel to the container:** (1) allow its hosts in `server/tags.mjs` (the CSP
  blocks everything that is not listed, and lists Google only for the configured tags),
  (2) add it to the cookie policy, the KVKK notice and the sub-processor list (TR/EN),
  (3) raise `CONSENT_VERSION` so that the banner asks again.
- **Advanced mode** sends cookieless pings to Google before consent. The cookie and privacy
  policies say that nothing is sent before consent: change them first.

## Search engines

- `sitemap.xml` (index of pages, blog and help) is built from the pages' own canonical and
  hreflang tags. `lastmod` is the date a page states as `dateModified`: `updated` of articles,
  help and legal texts, `src/data/dates.ts` for the other pages. Change it when a text really
  changes; never take it from the build.
- Titles are 30 to 60 characters with the " | Messora" suffix and descriptions 70 to 160, in
  every language; the build fails otherwise. Where a heading is too short or too long for a
  title, set `seoTitle` (front matter, or `src/data/meta.ts`).
- The sitemap is submitted in Search Console (property `sc-domain:messora.tech`).
- `robots.txt` lets every crawler in (only `/api/` is closed) and names the AI crawlers
  (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-User, PerplexityBot,
  Google-Extended, Applebot-Extended …) with the same rules, so that a group of their own
  never closes the site to them by accident.
- `llms.txt` (https://llmstxt.org) describes Messora and lists the Turkish and English
  pages with their own titles and descriptions; `llms-full.txt` holds the Markdown of the
  guides and help articles. Both are built from `dist/`, so they only list pages that exist.
  The product summary at the top of `llms.txt` is in `scripts/llms.mjs`: keep it in line
  with the home page.

## Forms

`POST /api/forms/{contact|demo|partner|provider|lp|kvkk}` (JSON). Honeypot, time trap
(≥ 3 s), 5 submissions per IP per 10 minutes, Origin check. Sends the
submission to `FORMS_TO` (reply-to = requester) and a branded confirmation with
a reference number (`MSR-<type><yymmdd>-XXXXX`) to the requester. The provider
programme form (`provider`) is different: it is forwarded to the Messora API
(`PARTNER_API_URL`, `server/provider.mjs`, with the visitor's address in
`X-Forwarded-For`), which records the application for the platform admins'
review and e-mails the applicant; the answer carries the API's reference
(`PA-XXXXXXXX`). Logs contain
only type, reference and status — no personal data.

## Deploy

Dokploy compose app **website** (project Messora, production) builds
`apps/website/docker-compose.yml` from branch `website` of the repo. Domains
`messora.tech` and `www.messora.tech` (Let's Encrypt) point to service
`website`, port 3000; the server answers `www` with a 301 to the apex. Push to
the branch and redeploy from Dokploy (API `compose.deploy`). The compose path
is `apps/website/docker-compose.yml` once the branch carries the `apps/` layout
(before that it was `website/docker-compose.yml`): change both together.

Ad landing pages (`/lp/*`) are `noindex` and excluded from the sitemap.
