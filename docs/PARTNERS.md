# Notification providers (Partner API)

A provider is a software company (for example an accounting package) that
sends WhatsApp notifications to its own customers through Messora, from its
own number and under its own name. Its customers are **sub-customers**:
records inside the provider's workspace, not workspaces of their own. The
provider gives each sub-customer **credits** that expire, and each send of a
template costs the sub-customer credits from the provider's **tariff**.
Phase 20 (docs/PHASE-20.md): P1 is the foundation (admission, customers,
ledger, tariff); P2 adds the number's notification mode, credit-checked
sending, settlement, webhook events, reply attribution and opt-outs; P3
usage reports, the panel screens and the public Partner API section of the
documentation.

Code: `apps/backend/internal/modules/partners` (applications, customers,
ledger, tariff, the expiry job; P2: `sending.go`, `compose.go`,
`attribution.go`, `optouts.go`, `numbers.go`, `lowcredit.go`, `events.go`;
P3: `usage.go`, `report.go`, the release in `jobs.go`),
the hooks in `internal/modules/messaging` (`PartnerHooks`), migrations
`00080`–`00083`, `00085`–`00088` and `00090`, queries
`apps/backend/queries/app/partners.sql` and `partner_usage.sql`, admin page
`apps/web/src/app/platform-admin/(console)/providers`, website page
`apps/website/src/views/Providers.astro` (`/provider-programme`,
`/en/provider-programme`). The Partner API has a reference of its own at `/docs/partner` (apps/docs),
built from its own document (`GET /api/v1/partner/openapi.json`, the
operations of the `partner-*` tags plus `GET /api-keys/whoami`, grouped by
`apidocs.PartnerTagGroups`; the main document at `/api/v1/openapi.json` and
the reference at `/docs/api` leave them out). It opens with an introduction
(`apps/backend/internal/platform/apidocs/partner_intro.md`) and guides
(`apps/docs/src/content/partner-guides.ts`, `/docs/partner/guides/…`:
onboarding, credits, sending, webhook events, usage, error codes) before
the generated pages (Customers & credits, Sending, Events, Reporting,
Setup). The old addresses `/docs/api/partner-api/…` redirect there.

## Admission

Provider workspaces are opened only through an application.

1. The website's form (`provider` in `apps/website/server/forms-spec.mjs`)
   keeps the site's honeypot, time trap, origin check and per-address limit,
   then its server posts the application to the public operation
   `POST /api/v1/partner-applications` (`x-messora-public`; the client
   address travels in `X-Forwarded-For`, `PARTNER_API_URL` names the API).
   The API limits it again: 10 an hour per client address, 3 a day per
   applicant address. An address with an open application gets that
   application's reference (`PA-XXXXXXXX`) back and nothing is sent twice.
2. The applicant gets the "received" e-mail. The platform admins are not
   e-mailed: new applications wait in **Providers** in the admin panel.
3. A platform admin approves or rejects (`/platform/partner-applications`).
   - **Approve** takes a plan that is active and includes the `partner`
     and `public_api` features (providers work through API keys), and a
     workspace: `new` opens one named after the company (the
     same path as the admin's "new company": a free internal slug, the
     runtime trial, the owner invited by e-mail, the invitation link shown
     once) or `existing` enables a workspace the applicant's account
     already owns (`owned_workspaces` of the detail). The plan is assigned
     through the plans module (both audit logs). The application row is
     locked while this runs, so it cannot be approved twice
     (`409 PARTNER_APPLICATION_DECIDED`).
   - **Reject** needs a reason (3–2000 characters); it is e-mailed.
4. Every step is in the application's timeline
   (`partner_application_events`: received, approved, rejected,
   workspace_created, owner_invited, plan_assigned, email_sent,
   email_failed) and the decisions in the platform audit log
   (`partner_application.approve`, `partner_application.reject`).

E-mails (golden files): `partner_application_update` (received,
approved — new workspace or existing, with the API reference link —
rejected with the reason) and `partner_application_review` for the admins.

## The partner feature

`partner` is a plan feature (`entitlements.Partner`), edited in the plan
editor like the others; billing stays the plan's normal monthly
subscription. It is admitted by application only:

- the built-in default plan leaves it off (every other feature is on);
- rewards and discount/bonus codes can never grant it
  (`entitlements.Grantable`);
- `/me` leaves it out of the plan's feature list (the mobile app shows
  nothing about it); the panel's plan page reads it from the plan overview
  and then shows that the programme is active, with the API reference link.

Every `/partner/*` operation carries `x-messora-feature: partner`. Without it
the API guard answers `403 PARTNER_NOT_ENABLED` (details
`{"field": "feature", "code": "partner"}`). API keys also need `public_api`,
like every API key call.

## Scopes

Permissions, which are also the API key scopes (owners and admins have all
three):

| Scope | Allows |
| --- | --- |
| `partner.read` | Every read: customers, credits, sends, opt-outs, settings, numbers, templates, usage. |
| `partner.manage` | **Every** Partner API operation: the reads too, and creating and changing customers, grants and adjustments, the tariff and company name, opt-outs, settings, notification mode, webhook endpoints, sending. |
| `partner.send` | Only `POST /partner/messages`, `GET /partner/messages/{messageId}` and `GET /partner/templates` (a sending system that should see nothing else). |

The spec lists the alternatives per operation (any one is enough): reads
take `partner.read` or `partner.manage`; the three sending operations also
`partner.send`. Migration `00090` adds `partner.send` and gives it to the
owner and admin roles.

Templates are not a Partner API resource: a provider creates and submits
them with the workspace API (`POST /templates`), so a key that does that
also carries `templates.manage` (and `templates.read` to read them back),
and `webhooks.manage` for the webhook endpoints. See "Creating templates".

## Sub-customers

`partner_customers` (tenant-scoped, row-level security): `external_id`
(the provider's key, unique per provider, 1–128 characters), `name`,
`display_name` (the company name its messages carry; P2 fills the template's
company-name variable with it; defaults to `name`), optional
`contact_name`/`contact_email`/`contact_phone`, `status` (`active`,
`suspended`), `metadata` (a JSON object up to 16 KB), timestamps. A
customer is never deleted (its ledger refers to it): suspend it.

- `POST /partner/customers` is idempotent on `external_id`: an existing
  customer is returned unchanged with `200`, a new one is `201`.
- `GET /partner/customers` (cursor paging, newest first; `q` on external id,
  name and display name; `status`), `GET /partner/customers/{id}`,
  `PATCH /partner/customers/{id}` (`null` clears a contact field; `metadata`
  replaces the object; `external_id` never changes).

## Credit ledger

Tables (all tenant-scoped with row-level security):

| Table | Rows |
| --- | --- |
| `partner_credit_lots` | One per grant or positive adjustment: `amount`, `remaining` (available), `reserved` (held), `expires_at` (required), `expired_at`, `reason`, `idempotency_key`, `source` (`grant`/`adjust`), who. `remaining + reserved <= amount`. |
| `partner_credit_reservations` | Credits held for a send: `amount`, `status` (`reserved` → `consumed` or `released`), `reference`, `settled_at`. |
| `partner_credit_entries` | Append-only history, one entry per lot touched: `kind` (`grant`, `reserve`, `consume`, `release`, `expire`, `adjust`), `amount` (positive; an adjustment is signed), `lot_id`, `reservation_id` (exactly for reserve/consume/release), `reason`, `reference`, who. The workspace role cannot update or delete them. |

Rules:

- **Expiry is required** on every grant and positive adjustment, in the
  future and at most ten years ahead; otherwise
  `422 CREDIT_EXPIRY_REQUIRED`.
- **Spending order (FEFO):** a reservation or a negative adjustment takes
  credits from the lot that expires first (ties: the older lot), over as
  many lots as it needs. A lot at or past its expiry is never spent, even
  before the expiry job has run.
- **Balance:** `available` = the remaining credits of unexpired lots;
  `reserved` = every held credit (also of an expired lot, until the send is
  settled); `next_expiry` and `next_expiry_amount` = the soonest expiry of
  available credits and how many expire then.
- **Never below zero:** a reservation or a negative adjustment larger than
  `available` fails with `402 INSUFFICIENT_CREDITS` (details: the available
  amount) and changes nothing.
- **Concurrency:** every operation on a customer's credits locks the
  customer's row first (`SELECT … FOR UPDATE`), then its open lots in
  spending order, in one transaction. Operations on one customer therefore
  run one after the other and a credit can never be spent twice
  (`TestPartnerLedgerConcurrency`: 40 concurrent 10-credit reservations
  against 100 credits reserve exactly 10 times).
- **Expiry job:** `partners:expire` (platform task, every 5 minutes) finds
  the companies with lots past their expiry that still have credits left
  (platform role, read-only on the lots), then, in each company's own
  transaction, writes each remainder off with an `expire` entry and sets
  `expired_at`. Held credits stay held: consumed normally, or, when
  released after the expiry, written off at once (a `release` entry followed
  by an `expire` entry).
- **Idempotent grants:** `POST …/credits` requires `Idempotency-Key`. The API
  guard replays the same request for 24 hours; beyond that, and for any
  caller, the lot's own `idempotency_key` (unique per customer) returns the
  first grant with `200`. The same key with a different amount, expiry or
  reason is `409 IDEMPOTENCY_KEY_REUSED`.
- **Invariant:** for every lot, the entries add up to its state:
  `remaining = grant + adjust − reserve + release − expire` and
  `reserved = reserve − consume − release` (checked by the integration
  tests).

API: `POST /partner/customers/{id}/credits` (grant),
`GET /partner/customers/{id}/credits` (balance, open lots in spending order,
entries newest first with cursor paging),
`POST /partner/customers/{id}/credits/adjustments` (signed correction with a
reason; a positive one needs `expires_at`).

## Service API for sending (P2)

`partners.Service` (wired as `services.partners`):

```go
// Reserve holds amount (≥ 1) credits of a customer for a send, in the
// caller's transaction (ctx: the provider's tenant), FEFO. Errors:
// 402 INSUFFICIENT_CREDITS, 409 PARTNER_CUSTOMER_SUSPENDED, 404.
func (s *Service) Reserve(ctx context.Context, tx pgx.Tx, customerID uuid.UUID, amount int64, ref string) (Reservation, error)
// Consume charges a reservation (the send went out); Release gives it back
// (Meta said failed). A second settlement is 409 PARTNER_RESERVATION_SETTLED.
func (s *Service) Consume(ctx context.Context, tx pgx.Tx, reservationID uuid.UUID) error
func (s *Service) Release(ctx context.Context, tx pgx.Tx, reservationID uuid.UUID) error
// TemplateCost is what one send of a template costs (language cost, else
// the template's cost for every language, else 1). A cost of 0 needs no
// reservation.
func (s *Service) TemplateCost(ctx context.Context, q *db.Queries, name, language string) (int64, error)
// Balance and InTx (a transaction of ctx's tenant) for callers without
// their own transaction.
func (s *Service) Balance(ctx context.Context, customerID uuid.UUID) (Balance, error)
func (s *Service) InTx(ctx context.Context, fn func(tx pgx.Tx) error) error
```

`Reservation` carries its id, customer, amount, reference, status and the
lots it holds credits from (`[]ReservedLot{LotID, Amount}`). The sending
path (below) reserves in the transaction that queues the message and
settles through `OnMessageState`. Lock order: a customer's row, then its
lots; a send's `partner_messages` row is locked (settled) before the
customer's row, and no path locks them the other way round.

## Template tariff

`partner_template_costs` (tenant-scoped): `template_name`, `language` (`''`
= every language), `credits` (0 – 1,000,000). A language's own cost wins
over the template's cost for every language; without either a send costs 1.

- `PUT /partner/templates/{templateName}/cost` with `{"credits": n}` or
  `{"credits": n, "language": "tr"}`.
- `GET /partner/templates`: the approved templates of the provider's
  WhatsApp accounts with their variables (`named`, `header`, `body`, from
  the template's components) and their cost with its source (`language`,
  `template`, `default`).

### Creating templates

A provider's templates belong to its own WhatsApp Business accounts and
serve every sub-customer, so they are created with the workspace API, not
per customer:

1. `POST /templates` (scope `templates.manage`) with the account's
   `account_id` (a number's `account_id` from `GET /partner/numbers`; leave
   it out when the workspace has exactly one connected account),
   `name`, `language`, `category` and Meta's `components`. A media header
   needs its example uploaded first (`POST /templates/samples`, the raw
   file; the returned handle goes into `example.header_handle`). The
   response carries Meta's first status, usually `PENDING`.
2. To carry the sub-customer's name without a mapping, give the body (or
   header) a named variable `{{company_name}}` (`parameter_format:
   NAMED`); any other variable can be chosen after approval with
   `PUT /partner/templates/{templateName}/company-name` (it needs an
   approved template). The tariff can be set at any time.
3. Subscribe an endpoint to `template.status` (a standard event:
   `standard_event_types` of `POST /partner/webhook-endpoints`): it reports
   Meta's approval, rejection (with the reason), pause or disable, so no
   polling is needed. Once `APPROVED`, the template appears in
   `GET /partner/templates` and can be sent.

## Notification mode

A WhatsApp number can be switched to **notification mode**
(`phone_numbers.notification_only`): it only sends notifications.

- Its conversations are left out of the inbox (`GET /conversations`, the
  realtime re-sync) and the operations center's queues; the inbox gets no
  realtime events and no assignee notification for it.
- The AI never answers on it (the inbound hook is skipped) and automations
  never run for its messages or their statuses.
- No auto-reply: a stop word changes consent, but no confirmation is sent
  and nobody is notified.
- Replies and statuses are still stored (the conversation row keeps the
  service window) and still reach the webhooks: `message.received` and
  `reply.received`. `reply.received` fires **only** for numbers in
  notification mode; a reply to any other number belongs to the inbox and
  reaches the webhooks as the workspace's `message.received` only.
- A stop word (the consent keywords: İPTAL, DUR, STOP, … — case and
  Turkish letters do not matter, see `consent.Normalize`) records a
  **global** opt-out in the provider's list (`recipient.opted_out`, `source:
  "keyword"`). The same happens on a number not in notification mode when a
  sub-customer had messaged the recipient from it.
- **Stop words stay global (decided):** the opt-out covers every
  sub-customer that sends from the provider's number, not only the one the
  stop word answered (the recipient cannot tell them apart: they all write
  from the same number). The event names that customer and its
  attribution; the provider removes the opt-out with `DELETE
  /partner/opt-outs?phone=…` if the recipient asks to hear from it again.
  That also restores the marketing consent the stop word ended (only when a
  stop word ended it).

The provider switches it with `PUT /partner/numbers/{phoneNumberId}/notification-mode`
(`{"enabled": true}`; `GET /partner/numbers` lists the numbers with their
mode) or in the panel under Settings → WhatsApp numbers (the "Notification
mode" column, shown to provider workspaces only; turning it on asks for
confirmation). The column is not part of the shared `PhoneNumber` schema,
so the mobile app's API subset is unchanged.

## Sending

`POST /partner/messages` (`partner.manage`) with a required
`Idempotency-Key` header:

```json
{"external_id": "acc-1042", "to": "+905551112233",
 "template": {"name": "invoice_ready", "language": "tr"},
 "variables": {"header": {"1": "Fatura"}, "body": {"2": "1 Aralık"}, "buttons": {"0": "inv-1042"}},
 "header_media": {"link": "https://…/fatura.pdf", "filename": "fatura.pdf"},
 "phone_number_id": "…"}
```

The customer is `customer_id` or `external_id` (exactly one). `variables`
holds text values by variable name (`{{first_name}}`) or number (`{{1}}`), as
`GET /partner/templates` lists them; `buttons` fills URL buttons with a
variable by position; `header_media` is the https file of an image, video
or document header. Templates that need what the Partner API does not
send (an OTP, a copy code, a Flow, a limited-time offer, a carousel, a
location header) are refused with `422`. Without `phone_number_id` the send
goes from the provider's only number in notification mode, else the default
number.

In one transaction, in this order:

1. the customer's row is locked (the ledger's lock order) and the
   Idempotency-Key is looked up: a send made earlier with it is returned
   (`200`) when the request is the same (SHA-256 of the body), otherwise
   `409 IDEMPOTENCY_KEY_REUSED`. The key is unique per provider for good
   (`partner_messages`), on top of the API's own 24-hour replay;
2. the customer is active, else `409 PARTNER_CUSTOMER_SUSPENDED`;
3. the recipient is not on the opt-out list, globally or for this
   customer, else `422 RECIPIENT_OPTED_OUT`;
4. the sending number's account is connected (`409
   channel_disconnected`), the template is approved on it (`422`), and
   every variable gets a value (`422` names the missing one);
5. the cost is `TemplateCost`;
6. the daily limit (below): `429 PARTNER_DAILY_LIMIT`;
7. `Reserve` (`402 INSUFFICIENT_CREDITS`; a template that costs 0 reserves
   nothing: credits `free`);
8. the workspace is not read-only (`402 SUBSCRIPTION_READ_ONLY`) and the
   recipient's consent is checked as for every send (`422 CONTACT_OPTED_OUT`, `CONTACT_UNDELIVERABLE`,
   `MARKETING_STOPPED`; for a marketing template to a +90 number also the İYS
   rule of docs/IYS.md: `409 IYS_EXTENSION_REQUIRED`, `422 IYS_REFUSED`,
   `503 IYS_UNAVAILABLE`), and the message is queued through the existing sender
   (`messaging.QueueTx`, source `partner`: consent, contact quota, the send
   gate, the queue, the per-number pacing and Meta's errors apply as for
   every send) and the send is recorded in `partner_messages`.

Any refusal rolls everything back: nothing is reserved or queued. The
answer is `202` with the send:

```json
{"id": "…", "customer": {"id": "…", "external_id": "acc-1042", "display_name": "Yıldız Muhasebe"},
 "to": "+905551112233", "phone_number_id": "…", "template": {"name": "invoice_ready", "language": "tr"},
 "status": "queued", "wamid": null, "credits": {"amount": 2, "state": "reserved", "unlimited": false}, "error": null,
 "created_at": "…", "sent_at": null, "delivered_at": null, "read_at": null, "failed_at": null}
```

`GET /partner/messages/{id}` returns the same object later;
`GET /partner/messages` lists the sends, newest first (cursor paging;
`customer_id` or `external_id`, `status` as the Partner API's states, and
the days `from`–`to` in the workspace's time zone). `status` is
`queued`, `accepted`, `sent`, `delivered`, `read`, `failed` or `unknown`
(`accepted`: Meta took the request and has not reported on it; `sent`, with
`sent_at`, is Meta's report and charges the credits);
`credits.state` is `reserved`, `consumed`, `released` or `free`.

### Company name

Every send fills one template variable with the sub-customer's
`display_name`, so one template carries every customer's own name:

1. a value the request gives for that variable always wins;
2. the variable is the one the provider chose for the template,
   `PUT /partner/templates/{templateName}/company-name` with
   `{"variable": "body.1"}` (`header.<key>` or `body.<key>`, the key being
   the variable's name or number; for every language of the template;
   `null` removes the choice; a variable the template does not have is
   `422`);
3. without a choice, a header or body variable named `company_name` (the
   body's first) is filled;
4. otherwise nothing is filled (and the request must give every value).

`GET /partner/templates` shows each template's `company_name`
(`{"variable": "body.1", "source": "mapped" | "convention" | "none"}`).

### Daily limit

`daily_limit` on a sub-customer (`PATCH /partner/customers/{id}`, `null`
removes it; 1–10,000,000) caps its sends per calendar day in the
workspace's time zone (UTC without one). A send over it is **refused**
with `429 PARTNER_DAILY_LIMIT` (details `daily_limit` and `resets_at`, the
start of the next day; `Retry-After` the seconds until then); it is not
queued for later (a fair queue is Phase 2 of the programme). Sends whose
credits were released (failed) do not count. The count runs under the
customer's row lock, so concurrent sends cannot pass the limit together.

### Settlement

A send's reservation is settled by Meta's reports, exactly once:

- Meta reports it `sent`, `delivered` or `read` (or `played`): **consumed**.
  Meta accepting the request (Messora's own "sent" state) is not a report:
  nothing is charged until Meta's status webhook says so.
- Meta reports it `failed`, or the send attempt fails (a permanent Graph
  API error, a consent block at send time, the account in error or disconnected):
  **released**. A failure reported after delivery changes nothing
  (statuses only move forward).
- `SettlePartnerMessage` moves `partner_messages.settlement` from
  `reserved` only, under the row's lock, in the transaction that records
  the status: a retried or concurrent webhook finds it settled and charges
  or refunds nothing; the ledger's reservation is a second guard (`409
  PARTNER_RESERVATION_SETTLED` is treated as settled).
- **Seven-day release:** a send whose outcome stays unknown (still
  `reserved` `partners.UnsettledAfter` = 7 days after it was made: Meta
  never reported it sent, delivered, read or failed) is released, so the
  customer is not charged for an outcome nobody knows. The
  `partners:expire` job runs `ReleaseUnsettled` after `ExpireDue`: it finds
  the companies with such sends as the platform role (read-only on
  `partner_messages`, migration `00090`), then in each company's own
  transaction settles the send as `released` (`SettlePartnerMessage`, the
  send's row before the customer's), releases the reservation and emits
  **`message.unknown`** (the send with `credits.state: "released"`). A
  report Meta sends later charges nothing (the send is settled); its
  event (`message.delivered`, …) still fires, with `credits.state:
  "released"`.

`messaging.PartnerHooks.State` is called after every send attempt and on
every status Meta reports for a `partner` message (also one that does not
change the message, such as `sent` after acceptance).

## Replies and attribution

Every customer message is attributed to a sub-customer (the owner's rule):

- a reply that **quotes** a send (swipe to reply) or reacts to one belongs
  to that send's customer: `attribution: "quoted"`, `in_reply_to` the
  send's id;
- otherwise it belongs to the customer whose send reached the recipient
  **last** from the same number: `"last_sent"`;
- if no customer messaged the recipient from that number: no customer,
  `"none"`.

`other_customers` lists the other customers that messaged the recipient
from the number in the last 30 days, the latest first. A reply to a number
in notification mode goes to the `reply.received` webhook with its text and
media metadata; on other numbers there is no `reply.received` (the
workspace's `message.received` carries the reply), though a stop word is
still recorded as above.

## Opt-outs

`partner_opt_outs` (tenant-scoped): a recipient (`phone`, E.164) the
provider may no longer message, from every customer (`customer` null,
global) or from one. Sends check both.

- `POST /partner/opt-outs` `{"phone": "+905551112233", "external_id":
  "acc-1042", "reason": "…"}` (no customer: global); an existing one is
  returned with `200`, a new one is `201` and fires `recipient.opted_out`.
- `GET /partner/opt-outs` (`phone`, `customer_id`, `scope=global`, cursor
  paging, newest first).
- `DELETE /partner/opt-outs?phone=…[&customer_id=…]` removes the global
  one, or the customer's; the other stays.
- A stop word records a global opt-out (`source: "keyword"`), see
  Notification mode.
- **Recipients without a phone:** a stop word from someone who hides their
  number is kept by contact (`partner_contact_opt_outs`). It is listed with
  `phone: ""`, `wa_user_id` and `wa_username`. As soon as the contact has a
  phone, however it got it, database triggers also keep the stop by phone in
  `partner_opt_outs`: it outlives the contact and stays on the number when
  another contact takes it. The two are one opt-out in the list, and
  `DELETE` with the phone removes both. Partner sends themselves always name
  a phone.

### İYS

Partner sends are queued through `messaging.QueueTx`, so the İYS rule
([IYS.md](IYS.md)) applies to them like to every other send: a marketing
template to a `+90` number is refused with 409 `IYS_EXTENSION_REQUIRED`
when the platform requires İYS and the provider's company has neither the
İYS extension nor the recipient's recorded marketing consent, and 422
`IYS_REFUSED` when İYS records a refusal.

## Low credit

`credit.low` fires once when a customer's available credits fall **below**
its threshold: its own `credit_low_threshold` (`PATCH
/partner/customers/{id}`), else the provider's default (`PATCH
/partner/settings` `{"credit_low_threshold": 100}`; `null` is off).
`credit_low_notified` remembers the crossing until the balance is back at
or above the threshold, so a balance that stays low fires nothing more and
the next fall fires again. Every ledger operation (reserve, consume,
release, grant, adjustment, expiry, a new threshold) checks it in its
transaction, under the customer's row lock.

## Warnings

The provider's own team is warned in the panel, by push and by e-mail
(`partners/warnings.go`; members with `partner.manage`, who can switch each
kind off in their notification settings):

- `partner.credit_low`: a customer's credits fell below its threshold (the
  crossing of `credit.low`), at most once a day per customer.
- `partner.sends_failed`: at least `failed_alert_threshold` sends failed in
  the last 24 hours, at most once in 24 hours.

Both thresholds are in `PATCH /partner/settings`: `credit_low_threshold` as
before, and `failed_alert_threshold` (1 to 1,000,000; `0` is off; a request
without it keeps it). Nothing is sent until a threshold is set. `GET
/partner/warnings` (panel sessions only) gives the current counts, which
**Customers** shows above the list.

## Unlimited credits

`unlimited_credits: true` on a sub-customer (`POST /partner/customers`,
`PATCH /partner/customers/{id}`, or the switch on its page in the panel)
exempts it from credits. Off by default; every change is in the audit log.

- A send is never refused with `402 INSUFFICIENT_CREDITS`. It reserves
  nothing: no reservation and no ledger entries, and the balance stays as
  it is (lots still expire).
- The send keeps its cost and settles like any other:
  `partner_messages.unlimited` marks it, `reservation_id` is null and
  `settlement` goes from `reserved` to `consumed` or `released`. The API
  shows `credits: {"amount": 2, "state": "consumed", "unlimited": true}`.
- The usage report counts the cost of consumed unlimited sends in
  `credits.unlimited` (by the send's period), apart from `consumed`, which
  stays the ledger's figure. The CSV has `unlimited_credits` and
  `credits_unlimited` as its last columns.
- `credit.low` never fires while it is on. The daily limit, opt-outs, the
  suspension and the provider's own plan limits still apply.
- Turned off, the next send is charged to the balance again, and
  `credit.low` fires at once when the balance is below the threshold.
  Sends in flight settle the way they were made.

## Webhook events

The Partner API's events go through the outgoing webhook system (signed,
retried, in the delivery log) like every other event. An endpoint receives
them when the provider subscribes it through the Partner API operations:

- `GET /partner/webhook-events`: the catalogue;
- `POST /partner/webhook-endpoints`: a new endpoint with Partner API events
  (`event_types`), the workspace's other events (`standard_event_types`) or
  both; the secret is returned once;
- `PUT /partner/webhook-endpoints/{endpointId}/events`: replaces an
  endpoint's Partner API events (and, with `standard_event_types`, its
  other events);
- `GET /partner/webhook-endpoints`: every endpoint with its Partner API
  events.

They are stored with the endpoint's other event types, so fan-out and
delivery are the same; `GET /webhook-endpoints` lists only the other ones
(its enum is shared with the mobile app), and an update through it keeps
the Partner API's events. In the panel (Settings → Webhooks) a provider
sees them as a "Partner API" group of the endpoint form. The workspace's
events, `template.status` among them (docs/WEBHOOKS.md), are subscribed on
the same endpoints through `standard_event_types`; their payloads carry no
`customer`.

Every payload carries `customer: {id, external_id, display_name}` (null
only when no customer can be named):

| Event | When | `data` |
| --- | --- | --- |
| `message.sent`, `message.delivered`, `message.read` | Meta reports the state (each once per send) | The send, as `GET /partner/messages/{id}`, with `credits.state` after settlement. |
| `message.failed` | Meta reports a failure or the attempt failed | The send with `error {code, title}` and `credits.state: "released"`. |
| `message.unknown` | No outcome 7 days after the send; its credits were released | The send with `credits.state: "released"`. |
| `credit.low` | The available credits fell below the threshold | `customer`, `threshold`, `balance {available, reserved, next_expiry, next_expiry_amount}`. |
| `credit.expired` | The expiry job wrote credits off | `customer`, `expired`, `balance`. |
| `recipient.opted_out` | A new opt-out (API or stop word) | `customer` (the API's, or the one a stop word answered), `phone`, `wa_user_id`, `wa_username`, `scope` (`global`/`customer`), `source` (`api`/`keyword`), `reason`, `opted_out_at`, `attribution` (keyword). |
| `reply.received` | A customer message to a number in notification mode | `customer`, `attribution` (`quoted`/`last_sent`/`none`), `in_reply_to`, `other_customers`, `message_id`, `wamid`, `phone_number_id`, `from` (empty for someone who hides their number), `from_user_id`, `from_username`, `profile_name`, `message_type`, `text`, `media {file_id, mime_type, filename, sha256, caption}`, `reply_to_wamid`, `reaction_to`, `received_at`. |

## Usage

`GET /partner/usage` (`partner.read` or `partner.manage`; `usage.go`,
queries `partner_usage.sql`) reports a range of days in the workspace's
time zone (`from`, `to`, inclusive; the last 30 days by default; at most
366) grouped by `group_by` (`day`, `week` from Monday, `month`):

- **Filter:** one customer (`customer_id` or `external_id`; 404 when
  unknown) or several (`q` on external id, name and display name;
  `status`). The filter applies to every figure.
- **`messages`:** sends created in the period by their **current** status
  (`queued`, `sent`, `delivered`, `read`, `failed`, `unknown`); they add up
  to `total`. `queued` is every state before Meta took the message;
  `failed` includes cancelled sends.
- **`credits`:** the ledger's entries written in the period by kind
  (`granted`, `reserved`, `consumed`, `released`, `expired`, and the signed
  net of `adjusted`).
- **`meta_cost`:** Meta's cost of the sends as Messora estimates it per
  message (`messages.cost_amount`: Meta's pricing category × the imported
  rate card, docs/WHATSAPP.md), summed per currency; always
  `estimated: true`; `priced` sends with a cost (free ones count with 0),
  `unpriced` sends Meta took without a known price.
- **Answer:** `totals`, `periods` (every period of the range, oldest first,
  empty ones with zeros), `customers_total` and `customers_active` (with
  sends in the range), and a page of `customers` (newest first, cursor
  paging), each with `last_sent_at` (whenever it was) and its `balance`
  **now** with `expiring_soon` (available credits expiring in the next 30
  days), customers without sends included with zeros.
- **CSV:** `format=csv`, or `Accept: text/csv` without `format`: one row
  per customer of the filter (no paging, at most 10,000) and a `total` row
  (balances empty), columns `usageCSVHeader`; several currencies joined
  with `|`; values starting with `= + - @` are prefixed with `'`.
  `Content-Disposition: attachment; filename="partner-usage-<from>-<to>.csv"`.

### Platform report

The platform panel (`report.go`) reads the same figures in UTC days:

- `GET /platform/partners/report` (`from`, `to`, `group_by`): every
  provider (a workspace whose plan includes the partner feature, or that
  has sub-customers, found as the platform role) with its customers,
  active customers, last send, sends, credits and cost estimate, the most
  sends first; the totals and the summed series.
- `GET /platform/partners/{tenantId}/report`: one provider's figures and
  series, its top 10 customers by sends (with balances) and the top 10
  failure reasons (error code and title); 404 for a workspace that is not
  a provider.

Every figure is read in the provider's own transaction (row-level
security), so the platform role only needs to find the providers.

## Panel

Workspaces with the partner feature get **Müşterilerim / My customers** in
the panel's sidebar (hidden otherwise):

- **Customers** (`/partner/customers`): search, status, balance, last send
  and this month's messages; a customer's page has its profile (display
  name, daily limit, low-credit threshold), credits (balance, lots with
  their expiries, the ledger), a manual grant with a required expiry, an
  adjustment with a reason, recent sends with their status, its opt-outs,
  and suspend/reactivate.
- **Usage** (`/partner/usage`): charts by period, the per-customer
  breakdown and the CSV.
- **Settings** (`/partner/settings`): the template credit tariff and the
  company-name variable, the thresholds of the warnings, the numbers'
  notification mode, and links to API keys and Webhooks (the Partner API
  events are a group of the endpoint form).

The command palette offers such a workspace "Open my customers" and "See the
usage report" (quick actions `partner.open` and `partner.usage`, with
partner.read); other workspaces never see them, not even locked. Connected
apps (MCP) and the AI assistant read the usage report with
`get_partner_usage` (docs/MCP.md, `insights` pack, JSON only); grants,
adjustments and the rest of the Partner API are never tools.

The platform admin's **Providers** area opens on the providers, the active
ones first (`/providers`); the applications have a page of their own
(`/providers/applications`), and so has the provider report: the overview
(`/providers/report`) and one provider's (`/providers/report/{tenantId}`).

## Data requests

An anonymization of a provider keeps its sub-customers' keys, names and
credits but clears their contact details and metadata, and masks the
applicant's details on the application that opened or enabled the
workspace; it removes the opt-out list and gives each send's recipient the
contact's placeholder number. A deletion removes them with the rest of the
company's rows.

## Error codes

| Code | Status | When |
| --- | --- | --- |
| `PARTNER_NOT_ENABLED` | 403 | The workspace's plan does not include the partner feature. |
| `INSUFFICIENT_CREDITS` | 402 | A reservation or negative adjustment exceeds the available credits. |
| `CREDIT_EXPIRY_REQUIRED` | 422 | A grant or positive adjustment without a future `expires_at`. |
| `PARTNER_CUSTOMER_SUSPENDED` | 409 | A send or reservation for a suspended customer. |
| `channel_disconnected` | 409 | A send while the sending number's WhatsApp account is disconnected ([WHATSAPP.md](WHATSAPP.md#disconnected-accounts)); no credit is taken. Also the error code of sends that were queued when it happened. |
| `RECIPIENT_OPTED_OUT` | 422 | A send to a recipient that opted out of every customer or of this one. |
| `PARTNER_DAILY_LIMIT` | 429 | A send over the customer's daily limit (details: `daily_limit`, `resets_at`; `Retry-After`). |
| `IDEMPOTENCY_KEY_REUSED` | 409 | A send (or grant) with an Idempotency-Key used for a different request. |
| `PARTNER_RESERVATION_SETTLED` | 409 | A reservation consumed or released a second time. |
| `PARTNER_APPLICATION_DECIDED` | 409 | An approval or rejection of an application that was already decided. |
