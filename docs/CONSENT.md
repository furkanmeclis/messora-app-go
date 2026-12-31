# Subscription, consent and send blocking

> Phase 16C P1. Code: `apps/backend/internal/modules/consent` (rules, keywords, settings),
> `apps/backend/internal/modules/messaging` (send path, keywords on inbound messages,
> Meta signals), `apps/backend/internal/modules/campaigns/consent.go` (materialisation and
> preflight).

İYS (the Turkish commercial message registry, planned) scope follows the recipient (a +90
number and a marketing template), not the company region (`tenants.country`): the region
never widens or narrows it (`docs/superpowers/plans/2026-12-13-iys-extension.md`).

## Consent per category

Every contact has a consent status for two categories:

| Category | Covers |
|---|---|
| `marketing` | marketing templates (campaigns, API, automations) |
| `service` | utility and authentication templates, and replies inside the customer service window |

Statuses: `opted_in`, `unknown` (every contact starts here), `opt_out_requested`
(the customer asked to stop in their own words; an agent confirms),
`opted_out`, `resubscribed`. Each category keeps when it last changed, where
the change came from (`source`) and why (`reason`).

Two flags come from Meta and are kept apart from the business's own consent:

- **`meta_marketing_stopped_at`** — the customer chose *Stop* for this
  business's marketing in WhatsApp (`user_preferences` webhook, or error
  `131050` on a marketing message). *Resume* clears it. It never changes the
  contact's own marketing consent: a customer who opted out with the business
  stays opted out after resuming in WhatsApp.
- **`undeliverable_at`** (+ `undeliverable_code`) — Meta could not deliver to
  the number (`131026`). The next window-opening message from the number
  clears it.

**Legacy `opted_out`.** `opted_out_at` / `opted_out` mean "opted out of
everything": they are set exactly when both categories are `opted_out`.
`POST /contacts/{id}/consent` with `kind: opt_out | opt_in` and the bulk
`opt_out` / `opt_in` actions set both categories, as before, unless the bulk
action names a `category` (the panel's bulk opt-in is for marketing only). The
bulk `opt_in` never touches a refusal of the categories it is for: contacts
with `opted_out_at`, `opt_out_requested` or `opted_out` there, or, for
marketing, a stop in WhatsApp are left as they are, counted in
`skipped_opted_out` and named in `skipped_contacts` (contacts taken over from
a phone start `opted_out`, so they count too). Their consent is changed one by
one on the contact's page, where the panel asks for the reason. A bulk change stores its optional `note` as the reason;
the panel requires one for `opt_in`. Contacts that
were opted out before this release were migrated to both categories
`opted_out`. A row whose `opted_out_at` is set counts as opted out of both
categories whatever its category columns say.

Every change is appended to `consent_events` (kind, category — `NULL` for
both —, resulting status, source, note, actor). Sources: `imported_from_phone`
(a new contact from the address book or chats of a coexistence number: both
categories start `opted_out`; contacts that exist keep theirs), `manual`, `bulk`,
`api`, `import`, `keyword`, `meta_user_preferences`, `meta_error`,
`automation`, `inbound`. A contact import can carry marketing consent in a
column (yes/no in the panel's languages): "no" always counts, "yes" never
overrules a refusal of the person. Changes made in the panel or through the API are
also written to the audit log (`contact.opt_out`, `contact.opt_in`,
`contact.consent`, `contact.bulk_opt_out` …). History:
`GET /contacts/{id}/consent-events`.

**Merging.** When two contacts are merged (by hand, `POST
/contacts/{id}/merge`, or for an identity conflict) the stricter status of
each category stays.

### Erased contacts

Erasing a contact (or emptying the trash) also takes the number out of the
recipient lists of the campaigns it was in: the recipient row stays without a
number, so the totals do not change (the recount keeps the message counters of
such a campaign, as the messages are gone). What the person had refused must survive,
or the next import would write to them again: `erased_opt_outs` keeps a digest
of the number per workspace with the refused categories and WhatsApp's own
"Stop", nothing else. A contact that gets this number, whatever creates it (a
form, an import, the API, a message, a number change), starts with the refusal
and the entry is gone; the consent can then be changed like any other. A
contact taken over from a phone refused nothing, so nothing is kept for it.

## The rules (`consent.Decide`)

`Decide(contact consent, message category, company policy)` returns
`allow`, `warn(reason)` or `block(reason, hard)`. The message category is the
template's category from the template record (`MARKETING` → marketing,
`UTILITY` → utility, `AUTHENTICATION` → authentication, anything else →
marketing); a non-template message is `service`.

| Message | Block (hard, never overridable) | Block (company / pending) | Warn | Allow |
|---|---|---|---|---|
| any | number undeliverable | | | |
| marketing | marketing `opted_out`; stopped in WhatsApp | `opt_out_requested`; `unknown`, unless it was deliberately included and the company allows that (see below) | `unknown`, when included | `opted_in`, `resubscribed` |
| utility, authentication | service `opted_out` | | service `opt_out_requested` | otherwise |
| service (reply in the window) | service `opted_out`, unless the customer wrote again after opting out | | service `opt_out_requested`; replying after an opt-out | otherwise |

- Hard blocks apply to every path: campaigns, `POST /messages`, inbox
  replies and automations. Nothing (no setting, API flag or automation)
  overrides them.
- A marketing opt-out (e.g. the customer wrote "İPTAL") does not stop
  utility templates or replies; a full opt-out stops everything
  business-initiated. A customer who writes again after a full opt-out may
  be answered in that conversation (the message opened a new window); the
  decision is a warning, not a block.
- **Marketing goes to people with recorded consent by default**, for every
  company. Contacts whose consent is unknown (every contact starts so) are
  skipped unless the sender deliberately includes them:

  | Path | How unknown consent is included |
  |---|---|
  | campaign | `audience.include_unknown_consent`; the wizard's review step asks and names the number |
  | automation, `send_template` | the step's `include_unknown_consent` |
  | API key, partner API | `include_unknown_consent` in the request, otherwise 422 `CONSENT_UNKNOWN` |
  | a member writing one message by hand | nothing to set: one person, chosen on purpose; the panel warns |

  An older draft with `audience.consented_only: true` keeps its meaning. İYS
  ONAY is not recorded consent (IYS.md).
- **Company policy** (Settings → Subscription & consent,
  `unknown_marketing`): `allow` (default) lets a sender include them as
  above; `block` never does, whatever a request says.

Blocked sends answer `422` with a code per reason: `CONTACT_OPTED_OUT`,
`MARKETING_STOPPED`, `CONTACT_UNDELIVERABLE`, `OPT_OUT_REQUESTED`,
`CONSENT_UNKNOWN`. Automation steps that are refused are recorded as
`skipped` with that code.

### The Turkish rule (İYS)

After `Decide` allowed a marketing message to a `+90` number,
`consent.DecideTurkey` applies the İYS rule through the `MarketingGuard`
the İYS module installs: RET in İYS is a hard block (`iys_ret`, 422
`IYS_REFUSED`), no İYS record is a warning (`iys_unknown`), a failed lookup
blocks (`iys_unavailable`, 503; campaigns pause) and, when the platform
requires İYS and the company has no extension, only contacts with recorded
marketing consent are sent to (`iys_required`, 409
`IYS_EXTENSION_REQUIRED`; campaigns skip them as `iys_no_consent`). Other
numbers and non-marketing messages are never affected. See
[IYS.md](IYS.md).

### Where the rules run

1. **Queueing** (`messaging.QueueTx`): API, inbox and automation messages.
2. **Campaign materialisation and dispatch**: blocked recipients become
   `skipped` with the reason as `skip_reason` (`opted_out`,
   `meta_marketing_stopped`, `undeliverable`, `opt_out_requested`,
   `consent_unknown`). After consent comes the address: a contact without
   a phone is skipped with `authentication_needs_phone` (one-time code
   templates go to phone numbers only) or `no_whatsapp_id` (the sending
   number has no WhatsApp user id of them); see WHATSAPP.md.
3. **Right before Meta is called** (`messaging.Send`, after the claim): a
   contact who opted out after the message was queued is not sent to, nor is
   one with unknown consent when the company policy is `block` by then. The
   message becomes `skipped` with `failure_class = blocked_by_consent` and
   the reason in `error_code`.

### Preflight

`POST /campaigns/preflight` (`campaigns.create`) counts an audience for a
template without storing anything: `total`, `eligible` (including warned),
`warned`, `blocked`, `hard_blocked`, the reasons, and `unknown_consent`: the
people whom only their unknown consent keeps out, or who are in because they
were included. The campaign wizard shows the number with the choice on the
review step and once more in the confirmation before the start.

## Keywords on inbound messages

Text (and quick-reply button) messages are normalised — case folded with
both Turkish i's (`İ I ı i` → `i`), Turkish letters without marks
(`ç ğ ö ş ü` → `c g o s u`), other accents dropped, punctuation and emoji removed, spaces collapsed
— and matched against the company's lists:

| List | Default | Match | Effect |
|---|---|---|---|
| Stop words | `İPTAL`, `STOP`, `DUR`, `ABONELİKTEN ÇIK`, `UNSUBSCRIBE` | the whole message | marketing → `opted_out` at once; optional confirmation reply |
| Opt-out request phrases | `mesaj istemiyorum`, `bana tekrar yazmayın`, `artık mesaj almak istemiyorum`, `abonelikten çıkmak istiyorum`, … | anywhere, on word boundaries (messages up to 300 characters) | marketing → `opt_out_requested`; the assignee (or every owner and admin) gets a `notification.created` event on their personal channel |
| Resubscribe words | `BAŞLAT`, `START`, `ABONE OL` | the whole message | marketing (and service, if it was opted out) → `resubscribed`; optional confirmation reply |

Besides the company's request phrases, the usual ways of asking to stop count as
an opt-out request in all six panel languages, whatever the company's language
and lists ("yazmayın", "bir daha mesaj atmayın", "mesaj gelmesin", "mesaj atmayı
bırakın", "stop messaging me", "schreiben Sie mir nicht mehr", …;
`consent/requests.go`). They have to be about messages to the writer: "don't
send the blue one" and "toplu mesaj gönderme" (bulk messaging, a noun) are
ordinary messages, and so is a question how something is set up. A person
confirms, as for every request. Who asked before the patterns
came is recorded once per workspace (task `whatsapp:past_opt_out_requests`,
queued by migration 00406): marketing → `opt_out_requested`, service unchanged,
so service templates still go. The last request counts, unless a resubscribe
word or a decision about that person followed; an import or a bulk change is no
such decision. Nobody is written to or notified and no automation starts.

These defaults are for companies working in Turkish or English. One working
in German, French, Italian or Spanish starts with words of its language
(`STOPP`, `ABMELDEN`; `ARRÊT`; `DISISCRIVIMI`; `BAJA`, …) next to `STOP`,
`UNSUBSCRIBE` and `START`.

Each match is recorded in the conversation's history (`opted_out`,
`opt_out_requested`, `resubscribed`) and raises the automation trigger
`subscription_request` (option `subscription`: `stop`, `request`, `resume`,
or any). The confirmation reply (a text per panel language, sent in the
workspace's default language) is a service message inside the window the
customer's own message opened; it is never sent when turned off, and a
refusal never undoes the consent change.

Settings: `GET/PUT /settings/consent` (`settings.read` / `settings.update`,
audited as `settings.consent_update`).

## Meta errors

| Code | Meaning | Message | Contact |
|---|---|---|---|
| `131050` | the customer stopped marketing from this business | `failed`, `user_stopped_marketing` | `meta_marketing_stopped_at` (marketing messages only) |
| `131026` | undeliverable | `failed`, `undeliverable` | `undeliverable_at` |
| `131049` | withheld for ecosystem health (per-user marketing limit) | campaigns: `failed`, `ecosystem_limit`, and the recipient gets a new message as the campaign's plan says; others: `deferred` until `next_attempt_at` (≥ 24 h), then retried; `failed`, `ecosystem_limit` after three attempts | — |

Both synchronous refusals and failed status webhooks are handled. A `131049`
for a campaign message is recorded as `failed` / `ecosystem_limit` in both
cases; while its campaign is still running or paused, the recipient gets a new
message at least 24 hours later, when and how often the campaign's plan says
(consent and İYS are checked again then, three attempts per recipient at most;
see [CAMPAIGN_ANALYTICS.md](CAMPAIGN_ANALYTICS.md#planning-the-later-tries)).
People who wait do not count in the campaign's in-flight window; the campaign
completes only once they are sent to or given up, ticking once a minute
meanwhile. Otherwise the "previous campaign's unreached customers" audience
can target them. Any other message (automations, the API, the inbox) is
`deferred` and retried itself; the campaign reaper re-queues those whose retry
task was lost.

`messages.failure_class` says why a message ended failed, skipped or
cancelled: `rejected_by_meta`, `temporary` (gave up after repeated temporary
errors), `permanent` (not a Meta refusal: account, payload),
`user_stopped_marketing`, `undeliverable`, `ecosystem_limit`,
`blocked_by_consent`, `cancelled`.
