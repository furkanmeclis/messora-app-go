# WhatsApp: coexistence, user identity, reconnection and inbox quick wins

Date: 2026-12-13 · Status: draft for owner approval

## Why

A comparison with other WhatsApp products (Chatwoot, wacrm, Evolution API,
WuzAPI) showed Messora is ahead on the platform layer (Tech Provider
onboarding, several numbers per tenant, throughput control, consent, Meta
cost, SaaS billing) but behind on a few things customers notice:

- Most Turkish businesses run the **WhatsApp Business app** on their phone.
  Today they must give the app up to use Messora. Coexistence lets them keep
  the app and connect the same number to Messora. This is the main sales
  promise: "connect without leaving the app, nothing gets lost".
- Meta is moving to **usernames and business-scoped user IDs (BSUID)**.
  A user who adopts a username may message us without a phone number. Today
  such a message is **dropped** (`messaging/webhook.go` `inbound`, "inbound
  message without a usable sender"). Supporting BSUID is mandatory for Meta.
- When a connection breaks there is no **reconnect** path: the business has
  no way back short of deleting the number and starting over.
- Small inbox gaps: no typing indicator or read receipts to Meta, quick
  replies only on one phone, raw Meta errors at connect time, ad-click data
  stored but unused, no "window closing" inbox filter.

Inbound media mirroring was on the list but already exists (every inbound
media gets a `media_files` row and a `TypeMediaDownload` job that stores it
permanently, `messaging/media.go`); it is out of scope.

## Goals

Part B (quick wins, ship first, one PR each):

- B1. Typing indicator and read receipts sent to Meta.
- B2. Team quick replies stored on the server, shared by web and mobile.
- B3. Plain-language Meta errors during connect, pointing at what to fix.
- B4. Click-to-WhatsApp ad data parsed and shown on the contact.
- B5. "Window closing" inbox filter on web and mobile.

Part A (connection and identity):

- A1. BSUID and username support end to end (receive, store, match, send).
- A2. Reconnection of a broken connection without deleting anything.
- A3. Full coexistence: connect a Business-app number through Embedded
  Signup; app-sent messages appear in the inbox; contacts and up to 180 days
  of history are imported once; limits are respected.

## Non-goals

- WhatsApp Flows management, catalog/commerce, calling, business profile and
  display-name management, SLA metrics (later work).
- Unofficial connections (WhatsApp Web, QR). Everything here is the official
  Cloud API.
- Groups, broadcast lists, view-once, live location for coexistence numbers
  (Meta does not expose them).

## Anti-goals (would make it a failure even if it "works")

- Losing or duplicating messages: an echo or history item must never create
  a second copy of a message we already have, and a username-only customer
  must never split into two contacts once their phone becomes known.
- Sending above Meta's limit for coexistence numbers and getting the number
  restricted.
- Missing the one-time, 24-hour history/contacts sync window silently.
- Showing the business an English Meta error dump.

## Constraints and facts (Meta docs, fetched 2026-12-13)

- Coexistence: requires Tech Provider (we are) and Business app 2.24.17+.
  Embedded Signup v4/v5 includes it by default; our launcher already
  recognises `FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING` and currently rejects
  it (`apps/web/src/lib/embedded-signup.ts`, `settings/meta/tech-provider.tsx`).
  - Skip `/register` (the number is already registered).
  - Subscribe the app on the WABA; webhook fields `account_update`,
    `history`, `smb_app_state_sync`, `smb_message_echoes` must be enabled on
    the Meta app.
  - `POST /{phone-number-id}/smb_app_data` with `sync_type`
    `smb_app_state_sync`, then `history`: each **once only, within 24 h**;
    keep the `request_id`s.
  - History: `history[].metadata{phase 0|1|2, chunk_order, progress}`,
    `threads[]` with `context{wa_id,user_id,username}` and `messages[]`;
    up to 180 days, no groups; media in history only if sent in the last
    14 days (separate webhooks). Declined sharing → error `2593109`.
  - Throughput fixed at **20 mps**. App-sent messages are free and do not
    open service windows.
  - Disconnect: `account_update` `PARTNER_REMOVED` with
    `disconnection_info{reason, initiated_by}`; offboard/reconnect:
    `ACCOUNT_OFFBOARDED` / `ACCOUNT_RECONNECTED`. Deregister API cannot be
    used; the business disconnects from the app.
  - Error `131060` can arrive for first ad-click messages on these numbers.
  - **Country availability is not documented by Meta**; third-party lists
    disagree about Turkey. Must be proven with a live TR number first.
- BSUID: in webhooks since April 2026 (`contacts[].user_id`,
  `parent_user_id`, `profile.username`, `from_user_id`, status
  `recipient_user_id`); `wa_id`/`from` omitted for username adopters unless
  there was contact in the last 30 days. Sending to a BSUID via `recipient`
  (omit `to`) since July 2026; error `131062` when a BSUID is not allowed;
  authentication templates (one-tap, zero-tap, copy-code) cannot go to a
  BSUID. BSUIDs are scoped to the business portfolio.
- Typing: `POST /{pnid}/messages` `{status:"read", message_id,
  typing_indicator:{type:"text"}}`, dismissed on reply or after 25 s.
  Mark-read is the same call without `typing_indicator`; within 30 days;
  marks earlier messages read too.
- CTWA `referral`: `source_url, source_id, source_type, headline, body,
  media_type, image_url, video_url, thumbnail_url, ctwa_clid,
  welcome_message.text`.

## Approaches considered

1. **Extend the existing modules (chosen).** Coexistence is a variant of the
   Tech Provider onboarding (`channels/onboarding.go`), echoes/history are
   new cases in `messaging/webhook.go applyChange`, BSUID is a contact
   identity change. Reuses the outbox, idempotent `wamid` inserts, the
   throttle and the realtime/notifications we already have.
2. **A separate "coexistence" channel type/module.** Cleaner isolation, but
   duplicates onboarding, webhook routing, sending and inbox code paths and
   would drift. Rejected.
3. **Third-party BSP or Chatwoot as a bridge.** Rejected: we are the Tech
   Provider; adding a middleman adds cost and a dependency for no gain.

The owner approved the scope (all of A and B, B first) and full coexistence
(echoes + history + contacts) on 2026-12-13. Approach 1 is the only one that
fits the existing architecture.

## Design

### B1. Typing indicator and read receipts

- `whatsapp.Client`: `MarkRead(ctx, pnid, token, wamid)` and
  `Typing(ctx, pnid, token, wamid)`.
- When an agent opens a conversation (`conversations.MarkRead`), enqueue an
  outbox job that marks the **latest inbound** wamid read at Meta (one call
  covers earlier messages). Skip if older than 30 days.
- Typing: new endpoint `POST /conversations/{id}/typing`; web `ReplyBox` and
  mobile composer call it at most once per ~20 s while the agent types.
  Fire-and-forget; failures are logged, never shown.
- Per-tenant setting "send read receipts to customers" (default on) because
  some businesses do not want blue ticks.

### B2. Team quick replies

- Table `quick_replies(id, tenant_id, shortcut, title, body, media_asset_id
  null, created_by, timestamps)`, unique `(tenant_id, shortcut)`; CRUD in the
  OpenAPI spec; permission: agents read, admins write.
- Variables `{{contact.name}}`, `{{agent.name}}` rendered client-side
  preview, server-side on send.
- Web: "/" picker in `ReplyBox` plus a settings page. Mobile: replace the
  AsyncStorage store in `features/inbox/quick-replies.ts` with the API; on
  first run, offer to upload existing device replies once.

### B3. Plain-language Meta errors

- One shared table (Go + `packages/meta-texts`) mapping Graph error code /
  subcode and our onboarding step codes to: TR/EN title, what happened, what
  to do, and which field or Meta screen to fix. Unknown codes keep the raw
  text plus `fbtrace_id` under a "details" disclosure.
- Used by the Tech Provider page, manual connect, test-connection and the
  account "attention" notifications.

### B4. Click-to-WhatsApp ad data

- On inbound messages with `referral`, store a `contact_referrals` row
  (contact, message, source fields, `ctwa_clid`, first/last seen). Keep all
  of them, not just the first.
- Show "Came from ad: <headline>" with thumbnail and link on the web contact
  detail, the inbox contact panel and the mobile contact panel.
- Segment/automation filter "came from an ad" (trigger condition and segment
  field). Sending conversions back to Meta is out of scope.

### B5. "Window closing" filter

- `listConversations` gains `window=open|closing|closed`; closing = open and
  expires within 4 h (same threshold as the existing `window_closing`
  automation trigger). SQL on `contacts.last_inbound_at`.
- Web inbox filter and a mobile chip.

### A1. BSUID and usernames

- Contacts: add `wa_user_id` (BSUID), `wa_parent_user_id`, `wa_username`;
  `phone_e164` becomes nullable with a check that at least one of
  `phone_e164` / `wa_user_id` is present; partial unique indexes on
  `(tenant_id, phone_e164)` and `(tenant_id, wa_user_id)`.
- Inbound: identify by phone when present, else by `from_user_id`; always
  record `user_id`/`username` from `contacts[]`. When a known BSUID later
  arrives with a phone (or vice versa) for a different row, **merge** the two
  contacts (messages, conversations, tags, consent, notes) in one
  transaction and audit it.
- Statuses: read `recipient_user_id` to match.
- Sending: if the contact has no phone, send with `recipient=<BSUID>`;
  handle `131062` as a permanent, explained failure; block authentication
  templates for phone-less contacts in campaigns preflight and the composer.
- UI: show `@username` (or "WhatsApp user") where we show the phone today;
  search by username; exports include the new columns.
- Campaign audiences, imports and the public API keep working with phones;
  BSUID-only contacts are included in audiences automatically.

### A2. Reconnection

- New account state `disconnected` (in addition to active/error/disabled)
  with `disconnect_reason` and `disconnected_at`. Set on
  `account_update` `PARTNER_REMOVED`, `PARTNER_APP_UNINSTALLED`,
  `ACCOUNT_OFFBOARDED`, and on send errors that mean the token is gone (190,
  0, permission 10/200-299), reusing `errors.Classify`.
- While disconnected: sending is paused (outbox jobs wait, campaigns pause
  with a reason), the inbox shows a banner, owners get one notification.
- **Reconnect button** on the channel: runs Embedded Signup again with the
  same WABA; the existing onboarding resume logic (`onboarding.go` claim:
  "existing TP account → `SetTechProviderAccountToken`") stores the new
  token; on success the account returns to `active`, paused jobs resume.
  For manual (own app) accounts the button opens the token replace form.
- `ACCOUNT_RECONNECTED` (coexistence) clears the state automatically.
- Error `2655093` ("already shared with a partner") gets a B3 explanation.

### A3. Coexistence

Live gate: once onboarding, the sync steps and the watchdog are built
(behind a platform flag), connect one real Turkish Business-app number on
staging through Embedded Signup (see Owner decisions for which number). If
Meta refuses coexistence for Turkey, stop before the webhook/inbox work and
report; A1/A2/B are unaffected.

Onboarding:
- Accept `finish_app` in the web launcher; send `coexistence=true` to start.
- Onboarding steps for coexistence: exchange → claim → subscribe →
  **sync_contacts** → **sync_history** → finish (no register). The two sync
  steps call `smb_app_data`, store `request_id`s and timestamps; a watchdog
  job retries a failed sync until the 24 h deadline and raises an attention
  notice if it is missed.
- Phone number gets `coexistence=true`, `is_on_biz_app`, and a
  `throughput_cap_mps=20` column that `CeilingFor` applies on top of Meta's
  synced value (Meta syncs no longer overwrite our cap).
- Platform setup checklist (Tech Provider settings test) verifies the four
  webhook fields are subscribed on the Meta app.

Webhooks:
- `smb_message_echoes`: insert as outbound message with `source='phone'`,
  `sent_by='phone'`, status `sent`, deduplicated on `wamid`; does not open or
  extend the service window; appears in the inbox with a "sent from phone"
  marker; counts for "awaiting reply" logic (the business answered).
  Automations are not triggered by echoes, except an explicit
  "replied from phone" condition so AI auto-reply can step back.
- `smb_app_state_sync`: upsert contacts (name from the phone's address book
  into a separate `address_book_name` so it never overwrites a name the team
  set); `remove` clears it.
- `history`: store chunks in a staging table keyed by phase/chunk_order,
  import in order as messages with `source='history'` (inbound/outbound by
  `from`), deduplicated on `wamid`, without triggering automations,
  notifications, consent keywords or unread counts; show an import progress
  bar on the channel page from `progress`; history media arriving later
  attaches by message id. `2593109` → "history not shared" note, rest works.

Limits and UX:
- Campaign preflight and forecast use 20 mps and warn on coexistence numbers.
- Disconnect reasons from `disconnection_info` flow into A2.
- Help text: re-link companion devices after connecting; disconnect is done
  in the phone app (Settings › Account › Business Platform).

## Builder-check decisions (calls made by the author, owner may override)

- **Identity storage (A1):** BSUIDs are scoped to a Meta business portfolio
  and a tenant can connect numbers from several portfolios, so identities go
  in a separate table `contact_identities(contact_id, kind phone|bsuid|
  parent_bsuid|username, value, business_portfolio_id null)` with unique
  `(tenant_id, kind, value, business_portfolio_id)`, instead of columns on
  `contacts`. `contacts.phone_e164` stays as the display/primary phone and
  becomes nullable.
- **Merge rules (A1):** automatic only when one Meta payload names both
  identities (phone and BSUID of two of our contacts); any other conflict
  (number change onto another contact's phone, several matches) clears the
  stale phone and creates a "may be the same person" review item a team
  member merges or dismisses. Merges cannot be undone in the product. The
  audit entry (`contact.merged`) has the reason and the ids of what was
  dropped or moved; the personal values (both contacts as they were before,
  the dropped identities, the conflicting values) are in
  `contact_merge_snapshots` and the moved rows in `contact_merge_moves`,
  enough to undo one by hand in the database. (Tightened 2026-12-13 after
  studying Chatwoot, which never auto-merges conflicting identities.)
  - Consent: the most restrictive wins (any opt-out survives; never
    re-subscribe).
  - Name: a name the team set wins over profile names.
  - Conversations on the same number fold into one: messages re-pointed,
    status = open if either is open, assignee of the most recently active.
  - Tags, groups, notes: union. Custom fields: the phone contact's value wins
    on conflict, the other is kept in the merge snapshot.
  - A BSUID that arrives with a **different** phone than its contact has
    means the person changed number: update the contact's phone (old phone
    kept as an identity), do not merge.
- **API and old clients (A1):** `phone_e164` stays in every API, webhook and
  export shape; for phone-less contacts it is an empty string. New fields
  `wa_user_id` and `wa_username` are added. App 1.0.1 and integrators keep
  working; they just see an empty phone.
- **History and echoes in reports (A3):** history-imported conversations are
  created **closed** and keep their real last-message time (they do not jump
  to the top). Echo and history messages (`source` phone/history) are free
  and are excluded from usage, cost, campaign and partner statistics; the
  inbox "messages sent" counters count them separately as "from phone".

## Owner decisions (2026-12-13)

- **Imported contacts:** contacts from the phone's address book
  (`smb_app_state_sync`) and from history threads are created, all with
  marketing and service consent explicitly **off** (not "unknown"), source
  tag `imported_from_phone`. They never enter campaign audiences until the
  person gives consent (stop/start keywords, form, manual change with a
  reason in consent history). Replying to them inside a customer-opened
  service window still works.
- **Live test number:** no spare number yet; the owner will look for one, or
  the Otopoly test number (it already has chat history) can be used. Its
  one-time history sync is acceptable to spend. Because the sync can run
  only once, the live gate (A3 step 0) runs **after** the sync steps and
  their watchdog are built, so the test exercises the real import.
- **Disconnected channel:**
  - Public API and partner sends fail immediately with a clear error and
    the credits are refunded.
  - Inbox and automation sends wait in the outbox and go out after
    reconnect.
  - Campaigns pause with reason `channel_disconnected`. **On reconnect they
    resume automatically**, except when: the team paused or cancelled them
    meanwhile, their end time or linked offer has passed (then they finish
    as "ended while disconnected" with a report of who did not get it), or
    the quiet-hours window is active (they resume when it ends). Resumed
    campaigns keep their remaining recipients only; nobody gets a message
    twice. Owners are notified on pause and on resume, and the campaign
    page shows the pause/resume history.

## Rollout order

1. B1 → B5 (independent small PRs).
2. A1 (BSUID) — mandatory, protects against dropped messages.
3. A2 (reconnection).
4. A3: onboarding + sync steps + watchdog, live gate on staging, then
   echoes/history/contacts webhooks and the inbox work.

Each step: migration + OpenAPI first, Go, web, mobile (mobile changes ride the
next app release; the server stays compatible with 1.0.1).

## Left to the builder

- Exact table/column names, OpenAPI schemas and endpoint shapes.
- Outbox job types and retry counts.
- Copy text (TR/EN, other locales via the existing i18n pipeline).
- Test fixtures: extend `whatsapp/whatsapptest` mock with echoes, history
  phases, state sync, BSUID-only senders and account_update events.
