# Notifications

Per-user notifications of a workspace (Phase 18 P6): `internal/modules/notify`,
migration 00044, the panel's bell (`components/notification-center.tsx`),
Account → Notifications, Settings → Notifications and the admin panel's
Web push page.

## Sending

A producer describes what happened and calls `notify.Send` in the
transaction of its change:

```go
err := notify.Send(ctx, tx, notify.Event{
    Kind:     notify.ConversationAssigned,
    Users:    []uuid.UUID{assignee},          // or Permission: "campaigns.start"
    Exclude:  []uuid.UUID{actor},
    Params:   map[string]string{"actor": "Deniz", "contact": "Ayşe"},
    Link:     "/inbox?status=all&c=" + id.String(), // a panel path
    GroupKey: id.String(),                     // coalesce on this object
    Key:      "msg:" + messageID.String(),     // idempotency (optional)
})
```

`Send` writes the outbox task `notify:deliver` with the tenant of `ctx`
(it refuses a context without a tenant). The worker resolves the
recipients (active members; with `Permission`, those whose role grants
it), and for each one, in one transaction:

1. inserts a receipt `(event key, user)`: a retried task skips people it
   handled (the key is `Key`, else the task id `outbox:<id>`);
2. resolves the person's channels (below); with none, stops;
3. coalesces: an unread notification of the same kind and `GroupKey`
   updated within the kind's window gets `count + 1` and the new words,
   otherwise a new row; words are rendered in the person's language;
4. in-app: publishes `notification.created` (`notification_id`, `kind`,
   `category`, `count`, `coalesced`, `unread_count`; no text) on the
   person's channel `user:<user_id>`;
5. a **new** notification (not a coalesced one) queues `notify:push`
   unless quiet hours are on, and `notify:email` when the person's e-mail
   is immediate and not quiet; otherwise it waits for the digest
   (`email_pending`).

When the in-app channel is off the row is still written (it carries the
push or e-mail) but the notification center does not list it.

## Catalogue

| Kind | Category | In-app / push / e-mail | Coalesces | Sent by |
| --- | --- | --- | --- | --- |
| `conversation.assigned` | inbox | on / on / on | 10 min per conversation | assignment (not to oneself) |
| `conversation.message` | inbox | on / on / off | 15 min per conversation | customer message of an assigned conversation, to the assignee |
| `note.mention` | inbox | on / on / on | 10 min | `@name` in an internal note (e-mail local part, first name, full name without spaces; only members who may open the conversation; not the author) |
| `conversation.handoff` | inbox | on / on / on | 10 min | AI escalation or a person's handover to someone |
| `campaign.finished` | campaigns | on / off / on | — | completed campaign, to its creator (else `campaigns.start`) |
| `campaign.failed` | campaigns | on / on / on | — | failed campaign |
| `import.finished` | contacts | on / off / off | — | finished or failed contact import, to who started it |
| `automation.failed` | automations | on / off / on | 1 h per automation | failed run, to `automations.manage` |
| `plan.limit_approaching`, `plan.limit_reached` | billing | on / off·on / on | 24 h | P1 (contact ranges) |
| `billing.payment_due`, `billing.payment_failed` | billing | on / off·on / off | 24 h | P1 (billing e-mails go out already) |
| `support.reply` | support | on / on / off | 10 min | P8 (the branded `support_reply` e-mail goes out from the support module, so the notification's own e-mail is off) |
| `security.new_login` | security | **always** / off / off | — | identity, with the `login_alert` e-mail |

Adding a kind: a `Def` in `catalog.go` (category, defaults, window, TR/EN
words with `{param}` placeholders and `{count}`), its label in the panel's
`notifications.kinds`, then `notify.Send` where it happens.

## Preferences

Three levels, each channel separately: the catalogue's default ← the
workspace default (`notification_workspace_defaults`, Settings →
Notifications, `settings.update`, audited) ← the person's choice
(`notification_preferences`). The API stores only what differs from the
next level, so a later change of a default reaches everyone who did not
choose. Locked channels (security in-app) cannot be turned off.

- **E-mail delivery:** immediate, hourly or daily summary (08:00 in the
  person's time zone); `null` follows the workspace.
- **Quiet hours:** a daily window in the person's time zone (may wrap
  midnight). No push and no immediate e-mail inside it; the e-mail waits
  and goes out with the first digest run after it; in-app is unaffected.
- The digest runs every 15 minutes per tenant (`notify:digest`): hourly
  at least 55 minutes after the last one, daily once a day from 08:00,
  never in quiet hours; one waiting immediate e-mail is sent as
  `notification`, more as `notification_digest` (20 listed, "and N more").

## Mobile push

The mobile app's channel `mobile_push` (docs/MOBILE.md): default as web
push, quiet hours and coalescing as above, sent through Expo
(`notify:mobile_push`, receipts `notify:mobile_receipts`), IDs and the deep
link only unless the person enables previews (`mobile_previews` in
`/me/notification-preferences`; Account → Notifications → Mobile app →
"Show message previews"). The matrices of Account → Notifications and
Settings → Notifications have a "Mobile app" column. Tickets with
`DeviceNotRegistered` drop the device's token at once, receipts are read
after 15 minutes with the same rule, five other refusals in a row drop it
too. Admin: `GET/PUT /platform/mobile-push` (admin panel → Platform
settings → Mobile push; the Expo access token is sealed and write-only).

## Web push

- The platform admin sets it up (admin panel → Web push, `GET/PUT
  /platform/web-push`): enabled, subject (`mailto:` or `https:`), and a
  P-256 VAPID key pair created on the first save or on request; the
  private key is sealed (AES-GCM, AD `platform:web_push.vapid`) in
  `platform_settings.web_push` and never shown. Regenerating invalidates
  existing subscriptions. 30 s cache per replica.
- Account → Notifications subscribes this browser: a **push-only** service
  worker `public/push-sw.js` registered with scope `/push/` (no page lives
  there, so it never controls or caches a page; the PWA clean-up keeps it),
  `PushManager.subscribe` with the public key, `POST /me/push-subscriptions`.
  Devices are listed and removed per person and workspace.
- `internal/platform/webpush`: RFC 8291 `aes128gcm` encryption (verified
  against the RFC's test vector), RFC 8292 VAPID (ES256), TTL 12 h,
  `Urgency: high`, `Topic` = hash of kind + group (one pending message
  per conversation). Endpoints go through the SSRF-safe client (https,
  public addresses). 404/410 deletes the device; five refusals in a row
  too. The message carries title, body, absolute link (with
  `?workspace=` at the shared app host) and the notification id.

## E-mail

`notification` and `notification_digest` (docs/EMAIL.md), as the
workspace (identity's branding, link origin and sender), in the
recipient's language, with an unsubscribe link to Account →
Notifications. A read notification is not e-mailed.

## Realtime

`user:<user_id>` (wire `tenant:<tenant_id>:user:<user_id>`) is a
server-side subscription of the connection token; a subscription token or
`/realtime/sync` for it is issued only to that user. Events:
`notification.created` and `notification.read` (`notification_id` or all,
`unread_count`). The re-sync returns the person's notifications changed
since, as `notification.created` (100 at most).

## API

| Operation | |
| --- | --- |
| `GET /notifications?before&unread&limit` | items, `unread_count`, `has_more` |
| `POST /notifications/{id}/read`, `POST /notifications/read-all` | `updated`, `unread_count` |
| `GET/PUT /me/notification-preferences` | the matrix with defaults and locks, digest, quiet hours, time zone |
| `GET/PUT /settings/notifications` | workspace defaults |
| `GET/POST /me/push-subscriptions`, `DELETE …/{id}`, `POST …/test` | devices, and whether web push is available with its key |
| `GET/PUT /platform/web-push` | admin host only |

All are session-only (not in the public API); the person's own
operations work while the workspace is read-only.

## Retention

Daily per tenant (`notify:retention`): read notifications after 30 days,
all after 90; receipts after 7 days.
