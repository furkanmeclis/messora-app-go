# Region for every company and user — design sketch

Date: 2026-12-13 · Status: queued. Order of work agreed with the owner:

1. `docs/superpowers/plans/2026-12-13-whatsapp-coexistence-identity.md`
2. `docs/superpowers/plans/2026-12-13-search-commands-mcp-coverage.md`
3. **This document (region)**
4. `docs/superpowers/specs/2026-12-13-iys-extension-design.md` (İYS module, uses the region)

Before implementation, finish the design with the owner (brainstorming) and
write its plan.

## Why

Several rules depend on where a company and its people are, and today the
platform has no such field:

- Billing: PayTR is for Turkish companies; foreign companies are billed in
  USD (CFO decision 2026-12-08: no USD invoices for Turkish customers).
  Today invoices and proformas carry only a `tax_country` default `TR`
  (migration `00104_billing_usd.sql`), not the company's own region.
- İYS (item 4) applies only to Turkish companies and Turkish recipients.
- Defaults such as language, time zone, currency, phone number format and
  legal texts (KVKK vs GDPR) follow the region.

## Owner's requirements (2026-12-13)

- Every **company** (tenant) and every **user** has a region selection.
- It is used by PayTR/billing and by the İYS module.

## First sketch

- `tenants.country` (ISO 3166-1 alpha-2, required for new sign-ups, default
  from sign-up IP/phone with confirmation), and `users.country` (where the
  person works; default = the company's).
- Changing a company's country after it has invoices needs the platform
  admin (it changes billing rules); an audit entry is written.
- Billing chooses provider and currency from `tenants.country`
  (TR → PayTR + TRY + KDV; others → the USD path).
- Settings › Language and time (`/settings/regional`) shows the company
  region; the user profile shows the user region.
- Platform admin sees and filters companies by region.
- Existing companies: backfill from billing details (`tax_country`, phone
  country, address), anything unclear defaults to `TR` and is flagged for
  the admin to review.

## Owner answers (2026-12-13)

- Region limits are on, but in the first scope they affect **only payment**
  (TR → PayTR + TRY + KDV; others → USD) **and İYS**. All other features stay
  open to every region.
- İYS is not hidden from non-TR companies; the İYS gate follows the
  recipient (+90), not the company's region (see the İYS design).
- User region: language, time zone and which legal texts are shown (author's
  call).

## Open for the brainstorming session

1. Which existing companies need manual review: author's call — those whose
   billing country, phone country and address disagree; the platform admin
   confirms them in a review list.
