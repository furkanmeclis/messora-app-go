# Account deletion

People delete their own Messora account in the web panel (profile page,
**Delete account**) or in the mobile app (Settings → **Delete account**).
The App Store requires deletion inside the app. Google Play requires a web
page that explains it, which is `/delete-account` on the website (`/en/…`,
`/de/…`, `/fr/…`, `/it/…`, `/es/…`; `apps/website/src/views/DeleteAccount.astro`).
The privacy policy (§10) links to that page.

This deletes the **person's account**. A company's own data requests
(export, anonymization, deletion of a workspace) stay on Settings → Data and
privacy (`internal/modules/privacy`, the `data_requests` table). A platform
admin's permanent purge is in [PURGE.md](PURGE.md).

## The rules

| Topic | Rule |
| --- | --- |
| Who | The signed-in person, with a personal session (web or mobile). Support sessions, API keys, MCP clients and the assistant are refused. **Platform admins** are refused (`403 PLATFORM_ADMIN`): another admin removes the admin access first. |
| Re-authentication | The account password, plus a TOTP or recovery code when two-factor authentication is on (`identity.ConfirmIdentity`), and `confirm: true`. Every account has a password: OAuth providers only link to an existing account, so there is no OAuth-only account to re-authenticate differently. |
| Workspaces | Each active membership is one of three cases: **leave** (another active owner exists, or the person is not an owner), **transfer** (the person is the only owner and other active members exist: the chosen member becomes owner), or **delete** (the person is the only owner; the only choice when nobody else is a member). The API refuses a request that does not decide every solely owned workspace (`422 VALIDATION_ERROR`, field `workspaces`). |
| Transfer | Applied at once, in the same transaction as the request (`user.owner_transferred` in the workspace's audit log). It is **not** undone when the deletion is cancelled. |
| Delete a workspace | Opens a company `delete` data request for the workspace: auto-approved, in its cooling-off period until the same date as the account (`run_after = scheduled_for`), linked by `data_requests.account_deletion_id`. Cancelling the account deletion cancels it. When it runs, the existing erasure (`privacy.erase`) disconnects Messora's WhatsApp numbers, deletes the workspace's rows (so campaigns, automations and schedules stop), keeps invoices and billing records with the contact details masked, purges the private and public S3 prefixes, and marks the workspace `deleted`. The billing tick skips workspaces that are not `active`, so a deleted workspace is never charged again. Until the date the workspace keeps working. |
| Sessions | Every session of the person ends at once (`identity.RevokeEverywhere`); mobile refresh tokens stop working with them. The web panel clears its cookies and shows the sign-in page with a notice; the app signs out of every workspace of the account. |
| Grace period | `ACCOUNT_DELETION_GRACE_DAYS` (default **30**, 1–90). |
| Cancel | Signing in again before the date (password, passkey, OAuth, mobile, invitation acceptance) cancels the deletion and its workspace deletion requests (`cancelled_by = signed_in`). The profile page and the app show a notice for a week. |
| Erasure | The minutely `privacy:tick` erases due accounts on the system pool: API keys the person created are revoked, open invitations to the address are deleted, notification receipts are deleted, support tickets keep their content without the requester's name and e-mail, platform audit rows lose the actor's e-mail, then the `users` row is deleted. Every foreign key to `users` cascades (sessions, devices, push tokens, passkeys, OAuth links, MFA, preferences, memberships) or is set to `NULL` (authored rows in workspaces that stay). Apple sign-in tokens are revoked afterwards. A failed run is retried (three attempts, then `failed`, shown in the admin panel); a run stuck for 30 minutes is picked up again. |
| Kept | Invoices, proformas and payments (tax law), with contact details masked by the workspace erasure. Workspace audit logs keep the actor's ID, which no longer names anyone (pseudonymous). The `account_deletions` row keeps only the user ID, the dates and the workspace decisions once completed (e-mail, name, IP, user agent and reason are cleared). Backups roll over within the backup retention (`privacy.BackupRetentionDays`). |
| Files | People have no files of their own in S3 (no avatars). Files of a deleted workspace go with the workspace erasure; files in a workspace that stays belong to the workspace. |
| E-mail suppression | Messora keeps no suppression list, so there is nothing to remove. |

## E-mails

`account_deletion_update` (TR/EN, `internal/platform/mailer/templates`),
from the platform sender, in the account's language:

- **scheduled**: the date, the workspaces deleted with the account, a
  sign-in button to cancel;
- **cancelled**: after signing in again;
- **completed**: to the old address, without a link.

## Audit

Platform audit log: `account_deletion.requested`, `account_deletion.cancelled`,
`account_deletion.completed` (the last with no actor). The audit log of each
workspace: `account_deletion.requested` and, for a transfer,
`user.owner_transferred`. A cancelled workspace deletion also writes the data
request's own events.

## Admin

The admin panel's **Account deletions** page (`/account-deletions`) lists
them by status, with the dates, the client (web or mobile), the workspace
decisions, the reason and any error. The user page shows the latest
deletion of that person.

## API

- `GET /me/account-deletion`: the grace period, whether a code is needed,
  whether deletion is allowed, the decision options for each workspace
  (with transfer candidates) and the latest deletion.
- `POST /me/account-deletion` (`202`): schedules it. `409
  ACCOUNT_DELETION_OPEN` when one is already scheduled; `409
  DATA_REQUEST_OPEN` when a workspace to delete already has an open
  deletion request; `409 MEMBER_UNAVAILABLE` when the chosen new owner is no
  longer an active member.
- `GET /platform/account-deletions?status=`: the admin list.

## Storage

Migration `00099_account_deletions.sql`: the global `account_deletions`
table (no tenant, one open deletion per person) and
`data_requests.account_deletion_id`.
