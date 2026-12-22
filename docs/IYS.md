# İYS (İleti Yönetim Sistemi)

İYS support ships as the free built-in extension `iys` (`extensions/iys/`).
This page is the engineering reference: the scope rule, how enforcement
works, the integrators Messora talks to, what is stored and what is not done.
Design: `docs/superpowers/specs/2026-12-13-iys-extension-design.md`; plan:
`docs/superpowers/plans/2026-12-13-iys-extension.md`.

Nothing in this document is legal advice. Copy never says a company is
"compliant": Messora checks and records, the sending business stays
responsible for having consent.

> **To verify before enabling.** The platform switch "İYS required" is
> **off** by default. Before a platform admin turns it on, or before a
> company is told the integrator path is ready, every item marked
> **UNVERIFIED** below must be confirmed against the live API of the
> integrator (with a sandbox or test account) and the legal readings must be
> confirmed with İYS or counsel.

## 1. Scope rule

- In scope: a contact whose `phone_e164` starts with `+90` **and** a
  marketing message (`consent.MessageCategory(t.Category) == consent.Marketing`;
  unknown template categories count as marketing).
- Out of scope: contacts without a phone (username/BSUID only), non-+90
  numbers, UTILITY and AUTHENTICATION templates, replies inside the customer
  service window.
- The company's region never widens or narrows the rule.

## 2. Enforcement

`consent.DecideTurkey` runs after `consent.Decide` allowed a message, only for
in-scope recipients:

| İYS extension | Requirement | Contact | İYS status | Result |
|---|---|---|---|---|
| active and configured | any | any | RET | hard block `iys_ret` (422 `IYS_REFUSED`) |
| active and configured | any | any | none on record | allow, warning `iys_unknown` |
| active and configured | any | any | ONAY | allow (ONAY is a hint, not WhatsApp consent) |
| active and configured | any | any | lookup failed, nothing fresh | block `iys_unavailable` (503 `IYS_UNAVAILABLE`, campaigns pause) |
| not active | on | marketing consent opted_in/resubscribed | – | allow |
| not active | on | anything else | – | block `iys_required` (409 `IYS_EXTENSION_REQUIRED`) |
| not active | off | any | – | allow |

- The requirement = platform switch (`platform_settings` key `iys`,
  `{"required": bool}`, default off) and the company is not in
  `iys_exemptions`. Only platform admins change either; every change is in
  the platform audit log, exemptions also in the company's audit log.
- An İYS outage is never consent: a number whose status could not be looked
  up is not sent.
- The status cache is used for 24 hours; older statuses are fetched again
  before queueing. The last check before Meta (`recheckConsent`) uses the
  cache only.

## 3. Integrators (Task 1 findings, 2026-12-22)

Messora is **not** an İYS integrator. Each company connects through the
integrator it already works with, or (large brands) its own İYS API user.
All three clients sit behind `internal/modules/iys/provider.Provider`; the
fake server `provider/iysfake` speaks the shapes recorded in
`provider/iysfake/testdata/`.

### 3.1 İleti Merkezi — verified from public docs

Source: iletimerkezi.com/en/docs/api (`overview`, `iys-register`,
`iys-check`, read 2026-12-22).

- Base URL `https://api.iletimerkezi.com`, prefix `/v1`, every call `POST`
  with `Content-Type: application/json`.
- Authentication: `request.authentication.{key, hash}` in the body. Both
  values are issued by the panel (Settings › Security › API Access); API
  access must be switched on under Settings › Security › Access Permissions
  ("Allow API access"). An optional static-IP allow list answers 401 for
  other IPs — companies that use it must allow Messora's egress IPs.
- **Consent create**: `POST /v1/consent/create/json`, body
  `request.consent.{brandCode, list[]}`, each item
  `{recipient, recipientType (BIREYSEL|TACIR), type (MESAJ|EPOSTA|ARAMA), status (ONAY|RET), source (HS_*), consentDate "YYYY-MM-DD HH:MM:SS" Istanbul time}`.
  1–5,000 items, atomic (one invalid item rejects the batch). `consentDate`
  at most 3 days old — which matches the three-day reporting rule.
  A 200 means accepted and queued, not yet in İYS.
- **Consent check**: `POST /v1/consent/show/json`, body
  `request.consent.{brandCode, recipient, recipientType, type}` — **one
  recipient per request** (no list). Response
  `response.consent.{status, source, consentDate, …}`; the latest record wins.
  **No record** answers status code 422, the same code as validation errors;
  the client treats "422 without `consent.status`" as no record (NONE).
  UNVERIFIED: whether a malformed request can also come back as 422 without
  `consent` (it would then be read as NONE); Messora only sends +90 E.164
  numbers and fixed enums, so this is unlikely.
- Error codes: 401 auth (or API access off / IP not allowed), 403 no active
  İYS subscription or brand code, 405 monthly quota, 422 validation, 475
  more than 5,000 items. No published rate limit for these endpoints
  ("fair use"); the client backs off on 429/5xx.
- No sandbox (İleti Merkezi documents test patterns only). No push of
  İYS-side changes found: statuses are refreshed by checks.
- No published "connection test" endpoint for İYS; the client checks a
  harmless number via consent check (any 200/422 = credentials work, 401/403
  = not).

### 3.2 NetGSM — partly verified (UNVERIFIED parts marked)

NetGSM's own documentation page is rendered client-side and could not be
read; the shapes below come from maintained open-source clients
(`tarfin-labs/netgsm` PHP, `siberfx/netgsm`) and must be confirmed with
NetGSM before enabling.

- Base URL `https://api.netgsm.com.tr`. Body
  `{"header": {"username", "password", "brandCode"}, "body": {"data": [...]}}`,
  JSON, `POST`.
- **Address add**: `POST /iys/add`, items
  `{refid?, type, source, recipient, status, consentDate, recipientType, retailerCode?, retailerAccess?}`.
  Response `{"code": "0", "error": "false", "uid": "…"}`; a bulk request may
  add `erroritem` keyed by item index. UNVERIFIED: the batch limit (the
  client uses 1,000).
- **Search**: `POST /iys/search`, item `{type, recipient, recipientType, refid?}`
  → `{"code":"0", "query": {status, source, consentDate, …}}`; **no record**
  is `{"code": "50", "error": "Kayıt bulunamadi."}`. UNVERIFIED: whether
  search takes more than one item per request (the client sends one).
- UNVERIFIED: authentication error codes (the client treats codes 30/40/
  70 and HTTP 401/403 as authentication errors, as NetGSM's SMS API does).
- **Consent-change webhook**: NetGSM advertises a consent-change callback
  but its format and any signature are **not publicly documented**.
  Messora's endpoint `POST /webhooks/iys/netgsm/{token}` therefore
  authenticates by the per-company random token in the URL (sealed in
  `iys_settings`) and accepts the same item shape as search
  (`{recipient, type, status, recipientType, consentDate}` or a list of
  them). UNVERIFIED in full; confirm with NetGSM.

### 3.3 Direct İYS — partly verified

İYS's API documentation (apidocs.iys.org.tr) is rendered client-side and
could not be read. Paths below come from the open-source Go client
`github.com/icobani/iys` (module proxy, 2021).

- Base URLs: production `https://api.iys.org.tr`, sandbox
  `https://api.sandbox.iys.org.tr`.
- Token: `POST /oauth2/token` JSON `{username, password, grant_type: "password"}`
  → `{access_token, refresh_token, token_type, expires_in, refresh_expires_in}`.
- Consent add: `POST /sps/{iysCode}/brands/{brandCode}/consents` with a
  bearer token, body `{recipient, recipientType, type, source, status, consentDate}`
  → `{transactionId, creationDate}`.
- UNVERIFIED: status query `POST /sps/{iysCode}/brands/{brandCode}/consents/status`
  with `{recipient, recipientType, type}`; "no record" as HTTP 404. The
  refusal status is `RET` (the Go client spells it `RED`, which is believed
  to be a mistake in that client).
- Access requires a contract with the İYS operator (see §4).

## 4. Legal readings (checked 2026-12-22, not legal advice)

- **Integrator path (option a) is lawful.** Tebliğ "Ticari Elektronik İleti
  Yönetim Sistemi Entegratörleri Hakkında Tebliğ" (RG 32666, 18.09.2024)
  Art. 7: the service provider may record consents in İYS itself **or
  through integrators**. A company using its own licensed integrator (İleti
  Merkezi, NetGSM, …) with its own credentials is that path; Messora only
  forwards the company's instruction to the company's integrator and does not
  keep a consent register in İYS for anybody. The plan continues.
- **Messora as an unlicensed integrator.** The risk named in the spec
  (Art. 7(1)) applies if Messora itself recorded consents in İYS for brands.
  It does not: it never holds an İYS integrator account, and every İYS call
  goes out under the company's own credentials and brand code. UNVERIFIED with
  İYS; confirm before enabling.
- **250,000-address threshold for direct access.** Only a secondary source
  (a blog) states it; no official İYS or Resmî Gazete text confirming it was
  found. Treat as **UNVERIFIED**; the direct option is shown as "advanced,
  for brands with their own İYS API contract" without a number.
- Law 6563 Art. 6 and the Regulation still apply to the sender; Messora
  must honour opt-outs, keep records and not knowingly send unlawful
  messages, which the core consent rules already do.

## 5. Data stored

- `iys_settings` (tenant, forced RLS): provider, İYS and brand codes, sender
  identity (trade name and MERSİS, or the sole trader's name and sealed
  TCKN), recipient type, report mode, who is notified, sealed integrator
  credentials (`crypto.Sealer`, associated data `iys.credentials`) and a
  non-secret hint, the sealed NetGSM webhook token, `verified_at`.
- `iys_statuses` (tenant): the last İYS MESAJ/ARAMA status per +90 number and
  when it was checked.
- `iys_reports` (tenant): opt-outs to report to İYS as MESAJ RET.
- `iys_exemptions` (platform): companies the platform admin exempted, with a
  reason.

Nothing is deleted on uninstall, pause or lapse. Credentials are never
returned by the API, never in audit `Changes`, never logged.

## 6. Report deadline

A WhatsApp opt-out of a +90 contact is queued with `due_at` three business
days later (Monday–Friday, `Europe/Istanbul`, minus `iys.Holidays`).
Automatic mode sends it; approval mode waits for a member and escalates one
business day before `due_at` (one `iys.report_due` per report). A failed
send is retried after 5 and 30 minutes; after the third failure the report
is `failed` and `iys.report_failed` goes out once. Approving a failed report
queues it again; cancelling needs a reason. Report mode "off" stores no
report, but the `iys.opt_out` notification still goes out. `iys.Holidays` must be extended every
year; a test fails from 1 December when the next year is missing.

## 7. API, panel and app

Tenant API (`iys.read` / `iys.manage`; excluded from MCP and the assistant):

| Endpoint | What |
|---|---|
| `GET /iys/status` | extension state, requirement, exemption, verified, report counts, `suggested` (the company has +90 contacts and no extension) |
| `GET/PUT /iys/settings`, `POST /iys/settings/test` | settings without secrets (credential hint only), connection test |
| `GET /iys/reports`, `POST /iys/reports/{id}/approve`, `…/cancel` | opt-out reports, keyset paging |
| `GET /iys/templates` | hints on MARKETING templates (APPROVED and PENDING): `missing_trade_name`, `missing_mersis`, `missing_opt_out`, `missing_contact`; nothing is blocked |
| `GET /iys/evidence?from&to` | CSV of consent evidence for at most 366 days, never credentials; audited `iys.evidence_export` |
| `POST /iys/gate-choices` | the choice made in the campaign dialog with its text version (`consented_only`, `install`, `dismissed`), audited |

Platform API (platform admins): `GET/PUT /platform/iys` (the switch, with a
reason), `GET /platform/iys/exemptions`, `PUT/DELETE
/platform/tenants/{id}/iys-exemption` (reason required; DELETE takes
`?reason=`).

NetGSM pushes status changes to `POST /webhooks/netgsm/iys/<tenant>.<token>`;
an unknown or wrong token answers 404. A change updates `iys_statuses` only
(source `webhook`).

- Panel: Settings › İYS (connection, report mode, reports, template checks,
  evidence; shown only when the extension is installed), the campaign
  preflight block with "Send only to people who consented"
  (`audience.consented_only`), the gate dialog with exactly two choices,
  the Market detail's "Open İYS settings", a recommendation when
  `suggested`. Platform admin: Settings › İYS (switch and exemptions) and
  the company page's İYS card.
- Phone app: the campaign review shows the İYS counts and the
  consented-only choice; a start refused with `IYS_EXTENSION_REQUIRED`
  opens the same two choices ("Open İYS in the Market" goes to
  `/market/iys`). Store app 1.0.1 shows the 409 as a readable error and
  the new pause reason as "other".
- Notifications (category `compliance`): `iys.opt_out`, `iys.report_due`,
  `iys.report_failed`, `iys.connection_failed`; all link to
  `/settings/iys` or `/settings/iys#reports`.
- Partner API sends go through `messaging.QueueTx`, so the same rule
  applies to them (409 `IYS_EXTENSION_REQUIRED`).

## 8. What is not done

- Messora does not obtain consent for a company and does not make a company
  compliant on its own.
- WhatsApp consent cannot be registered in İYS (İYS has no WhatsApp channel);
  İYS ONAY is a hint, never WhatsApp consent.
- İYS-side changes update only the status cache, never the contact's own
  consent.
- No preset templates, no automations.
