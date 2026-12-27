# Subscriptions and billing

Phase 17 WP9, card payments Phase 18 P1. Messora sells plans (with
contact tiers) and AI credit packs to its companies in **two currencies**
("Currency"): buyers in Türkiye in **TL** with KDV, buyers abroad in **US
dollars** without Turkish VAT ("Taxes"), paid **by bank transfer or by
card through PayTR** (stored cards and automatic renewal included). Code:
`apps/backend/internal/modules/billing` (`invoicing/`, `payments/`, `paytr/` with the
fake `paytr/paytrfake`, `tcmb/`), migrations `00035`, `00042`, `00101`, `00102` and `00104`, API tags
`billing` (workspace) and `platform` (`/platform/billing/*`).

## Who is who

- **Seller.** The legal entity that sells and invoices is not settled yet
  (a partner company will likely issue the invoices), so the seller is a
  platform setting: company name, tax office and number, MERSİS, address,
  e-mail, a note printed on proformas and up to five bank accounts
  in USD or TL (IBAN checksum verified). Platform panel → Billing settings.
  Without a seller and a way to be paid in dollars (a USD account, or card
  payments switched on) no proforma is issued (`409
  BILLING_NOT_CONFIGURED`) and renewals wait (logged).
- **Buyer.** Each workspace enters its invoice details once (Settings →
  Billing): company or individual, country, address, billing e-mail. The
  invoice country is the company's **region** (`tenants.country`, Settings →
  Language and time): it is pre-filled and another country is refused
  (`409 BILLING_COUNTRY_MISMATCH`). In
  Türkiye the tax identity is required: a company's tax office and 10-digit
  VKN, an individual's 11-digit TCKN (check digits verified). Elsewhere the
  tax number is optional and only its format is checked (the EU countries'
  VAT number formats; no VIES look-up).
  Required before the first proforma (`409 BILLING_PROFILE_REQUIRED`).
  Buyer and seller are **snapshots** on every proforma and invoice record.
- **Company details on the website.** The same seller setting feeds
  messora.tech: `GET /api/v1/company` (`getPublicCompany`; anonymous, every
  host, CORS `*`, 60 requests per minute per address, `ETag`,
  `Cache-Control: public, max-age=60`) serves company name, MERSİS, trade
  registry office and number, tax office and number, address, city of the
  seat, KEP, phone and the data controller's contact person. It is an
  allowlist in code (`billing/public.go`): bank accounts, invoice note,
  e-mail and website are never part of it, and neither is a tax number of 11
  digits (a sole trader's national ID number). The website shows a change
  within about three minutes (apps/website/README.md, "Company details").
- **Official invoice.** `invoicing.Issuer` issues the e-Fatura / e-Arşiv
  invoice of a paid proforma. The launch issuer is `manual`: Messora keeps
  an invoice record (status `pending`), a platform admin records the
  official number and date and uploads the PDF issued elsewhere (status
  `issued`); the workspace downloads it. An integrator (Paraşüt, Sovos, …)
  replaces `manual` without touching billing.

## Subscription states

`tenants.subscription_status` (the registry, read by plans, the API guard
and the platform panel) with the period in `subscriptions` (one row per
company, created on first use):

| Status | Meaning | Panel |
| --- | --- | --- |
| `trial` | 14 days with the growth plan's limits (WP8). The stored value is `trial` (the brief's "trialing"; it predates billing). | info banner in the last 3 days |
| `active` | a paid period (`period_start`–`period_end`), or a company without a period (active before billing, comped by hand) that is never renewed automatically | — |
| `past_due` | the renewal was not paid by the period's end: **7 days of grace** (`grace_ends_at`), everything still works | amber banner |
| `read_only` | the trial ended unpaid, or the grace ended: read and export only | red banner |
| `canceled` | set by a platform admin: no renewal; read-only once the period ends | red banner after the end |

The data of a read-only or cancelled workspace is kept for `deletion_days` (30)
to export; then a platform admin can approve its deletion
([PURGE.md](PURGE.md#ended-workspaces)). Paying a plan takes that back.

**Read-only** blocks, with `402 SUBSCRIPTION_READ_ONLY`:

- every `POST`, `PUT` and `PATCH` of a workspace session or API key except
  the operations marked `x-messora-read-only: allow` in the spec: signing
  in and out, the account and its second factor, accepting invitations, realtime
  tokens, billing (details, plan choice, proformas), exports and previews
  (campaign export, segment preview, forecast, preflight, recipient
  search), stopping work (pause and cancel a campaign, hand a conversation
  over, close it, mark it read), member roles and the workspace settings.
  `DELETE` is always allowed (removing data is never blocked). The guard
  checks the flag at `apiguard` (`Options.ReadOnly`), the spec is
  validated at start-up (`x-messora-read-only` only takes `allow`).
- engines, whatever calls them: `messaging.Queue` (API, inbox, AI replies,
  automation steps), campaign start/resume (`402`) and the campaign
  dispatcher (pauses a running campaign with reason
  `subscription_read_only`), automations (no new runs; a run that
  continues fails with `subscription_read_only`), the AI reply loop (does
  not answer).
- **Inbound is never lost**: Meta's webhooks are stored and processed;
  messages, statuses and conversations keep arriving.

Payment brings a read-only workspace back to `active` at once (the
replica that confirms drops its caches; the API and workers re-read the
state within 5 seconds, `billing.GateTTL`).

## Timeline (the billing job)

`billing:tick` runs every 15 minutes per active tenant (the WP3 fan-out).
Every transition checks the current status, and every e-mail or issued
renewal is recorded once in `billing_events` (unique per company, kind and
key), so a retried or repeated run does nothing again. All transitions
are written to the company's and the platform's audit logs.

```
trial ──(trial_ends_at, unpaid)──────────────────────────────▶ read_only
active ─(period_end − 10 d)─ renewal proforma (invoice_issued e-mail)
       ─(due − 7 d)─ payment_reminder ─(due − 3 d)─ payment_reminder ─(due day)─ payment_reminder
       ─(period_end, unpaid)─▶ past_due (payment_reminder "overdue", grace 7 d)
past_due ─(grace_ends_at)──────────────────────────────────────▶ read_only (subscription_suspended)
any ──(proforma paid)──▶ active
```

- **Renewal**: `renewal_lead_days` (default 10, at least 7) before the
  period ends, a proforma for the next period with the plan and cycle in
  effect (and a scheduled change, see below); due when the period ends.
  Issued once per period: a renewal a platform admin voids is not issued
  again (extend or comp the period instead).
- **Reminders**: 7 and 3 days before the due date and on the due day
  (the last 24 hours), each once; a run that comes late sends only the
  latest stage. They stop once the proforma is paid.
- **Paying the renewal** continues the periods (the next period starts
  where the last ended) while the company is active or past due. A
  read-only company that pays starts a new period on the payment day. A plan
  chosen and paid in the grace days continues them the same way.
- **First purchase** (trial or a company without a period): the period
  starts on payment; paid during the trial, it ends one cycle after the
  trial's end (the remaining trial days are kept).

E-mails (docs/EMAIL.md) go to the owners and to the billing e-mail of the
invoice details, branded, in each person's language.

## Plan changes

`POST /billing/plan-change {plan_key, billing_cycle}`:

- **No paid period** (trial, read-only, canceled, never paid): a proforma
  for one full period of the plan; an unpaid one from before is replaced
  (one open plan proforma per company).
- **Upgrade** (a higher price in the same cycle, during a paid period):
  a prorated proforma; the plan changes when it is paid, the period stays.
  `prorated = (new price − current price) × days left ÷ days of the
  period`, whole days (the rest of today counts as a day), half up to a
  cent; due in `due_days` but never after the period's end; an unpaid
  upgrade lapses at its due date (its price was for the days left then).
- **Downgrade or another cycle**: scheduled (`pending_plan_key`,
  `pending_cycle`); the next renewal uses them, the plan changes when that
  period starts. `DELETE /billing/plan-change` drops the change.
- **In the renewal window** (an unpaid renewal is open) every change is
  scheduled and the renewal is re-issued with the new terms.
- Custom-priced plans (enterprise) are not self-serve (`409
  PLAN_NOT_SELF_SERVE`): the platform admin sets the company's price per
  cycle (`set_custom_price`) and the renewals use it.
- Past due: pay the renewal first (`409 RENEWAL_DUE`).

Yearly costs ten monthly prices (12 months for 10) unless the plan has
its own yearly list price.

## Contract consent

Every order in the panel needs the buyer's consent to the pre-contract
information form and the distance sales agreement (the texts of
`apps/website/src/content/legal`; `internal/modules/billing/contracts`).

- **Where:** a plan or cycle change, an AI credit pack, a paid extension, and
  the first card payment of a proforma that was issued without an order (a
  renewal). Not needed for a free extension trial, a bonus code, a bank
  transfer or an automatic renewal of what was ordered.
- **The dialog** (`components/order-consent.tsx`) shows the order as the server
  prices it (`POST /billing/order-preview`, which places nothing), both texts
  in full and the box that accepts them, never ticked beforehand. A second,
  optional box asks for the service to start within the withdrawal period. The
  order button works only with the first box ticked.
- **The server refuses an order without it:** 409 `CONTRACT_CONSENT_REQUIRED`;
  409 `CONTRACT_TEXT_CHANGED` when the texts shown are not today's (the consent
  names each text by its sha256); 403 `CONTRACT_CONSENT_PERSON_ONLY` in a
  support session or through an API key: only a member of the company accepts.
- **The record:** `contract_acceptances` (who, when, which order with its lines,
  amounts and buyer, both texts, the immediate start) in the transaction of the
  order, and the audit action `billing.contract_accept`. `contract_texts` keeps
  each accepted text once, by content; neither is changed afterwards, so the
  text can be shown as it was accepted.
- **The copy:** the member who ordered gets both texts as PDF by e-mail
  (`contract_accepted`); the billing job tries again for 7 days.
- **Platform admins** see the records on the company's page (Billing) and
  download the PDFs.
- An erasure keeps the records, like proformas, with e-mail and phone masked.

The texts come from the website: `make contract-texts` copies them into the
backend and a test fails when the copies differ. A changed text needs a new
`version` in its front matter.

## Cancelling

`POST /billing/cancellation` ends the subscription, `DELETE` takes that back
(`billing/cancel.go`). Only a signed-in owner may: no other role, support
session, API key, connected app or the assistant (`403
SUBSCRIPTION_OWNER_ONLY`). It works in a trial, a paid period and the grace
days (`409 SUBSCRIPTION_NOT_RUNNING` otherwise).

- **Before confirming** the panel shows `end_dates`: `ends_at` (the paid
  period or the trial) and `read_only_at` (the grace days later; the same
  moment for a trial).
- **At once**: unpaid renewal and plan proformas are voided and a scheduled
  change is dropped, so nothing is reminded, charged or paid by accident. A
  proforma that is partly paid stays open: paying the rest renews the
  subscription. While a card charge runs the answer is `409
  CARD_CHARGE_RUNNING`. A plan change is refused (`409 SUBSCRIPTION_ENDING`).
- **Until `read_only_at`** everything works and bought extensions run on; the
  status stays `active` in the grace days. Then the status is `canceled` and
  the workspace read-only. Choosing and paying a plan starts it again;
  paid in the grace days, the new period continues the old one.
- **Taking back** issues the renewal at once when its time has come, also
  while past due. A company can cancel five times per hour. A
  trial's voided proforma is not issued again: choose the plan anew.

The owners and the billing address get `subscription_cancelled` for each step
(scheduled, undone, ended). Both audit logs have `…subscription_cancel` and
`…subscription_cancel_undo`; the company's billing in the admin panel shows
the date. Prices and refunds are not touched.

## Money

- **Units**: minor units of the row's own currency (`int64`; 1 USD = 100
  cents, 1 TL = 100 kuruş). The older columns are called `*_kurus`; they
  hold minor units of the row's `currency` (the retired message balance
  used micro-lira, 1 TL = 1,000,000). API amounts are decimal strings
  (`"82.80"`) next to their `currency`.
- **Rounding**: every division goes through one function (`roundHalfUp`)
  and rounds **half up** (away from zero): `10.5 → 11`, `12.5 → 13`, not
  banker's rounding. No floating point touches an amount.
- **Tax** is computed once on a proforma's total, never per line
  ("Taxes").

## Currency

**Who pays in which currency.** The company's **region** decides
(`tenants.country`, `CurrencyOf`): `TR` → **TL** with KDV, any other country
→ **USD**. The region is chosen at sign-up (suggested from the browser's
time zone and languages; derived from the language when a sign-up sends
none), changed by the owner in Settings → Language and time until the first
proforma or invoice exists (then `409 REGION_LOCKED`), and after that only
by the platform admin with a reason (both audit logs; issued documents keep
their currency, new proformas follow the new region). The invoice country
must equal the region, so the invoice address never picks the currency, and
neither does a member's language or own region. Software made in Türkiye
may not be priced, contracted or invoiced in a foreign currency to residents
of Türkiye (Decree No. 32), so a Turkish company never sees a dollar price,
a dollar proforma or a dollar invoice. Buying requires the invoice details
(`409 BILLING_PROFILE_REQUIRED`). PayTR is the card provider in both
currencies.

**The dollar list is the master list.** A plan, a contact tier and a
credit pack have dollar prices only (`price_monthly_cents`, …; the old
`plans.currency` is not accepted any more). The TL list is derived from it:

```
TL price = round(dollar price × TL price rate)        (rounding: below)
```

- **The TL price rate** (`try_price_rates`, platform panel → Billing
  settings → **TL price rate**, `/platform/billing/try-price-rates`) is
  lira per dollar for a **period** (every 15 days or monthly), never a live
  rate per payment. A row has its rate, the time it takes effect
  (`valid_from`; a later one schedules the next rate), the planned next
  update (`next_update_on`, shown to the admin; nothing happens by itself on
  that day), a note and who set it. The admin types it or prefills it from
  **TCMB's forex buying rate** (döviz alış) of the newest stored bulletin
  plus an optional **margin** (0–50 %); the margin is folded into the rate
  and is never a line on a document. A rate in effect is history: it cannot
  be changed or deleted (`409 TRY_RATE_IN_EFFECT`); a scheduled one can be
  deleted before it starts. Without a stored bulletin the prefill answers
  `409 TCMB_RATE_MISSING`. Every change is in the audit log
  (`platform.try_price_rate`, `platform.try_price_rate_delete`).
- **Rounding** of TL list prices: `pricing.try_rounding` = `kurus`, `lira`
  (default) or `ten_lira`, half up. Each list price is rounded on its own
  (the yearly price is the dollar yearly price converted, not twelve
  rounded months). A company's own price (per currency) and fixed-amount
  codes for TL buyers are converted to the exact kuruş.
- **No TL rate, no TL sale.** Until a rate is in effect, TL buyers see no
  prices and every TL purchase answers `409 TRY_RATE_REQUIRED`; dollar
  buyers are not affected.
- A proforma's amounts are fixed when it is issued: a later rate never
  changes an open proforma, a payment or an invoice.

**One currency per document.** Every document and every movement of money
carries its currency (`proformas`, `invoices`, `billing_payments`,
`bank_transfers`, `card_payments`, the two ledgers). The database ties them
together: composite foreign keys on `(id, currency)` make a payment in
another currency than its proforma impossible, whichever release writes it.
Bank transfers and account credit pay only proformas of their own currency
(`409 CURRENCY_MISMATCH`), and a card is charged in the proforma's currency
(PayTR `TL` or `USD`). A TL document never shows a dollar amount. Bank
accounts are per currency: TL buyers see the TL accounts, dollar buyers the
dollar accounts.

The public price list (`GET /api/v1/plans`) gives both lists:
`monthly_usd`, `yearly_usd` with `tax_rate` (the rate of buyers abroad), and
`monthly_try`, `yearly_try` with `tax_rate_try` (the rate of buyers in
Türkiye), `null` TL prices while there is no rate, and `try_prices_from`.
The website shows TL + KDV on its Turkish pages and dollars in every other
language (apps/website/README.md).

## Taxes

`tax_rates` (platform panel → Billing settings → Taxes,
`/platform/billing/tax-rates`): the name printed on documents, the rate in
basis points, a country or "other countries", the days it is valid, one
default and an optional **exemption** (a three-digit code and the note
printed on documents; only on a 0 % rate). `pricing.prices_include_tax` says
whether **all** list prices (both currencies) contain the tax.

- **Defaults** (00102, 00104): `TR` KDV 20 % (the default, also for a buyer
  whose country is unknown) and "other countries" KDV 0 % with exemption
  code **302** and the note `KDV Kanunu 11/1-a: hizmet ihracatı (istisna
  kodu 302)`: a service sold abroad is a service export.
- **Which rate**: the rate of the company's region (the buyer's country),
  else the rate of "other countries", else the default, valid on the day
  the proforma is issued (Istanbul calendar). Two rates of one country, or two defaults, cannot
  overlap (`409 TAX_RATE_OVERLAP`) and one default must always be in effect
  (`409 TAX_RATE_REQUIRED`). Without any rate nothing is sold; it never
  falls back to 0 %.
- **Exclusive prices**: `tax = round(net × rate)`, `total = net + tax`.
  **Inclusive prices**: the price is the total, `net = round(total ÷ (1 +
  rate))`, `tax = total − net`. The panel and the website say "+KDV" /
  "KDV hariç" (or "KDV dahil") next to every price.
- The name, the rate, the amount, whether it was included and the
  exemption code and note are **copied** to the proforma and the invoice
  (frozen). Changing a rate or the switch touches nothing issued; open
  proformas keep their amounts.
- The code knows no tax law beyond these defaults. A reverse charge or
  another country's tax is a rate an admin enters after asking the
  accountant.
- **TL equivalent**: on a **dollar** invoice an admin may record the rate
  and its day (`try_rate`, `try_rate_on`) with its official number; the
  invoice then also shows its TL total. A TL invoice refuses it: it never
  shows a dollar amount, and a dollar amount never appears next to it.

## The changeover

Migrations 00101 (new columns and tables, nothing read by the old release
changes), 00102 (the one-time conversion to the dollar list) and 00104 (two
currencies: the TL price rate, tax exemptions, the 0 % rate of buyers
abroad). What was issued keeps its currency, and nothing is ever charged as
the other currency.

- **List prices** (plans, contact tiers, credit packs) were
  converted at 42.3833 TL (TCMB forex selling, bulletin 2026/228 of 27
  November 2026) and rounded: below $20 to the nearest whole dollar, from
  $20 to the nearest price ending in 9; a yearly price of ten monthly
  prices stays ten monthly prices. A company's own price and the codes were
  converted to the exact cent. A plan whose old currency was already `USD`
  keeps its number. Both rates used are in `platform_settings`
  `billing_changeover`. Buyers in Türkiye go on paying in TL: their prices
  are this list at the TL price rate.
- **The first TL price rate**: 00104 seeds TCMB's newest stored forex
  buying rate, without a margin, next update in 15 days. **Review it in the
  platform panel right after the deploy** (or set the intended rate); with
  no stored bulletin there is no rate and TL buyers cannot buy until one is
  set.
- **Open proformas** stay payable in their currency until they are paid,
  void or expired. A renewal or plan choice is issued in the buyer's
  currency; another plan choice while a renewal in the other currency is
  open voids it. Proration compares prices of one currency only.
- **The retired message balance** ("Meta message fees"): 00102 still
  converts what is left in the legacy wallets once, at the rate messages
  were charged at (`billing_pricing.fx_usd_try`), for the record: the ledger
  entry `conversion` keeps the original TL amount and the rate, and the old
  TL column is left as it was. No code reads or writes the wallets; a TL
  top-up proforma paid later becomes account credit in its own currency.
- **Account credit** pays proformas of its own currency. Credit in the
  other currency (a buyer whose country changed) is shown separately; an
  admin converts it under the company's billing (`convert_account_credit`
  with the rate), which writes one entry in each currency.
- **Bank accounts**: keep at least one active account per currency in use
  (TL for buyers in Türkiye, USD for buyers abroad); a new account
  defaults to TL.
- **Deploy order**: the API before the website (an older website keeps its
  last prices until it is rebuilt).

## Payment references

`MSR` + the company's code (4 characters) + its proforma counter (4) + a
check character, shown as `MSR-4F8K-002C-7`. Characters are Crockford
base32 (no I, L, O, U); input is upper-cased, `O` read as `0`, `I`/`L` as
`1`, spaces, dashes and dots ignored, and the prefix may be left out. The
check character is Luhn mod 32: it catches every wrong character and
almost every swap of neighbours (unit tests). References are unique
(database constraint); proforma document numbers are `PF-<year>-<n>`.

## Matching transfers (admin runbook)

Platform panel → **Payments**.

1. **Record** each incoming transfer (amount, currency, date, sender, description)
   or **import the bank statement** (CSV, below). Automatic matching
   suggests a proforma:
   - `reference_amount`: a valid reference in the description and the
     amount is what the proforma still owes: confirm.
   - `reference`: the reference matches but the amount differs: a partial
     payment (the proforma stays `partially_paid` until the rest comes) or
     an overpayment (the rest is kept as account credit): confirm.
   - `amount`: no reference, and exactly one open proforma of all
     companies owes this amount in this currency: check the sender, then confirm.
   - none, with **candidates**: several proformas owe this amount; pick the
     right one by the sender's name.
2. **Confirm** (`match`): the amount is applied to the proforma; what it
   does not need becomes the company's **account credit**, which pays the
   company's other open proformas of that currency (due first, first) and
   every new one at once. A fully paid proforma is fulfilled immediately: the period is
   extended / plan changed / AI credits granted,
   the invoice record created, `payment_received` sent.
3. A transfer for a company without a fitting proforma: match it to the
   company (`tenant_id`): all of it becomes account credit.
4. Not a customer payment (interest, refunds): **ignore** with a reason.
5. **Invoices** → record the official invoice number and date, upload the
   PDF. The workspace sees "issued" and downloads it.

Nothing is applied before an admin confirms. A transfer is matched once
(`409 TRANSFER_NOT_UNMATCHED`). Refunds are made outside Messora; record
them with an `adjust_account_credit` action.

### Statement CSV

UTF-8, a header row, comma or semicolon separated. Columns (Turkish names
accepted): `date`/`tarih` (`YYYY-MM-DD` or `DD.MM.YYYY`), `amount`/`tutar`
(`1234.56`, `1.234,56`, `1,234.56`, `1234,56`), `description`/`açıklama`,
optional `sender`/`gönderen` and `sender_iban`/`iban`. Only incoming
(positive) lines are recorded. The file is in the currency of the bank
account: choose it with the file (`?currency=`). A line is imported once: its fingerprint
covers the date, amount, sender, description and how many identical lines
came before it in the file, so re-importing a statement adds nothing.

```csv
Tarih;Tutar;Açıklama;Gönderen
28.11.2026;3.588,00;MSR-4F8K-002C-7 Aralık aboneliği;ACME GIDA LTD
```

## Admin actions

Tenant detail → Billing (every action needs a reason; both audit logs):
`extend_days`, `comp_months` (move the period end; a company without a
live period gets one from now, and becomes active), `set_cycle`,
`set_status` (`active`, `read_only`, `canceled`), `set_custom_price`
(dollars per cycle, like the list prices with or without tax; `null`
returns to the list price), `adjust_account_credit` (signed dollars), `convert_account_credit` (the TL
credit at the rate entered).
Lists: subscriptions (filter by status), proformas (void an unpaid one),
invoices, and an overview (MRR = paying companies' monthly value, yearly
divided by 12, without tax; ARR; counts by status; collections this and last month;
open amount; unmatched transfers; pending invoices).

## AI credit packs

A catalogue in the pricing setting (default 1,000 / 5,000 / 20,000 credits
for $14 / $59 / $189). A paid pack is a `purchase` lot of the
WP8 AI credit ledger (`credits.Grant`, `reference` = the proforma's
reference), valid 12 months (`ai_credit_validity_months`).

## Meta message fees

**Every company pays Meta for its WhatsApp conversations and messages
itself** (owner decision, 2026-12-08). Meta bills them to the company's own
WhatsApp Business Account, through the payment method the company adds in
WhatsApp Manager, whether the number is connected with the company's own
Meta app or through Messora's Tech Provider app (Embedded Signup). Messora
is not a credit provider: it has no Solution Partner credit line, never
pays Meta on a company's behalf, and never charges, reserves or deducts
Meta's fees from any Messora balance. Messora's own billing is the plan,
AI credit packs and the account credit.

- Onboarding: the panel's **Connect with Meta** page tells the company that
  Meta bills it and, once connected, to add its payment method in WhatsApp
  Manager (see [TECH_PROVIDER.md](TECH_PROVIDER.md)). Without one, Meta
  does not deliver paid templates; Messora does not check this.
- Sends and campaigns are gated only by the subscription (`402
  SUBSCRIPTION_READ_ONLY`, pause reason `subscription_read_only`), never by
  Meta's fees. Campaign estimates and the **Cost** tab stay: they price
  Meta's rate card for planning and are labelled as estimates.
- **The retired message balance.** Until 2026-12-08 companies on the Tech
  Provider connection topped up a TL wallet that Meta's fees were debited
  from. The code is removed (no debits, no checks, no `credit_low` e-mail,
  no `GET /billing/message-balance`, no top-up proformas, no
  `adjust_message_balance` action, no `message_balance` promo codes or
  referral rewards; creating one answers 422). No migration: the
  `message_wallets` / `message_wallet_entries` tables
  keep their history (privacy export and erase still cover them). A
  `message_balance` proforma issued before and paid later becomes account
  credit for the whole amount paid, with no invoice record (nothing was
  delivered); an older `message_balance` promo code answers `409
  CODE_INACTIVE`; campaigns paused with reason `message_balance` show the
  legacy reason and can be resumed.

## Contact tiers

A plan may be sold in contact ranges (`plans.contact_tiers`, Phase 18 P1):
each tier has a key, its upper end `max_contacts` (0 = no limit, the last
tier only) and a monthly price (yearly: its own or ten monthly prices) that
is **added to the plan's price**. The first tier is what the plan includes
(usually price 0). The platform admin edits them in the plans editor
(`PATCH /platform/plans/{key}` with `contact_tiers`; keys unique, upper ends
strictly increasing; `[]` removes them); `GET /api/v1/plans` and the plan
comparison list them (additive fields).

- The company's tier is `subscriptions.contact_tier` (`NULL` = the plan's
  first tier; a tier the plan no longer has falls back to the first). The
  tier's `max_contacts` is the plan's `contacts` limit for the company
  (`entitlements.DBProvider`; the company's own overrides still win).
- `POST /billing/plan-change` takes an optional `contact_tier` (default:
  the current tier on the same plan, else the smallest tier holding the
  current tier's contacts). Price = plan + tier; proformas show the tier as
  its own line when it costs something; the proforma carries `contact_tier`
  and its payment sets it.
- **Upgrades** between tiers (or plan and tier together) during a paid
  period are prorated like plan upgrades: `(new total − current total) ×
  days left ÷ period days`. A **lower** tier is scheduled
  (`pending_contact_tier`) for the next renewal; `DELETE
  /billing/plan-change` drops it. A custom price (enterprise) covers the
  tier.
- The quota itself (what counts, when a period resets) is in
  docs/ENTITLEMENTS.md "Contact tiers and quota".

## Extensions

Paid extensions (docs/EXTENSIONS.md §15; spec
docs/superpowers/specs/2026-12-13-modules-as-extensions-design.md
§5.4–5.6, §5.10) are bought on `POST /extensions/{key}/purchase {cycle?}`
(owner or admin, `settings.update`; not in the mobile app) at the platform
admin's price (`extension_settings`, US cents), converted like a plan's: TL
at `try_price_rates` in Türkiye, dollars elsewhere. Only an extension the
company's offer sells can be bought: its plan's cell (or the manifest's
default) unless the company's own feature override includes or hides it
(`purchasable`, not free, priced), with every extension it requires
included or owned (`409 EXTENSION_NOT_PURCHASABLE`, `EXTENSION_NOT_PRICED`,
`EXTENSION_OWNED`, `EXTENSION_REQUIRES`, `RENEWAL_DUE` while past due,
`EXTENSION_NEEDS_PERIOD` read-only or cancelled).

- **Subscription, paid period**: a proforma of kind `extension` for the days
  left, `price × days left ÷ period days` (the upgrade formula), due in
  `due_days` but never after the period's end; the extension follows the
  plan's cycle (a yearly plan pays the yearly price: its own or ten monthly
  prices). Paid, it is a right (source `purchase`, model `subscription`) to
  the period's end; an open, unpaid renewal is re-issued with its line.
- **Subscription, Messora's trial**: the key waits in
  `subscriptions.pending_extensions` (`effect: pending`) and is a line of
  the next plan proforma issued (`POST /billing/plan-change`); its payment
  gives the right with the period. A key bought after that proforma was
  issued gets its own `extension` proforma for the new period when the
  plan is paid; one the plan no longer sells is dropped
  (`billing.extension_pending_dropped`), and so is one whose requirement
  is dropped and neither included nor owned (reason `requires <key>`): it
  is never charged. Outside the trial and a paid period (read-only,
  cancelled) the plan comes first.
- **One-time**: a proforma of kind `extension` at once; paid, a permanent
  right (`ends_at` NULL) that no plan change, downgrade or matrix edit
  pauses.
- An unpaid `extension` proforma lapses at its due date, like an upgrade;
  buying again replaces an unpaid one. A subscription's `extension`
  proforma paid once its period has ended (the rest of a part payment, a
  transfer landing late) gives no right and is not invoiced: everything
  paid for it becomes account credit (`extension.late_payment_credit`).
- **Renewal**: each bought subscription that runs to the period's end and
  is not cancelled is a line of the renewal (kind `subscription`) unless the
  company's offer on the next plan includes it (nothing to pay) or hides it,
  or an extension it requires is no longer included or owned (it pauses). Paying the
  renewal extends those rights to the new period's end; going past due
  extends them to `grace_ends_at`; read-only lets them end. When the
  period's end moves forward (a `period_extension` reward, the admin's
  `extend_days` or `comp_months`) the bought subscriptions that end with
  the period (or its grace) move with it and renew with it.
- **Cancel**: `POST /extensions/{key}/cancel` keeps the right to the
  period's end and drops the line from the renewal (an open, unpaid renewal
  is re-issued); `DELETE` undoes it. While the renewal that bills it has
  money on it, cancelling (and so uninstalling) is refused with
  `409 PROFORMA_OPEN`: pay the renewal first. A pending key is dropped; an
  open plan proforma that bills it is re-issued without its line (same
  plan, cycle, contact tier and code), or, with money on it, the drop is
  refused (`409 PROFORMA_OPEN`).
- **Codes and custom prices**: a plan's percent or amount code applies to
  the plan's lines only (the extension lines are neither discounted nor
  counted toward its minimum); a company's own price (enterprise) covers the
  plan, extensions are billed on top.
- **Upgrade to a plan that includes a bought extension**: when the upgrade
  is paid the right ends and its unused days become account credit,
  applied to the next proforma: the unused share of what its line actually
  cost (net of discounts and codes, from the paid renewal of the current
  period, else the right's own proforma), never more than today's list
  price for those days. Changing the price model, the matrix or an
  override mid-period credits nothing and sends no notice.

A line of an extension carries `extension` and its text in the six panel
languages (`descriptions`, from the extension's locales); `description_tr`
and `description_en` are two of them.

### Trials, removal, pause notices and benefits

- **Trial**: `POST /extensions/{key}/trial` (owner or admin; not in the
  mobile app) gives a right of source `trial` for the platform admin's
  `extension_settings.trial_days`, once per company and extension ever
  (`tenant_extension_rights_one_trial`; uninstalling and reinstalling never
  restarts it). Only an extension the company's offer sells, with trial
  days, not owned and with its requirements entitled can be tried (`409
  EXTENSION_TRIAL_USED`, `EXTENSION_NO_TRIAL`, `EXTENSION_NOT_PURCHASABLE`,
  `EXTENSION_OWNED`, `EXTENSION_REQUIRES`). When the right ends unbought
  the extension pauses; the installation and its data stay. A trial never
  stops a purchase.
- **Removal and reinstall**: uninstalling an extension with a bought
  subscription cancels its renewal (`billing.extension_cancel`) before the
  installation goes, the right runs to the period's end; a purchase
  waiting for the trial's end is dropped. If billing cannot do that the
  uninstall fails; if the uninstall fails after it, the renewal (or the
  pending purchase) is put back. Installing it again within the paid
  period resumes a bought subscription (`billing.extension_resume`): no
  new proforma, active at once. A pending purchase dropped by an uninstall
  is not restored by a reinstall: buy it again (nothing was charged).
- **Pause notices** (the billing job, `billing_events` kind
  `extension_pause_notice`, once each): `renewal_lead_days` before a
  scheduled downgrade takes effect, the installed extensions the next plan
  does not include and that nothing gives after the change (a right that
  runs on, or a bought subscription the next plan still sells) are
  announced; so are the extensions of a matrix edit's kept time (grace
  rights, note `plan …`) that ends within `renewal_lead_days`, unless the
  current plan includes them again or another right covers them. The
  billing contact and owners get the `extension_pause_notice` e-mail (six
  languages) and the members the panel notification
  `billing.extension_pause`; the audit has `billing.extension_pause_notice`.
  Extension names are in the recipient's language (the e-mail's six
  languages; the panel notification renders in tr and en, its params carry
  all six). A bought subscription the plan still sells renews and is not
  announced.
- **Messora's trial**: paying the plan chosen in the trial sets the plan at
  once, so the installed extensions it does not include pause then (bought
  ones on the proforma do not). In the trial's last three days, with a plan
  proforma open, `/me` `plan.trial_pausing_extensions` lists them
  (`trial_pausing_extension_names`: their names per language) and the
  trial banner names them in the user's language.
- **Benefits**: a code of kind `extension` (a bonus code, redeemed under
  Billing → Redeem a code) or a referral tier of kind `extension` carries
  `extension_benefit {extension, benefit, percent|amount, months}`:
  - `free`: a right of source `promo` (code) or `referral` from now for
    `months` (null: for good);
  - `percent` or `amount` (dollars, converted at the TL price rate in
    Türkiye): a row of `tenant_extension_discounts` for `months` (null: for
    good). Every extension line issued while it runs (a purchase, a pending
    line of the first plan proforma, a renewal line) is that much cheaper,
    never below 1.00, and its descriptions say how much (`(−20%)`). The
    newest running discount counts; the plan's lines are never discounted.
  A free right (code, referral or admin) that covers the whole next period
  drops a bought subscription's renewal line: the bought right lapses at
  the period's end and the free one carries on, never paid twice. A
  benefit granted while the renewal is open and unpaid re-issues it, so a
  free right drops the line and a discount applies at once. When a free
  right ends, the extension pauses: buy it again to keep it (nothing
  renews by itself).
  An extension that does not exist is refused when the code is made or the
  referral settings are saved.

### What the Market shows

`GET /extensions` and `GET /extensions/{key}` add billing's view to each
`offer` (all optional): `price` (`model`, `currency`, `month`/`year` or
`once`) for a purchasable or owned extension with a price, in the
workspace's currency converted like the plan catalogue's prices (no code
discount; absent for TL without a rate); `trial_days` and
`trial_available` (the trial can be started now: purchasable and never
tried, `tenant_extension_rights` source `trial`); and `right`, the
company's current right (`source` purchase, trial, admin, promo, referral
or grace; `state` active, or pending for a purchase waiting for the first
plan proforma; `ends_at`, `cancel_at_period_end`, and for a bought right
its renewal `price` and `currency`). A failure to read them leaves the
offers bare; the Market still answers.

## Card payments (PayTR)

Settings live in the platform panel (**Card payments (PayTR)**,
`platform_settings.paytr`): merchant id, merchant key and salt (sealed with
the installation's key, write-only), test mode, the switch, the callback
address allowlist, the auto-renewal lead (default 3 days) and the retry
schedule (default 1, 3, 5 days). The panel shows the **callback URL**
(`https://hooks.<base>/webhooks/paytr`, without a base domain
`<PUBLIC_APP_URL>/webhooks/paytr`) to enter as PayTR's Bildirim URL.
Turning card payments on needs the id, key and salt. Only the PayTR and
TCMB *addresses* can be pointed elsewhere by the environment
(`PAYTR_BASE_URL`, `PAYTR_IFRAME_BASE_URL`, `TCMB_RATES_URL`, the E2E
fakes); everything else is in the panel.

**Checkout.** `POST /billing/proformas/{id}/card-checkout {store_card}`
records a card payment (`card_payments`, `merchant_oid` = `C` + the
proforma's reference + 12 random characters) for what the proforma still
owes and asks PayTR's iFrame API for a token (step 1: `payment_amount` in
minor units, `user_basket` base64 JSON, `no_installment=1`, `currency` the
proforma's own, `USD` or `TL` for one of before the changeover, the
hash `merchant_id + user_ip + merchant_oid + email + payment_amount +
user_basket + no_installment + max_installment + currency + test_mode`,
HMAC-SHA256 with the key, salt appended). The panel shows PayTR's page in a
dialog (3-D Secure runs there); the billing pages' CSP frames PayTR only
there. PayTR sends its frame to `/payment/return?status=…&order=…` (public,
frameable only by the panel itself), which takes the whole window to the
signed-in result page `/settings/billing/payment-success` or
`/payment-failed`; that page reads the result from Messora (the
callback), never from the address.

**Callback** (`POST /webhooks/paytr`, any host, outside the API guard):
every callback is stored in `paytr_callbacks` first (the form, card tokens
redacted and sealed apart). A wrong hash (`base64(HMAC-SHA256(merchant_oid
+ salt + status + total_amount, key))`, compared in constant time) or a
sender outside the allowlist is refused (400 / 403, outcome `rejected`).
Otherwise the payment is applied **once per `merchant_oid`** (the card
payment row is locked; a repeated callback is `duplicate`):

- `success`: the callback's `currency` must be the order's and the
  collected amount (`total_amount`, minor units) must cover the order;
  otherwise nothing is applied, the callback is kept with the reason and a
  platform admin looks into it. PayTR's hash covers the amount but not the
  currency, so both are checked here. Then the proforma is paid through the transfer path (`pay` → `fulfil`:
  period, plan, tier, credits, balance, invoice record, `payment_received`
  with method card); money the proforma no longer needs (paid meanwhile or
  voided) becomes account credit (reason `card`). A `utoken` (the card was
  kept) is sealed on the subscription and the cards are synced from PayTR's
  card list (`capi/list`).
- `failed`: the attempt is marked failed with PayTR's reason.

The answer is the plain text `OK` (also for `duplicate` and an unknown
order); a processing error answers 500 so PayTR sends it again, and the
platform admin can **re-process** a stored callback (idempotent; a
rejected one cannot be). Platform panel → **PayTR callbacks** (time, order,
company, amount, status, hash, sender, outcome, payload).

**Stored cards** (Kart Saklama). Only PayTR's tokens are stored, sealed:
the customer token on `subscriptions.paytr_utoken_enc`, each card's token
in `saved_cards` with last four digits, brand, bank, type and expiry. No
card number, no CVV, ever. `GET /billing/cards`, `PUT
/billing/cards/{id}/default`, `DELETE /billing/cards/{id}` (deleted at
PayTR too, `capi/delete`; without a card automatic renewal switches off).

**Automatic renewal** (`PUT /billing/auto-renew`, needs a stored card).
The billing job charges the default card for an open renewal
`auto_renew_days_before` days before it is due (Direkt API with the stored
card: `recurring_payment=1`, `non_3d=1`, `sync_mode=1`, the decimal amount in
the proforma's currency,
hash `… + payment_type + installment_count + currency + test_mode +
non_3d`). The attempt is recorded in the job's transaction and charged after
it commits; the synchronous answer settles it and the callback that follows
finds it settled. A failed attempt names the next one (`next_attempt_at`
after 1, 3, 5 days) and e-mails `card_payment_failed`; after the last one
nothing more is tried and the usual timeline goes on: reminders, past due,
grace, read-only.

**Refunds** (platform panel → **Card payments**): all or part of a paid
card payment through PayTR's refund API (`/odeme/iade`, a decimal in
the order's own currency; the API takes no currency, `reference_no`), recorded in `card_refunds` and both audit logs. A refund
does not undo what the payment delivered: adjust the period, credits or
balance with the company's billing actions. The same page asks PayTR about
an order (`/odeme/durum-sorgu`).

**Dollars at PayTR.** The merchant account needs USD switched on by PayTR
(the iFrame API's documentation says to ask them), and stored-card charges
need the Non3D and recurring permissions. The documentation does not say
whether a card stored with a TL payment can be charged in USD: ask PayTR
before relying on it. A refused charge behaves like any failed renewal
(e-mail, retries, the customer pays by hand).

## Exchange rate

A reference only: no price follows it. TL prices follow the **TL price
rate** ("Currency"), which an admin may prefill from the stored bulletin's
forex buying rate. The rate in effect is `pricing.fx_usd_try`; it is there
to look up when an admin converts credit or records a dollar invoice's TL
equivalent.
With the **daily rate** on (the default; platform panel → **Exchange
rate**) the platform job `billing:fx_fetch` (hourly, once, not per tenant)
reads TCMB's `https://www.tcmb.gov.tr/kurlar/today.xml`, stores the
bulletin's USD and EUR rows in `fx_rates` once per bulletin day (every
field) and applies a **new** bulletin's USD rate.

- **Field: ForexSelling (döviz satış)** by default. It is the
  rate dollars are bought at by transfer;
  BanknoteSelling (efektif satış, the cash rate) can be chosen.
- TCMB publishes on business days (around 15:30 Istanbul). On weekends and
  holidays `today.xml` keeps serving the last bulletin; it is identified by
  its own date (`Tarih`), already stored, so nothing changes. A failed fetch
  keeps the last rate and shows the error; the next run tries again.
- A rate set by hand (`POST /platform/billing/fx/manual`, or the pricing
  form) applies at once and is kept in the history; with the daily rate on
  the next bulletin replaces it, so switch the daily rate off to keep one.
- `billing.TCMBSource` implements `FXSource`: the newest stored bulletin
  on or before a day.

## Discount and bonus codes

Codes are the platform's (`promo_codes`, `promo_batches`; Platform → Codes,
`/platform/billing/codes…`); a company's use of one is a tenant row
(`promo_redemptions`). Codes are stored upper-case: entering one is
case-insensitive (`A–Z 0–9 - _`, 3–40 characters).

**Kinds.** `percent` (basis points of the period's net price, half up) and
`fixed` (dollars off per period) are discounts; `ai_credits`, `trial_days`,
`feature` and `extension` (an extension free or at a discount, see
Extensions) are bonus codes that grant a right (`message_balance` is retired:
it can no longer be created, and an existing one answers `CODE_INACTIVE`).

**Rules.** Plans (empty = all) and cycles (empty = both) — discounts only;
validity window (`starts_at`, `ends_at`); total limit (`max_redemptions`,
all companies) and per-company limit (default 1); first purchase only (the
company never paid a plan period); minimum price (discounts, as listed);
an admin may switch a code or a whole batch off. Discounts do not stack:
one reserved or active discount per company (unique index). Bonus codes
may be redeemed next to a discount.

**Where a discount applies.** Only to period proformas (`kind =
subscription`): a first purchase or a returning company enters the code
with the plan choice (`POST /billing/plan-change`, `discount_code`; quoted
first by `POST /billing/codes/preview`); a company in a paid period redeems
it (`POST /billing/codes/redeem`) for its renewals, and an unpaid renewal is
issued again with it. Prorated upgrades, and AI credit packs get no
discount. The discount is a proforma line of its own (`kind: discount`,
negative) before the tax; the tax is computed once on the discounted amount, so the
total, the PayTR basket and the invoice record (`discount_kurus`) follow it.
A discount never leaves less than $1 to pay.

**Duration.** `once` = 1 period, `repeating` = `duration_periods` periods,
`forever` = every period. A period counts when its proforma is paid. Every
later period proforma of a plan and cycle the code covers carries it (manual
and automatic card renewals alike); a period it does not cover gets no
discount and uses no period. When its periods are used it is `completed`.

**Life of a redemption.** discount: `reserved` (with the unpaid proforma
it was entered on) → `active` (first period paid) → `completed`; bonus:
`completed` at once. `released` frees the redemption's place in the limits.

**Release rule.**

- Voiding the proforma a discount was reserved on releases it: replaced by
  another plan choice, cancelled by the company, expired, voided by an admin.
- A card refund does not release anything (as a refund does not undo the
  period, credits or balance it paid for).
- A platform admin may release any redemption (with a reason, both audit
  logs): a discount stops for later periods (an unpaid proforma that
  already carries it keeps its price until voided); what a bonus granted is
  not taken back automatically — adjust it with the company's billing
  actions. Deactivating a code stops new redemptions only; discounts in
  effect continue.

**Concurrency.** Redeeming takes the code row's lock (`SELECT … FOR UPDATE`)
before checking its limits, so concurrent redemptions of one code count one
after the other; `promo_codes` checks `redemption_count <= max_redemptions`
and `promo_redemptions_one_discount` keeps one live discount per company.

**Errors.** 404 `CODE_NOT_FOUND`; 409 `CODE_INACTIVE`, `CODE_NOT_STARTED`,
`CODE_EXPIRED`, `CODE_LIMIT_REACHED`, `CODE_ALREADY_USED`,
`CODE_NOT_APPLICABLE` (plan, cycle, minimum, first purchase, a bonus that
does not fit, a code with the plan choice during a paid period),
`CODE_NOT_STACKABLE`.

**Batches.** `count` codes `PREFIX-XXXXXXXX` (8 random characters without
0/O/1/I/L/U) with the same rules; a collision is simply generated again.
`GET /platform/billing/codes/export[?batch_id=]` is the CSV.

**Rewards.** Rights are granted by `internal/modules/rewards` (its package
comment is the API): `Reward{Kind, Credits, Days, Months, Feature,
Extension, Benefit, Value}`,
`Service.Check` / `Service.Grant(ctx, q, tenantID, reward, source)` in the
caller's transaction, and `billing.Service.GrantReward` in a transaction
of its own (the referral programme's entry point). AI credits become a lot
(source `grant`) valid for the AI credit validity months; trial days extend a trial (or restart one that
ended unpaid, never for a paying company); a period extension moves the
running period's end (see Referral programme); a feature is a
`tenant_feature_grants` row the entitlements provider switches on until it
ends (a running grant of the same feature is extended); an extension
reward is a right of source `promo` or `referral`, or a
`tenant_extension_discounts` row (see Extensions). A referral tier may
carry the same extension benefit (`reward.kind` `extension`).

## Referral programme

Every workspace has one invitation code (8 characters without 0/O/1/I/L/U,
created on first use, `referral_codes`) and a sign-up link
`<app>/signup?invite=CODE`. The website keeps `?invite=` for the visit and
adds it to its sign-up links; the sign-up page keeps it through a GitHub or
Google sign-up (an HttpOnly cookie for 30 minutes) and sends it as
`referral_code`. `GET /auth/signup/invite?code=` tells the page what the
code gives (never who invites). Package `internal/modules/referrals`; the
programme is a platform setting (`referral_programme`), **off by default**.

**Sign-up.** In the sign-up's transaction (`identity.Options.Referral`) a
working code (programme on, code on, inviting company active) makes the new
company a referral of the inviting one (`referrals`, one per invited
company). The anti-abuse rules run there:

| Rule | Flag | Effect |
|---|---|---|
| The owner's address is a member's (`+tag` and Gmail dots folded) | `same_email` | rejected |
| The same company e-mail domain (public providers excepted) | `same_domain` | rejected |
| The sign-up address is one the inviting company's members used within `ip_window_days` | `same_ip` | rejected |
| Another invited company signed up from the address within the window | `repeat_ip` | review |
| `daily_signup_threshold` sign-ups with the code in the last day | `velocity` | review |

A rejected referral gives nothing. Otherwise the invited company gets
`referee_trial_days` extra trial days at once, and its first plan proforma
entered without a code gets `referee_discount_code` (a P2 discount code,
reserved through `billing.ReferralHooks.FirstPurchaseCode`; its own rules
apply, a code that does not fit is left out). The inviting owners get the
`referral_update` e-mail (stage `joined`, the company's name masked).

**Payment and hold.** The invited company's first paid plan period
(`fulfil`, `ReferralHooks.Paid`) moves the referral to `on_hold` until
`hold_days` (14) later. A card refund in the hold (`ReferralHooks.Refunded`)
cancels it; so does a company closed during the hold. The hourly
`referrals:tick` (platform job) decides referrals whose hold ended: the same
stored card on both companies (last digits, expiry and bank: PayTR gives no
cross-customer fingerprint) rejects (`same_card`); a review flag, or the
inviting company already having `monthly_cap` (10) referrals counted this
calendar month (Istanbul; `monthly_cap`), sends it to the **review queue**
(`review`); otherwise it is `qualified`. A platform admin approves (counts
at once, the monthly limit does not apply), rejects (before it counts) or
revokes (after; pending rewards of tiers no longer reached are revoked,
granted ones stay and can be marked revoked one by one).

**Tiers.** `tiers` are `{referrals, reward}`: when the number of qualified
referrals reaches `referrals`, the tier's reward is recorded once
(`referral_rewards`, unique per company and tier, with the reward as it was
defined then) and granted through `billing.Service.GrantRewardTx` (the
rewards service, source `referral`) in one transaction with the reward row.
A reward the company cannot get now (`rewards.ErrNotApplicable`) stays
`pending` with the reason and is tried again by every tick. Granted rewards
send the `rewarded` e-mail. Defaults: 1 → 500 AI credits, 3 → 2,000 AI
credits, 10 → one month free.

**Period extension** (`rewards.PeriodExtension`, `Days` or `Months`):

- a running paid period (active, or canceled before its end) ends `Days`
  later or `Months` calendar months later (the same month arithmetic as
  billing cycles). An unpaid renewal of the old end is voided (a discount
  reserved on it is released) and the billing job issues the next one
  `renewal_lead_days` before the new end, which automatic renewal charges;
  a discount in effect keeps its periods (the free time is not a paid
  period). A renewal with a partial payment on it (or an automatic card
  charge running for it) makes the extension wait until it is paid (the
  period then moves on and is extended);
- a trial lasts that much longer;
- past due, read-only or no period: not applicable now (it waits).

The change is audited as `billing.period_extend`.

**Endpoints.** Panel: `GET /referrals` (code, link, terms, tiers and
progress, referrals with masked names and their status — a review shows as
on hold —, rewards, and what the workspace got if it was invited).
Platform: `GET /platform/referrals` (filters `status`, `tenant_id`,
`flagged`, `q`), `POST /platform/referrals/{id}/approve|reject|revoke`,
`GET /platform/referrals/rewards`, `POST /platform/referrals/rewards/{id}/revoke`,
`GET|PUT /platform/referrals/settings`, `GET /platform/referrals/stats`,
`GET /platform/referrals/codes`, `PUT /platform/referrals/codes/{tenantId}`
(switch a company's code off). Errors: 409 `REFERRAL_NOT_IN_REVIEW`,
`REFERRAL_DECIDED`, `REFERRAL_NOT_QUALIFIED`, `REWARD_REVOKED`.

**Privacy.** Referral rows are the inviting company's (row-level security
on `tenant_id`); an anonymized or deleted invited company's sign-up address
and e-mail domain are cleared from them.

## Not yet

- e-Fatura / e-Arşiv integration (an integrator `invoicing.Issuer`).
- iyzico.
- Bank statement APIs (open banking) instead of CSV.
- Proration credits on downgrade (a downgrade waits for the renewal).
