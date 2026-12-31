# Permanent purge

Removes a company or an account for good. It is for companies that never
paid: tests, demos and abandoned sign-ups. A company's own deletion request
(`data_requests`, `privacy.erase`) keeps its `tenants` row, its invoices and
masked accounts; a purge leaves nothing but one entry of the platform audit
log with the former ID and counts.

Code: `apps/backend/internal/modules/privacy/purge*.go`.

## Commands

In the worker container (it has the system database role):

```bash
# What would go (nothing changes)
docker compose exec messora-worker messora purge company --company <id or slug>
docker compose exec messora-worker messora purge company --company <id or slug> --accounts
docker compose exec messora-worker messora purge account --account <id or e-mail>

# Delete for good
docker compose exec messora-worker messora purge company --company <id or slug> --accounts --execute
docker compose exec messora-worker messora purge account --account <id or e-mail> --execute
```

`--accounts` also purges the accounts whose only company is this one.

In the admin panel: a suspended or deleted company → **Settings** → **Delete
for good**, or an account → **Delete for good**. The panel shows the same
check first and asks for the company's address (or the account's e-mail).
The API only records the request (`purge_runs`); the worker runs it
(`privacy:purge`).

## Ended workspaces

The terms promise that the data of a trial (4.2) or a subscription (15.4)
that ended can be exported for 30 days and is then deleted. Nothing is
deleted by itself:

1. **The day it counts from**: the end of the trial, or the day the workspace
   turned read-only (the grace days still belong to the subscription). The
   number of days is the setting **Days until deletion** in the admin panel's
   billing settings (`pricing.deletion_days`, 30 by default, never less).
2. **Warnings**: the billing job (every 15 minutes) writes the date to
   `workspace_deletions` and e-mails the owners and the billing address 14 and
   3 days before (`workspace_deletion`). There are always at least 7 days
   between the first e-mail and the date; a job that ran late moves the date,
   and so does a longer setting. A shorter setting does not change a date that
   was announced. The billing page shows the date too.
3. **A plan is bought** (or an admin sets the status back): the row goes in
   the same transaction, with an audit entry on both sides.
4. **Approval**: admin panel → **Data requests** → **Ended workspaces**, also
   on the admin's "Today" list. Once the date passed, an admin with the right
   to purge opens one workspace, sees what goes and types its address.
5. **Checked again** by the worker, holding the company's row: the date passed,
   nothing was bought since and no payment is on its way (a card payment
   without an answer, a transfer with the company's reference, a partly paid
   proforma). Otherwise the run is refused (`not_due`, `payment_pending`). The
   company is closed in that transaction, so nothing can be bought any more.

A workspace that never paid is purged with the accounts that belong only to
it. One with invoices, payments or accepted contracts is erased like a
company's own deletion request, which keeps those records (without the
person's e-mail address and phone number); the entry in the platform audit log
says which (`kept_records`). A deletion that failed stays in the list and can
be approved again. Suspended companies are not on the list: purge them by hand.

## What is refused

| Reason | Code |
| --- | --- |
| The first company (`tenant.DefaultID`) | `first_company` |
| An active company: suspend it first | `company_active` |
| Issued invoices | `issued_invoices` |
| Received payments: booked payments, paid card payments (refunded ones too), matched or waiting bank transfers | `received_payments` |
| Platform admins: remove the admin access first | `platform_admin` |
| The only owner of a company that is not deleted | `sole_owner` |
| An ended workspace that runs again or whose date has not come | `not_due` |
| An ended workspace with a payment on its way | `payment_pending` |

## What goes

1. The company closes and its webhook endpoints stop, so nothing is sent.
   Messora's app leaves its WhatsApp accounts (Tech Provider).
2. Stored files (private and public) and search documents. They go before the
   rows: a purge that fails can be started again while the company exists.
3. In one transaction: every row of every table with a foreign key to
   `tenants` or a `…tenant_id` column. The tables are read from the
   catalogue, so a new one is covered. Then linked e-mail tickets, the
   provider application, platform audit entries about the company, the
   accounts (with `--accounts`) and the `tenants` row. One row left rolls
   everything back.
4. Sign in with Apple authorizations of purged accounts are revoked.

What Ora does for a person by itself, what it remembers of them and their greeting go with
the account.

Files of the assistant are the person's own: those of a purged account go too, in
every company.

An account loses everything that refers to it or names its e-mail address.
What the person wrote in a company that stays keeps no author. Two things stay
on purpose: a bank transfer marked as ignored loses only its link to the
company, and security log entries the person made in another company keep the
former ID.

A text of a purged person or company that is still on the website leaves only
itself and its signature in `feedback_takedowns` until an admin marks it removed
(docs/SUPPORT.md "On the website").

If the company had been invited, the inviting company's referral row for it
goes too; rewards already granted stay in its balance.

Backups keep the data until they roll over (`privacy.BackupRetentionDays`).
