# Extensions

Design for the Messora Market's technical base: how an extension is
described, shipped, run, isolated, monitored and surfaced inside the main
app. Product context: the market proposal (sector packs, Twenty CRM,
open-source integrations, application programme, badges, reviews).

**Status.** Built: the registry format and its CI check, content packs
(§12), the `messora-extensions` service and image (§3.1, §3.2), migration
00098 (§8), the market API, the panel's Market (catalogue, detail, install,
installed, uninstall, opt-in previews of a pack's items), the admin
panel's Extensions page and the app's Market screens. The first extension is a code-free content pack,
[`ecommerce-starter`](../extensions/ecommerce-starter/). Connections are
built too (§13): the generic connect flow (`api_key`, `oauth2`), encrypted
credentials, webhooks, the `extensions` queue, health checks and the
`extension_event` / `extension_action` automation nodes. The first
integration on them is WooCommerce (§14). Installation tokens and the other
extension points of §3.3–§3.5 and §6 are still the design below; Twenty CRM
and Google Sheets come next.

Decisions in one paragraph: every extension is a folder in the repository's
`extensions/` **registry** (manifest, privacy declaration, guides, locale
files, assets). Extension code runs in a **separate service and image,
`messora-extensions`**, never in the API's request path. The service
publishes the registry into Postgres at start, so the API and the panel read
extensions from the database and need no files. An installed extension acts
in a workspace only through the public API, with a token **limited to the
permissions its manifest declares**, so the privacy declaration and the
enforced access are the same list. Extensions appear inside the main app
through a fixed set of **extension points** (a campaign audience from Twenty,
a CRM card next to a conversation, automation steps …), declared in the
manifest and rendered by the panel, so the platform controls every surface.

## 1. Goals

1. One place in the repo per extension, readable without code: what it
   connects to, what it can change, what data leaves Messora, in six
   languages.
2. The main flow (API, inbox, sending, campaigns) never waits for or fails
   because of a third party.
3. Per extension and per installation: status, error list, uptime.
4. An explicit, versioned privacy declaration per extension that the
   customer accepts before installing.
5. Extensions feel native: they add choices to existing screens instead of
   being separate apps.
6. The platform admin manages everything: versions, rollout, global kill
   switch, installations, errors.
7. Self-hosting and Dokploy keep working with one more optional service.

## 2. Repository layout

```
extensions/
  README.md                      the format (this document's section 4, short)
  schema/
    extension.schema.json        JSON Schema of extension.yaml
    privacy.schema.json          JSON Schema of privacy.yaml
  twenty/
    extension.yaml               manifest
    privacy.yaml                 data declaration
    CHANGELOG.md
    locales/
      tr.json en.json de.json fr.json it.json es.json
    docs/
      tr/guide.md en/guide.md …  the long guide (where it connects, what it changes)
    assets/
      logo.svg  cover.png  screenshots/…
  woocommerce/ …
apps/backend/internal/extensions/
  runtime/                       the runner, scheduling, health, tokens
  sdk/                           the interface an extension implements
  twenty/                        Twenty's Go code (key = folder name)
apps/backend/cmd/extensions/     the binary of the messora-extensions image
```

Why code is not inside `extensions/twenty/`: Go's `internal` rule only lets
packages under `apps/backend` use the shared internals (database, crypto,
queue, logging). Declarative files sit in `extensions/<key>/`, Go code in
`apps/backend/internal/extensions/<key>/`, linked by the key. A CI check
fails when a manifest with `runtime: service` has no registered Go package
or the other way round. Content-only extensions (sector packs) have no Go
code at all.

## 3. Runtime: the `messora-extensions` service and image

### 3.1 Why a separate service and image

| Concern | Separate service gives |
|---|---|
| Main flow | A slow or failing third party fills only the extensions queue and pool; API, inbox and sending are untouched. |
| Releases | An extension fix ships as a new `messora-extensions` image without redeploying the API. |
| Resources | Own CPU/memory limits, own Postgres pool and Redis queues, own rate limits per third party. |
| Dependencies | Third-party SDKs never enter the main binary. |
| Self-hosting | Optional: without the service the market shows extensions as unavailable; everything else works. |
| Inbound webhooks | Third-party webhooks hit the extensions service (Caddy route `/ext/hooks/…`), so a flood never reaches the API. |

The main image keeps its convention (one binary, roles). The extensions
image is a second binary from the same Go module:

```
# deployments/extensions/Dockerfile (context: repository root)
build:  go build ./apps/backend/cmd/extensions
image:  /usr/local/bin/messora-extensions
        /usr/share/messora/extensions/   ← the registry folder, validated at build
```

**Built as:** a separate binary, `apps/backend/cmd/extensions`, not a role
of `cmd/messora`. It shares the Go module and `internal/app` (the same
configuration, logging, pools and health server), so it costs no second
code base; being its own binary and image means a registry change (a new
pack, a text fix) ships by rebuilding only this image, and the API image
never contains the registry. `deployments/extensions/Dockerfile` builds from
the repository root (`Dockerfile.dockerignore` next to it keeps the context
to `apps/backend` and `extensions/`), runs `messora-extensions validate` on
the copied registry during the build, so an invalid registry never becomes
an image, and ships distroless and non-root like the backend.

`staging-images.yml` builds it as `messora-extensions` (`:main`,
`:main-<sha>`, `:content-<hash>`, where the hash covers `apps/backend`,
`extensions` and `deployments/extensions`); CI's images job builds it too.
Compose and the Dokploy template have an optional service,
`messora-extensions`, under the profile `extensions`
(`COMPOSE_PROFILES=backup,extensions`). Today it needs only the application
role's database password (from the secrets volume, like the other
services); Redis and the encryption key come with integrations.

| Variable | Default | Meaning |
|---|---|---|
| `EXTENSIONS_REGISTRY_DIR` | `/usr/share/messora/extensions` | the registry inside the image |
| `EXTENSIONS_INITIAL_STATE` | `draft` | state of newly published versions (`draft` or `live`) |
| `INTERNAL_ADDR` | `:9100` | `/healthz`, `/readyz` (Postgres), `/metrics` |

Commands: `messora-extensions serve` (default), `validate [dir]`,
`healthcheck <url>`, `version`; `make extensions-check` validates the
repository's registry locally.

### 3.2 Publishing the registry

At start the service validates every folder (the JSON schemas in
`extensions/schema/`, then the registry's own rules: the key is the folder
name, every referenced locale key exists in `tr` and `en`, other languages
hold only keys English has, `docs/tr|en/guide.md` exist, the icon is an SVG
under 32 KiB without scripts or external references, a content pack's ids,
tag references and template rules hold) and inserts every version that is
not stored yet into `extension_versions`: key, version, kind, runtime,
categories, content hash (SHA-256 of every file's path and bytes), manifest,
privacy declaration, locales, guides per language, content and the icon's
SVG. New versions start as `draft` (or `EXTENSIONS_INITIAL_STATE`). A stored
version is immutable: the same key and version with another hash is logged
as an error and the stored version stays (the service keeps running); raise
the version instead. An invalid registry stops the service. Extensions with
`runtime: service` whose Go code is not in the build (Twenty today) are
validated but not published. The API and the panel read only these tables.
The icon is stored inline (small SVG) instead of a bucket, so the service
needs no storage credentials.

CI: `internal/extensions/registry` tests load every folder of the
repository's registry, and `internal/modules/extensions` tests build every
content pack's items in every language through the editors' validation
(segments, automations), so a broken folder fails the Go tests. A manifest may declare `requires_messora: ">=
0.20"`; the service refuses to publish a version the running API cannot
serve.

Database schema changes for extensions stay in the main `migrations/`
folder: one migration pipeline, one order.

### 3.3 Talking to the main app

- **Extension → Messora:** over the internal network to the API, as the
  installation, with an **installation token** (like MCP's connection
  tokens: opaque, hashed, rotating). The token carries only the manifest's
  `permissions`. Everything therefore goes through the API guard:
  permissions, plan features, validation, rate limits, idempotency, audit
  (`via = 'extension'`, `via_client = <key>`). The extension cannot do what
  it did not declare.
- **Messora → extension:** never a synchronous call from an API request.
  The API enqueues a task on the Redis queue `extensions` (asynq) and, where
  a screen needs an answer, shows a pending state the panel polls or
  receives over the realtime channel.
- **Third party → extension:** inbound webhooks at
  `/ext/hooks/<installation-id>/<path>`, verified (signature or secret per
  manifest), recorded, then processed from the queue.
- **Extension → third party:** only from the service, with per-installation
  and per-provider rate limits and the SSRF-safe HTTP client (`safehttp`)
  for self-hosted targets.

### 3.4 Credentials

`extension_credentials`: per installation and field, sealed with the
existing `Sealer` (`APP_ENCRYPTION_KEY`, key rotation as today), associated
data `extension.<key>.<installation>.<field>`. Never returned to clients
(the panel sees "set" / "not set" and the last four characters where
useful). OAuth tokens are refreshed by the service. Removing an
installation deletes its credentials in the same transaction.

### 3.5 Isolation inside the service

- One asynq queue per priority (`extensions:critical` for campaign audience
  resolution, `extensions:default`, `extensions:sync`), concurrency per
  extension key, so one extension cannot starve the others.
- Timeouts on every outbound call; a circuit breaker per provider and
  installation (open after N consecutive failures, half-open probe).
- Panics recovered per task and recorded as errors of that extension.

## 4. The manifest: `extension.yaml`

Illustrative; `extensions/twenty/extension.yaml` is the full example.

```yaml
key: twenty                    # folder name, stable, [a-z0-9-]
version: 1.0.0                 # semver; immutable once published
kind: integration              # integration | content | addon | service
publisher: messora             # only "messora" for now
partner: { name: Twenty, url: https://twenty.com }   # the other company, if any
categories: [crm]
requires_messora: ">=0.20.0"
runtime: service               # service (Go code) | none (content only)
name: name                     # locale keys; strings live in locales/*.json
summary: summary
links: { docs: docs/{lang}/guide.md, support: https://messora.tech/help, status: https://status.twenty.com }
plans: { visible: [starter, growth, pro, enterprise], included: [pro, enterprise] }
pricing: [{ id: monthly, model: subscription, interval: month }]   # amounts in the admin, not the repo
connection:
  auth: api_key                # api_key | oauth2 | basic | none
  fields:
    - { key: base_url, type: url, label: field.base_url, default: https://api.twenty.com, self_hosted: true }
    - { key: api_key, type: secret, label: field.api_key }
  test: test_connection        # runtime handler that proves the credentials
permissions:                   # what the installation token may do in Messora
  - contacts.read
  - contacts.write
  - contacts.tags.write
  - conversations.read
  - messages.send
contributes:                   # extension points (section 6)
  audience_sources: [...]
  contact_cards: [...]
  automation_triggers: [...]
  automation_actions: [...]
  timeline: [...]
  settings: [...]
webhooks_in:
  - { path: events, verify: hmac_sha256, header: X-Twenty-Webhook-Signature }
health:
  probe: probe                 # runtime handler, every 5 minutes per installation
  global_status_url: https://status.twenty.com
limits: { requests_per_minute: 100 }
# Content packs only (content: content.yaml), opt-in, default none:
# previews: [automations, templates, tags, segments]
```

Fields added for the built-in extensions (modules as extensions, §15):

| Field | Meaning |
|---|---|
| `runtime: builtin` | The code is in the main app (the modules sold as add-ons). The main app publishes the version itself (`messora migrate`); the `messora-extensions` service skips it. A built-in may require only built-ins. |
| `requires: [key, …]` | Extensions that must be **installed** first: installing refuses with 409 `EXTENSION_REQUIRES` (`missing`), and removing one that an installed extension requires refuses with 409 `EXTENSION_HAS_DEPENDENTS` (`dependents`). Activity follows: an extension whose requirement is not active is `requires_inactive`. No cycles. |
| `package: key` | On a sub-extension (the MCP packs, the assistant): the main extension the Market shows it under. Equals `requires[0]`. |
| `settings[].sensitive` | The assistant never reads or edits the setting (secrets, credentials, anything that changes billing or data sharing). Default `false`; every `connection.fields` entry counts as sensitive. |
| `rollout: workspaces` | Made for some workspaces only: a new settings row is seeded with an empty list of workspaces, so nobody sees the extension until the platform admin names one (Extensions → the extension → Visibility). It is in no public list either: the website's Market pages, sitemap and texts must not name it (`apps/website/src/scripts/market.test.ts` checks this). |
| `connection.oauth`, `connection.api_key`, `contributes.option_sources`, `contributes.people`, `contributes.contact_cards`, `settings[].source_fields` | Integrations with people and records of customers, §13.8. |
| `plans.visible` | No longer hides an extension: what a workspace sees is the rollout and, for the built-ins, the plan matrix's `hidden` cell (§15). `plans.included` only seeds the offer of an extension without a matrix row. |

Privacy declarations gained the retention `until_deleted` (kept until the
company deletes it or the workspace is deleted), for built-ins whose data
stays after removal.

Rules checked by CI: every locale key exists in `en.json` and `tr.json`
(the other four may fall back to English, marked in the admin); every
`permissions` entry is a known Messora scope; every `contributes` entry
names a known extension point; `privacy.yaml` exists and covers every data
category the permissions can reach.

## 5. The privacy declaration: `privacy.yaml`

Each extension states, separately and in plain words, what it does with
data. The customer sees it before installing and accepts it; the acceptance
(version, text hash, member, time, IP) is stored like cookie consent. A new
version that widens the declaration asks again before it is enabled for
that workspace.

```yaml
version: 1
role: |                        # Messora's role for this data flow (locale key)
  privacy.role
flows:
  - id: contacts_to_crm
    direction: messora_to_third_party
    data: [contact.name, contact.phone, contact.email, contact.tags, consent.marketing]
    purpose: privacy.purpose.sync_contacts
    trigger: on_change
    destination: { party: customer_chosen, location: privacy.location.customer_instance }
  - id: conversation_summary
    direction: messora_to_third_party
    data: [conversation.summary, message.text.optional]
    purpose: privacy.purpose.timeline
    optional: true             # off by default, the customer switches it on
stored_by_messora:
  - { data: [credentials.api_key], form: encrypted, retention: until_uninstalled }
  - { data: [crm.list_names], form: plain, retention: until_uninstalled }
not_done: [privacy.not.sell, privacy.not.train, privacy.not.share_other]
responsibility: privacy.responsibility   # the third party's own processing is its responsibility
subprocessor: false            # true if Messora itself sends data to the partner's servers
```

Every folder's declaration is complete in all six languages: each locale
key it names is in every `locales/*.json`, not empty, and the built-ins
that send data to an AI provider (`ai-agents`, `ai-assistant`) declare
`subprocessor: true` (`TestPrivacyComplete` in
`internal/extensions/registry`). A package (a main extension and its
sub-extensions, spec §3.4) shows its members' declarations together: the
panel's package page (below) shows each part's in full in its row and again
before installing, and the mobile app's detail screen a section per member. Each member keeps its own
declaration: installing a member accepts that member's (its version is the
one the install sends), never the main's or another member's.

The MCP extensions' declarations are checked against the tools: data a
connected app can receive and no declaration names fails the build
(docs/MCP.md, "The declaration covers what leaves").

**Packages in the panel's Market.** A package is one card: its parts named
after it (`mcp-inbox` of `mcp`) have no card, and their address opens the
package; a member that is a product of its own (`ai-assistant`) keeps its
card and is listed in the package too. `/market/mcp` lists the parts with
their offer: the member checks the ones they want (what a part requires is
checked with it) and installs or buys them together. It is only a view over
the same API: one install, one acceptance, one purchase per extension, in
the order they require each other (`apps/web/src/lib/market-package.ts`).

The website shows the declaration on the extension's page in every
language; the privacy policy links the extensions' declarations instead of
listing every flow. **The wording of `role`, `responsibility` and the
standard `not_done` items needs the lawyer.**

## 6. Extension points (how extensions live inside the main app)

The panel renders these; an extension only fills them with data. A new kind
of surface means a new extension point in Messora, reviewed once, not
custom UI per extension.

| Point | Where it appears | What the extension provides |
|---|---|---|
| `audience_sources` | Campaign wizard, next to segment / group / tag | A list of selectable sources (e.g. Twenty views, WooCommerce customer groups) and, at start, the contacts in it |
| `contact_cards` | **Built** (§13.8): conversation sidebar, "Customer" tab | The customer's record in the third party (representative, stage, last note, open quotation …) from Messora's copy, a link to it and the automation actions a member can run there |
| `option_sources` | **Built** (§13.8): the choices of `select` params | Lists read from the third party (stages, results, people); the last one stays while it is down |
| `people` | **Built** (§13.8): the extension's page | The third party's people, matched to members by e-mail address or by hand |
| `timeline` | Contact and conversation timeline | Events from the third party ("deal moved to Won", "order shipped") |
| `automation_triggers` | Automation editor, trigger list | Events that can start an automation ("Twenty: opportunity stage changed") |
| `automation_actions` | Automation editor, step list | Steps that act in the third party ("Twenty: create task") |
| `template_variables` | Template and campaign variables | Fields from the third party usable as `{{twenty.company.name}}` |
| `settings` | **Built** for integrations: the extension's page in the Market | A declarative form (fields, field mapping, toggles) |
| `store` | The common store model: AI lookups, the store page, a contact's orders | `{resources, ai_lookups}`: the connections are online stores; the code implements `sdk.StoreAdapter` (docs/COMMERCE.md). Needs `stores.write` |
| `admin_metrics` | Platform admin, extension detail | Counters the extension reports (synced records, failures) |

### 6.1 Example: a campaign audience from Twenty

1. The customer installs Twenty. The service syncs Twenty's people and the
   lists the customer can pick (views or filters on people/companies) into
   `extension_resources` (installation, type `audience`, external id, name,
   size, synced at).
2. In the campaign wizard the audience step shows "Segment · Group · Tag ·
   **Twenty**". Choosing Twenty lists the stored resources instantly (no call
   to Twenty while the page opens); a "refresh" button enqueues a resync.
3. The campaign stores `audience: { extension: { installation_id, resource_id } }`.
4. Preflight and start enqueue `resolve_audience` on `extensions:critical`.
   The service reads the list from Twenty, upserts the people as contacts
   (phone match, consent untouched), and writes the result as a frozen
   recipient list for that campaign. The campaign waits in a `preparing`
   state; sending starts from the frozen list exactly like a segment.
5. If Twenty is down, preflight says so with the extension's status, and
   the campaign does not start. No other campaign is affected.

### 6.2 Example: Twenty card in the inbox

The conversation sidebar asks the API for the contact's extension cards.
The API answers from `extension_contacts` (synced company, deal stage,
owner), never from Twenty live. Stale data shows its sync time (§13.8).

## 7. Health, errors and uptime

- `extension_events`: every failure of an installation (class, code,
  message without personal data, count, first and last seen, sample task
  id), grouped like the platform error inbox. Classes: `auth`
  (credentials revoked), `rate_limited`, `unreachable`, `remote_error`,
  `invalid_data`, `bug` (our code).
- `extension_checks`: the health probe's result per installation every 5
  minutes, plus a global probe per extension (the provider's status URL or
  a canary installation). Uptime = successful checks / all checks over 24 h,
  30 d, 90 d.
- **Status per installation:** `active`, `degraded` (errors in the last
  hour), `failing` (circuit open or auth error), `paused` (by the customer),
  `disabled` (by the platform). Shown on the installation card, the
  extension's page and in the platform admin.
- The customer is notified (in-app and e-mail, existing notification
  module) when an installation turns `failing`, once per incident.
- Platform admin → Extensions: per extension the versions, installations,
  error list, uptime chart, incidents; a **kill switch** per extension and
  per version (stops tasks, hides the extension points, keeps data).

## 8. Database

Migration 00098 created the first five; the others come with integrations.
Platform tables are written only by `messora_platform` (the admin panel,
the extensions service); workspaces read them. Tenant tables have RLS; the
platform role may read installations (install counts).

| Table | Scope | Purpose |
|---|---|---|
| `extension_versions` | platform | built: the published registry (manifest, privacy, locales, guides, content, icon, hash, state draft/live/disabled) |
| `extension_settings` | platform | built: featured, rollout (all / list of workspaces) |
| `extension_installations` | tenant (RLS) | built: key, version, status, language, installed by/at |
| `extension_installed_items` | tenant (RLS) | built: what a content pack created or reused, with a fingerprint for safe removal |
| `extension_consents` | tenant (RLS) | built: declaration version, text hash, language, member, time, IP, user agent |

Planned (outline):


| Table | Scope | Purpose |
|---|---|---|
| `extension_versions` | platform | the published registry (manifest, privacy, locales, guides, hash, published_at, state) |
| `extension_settings` | platform | admin overrides: enabled, rollout (all / list of workspaces / percentage), featured, prices |
| `extension_credentials` | tenant (RLS) | sealed secrets per installation and field |
| `extension_tokens` | tenant (RLS) | installation tokens (hashed), scopes = manifest permissions |
| `extension_resources` | tenant (RLS) | selectable third-party objects (audience lists, pipelines) |
| `extension_records` | tenant (RLS) | synced third-party data linked to contacts (cards, variables) |
| `extension_events` | tenant (RLS) + platform view | errors per installation, grouped |
| `extension_checks` | tenant (RLS) + platform view | health probe results (rolled up daily after 30 days) |
| `extension_reviews` | platform | reviews, display consent, moderation state (market proposal, section 11) |

## 9. Lifecycle

1. **Develop:** folder in `extensions/`, Go package if `runtime: service`,
   tests against a fake of the third party (like `googlefake`).
2. **Publish:** merge to main → image `messora-extensions:main-<sha>` →
   deploy → the service publishes the new version as `draft`.
3. **Roll out:** the platform admin sets the version `live` for chosen
   workspaces, then for all; installations move to it on their next task.
   Widened permissions or privacy flows ask the customer first.
4. **Retire:** `deprecated` (no new installs, banner), then `removed`
   (tasks stop, credentials deleted after notice).

## 10. Security checklist

- Installation tokens limited to declared permissions; no platform scope.
- No extension runs inside the API process; no third-party code is loaded
  at runtime (all code is ours, reviewed, in the image).
- Inbound webhooks verified; replay window; body size cap.
- Outbound calls through `safehttp` for customer-provided addresses.
- Secrets sealed, never logged, never in events.
- Audit for install, settings change, credential change, uninstall,
  version change, kill switch.
- Data deletion: uninstall and workspace deletion remove credentials,
  tokens, resources, records; the privacy declaration says what stays in the
  third party.

## 11. Order of work

1. Done: registry format, schemas, CI validation, Twenty's folder.
2. Done: tables, the `messora-extensions` binary and image, publishing,
   content packs and their installation, the market in the panel, the admin
   panel and the app.
3. Next: the generic connection flow (§13), credentials, installation
   tokens, health and errors.
4. Twenty runtime (sync, audience, cards, automation trigger/action), then
   Google Sheets.
5. Extension points: settings, contact cards, timeline, audience sources;
   the website's market pages.

## 12. Content packs

A content pack (`kind: content`, `runtime: none`) is data only: no code, no
connection, no third party. `extension.yaml` names its items file
(`content: content.yaml`, schema `extensions/schema/content.schema.json`):

| Section | Created as | Notes |
|---|---|---|
| `tags` | tags (`id`, `name` per language, `color`) | a tag of the same name (any case) is used instead |
| `groups` | empty contact groups | same-name reuse |
| `segments` | segments; `definition` is the segment editor's JSON | `"$tag:<id>"` becomes the pack's tag name; same-name reuse |
| `templates` | WhatsApp **template drafts** (`template_drafts`, source `extension:<key>`) | never submitted to Meta; Meta's rules are checked (variables 1…n with examples, no variable at the start or end, body ≤ 1024, header/footer ≤ 60, buttons ≤ 25 characters) |
| `automations` | automations, **disabled** | the editor's trigger and steps; texts per language, `"$tag:<id>"`; optional `setup` (`[{step_id, field, label}]`): values the member chooses after installing, the step's field stays empty and the automation cannot be enabled until it is set |

Texts are `{tr, en}` at least; de, fr, it and es fall back to English. Any
object whose keys are only languages (with `en`) is a text per language, so
a trigger's `keywords` can differ per language. Install creates everything
in the **content language** the member picks in the install dialog
(`content_language`: tr, en, de, fr, it or es; default the workspace
language, Settings → Workspace), English when the pack lacks it. The
installation keeps it (`language`); restoring uses it too. Workspace quick replies do not exist yet, so packs have no
`quick_replies` section; it comes when the feature does.

**Bundled packs.** `bundled: true` (content packs only) puts a pack in the
main app's embedded copy with the built-ins (`make builtins`): `messora
migrate` publishes it live and the extensions service skips it. The ready
automations (category `automation-recipes`, docs/AUTOMATIONS.md) are
bundled, so they never depend on the extensions service. A bundled pack may
require only built-ins and other bundled packs; its versions are pinned in
`builtin/versions.json` like the built-ins'.

**Requirements.** A content pack installs only while every extension it
`requires` is installed **and active** (owner's rule): one that is paused,
not entitled or itself waiting for a requirement counts as missing (409
`EXTENSION_REQUIRES`, `missing`). A plan without the extension system has
no states; installed is enough there.

**Previews.** A pack may let the Market show its items in full before
installing with `previews` in `extension.yaml` (any of `automations`,
`templates`, `tags`, `segments`; without the field, the default, the detail
page lists names only). The registry refuses a previewed section the content
has no items in, and `previews` without `content`. `GET /extensions/{key}`
then adds `previews` with those sections only, built from the stored version
in the requested language exactly as installing would create them:
automations with their trigger and steps (`$tag:` references resolved),
drawn by the panel and the app on the automation editor's canvas, read-only;
template drafts as the template editor's components with Meta's examples,
shown in the WhatsApp preview; tags with their colours; segments with their
definitions (the panel spells out the rules, the app shows the
description). A preview installs nothing, writes nothing and calls no one:
no Meta request, no template submission. `ecommerce-starter` opts into all
four (1.1.0).

**Install** (`POST /extensions/{key}/installation`, permission
`extensions.manage`, owner and admin): only a version that is live and
rolled out to the workspace (and visible to its plan, `plans.visible`);
`accept_privacy: true` and the declaration's `privacy_version` are required
(409 `PRIVACY_DECLARATION_CHANGED` when it changed). One transaction records
the acceptance (`extension_consents`: version, SHA-256 of the declaration's
text in the language shown, member, time, IP, user agent), the installation,
every item (`extension_installed_items`: created or reused, with a
fingerprint of its state) and the audit entry `extension.install`. Nothing
is sent to anyone. Installing an installed extension answers 200 with the
installation as it is. A template draft (same source, name and language) or
an automation (same name and trigger type) an earlier installation of the
pack left in the workspace, linked to no installation, is linked again
instead of doubled; it counts as not created (`created: false`), so
removing keeps it.

**State of the items.** Every installed item carries `state` (`present`;
`submitted`, a template draft that is gone because it was submitted to
Meta: the panel deletes a draft once it is submitted; `missing`, deleted),
`modified` (its fingerprint changed since installing or restoring) and
`active` (an automation that is on). A template draft also lists
`meta_templates`: the Meta templates of its name in the installation's
language or a regional variant of it (`en`, `en_US`), any account, any
status. The detail page shows these per item.

**Restore** (`POST …/installation/restore`, `extensions.manage`) puts
automations and template drafts back as installing created them, from the
installed version and in the installation's language (`$tag:` references
name the installed tags as they are now): a deleted one is created again
(a submitted template gets a new draft; the Meta template stays), an edited
one is overwritten in place (same id, so links and run history stay; runs
in progress are cancelled) and an automation is switched off, as after
installing. The item's link, name and fingerprint are updated, so it reads
unchanged afterwards. Without `items` it restores every automation and
template draft that is missing or modified; tags, groups and segments are
not restored (they hold the workspace's own data: contacts, members). The
panel confirms first and lists the edited items whose changes are
overwritten. Audit: `extension.restore`.

**Uninstall** (`DELETE …/installation`) deletes an item only when the
installation created it and it is unchanged and unused: a tag no contact
carries and not renamed, an empty unchanged group, an unchanged segment no
campaign uses, an unchanged template draft, an automation still disabled,
unchanged and never run. Everything else stays and is reported with the
reason (`existed`, `modified`, `has_contacts`, `has_members`, `in_use`,
`enabled`, `has_runs`). Templates already submitted to Meta are touched
only with `delete_meta_templates=true`: then, before anything else, every
`meta_templates` entry of the pack's drafts (any status, approved ones
included) is deleted through the channels service's `DeleteTemplate` (at
Meta by name and id, then in Messora; one Meta already deleted is just
dropped). One Meta refuses is listed in `meta_failed` with its message and
stays; the removal goes on. The panel offers this as a checkbox only when
such templates exist, lists them and warns that it cannot be undone (Meta
blocks a deleted name for a while). Audit: `extension.uninstall` with
`meta_deleted` and `meta_failed`, plus each template's `template.delete`.

**Admin panel → Extensions** lists every extension with its versions, state
switch (draft, live, disabled), install counts, featured flag and rollout
(every workspace or a list); audit `platform.extension_state` and
`platform.extension_settings`. The newest live version is the one a
workspace sees.

## 13. Connections

Integrations share **one generic connect flow** instead of a screen per
extension: the manifest's `connection` drives the same dialog in the panel
and the app (`GET /extensions/{key}` returns it as `connection`).

```yaml
connection:
  auth: oauth2            # api_key | oauth2
  multiple: true          # several accounts per workspace (several stores)
  address_field: store_url  # one connection per address
  manual: true            # oauth2 only: the member may also paste the keys (api_key)
  fields:
    - { key: store_url, type: url, label: field.store_url, placeholder: https://shop.example.com }
    - { key: consumer_key, type: secret, label: field.consumer_key }
    - { key: consumer_secret, type: secret, label: field.consumer_secret }
  oauth:
    flow: wc_auth         # wc_auth (WooCommerce) | authorization_code (OAuth 2.0)
    authorize_url: "{store_url}/wc-auth/v1/authorize"
    fields: [store_url]   # what the member enters before being sent there
    # authorization_code also takes scopes and client_id_env (the env var
    # holding Messora's client id); params adds fixed query parameters.
```

### 13.1 Flow

1. `POST /extensions/{key}/connections` with `method` (`api_key` or
   `oauth2`) and `fields`. Every `url` field is normalised (https only, a
   public host name; no IP address, port 443 or another explicit one, no
   user or query) and checked again by the service's safe HTTP client when
   it is used. Secrets are sealed with `APP_ENCRYPTION_KEY` per field
   (`extension_credentials`, associated data
   `extension.<key>.<connection>.<field>`); the API returns only a hint
   (last four characters of a value of 12 or more).
2. **api_key**: the connection is `connecting` and an `extensions:connect`
   task is queued. **oauth2**: the connection is `pending`, the response's
   `authorize_url` sends the member to the third party (WooCommerce: the
   store's own approval page, *Messora wants read/write access*), with a
   random state whose SHA-256 is stored and expires after an hour. The
   member returns to `/market/<key>?connection=<id>` and the panel polls
   the connection.
3. The third party calls the **single callback**
   `https://extensions.messora.tech/oauth/callback` (wc-auth POSTs the keys
   with `user_id` = state; OAuth 2.0 redirects with `state` and `code`).
   The state names the pending connection; its runtime reads the
   credentials, they are sealed and `extensions:connect` is queued.
4. `extensions:connect` proves the credentials and registers what the
   integration needs (WooCommerce: its webhooks, pointing at
   `/hooks/<connection>/<path>`); the connection becomes `active`, or
   `failing` with `error_code` (`auth`, `forbidden`, `unreachable`,
   `remote_error`, `invalid`, `rate_limited`) and a message.

`PATCH …/connections/{id}` renames, `POST …/{id}/check` queues a check
(202), `DELETE …/{id}` removes. Every change is in the audit log
(`extension.connect`, `extension.connection_rename`,
`extension.disconnect`). Only `extensions.manage` may do it.

### 13.2 Network

The only public endpoints of the extensions service are on
**`extensions.messora.tech`** (`EXTENSIONS_PUBLIC_URL`; Caddy routes
`/hooks/*` and `/oauth/callback` of that host to `messora-extensions:8090`
and answers 404 to everything else): inbound **third-party webhooks** and
the one **callback**. Everything else is internal: the API and the worker
queue work for the service on Redis (queue `extensions`, through the
outbox), and nothing of the API is exposed through it. The service runs
integrations only with `APP_ENCRYPTION_KEY` (and Redis); without it it
publishes the registry as before.

### 13.3 Webhooks

`POST /hooks/<connection>/<path>` (body ≤ 1 MiB): the connection's tenant
is found by a SECURITY DEFINER function that returns nothing else, then the
work runs as that tenant under row-level security. The path must be one of
the manifest's `webhooks_in`; the runtime verifies the signature (`401`
otherwise) and names the delivery: a topic and a **dedup key** for the
real-world change (WooCommerce: topic, resource id and its modification
time). The delivery is recorded once (`extension_deliveries`, unique per
connection and key: a redelivery is answered 200 and not processed again)
together with an `extensions:delivery` task, and answered 200. A removed or
not yet approved connection answers `410` (WooCommerce then disables the
webhook). The payload is kept only until it is processed; deliveries are
deleted after 30 days. Processing is retried by the queue (12 attempts with
backoff); permanent errors and the last attempt mark it `failed`.

### 13.4 Runtime SDK

An extension with code (`runtime: service`) implements `sdk.Runtime`
(`internal/extensions/sdk`): `Connect`, `Probe`, `Disconnect`, `Callback`,
`Webhook`, `Process`, `Action` and `Task`. It acts in Messora only through
the `sdk.Host`, within its manifest's permissions:

| Host | Permission | Does |
|---|---|---|
| `Contact` | `contacts.write` | finds or creates the contact of a phone (E.164 from the shop's number and country) through the contacts module |
| `Emit` | `automations.extend` | emits one of the manifest's `automation_triggers` for a contact (`trigger.Emit`: nothing is written when no active automation listens) |
| `Record`, `SetRecord` | — | a little state per connection (`extension_records`, ≤ 8 KiB per record: an order's last status) |
| `Schedule` | — | a runtime task later (WooCommerce: the payment pending check) |
| `FindContact`, `ReadContact`, `UpdateContact` | `contacts.read` / `contacts.write` | finds without creating; reads; fills an empty name or e-mail address and writes mapped fields |
| `OptOut` | `contacts.consent.write` | opts a person out of marketing. There is no opposite: a third party never opts anybody in |
| `Link`, `Linked`, `LinkedTo` | — | the copy of a contact's record (§13.8) |
| `SetOptions`, `SetPeople` | — | the lists read from the third party (§13.8) |
| `APIKey` | `api_keys.issue` | the connection's own key of the public API (§13.8) |
| `Secret` | — | a random secret of the connection (its webhooks' signature) |
| `Revoked` | — | the third party ended the connection |

An extension that connects online stores also implements `sdk.StoreAdapter`
and declares `stores.write` and `contributes.store`: the service then imports
its products and orders, keeps them up to date and answers live lookups
(docs/COMMERCE.md §2).

A build publishes an extension with `runtime: service` only when it has its
code (`registry.Runtimes`, set by messora-extensions for the runtimes it
was built with).

### 13.5 Automation nodes

Installed extensions contribute generic automation nodes, nothing is
hardcoded per extension:

```yaml
contributes:
  automation_triggers:
    - id: order_status_changed
      label: point.trigger.order_status_changed
      params:
        - { key: status, type: select, label: param.status, options: [{ value: completed, label: status.completed }] }
      variables:
        - { key: order_number, label: var.order_number }
  automation_actions:
    - id: add_order_note
      label: point.action.add_order_note
      params:
        - { key: note, type: textarea, label: param.note, required: true, placeholders: true, max: 1000 }
```

`params` items are objects (`text`, `textarea`, `select`, `number`,
`toggle`; `placeholders: true` allows `{{…}}`) or a bare key (a short text
without placeholders). `GET /extension-automation-points` returns the
catalogue of the workspace's installed extensions with their connections
(the store selector). The trigger `extension_event` names `extension`,
`event`, optionally `connection_id` (else any store) and `params` (a
trigger param matches the event's value of that key, case-insensitively;
empty or `any` matches all). The step `extension_action` names
`extension`, `action`, optionally `connection_id` (else the triggering
event's store) and `params`; the engine queues it for the service
(`extensions:action`), whose result is logged (not yet shown in the run
trace). Event variables are `{{event:<key>}}` in texts and template
variables and `event.data.<key>` in conditions. Both are validated against
the installed manifest when an automation is saved.

In the panel, the trigger picker lists Messora's triggers and then one group
per installed extension with its events and its icon (the Market logo); an
event is picked directly and `extension_event` is never shown as a type of
its own. The palette offers each installed action by name. A label that
starts with the extension's name ("WooCommerce: order created") is shown
with the name once ("WooCommerce: Order created"). When the trigger is an
extension event, its values are offered in every placeholder menu and as a
choice for template variables.

### 13.6 Health and removal

Every five minutes the service checks each connection (`Probe`; a failing
one is connected again, which re-registers missing webhooks). The panel
shows the status, the last error, the last successful check and webhook
counters. Removing a connection, or uninstalling the extension, marks it
`removing` (the installation's id is cleared, the row stays): the service
deregisters its webhooks (`Disconnect`) and then deletes it with its
credentials, records and deliveries; on the last attempt it deletes them
whatever the third party answers, and a connection stuck in `removing` for
two days is deleted. Keys that only the third party can revoke (WooCommerce
REST keys) are named in the guide.

### 13.7 Tables (migration 00100)

`extension_connections`, `extension_credentials`, `extension_deliveries`,
`extension_records`, every one tenant-scoped with row-level security.
Functions `extension_connection_tenant(uuid)`,
`extension_connect_state_tenant(bytea)` (only a pending, unexpired
authorization) and `extension_connection_tenants()` (the minute tick) are
SECURITY DEFINER and return tenant ids only.

### 13.8 Customer records: cards, people, live options, keys

For integrations that know the customers (a CRM). Everything here is
declared in the manifest and works for every extension; the first one is
`easytrade-crm`, whose contract with its CRM is docs/EASYTRADE-CRM.md.
Migration `00402_extension_workspace_tools.sql`.

**Authorization code with PKCE.**

```yaml
connection:
  auth: oauth2
  address_field: crm_url
  oauth:
    flow: authorization_code
    authorize_url: "{crm_url}/messora/connect"
    fields: [crm_url]
    client_id: messora          # fixed and public, there is no client secret
    pkce: true                  # S256
    workspace_param: workspace  # the workspace's https address, as this parameter
```

The verifier is stored sealed with the pending connection. The callback uses
the state up first, then exchanges the code once
(`sdk.Exchanger.Exchange`), and sends the browser back to the panel page the
member started from: `?connection=<id>`, or `?connect_error=` with `denied`,
`expired`, `unreachable` or `failed`; a failed authorization leaves no
connection. The workspace's address is its own when the plan has one, else
the shared app address.

**A key of the public API.** `connection.api_key.scopes` names what the
third party may do in the workspace. The key is made when the connection is
made (`Host.APIKey`), belongs to it (`api_keys.connection_id`), is handed to
the third party once and is stored only as a hash. **`campaigns.start` is
never given**: the manifest is refused (schema and registry), the service
refuses to make the key and the table has a CHECK. The member who connects
must hold every scope themselves. Removing the connection, uninstalling the
extension or the third party's own end (`Host.Revoked`) revokes the key and
removes the webhook endpoints registered with it. An extension with a key
requires `public-api` (and `webhooks` when the third party registers
endpoints).

**Live options.** `contributes.option_sources` names lists; a `select` param
takes its choices from one with `options_from: <id>`. The service reads them
(`sdk.Refresher.RefreshLists`) on connecting and every 15 minutes, and keeps
the last list (`extension_options`) while the third party is down. A param
may also be a `datetime` (chosen on a card, typed as text in an automation).
A required param of a trigger has to be chosen before its automation can be
switched on; an automation saved switched off may lack it.

**Operations.** Every piece of work at the third party (an automation step, a
member's action, a refresh of a card) is a row of `extension_operations`
with a task on the queue. Its id is the idempotency key, so a retry never
writes twice; work for one contact runs in order. While the third party is
down it is tried again with growing pauses. What the work holds is emptied
when it is done, and rows are deleted after 30 days.

**Contact cards.** `contributes.contact_cards` lists fields (`text`, `badge`,
`datetime`, `money`, `note`, `number`), the `actions` a member can run and
`create` for a customer the third party does not have; both name
`automation_actions`. The API answers from Messora's copy
(`extension_contacts`):

| Endpoint | Permission | Does |
|---|---|---|
| `GET /conversations/{id}/contact-cards` | `contact_cards.read` | the last copy |
| `POST …/contact-cards/refresh` | `contact_cards.read` | queues a read of copies older than a minute and waits up to 5 s |
| `POST …/contact-cards/{connectionId}/actions` | `contact_cards.write` | queues the action and waits up to 5 s (`pending` when it goes on) |

All three answer 404 when the member may not read the conversation. Every
role with the inbox has both permissions; a custom role chooses.

**The AI** gets the lookup group `crm` (docs/AI.md "Lookups") with
`get_customer_record`: only the fields marked `ai: true`, only of the contact
who is writing. It takes no name, number or id, and refuses when several
customers have the number.

**People.** `contributes.people` shows the third party's people with the
member each one is: by e-mail address, or chosen by hand
(`GET|PATCH /extensions/{key}/people`). A runtime may give the conversation
to the member who looks after the customer (`Host.Link`): a conversation that
nobody has, and an open one when the person changes.

**Settings, log.** `GET /extensions/{key}/settings-form` is the form the
panel shows; a `field_mapping` lists the third party's `source_fields`, each
copied to `var1`…`var5` or a contact field (`attr:<name>`).
`GET /extensions/{key}/log` has the events received and the work done of the
last 30 days (type, contact, status, error, never contents);
`POST …/log/{id}/retry` does a failed entry again.

Tables: `extension_operations`, `extension_contacts`, `extension_options`,
`extension_people`, all tenant-scoped with row-level security.

## 14. WooCommerce

The first integration with a runtime
([`extensions/woocommerce`](../extensions/woocommerce/), runtime
`internal/extensions/woocommerce`). It uses everything in §13 and also
carries its own content (§12).

| | |
|---|---|
| Connect | `oauth2` through WooCommerce's own approval (`{store_url}/wc-auth/v1/authorize`, scope `read_write`; the store posts the keys to `/oauth/callback`), or `api_key` with a consumer key and secret entered by hand. Several stores per workspace; the address is the connection's identity. |
| API | REST v3 under `/wp-json/wc/v3` with HTTP Basic over https. Hosts that strip the Authorization header get the key in the query, once. 429 waits for Retry-After and 5xx is retried; 401, 403 and an answer that is not the REST API (plain permalinks, a firewall page) are permanent and fail the connection. |
| Store model | `sdk.StoreAdapter`: products with variations, orders of the last 180 days, shipments of the tracking plugins (docs/COMMERCE.md "WooCommerce"). |
| Webhooks | `order.created`, `order.updated`, `order.deleted`, `customer.created`, `product.created`, `product.updated`, `product.deleted`, registered on connect at `/hooks/<connection>/events` with a secret of their own. A check recreates disabled or missing ones. Signature `X-WC-Webhook-Signature` (base64 HMAC-SHA256 of the body). The creation ping is ignored. Dedup key: topic, id, status, `date_modified_gmt`; for products and deletions the body too. |
| Events | `order_created`; `order_status_changed` (only for an order seen before whose status differs; `previous_status` included; `status` param); `payment_pending` (a pending or on-hold order still unpaid an hour later, once); `customer_created`. An order without a valid phone starts nothing. |
| Actions | `add_order_note` (`note`, `customer_note`) and `update_order_status` (`status`), on the order of the event that started the run. At least once: a retried note can appear twice. |
| Records | `extension_records` kind `order`: last status per order (status changes, payment check). |
| Content | four UTILITY template drafts `woo_*` (order confirmation, shipped, delivered, payment reminder) and four disabled automations on the events above; `previews: [automations, templates]`. Template values come from `{{event:<key>}}` with per-language fallbacks. |
| Removal | Webhooks deleted; credentials, deliveries and records removed with the connection. WooCommerce has no API for an app to revoke its own key: the guide tells the owner where to delete it. |

Tests: unit tests against a fake store (`woocommerce/wctest`: orders, notes,
webhooks, signed deliveries, failure and header-stripping switches) and
`TestWooCommerce` in `internal/app` (install with its content, wc-auth
connect, two stores, a replayed callback refused, webhooks, an automation
that writes a note, deduplication, a forged signature refused, uninstall
leaving no webhooks or credentials).

Known limits: orders placed before connecting start status automations only
from their next change; "shipped" and "delivered" need a plugin status; the
payment check waits a fixed hour; an action's result is logged and the run
does not wait for it.

## 15. Built-in extensions and rights

Spec: `docs/superpowers/specs/2026-12-13-modules-as-extensions-design.md`.
Public API, Webhook, AI agents, the MCP server, the AI assistant and the
nine MCP tool packs are **built-in extensions** (14 keys: `public-api`,
`webhooks`, `ai-agents`, `mcp`, `ai-assistant`, `mcp-contacts`,
`mcp-inbox`, `mcp-messaging`, `mcp-templates`, `mcp-campaigns`,
`mcp-automations`, `mcp-webhooks`, `mcp-library`, `mcp-ai-profiles`). Their
code is the main app's; the extension decides whether it runs in a
workspace.

**İYS** (`iys`) is a free built-in for every plan (`MARKET_ONLY`: it never
installs itself and the assistant never installs it). Its code lives in
`internal/modules/iys`; it plugs into consent through the
`consent.MarketingGuard` extension point (`consent.SetMarketingGuard`, one
guard per process, consulted only for marketing messages to `+90` numbers)
and observes opt-outs through `consent.ObserveOptOuts`. Pausing or
uninstalling it keeps its data; the guard then treats the company as having
no extension. See [IYS.md](IYS.md).

**AI knowledge base** (`ai-knowledge`) is a free built-in that needs
`ai-agents`. Pausing it keeps its content; uninstalling deletes all of it
(`RegisterLifecycle` in `internal/modules/knowledge`). See
[KNOWLEDGE.md](KNOWLEDGE.md).

### 15.1 Shipping and publishing

- The folders live in `extensions/<key>/` like any extension (six locales
  and six guides are required for a built-in), with `runtime: builtin`.
- `make builtins` copies `extensions/schema/` and every built-in folder into
  `apps/backend/internal/extensions/builtin/registry/` (committed; the
  backend image cannot see `extensions/`). The backend embeds that copy.
  `TestBuiltinCopyIsCurrent` fails when the copy is behind: run
  `make builtins` after every edit.
- **Any change to a built-in folder needs a version bump.** The golden
  `apps/backend/internal/extensions/builtin/versions.json` pins the hash of
  every published version; `TestBuiltinVersionsArePinned` fails on a
  changed folder with the same version (`-update` adds a new version). A
  published version is immutable: the same version with other content would
  be a publish conflict, which `messora migrate` only logs.
- `messora migrate` publishes the embedded copy **live**
  (`builtin.PublishBuiltins`): new versions are published, an untouched
  draft is promoted, a version an admin set to draft or disabled stays as
  it is. A failure is not fatal (the versions published before stay) and is
  recorded on the admin's Errors page.
- No platform-wide switch hides a built-in: the feature switches
  (`mcp_server`, `ai_assistant`) are gone. To stop one in an emergency, set
  its version to `disabled` in the platform admin (Extensions).

### 15.2 Offer: the plan matrix and rights

Each catalogue plan has a cell per built-in in `extension_plan_rules`
(migration 00127, seeded from the plans' features): `included`,
`purchasable` or `hidden`. A workspace's offer (`offer` on `Extension` /
`ExtensionDetail`, `Plan.Offers`) is that cell, or `owned` when a right valid
now (`tenant_extension_rights`), a granted feature (`tenant_feature_grants`)
or the company's override (`plan_overrides.features[f] = true`) gives it
although the plan does not include it. An extension without a matrix row
falls back to its manifest (`plans.included`, free or paid). A cell is
never better than the cells of what the extension requires (included >
purchasable > hidden; `entitlements.ClampRequires`): the 00127 seed and a
new plan's rows (`POST /platform/plans`) make a pack or the assistant
purchasable where mcp is not included.

The public plan catalogue (`GET /api/v1/plans`, the website's pricing page) lists each
plan's offer of every live extension rolled out to all workspaces: `extensions: [{key, name (tr, en, de, fr, it, es), package, state}]`, the matrix
cell or else the manifest's default, never a price (apps/website/README.md "Plans and
prices").

Install refusals (409): `EXTENSION_NOT_OFFERED` (`extension`,
`included_in`[]), `EXTENSION_PURCHASE_REQUIRED` (`extension`),
`EXTENSION_REQUIRES` (`missing`[]); removal: `EXTENSION_HAS_DEPENDENTS`
(`dependents`[]). Installs and removals of one workspace are serialised
(`extensions.LockInstallations`). The assistant and connected apps never
install a built-in: `install_extension` refuses it with `MARKET_ONLY`
(docs/ASSISTANT.md).

What the assistant may install (owner's answer O-1, 2026-12-22):

- **Never a built-in**, whichever one, even when the Market calls it free
  (`MARKET_ONLY`).
- **Only content packs** (`kind: content`). A free integration, add-on or
  service is refused with `MARKET_ONLY`: a member installs it in the
  Market.
- **Only a ready pack.** Every extension the pack `requires` must be
  installed and active in the workspace (entitlements state `active`).
  Otherwise `mcp.Service.Prepare` refuses the call with
  `REQUIRES_INACTIVE`, before the approval card and again when an approved
  call runs. The details are `missing` (the keys), `state` (key → state:
  `not_installed`, `not_entitled`, `paused`, `requires_inactive`) and
  `market_url` (the first missing one's Market page).
- **Only after the member approves it** on the approval card, as before.
- **The assistant does not see a pack that is not ready.** `GET /extensions`
  and the search's Market hits leave such a pack out when the in-panel
  assistant asks (`principal.Assistant`). Leaving it out, rather than
  marking it unavailable, means the model can neither install nor suggest
  it, and the API keeps its shape. Members see the Market unchanged. If
  the assistant reads such a pack by key (`get_extension`, e.g. when the
  member names it), the tool answers `REQUIRES_INACTIVE` with the same
  details instead of the extension. A workspace whose plan cannot be read hides every pack that requires
  anything from the assistant. A plan without the extension system (the
  default plan, self-host) has no states and hides nothing.
- **No preset tools.** `list_automation_presets` and
  `install_automation_preset` are gone: the ready automations are content
  packs of the Market (category `automation-recipes`, Task 3.4) and follow
  the rules above.


### 15.2.1 The assistant and the Market (Stage 4)

In its base mode the in-panel assistant (and an MCP app granted the
`market` pack, which comes with `mcp` alone, no tool pack needed) knows
the pool (spec §5.11). All four operations need `extensions.manage`:

| Tool | Operation | What it does |
| --- | --- | --- |
| `list_extension_states` | `GET /extension-states` (`listExtensionsForAssistant`) | The Market with each extension's state in the workspace (`active`, `paused`, `not_installed`, `not_entitled`, `requires_inactive`), its offer (price, trial, the current right: `offer.right.source` `trial` while tried) and `url` (`/market/<key>`). |
| `suggest_extension` | `GET /extensions/{key}/suggestion` (`suggestExtension`) | `{key, name, summary, offer, url: "/market/<key>"}`: what the assistant links when it recommends an extension. Writes nothing. |
| `get_extension_settings` | `GET /extensions/{key}/settings` (`getExtensionSettings`) | The installed extension's settings with their values (stored, else the manifest's default). Sensitive settings and connection fields are never listed. 409 `EXTENSION_NOT_INSTALLED`. |
| `update_extension_settings` | `PATCH /extensions/{key}/settings` (`updateExtensionSettings`) | `{values: {key: value}}` (null: back to the default). 403 `EXTENSION_SETTING_SENSITIVE` for a sensitive setting or a connection field (details `values.<key>`; nothing is applied), 422 for an unknown key or a value that does not fit the setting's type or options, 409 `EXTENSION_NOT_INSTALLED`. Changes only `extension_installations.settings`: never the state, a price, a trial or a right. Audited as `extension.settings_updated` (`via: assistant` when the assistant made it, after the member approved its card; `via: mcp` from an MCP app). |

The assistant recommends and never installs, activates, buys, tries,
cancels or removes an extension; the one exception is the ready content
pack of §15.2 (every requirement active, the member's approval). The
system prompt says so, and no tool calls an operation that writes rights,
proformas or the plan (`TestAssistantCannotInstall`).

### 15.3 Activity

For a workspace on a catalogue plan, a moved feature is on exactly when its
extension is **active** (`entitlements.Plan.Extension`):

| State | Meaning |
|---|---|
| `active` | Installed, entitled, not paused, everything it requires active. |
| `not_installed` | The company has not installed it. |
| `not_entitled` | Installed, but neither the plan, a right, a grant nor an override gives it, or the company's override `false` takes it away. |
| `paused` | Installed and entitled, but the installation is paused (nothing pauses one yet; billing does in Stage 2). |
| `requires_inactive` | An extension it requires is not active. |

Without a catalogue plan (self-host, the default plan) there is no
extension system and the features decide as before. What an inactive
extension does: Public API keys and the gates answer 403
`EXTENSION_NOT_ACTIVE` (details: the feature, `extension`, `state`);
webhooks queue no deliveries and HTTP request steps fail; AI replies hand
over with the reason `extension_inactive`, and AI steps and "hand over to
the AI" steps fail; MCP refuses
connected apps; a pack's tools are withheld; the assistant's threads stay
readable but take no new message. Automation steps fail with
`extension_not_active` (the step's detail: `extension`, `state`): the steps
before ran, the run fails at the step without retries, the flow stays
active. Flows with such steps can still be saved. `GET /me` carries each
built-in's state in `tenant.plan.extensions`, and the panel's locks point to
the Market.

**Cache.** Plans with their extension states are cached 30 s per tenant
(`entitlements.DBProvider`). Install, uninstall and restore invalidate the
tenant in the API process only; worker processes (webhook fan-out, AI
replies, automation runs) follow within 30 s. The matrix is cached for every
tenant for the same 30 s: an SQL edit of `extension_plan_rules` shows within
30 s; the matrix editor (§15.5) calls `InvalidateAll`.

### 15.4 Existing workspaces: the hand-install report

Nothing installs a built-in on a company's behalf (spec §5.2): there is no
backfill and no consent written for anyone. After the release a workspace
on a catalogue plan has the moved features only once its owner installs
the extensions from the Market. The operator sees who needs what with

```sh
messora admin extensions-report [--tenant <id or slug>] [--json]
```

Without `--install` it runs on a read-only pool (every transaction read-only), changes nothing
and exits 0. Per workspace that is not deleted: the plan, whether it is a
partner (notification provider), and each built-in it has **not installed**
but uses, with the offer (`included`/`owned` install from the Market;
`purchasable`/`hidden` need a purchase or a right) and why:

| Because | Meaning |
|---|---|
| `plan_feature` | The feature was on before: the plan's frozen features, the company's overrides and its granted features, when it was usable then: the assistant on its own, a pack's flag with `mcp_server` or `ai_assistant` (a pack with neither was never usable), `mcp` with `mcp_server`. |
| `partner` | A notification provider; the Partner API needs `public-api`. |
| `http_flows`, `ai_flows` | Active flows with HTTP request steps, or with AI steps or a hand-over to the AI. |
| `ai_conversations` | Conversations in an AI mode. |
| `mcp_grants` | Connected MCP apps (live grants); `mcp` and the packs of their scopes. |
| `api_keys` | API keys used in the last 30 days. |
| `required_by:<key>` | Another listed extension cannot be installed without it. |

Usage counts are printed for every workspace. The report needs this
release's migrations, so it runs after `messora migrate`. To deploy the
release to an environment with real companies, follow the runbook at the
end of this section.

#### One-shot hand install (owner's answer O-2, 2026-12-22)

```sh
messora admin extensions-report --install [--tenant <id or slug>] [--json]        # dry run
messora admin extensions-report --install --yes [--tenant <id or slug>] [--json]  # installs
```

`--install` takes, per workspace, the built-ins the report lists:

- **Order:** each extension comes after the ones it `requires` (mcp before
  its packs and the assistant).
- **What installs:** the plan's offer must be `included` or `owned`.
- **What is left to the owner:** `purchasable` and `hidden` extensions,
  and anything that requires one of them, are printed as "needs the owner".
  They are never installed.

Without `--yes` it is a dry run: it reads on the read-only pool, prints the
plan and changes nothing. `--yes` alone, without `--install`, is a usage
error.

With `--yes` the command opens a second, writable pool. The report itself
is still read on the read-only one. Each install:

- goes through `extensions.Service.InstallIncluded`: the installations
  lock and the offer check, the same as the partner approval;
- writes **no consent row**: nobody accepted a privacy declaration;
- gets one platform audit entry: `extension.install`, the workspace as
  `tenant_id`, and `changes` = `extension`, `source: extensions-report`,
  `offer`, `because` (the report's reasons) and `operator` (the OS user
  and host that ran the command, `user@host`).

An extension whose requirement failed fails without being tried. After the
run the command drops its plan cache (`InvalidateAll`). Other processes
follow within their 30 s cache (§15.3).

The command prints a summary (installed, already installed, needs the
owner, failed). It exits non-zero only when an
install, an audit entry or a workspace read failed. It exits 0 when
the only items left need the owner. A second run
installs nothing more.

The installs and their audit entries are separate transactions (the
install is tenant work, the entry platform work). If only the audit entry
fails, the extension stays installed and what requires it still
installs. The step is flagged `audit_failed`, counts as a failure (non-zero
exit), and its note holds the whole entry as JSON so it can be written by
hand. A second run does not write it: the extension is installed by then.

#### Deploy runbook for this release

From the moment the new API and workers start until the hand install is
done, every workspace on a catalogue plan has the moved features locked.
The report and the install need this release's migrations, so they can
only run after `messora migrate`. In `docker-compose.yml` the API and the
workers start as soon as `messora-migrate` exits, so a normal deploy
always has a gap. Keep it short:

1. **Deploy at a quiet hour,** when few messages arrive.
2. **Right after migrate,** in the worker container
   (`docker compose exec messora-worker messora …`, with
   `-f docker-compose.dokploy.yml` on Dokploy), run the dry run, read it,
   then install:

   ```sh
   messora admin extensions-report --install         # dry run
   messora admin extensions-report --install --yes   # installs
   ```

   Other processes see the installs within 30 s (§15.3).
3. **Run the report again** (`messora admin extensions-report --install`).
   Only "needs the owner" items should remain. Send the owners what they must buy
   or ask for.

**What the gap loses, for good.** Installing the extensions afterwards
does not undo any of this:

- Webhook events in the gap are not sent. Nothing replays them later.
  Deliveries that were already queued keep going out.
- Automation runs that reach an HTTP request step or an AI step fail,
  without a retry. The failure notice is sent at most once per automation
  per hour.
- AI conversations that get a message are handed to people (reason
  `extension_inactive`). They stay with people after the install: hand
  them back to the AI by hand.
- API key and Partner API calls are refused with 403
  `EXTENSION_NOT_ACTIVE`. Notification providers cannot send in the gap.

Nothing is deleted, nothing retries in a loop, and no queue grows.

**The alternative: no gap.** Old code ignores the new tables and still
reads `plans.features`, which this release does not change. So the
migrations and the install can run while the old API and workers still
serve. Dokploy's Deploy button cannot do this, because it recreates
everything at once. It works by hand in a shell on the host, in the
compose project's directory, once that directory has the new release:

```sh
F="-f docker-compose.dokploy.yml"
# The new image. Built locally:
docker compose $F build messora-init
# or, with published images: set MESSORA_VERSION to the new tag in .env, then
docker compose $F pull messora-migrate
# Migrate and install with the new image; the running containers keep the old one.
docker compose $F run --rm --no-deps messora-migrate
docker compose $F run --rm --no-deps messora-migrate admin extensions-report --install
docker compose $F run --rm --no-deps messora-migrate admin extensions-report --install --yes
```

Then deploy as usual. `messora-migrate` finds nothing to apply, and the new
API and workers start with the extensions already installed. Step 1 (the
switches) still comes first. Without real companies (only test
companies), accepting the gap is fine too.

### 15.5 Prices, trials and the matrix editor (admin)

Spec §5.3–5.6. The platform admin sets, per extension, on
`PATCH /platform/extensions/{key}` (migration 00129, columns of
`extension_settings`):

- `pricing` — replaced as a whole: `model` `free` | `one_time` |
  `subscription`; `price_month_cents` (required for a subscription),
  `price_year_cents` (NULL = ten monthly prices), `price_once_cents`
  (required for one-time). US cents; Turkish companies pay them in TL at
  `try_price_rates`, as the plans do. A missing amount is a 422.
- `trial_days` — 0 to 60, once per company and extension; a free extension
  has none: setting the price to free clears it, free with a trial is a
  422.

The manifest's `pricing` only names the models; the amounts live here.
The admin's `model` is the source of truth (also for the default offer of a
plan without a matrix row: free → included). The manifest only seeds the
settings row when an extension is first published (its model and longest
trial; migration 00130 seeded the rows no admin had touched). Making a free
extension paid first writes an explicit `included` cell for every plan that
included it only by default, so no company loses it mid-period; taking it
out of such a plan is then a matrix edit with its grace rights. Buying is in
docs/BILLING.md "Extensions".

`PATCH /platform/plans/{key}/extensions` sets cells of the plan's matrix
row (`{"rules": {"<extension>": "included" | "purchasable" | "hidden"}}`).
An extension cannot be included where an extension it requires is hidden
(422 on `rules.<key>`). The edit drops every cached plan
(`DBProvider.InvalidateAll`) and is recorded in the platform audit log
(`platform.plan_extensions`).

Taking an extension out of a plan (included → purchasable or hidden): a
downgrade keeps a paid period to its end; without one it applies at once.
Every company on the plan with the extension installed and a current period
gets a right with source `grace` until that period ends — the later of
`period_end` and a past-due company's `grace_ends_at`, or the end of
Messora's trial for a company on trial — unless a right already reaches
that far. The grace right is recorded in the company's own audit log
(`extension.grace`). The answer's `grace` counts, per extension, the rights
`granted` and the companies it applied to at once (`applied_now`). Edits of
one plan are serialised (an advisory lock per plan). The editor reads the
live manifest version, as the entitlements do. The notice to those
companies comes with the downgrade notices (Stage 2, Task 2.3).

`GET /platform/plans/{key}/extensions` returns the plan's row as the
companies see it: every published extension, the stored cell or the
manifest's default. The admin panel's plan page edits it (tab
"Extensions": rows grouped by package, a sub-extension indented under its
main, `included` disabled while a requirement is hidden; hiding a main moves
its included sub-extensions to purchasable in the draft) and shows the
`grace` counts after saving. `PlatformExtension` carries `requires` and
`package` for that grouping.

Per-company override (spec §5.1): `POST /platform/tenants/{id}/extension-rights`
(`extension`, optional `ends_at` in the future, `reason` 3–500) gives one
company a right of source `admin` from now, whatever its plan offers.
`GET` on the same path lists the company's rights of every source (newest
first, 200 at most); `DELETE …/extension-rights/{rightId}` with a `reason`
ends a running `admin` right now (the row stays; other sources are
billing's and answer 404). Both writes drop the company's cached plan
(`DBProvider.Invalidate`) and are recorded in the platform audit log
(`tenant.extension_grant`, `tenant.extension_revoke`) and the company's own
(`extension.admin_grant`, `extension.admin_revoke`) with the reason. The
company page's Billing tab shows the rights and the form.

### 15.6 Packages, requirements and state hooks

A built-in can belong to a **package** (`package: <key>` in its manifest;
the Market shows the members together) and **require** other extensions
(`requires: [<key>, …]`). The core enforces both directions:

- installing an extension whose requirement is not active is refused (409
  `EXTENSION_REQUIRES`), and an installed one whose requirement stops being active is in the state
  `requires_inactive` (its gate answers 403 `EXTENSION_NOT_ACTIVE`);
- uninstalling an extension that installed extensions require answers 409
  `EXTENSION_HAS_DEPENDENTS` with `details.dependents` (uninstall them
  first).

The Departmanlar package (`departments` with `departments-tickets`,
`departments-notes` and `departments-sla`, all requiring `departments`)
is the first one; see docs/DEPARTMENTS.md.

Modules that must act when an extension is installed or uninstalled
register a **state hook** at startup:

```go
ext.OnStateChange("departments", func(ctx context.Context, tx pgx.Tx, active bool) error {
	// runs inside the install or uninstall transaction, in registration order
	return nil
})
```

Hooks run in the transaction that changes the state, so a failing hook
rolls the change back. They never delete data (uninstalling keeps every
row); typical work is enqueueing a task (Departments releases conversations
waiting for routing and backfills on reinstall; SLA pauses and resumes its
clocks). Hooks are per `extensions.Service` instance, so an app built
again (tests) does not stack them.
