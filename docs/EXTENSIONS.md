# Extensions

Design for the Messora Market's technical base: how an extension is
described, shipped, run, isolated, monitored and surfaced inside the main
app. Status: **design, nothing built yet**. Product context: the market
proposal (sector packs, Twenty CRM, open-source integrations, application
programme, badges, reviews).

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

`staging-images.yml` gets a sixth image, `messora-extensions`, tagged
`main-<sha>` like the others. Compose and the Dokploy template get one
service, `extensions`, with `EXTENSIONS_CONCURRENCY`, its own health check
and the same `DATABASE_URL`, `REDIS_URL`, `APP_ENCRYPTION_KEY`.

### 3.2 Publishing the registry

At start the service validates every folder against the schemas and
upserts it into `extension_versions` (key, version, content hash, manifest,
privacy, locales, guides, asset URLs). Assets go to the public bucket under
`extensions/<key>/<version>/`. A version is immutable once published; a
changed folder needs a new version (CI enforces). The API and the panel
read only these tables. A manifest may declare `requires_messora: ">=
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
```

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
| `contact_cards` | Conversation sidebar and contact page | A small card from the third party (company, deal stage, last order), read from synced data |
| `timeline` | Contact and conversation timeline | Events from the third party ("deal moved to Won", "order shipped") |
| `automation_triggers` | Automation editor, trigger list | Events that can start an automation ("Twenty: opportunity stage changed") |
| `automation_actions` | Automation editor, step list | Steps that act in the third party ("Twenty: create task") |
| `template_variables` | Template and campaign variables | Fields from the third party usable as `{{twenty.company.name}}` |
| `settings` | The installation's settings page | A declarative form (fields, field mapping, toggles) |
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
The API answers from `extension_records` (synced company, deal stage,
owner), never from Twenty live. Stale data shows its sync time.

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

## 8. Database (outline, one migration later)

| Table | Scope | Purpose |
|---|---|---|
| `extension_versions` | platform | the published registry (manifest, privacy, locales, guides, hash, published_at, state) |
| `extension_settings` | platform | admin overrides: enabled, rollout (all / list of workspaces / percentage), featured, prices |
| `extension_installations` | tenant (RLS) | workspace, key, version, status, installed by/at, settings (non-secret), paused |
| `extension_credentials` | tenant (RLS) | sealed secrets per installation and field |
| `extension_consents` | tenant (RLS) | privacy declaration accepted: version, text hash, member, time, IP |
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

1. Registry format, schemas, CI validation, Twenty's folder (this PR: files only).
2. Tables, `messora-extensions` binary and image, publishing, installation,
   credentials, tokens, health and errors, platform admin pages.
3. Extension points: settings, contact cards, timeline, audience sources.
4. Twenty runtime (sync, audience, cards, automation trigger/action).
5. Market screens on top (catalogue, install flow with the privacy
   declaration), then the website pages.

Open questions: see the PR description.
