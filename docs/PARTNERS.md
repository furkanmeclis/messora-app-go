# Notification providers (Partner API)

A provider is a software company (for example an accounting package) that
sends WhatsApp notifications to its own customers through Messora, from its
own number and under its own name. Its customers are **sub-customers**:
records inside the provider's workspace, not workspaces of their own. The
provider gives each sub-customer **credits** that expire, and each send of a
template costs the sub-customer credits from the provider's **tariff**.
Phase 20 (docs/PHASE-20.md): P1 is the foundation described here; P2 adds
sending, message status, webhooks and replies; P3 usage reports, the panel
screens and the public Partner API section of the documentation.

Code: `apps/backend/internal/modules/partners` (applications, customers,
ledger, tariff, the expiry job), migrations `00080`–`00083`, queries
`apps/backend/queries/app/partners.sql`, admin page
`apps/web/src/app/platform-admin/(console)/providers`, website page
`apps/website/src/views/Providers.astro` (`/provider-programme`,
`/en/provider-programme`).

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

E-mails (TR/EN, golden files): `partner_application_update` (received,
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

Permissions, which are also the API key scopes: `partner.read` (customers,
credits, templates) and `partner.manage` (create and change customers, grant
and adjust credits, set the tariff); owners and admins have both.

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
lots it holds credits from (`[]ReservedLot{LotID, Amount}`). P2 is expected
to reserve in the transaction that queues the message, store the
reservation id on the message, consume it on Meta's `sent`/`delivered` and
release it on `failed`. Lock order for P2: never lock a customer's lots
before its row (the ledger takes the customer row first).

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

## Data requests

An anonymization of a provider keeps its sub-customers' keys, names and
credits but clears their contact details and metadata, and masks the
applicant's details on the application that opened or enabled the
workspace; a deletion removes them with the rest of the company's rows.

## Error codes

| Code | Status | When |
| --- | --- | --- |
| `PARTNER_NOT_ENABLED` | 403 | The workspace's plan does not include the partner feature. |
| `INSUFFICIENT_CREDITS` | 402 | A reservation or negative adjustment exceeds the available credits. |
| `CREDIT_EXPIRY_REQUIRED` | 422 | A grant or positive adjustment without a future `expires_at`. |
| `PARTNER_CUSTOMER_SUSPENDED` | 409 | A reservation for a suspended customer. |
| `PARTNER_RESERVATION_SETTLED` | 409 | A reservation consumed or released a second time. |
| `PARTNER_APPLICATION_DECIDED` | 409 | An approval or rejection of an application that was already decided. |
