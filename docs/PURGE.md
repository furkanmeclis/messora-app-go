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

## What is refused

| Reason | Code |
| --- | --- |
| The first company (`tenant.DefaultID`) | `first_company` |
| An active company: suspend it first | `company_active` |
| Issued invoices | `issued_invoices` |
| Received payments: booked payments, paid card payments (refunded ones too), matched or waiting bank transfers | `received_payments` |
| Platform admins: remove the admin access first | `platform_admin` |
| The only owner of a company that is not deleted | `sole_owner` |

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

An account loses everything that refers to it or names its e-mail address.
What the person wrote in a company that stays keeps no author. Two things stay
on purpose: a bank transfer marked as ignored loses only its link to the
company, and security log entries the person made in another company keep the
former ID.

If the company had been invited, the inviting company's referral row for it
goes too; rewards already granted stay in its balance.

Backups keep the data until they roll over (`privacy.BackupRetentionDays`).
