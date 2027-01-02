# WhatsApp Cloud API integration

Messora talks only to Meta's official WhatsApp Cloud API (Graph API, default
version `v26.0`, configurable with `META_GRAPH_API_VERSION`).

## Connecting an account

Companies connect through Messora's own Meta app with **Connect with Meta**
(Embedded Signup; platform setting `tech_provider.enabled`, see
[TECH_PROVIDER.md](TECH_PROVIDER.md)). Connecting with a Meta app of the
company's own (Phase 17 WP5; the guide in Turkish is
[META_SETUP.md](META_SETUP.md)) is off unless the platform setting
`tech_provider.own_app_enabled` allows it. For that method there are no
platform-wide Meta credentials: `META_APP_ID`, `META_APP_SECRET`,
`META_VERIFY_TOKEN`, `META_ACCESS_TOKEN` and `META_WABA_ID` are ignored (the
API warns at start-up when one is set). With Connect with Meta a number can
also stay in the WhatsApp Business app (coexistence, see [Phone app data](#phone-app-data));
that has a switch of its own, which is off.

With a Meta app of the company's own:

1. In Meta for Developers create a Business app with the WhatsApp product;
   note its **App ID** and **App secret** (App settings → Basic).
2. In Meta Business Suite create a **system user**, give it the
   `whatsapp_business_messaging` and `whatsapp_business_management`
   permissions on your WhatsApp Business Account (WABA) and the app, and
   generate a permanent access token.
3. In Messora open **Settings → WhatsApp / Meta** (or call
   `POST /api/v1/channels/accounts`) and enter a name, the WABA ID, the App
   ID, the App secret and the access token — all required. The token is
   checked against Meta before anything is stored; phone numbers and
   templates are imported. Tokens and app secrets are encrypted with
   `APP_ENCRYPTION_KEY` and never returned by the API.
4. Enter the workspace's callback URL and verify token (same page) in the
   app's webhook configuration and press **Test connection**
   (`POST /api/v1/channels/accounts/{id}/test`): it checks the token with
   the app (`debug_token`), the WABA's phone numbers and the app's webhook
   subscription on the WABA (`GET /{waba}/subscribed_apps`; subscribes the
   app with `POST` when it is missing), and whether webhooks arrive.
   It also reads where Meta sends the numbers' message webhooks: the
   WABA's alternate callback URL for the app (`override_callback_uri` in
   `GET /{waba}/subscribed_apps`) and each number's
   `GET /{phone-number-id}?fields=webhook_configuration` (number, WABA, app,
   in Meta's order; up to five numbers). An address that is not Messora's
   (the keyed or host callback URL, an earlier key of the workspace, the
   Tech Provider address) is a warning. From Messora's own data: a number
   with at least 5 outbound messages delivered or read in the last 7 days
   but no customer message in that time gets a warning to check
   Business Settings → Accounts → WhatsApp accounts → the account → the
   number → **Conversation routing**, where Meta can route customers'
   messages to another business or app while statuses still come here
   (Meta has no API to read that setting). These checks only warn or skip
   (`skipped` when Meta refuses the read or there is too little traffic);
   they never fail the test.

### Keeping the connection alive

Tokens copied from the App Dashboard ("temporary access token") or Graph
Explorer expire within hours or a day; the account then stops sending. Use a
**System User** token with *Token expiration: Never* (Business Settings →
Users → System users → Generate new token). The panel walks through it.

Messora asks Meta about every token (`debug_token`) when it is connected or
replaced, and again every six hours:

- invalid tokens, missing `whatsapp_business_messaging` /
  `whatsapp_business_management` permissions and tokens without access to
  the WABA are refused with the reason;
- the token's type and expiry are shown under Channels; an expiring token is
  flagged, and owners and admins are e-mailed a week before it stops working
  (and when Meta refuses it), at most once a day;
- with the App ID and app secret, a short-lived user token is exchanged for a
  long-lived (about 60 days) one automatically;
- replacing the token of a flagged account brings it back into service at
  once; **Check connection** re-validates on demand.

### Disconnected accounts

An account becomes `disconnected` (migration 00116) when its connection ends:

| `disconnect_reason` | What happened |
| --- | --- |
| `partner_removed` | `account_update` `PARTNER_REMOVED`: the company removed Messora in the WhatsApp Business app or in Business Manager |
| `app_uninstalled` | `PARTNER_APP_UNINSTALLED` |
| `offboarded` | `ACCOUNT_OFFBOARDED`: Meta ended the number's use with the API |
| `token_lost` | Meta refused the token of two message sends (error 190, 0, 10 or 200–299) within 24 hours, and the token itself when asked about it |

A stored token that cannot be decrypted (sealed with another
`APP_ENCRYPTION_KEY`, or not by Messora) is no server error: the account gets
the status `error` with the text "connect the account again" and the button for
it, requests answer `409 channel_disconnected`, and a message fails with that
reason. It is not marked as disconnected, because the cause may be the server's
key: once the token opens again, the next check takes the flag back. The log
has `a stored access token cannot be decrypted` with the account's id.

One refused token may be a blip, so it is only counted
(`whatsapp_accounts.token_error_at`) and the message is tried again 90
seconds later. Refusals less than a minute after the first are the same
observation (sends run in parallel and take up to 20 seconds). A send that
works clears the count. Errors about one message, errors without a code, and
Meta's restrictions of an account (368, 131031, 131045), do not disconnect.

The second refusal is confirmed before anything else happens, because the
codes are also used for a single message: Meta is asked about the token
itself (`debug_token` and the account's number list, as **Check connection**
does), outside the row lock.

| Meta's answer | What follows |
| --- | --- |
| the token or its permission is refused | the account is disconnected |
| the token works | the count is cleared and only that message fails, with Meta's reason |
| no clear answer (network, timeout, 5xx, rate limit) | nothing is decided: the message waits 90 seconds to 5 minutes, without using up an attempt, and Meta is asked again. An API or partner message does so until it is 24 hours old; then it fails and its credits go back |

One worker asks at a time, and at most once a minute per account
(`whatsapp_accounts.token_probe_at`); the others' messages wait. The answer
is dropped when the account got a new token or was connected again
meanwhile.

`PARTNER_REMOVED` and `PARTNER_APP_UNINSTALLED` may be about another partner
when the account is connected through the company's own app, so there the
same question is asked first (task `channels:confirm_disconnect`, repeated
for a day while Meta gives no clear answer). If the token works the event is
only stored.

The state covers the whole WhatsApp Business Account, for accounts through
Messora's app and for own apps. `channels.MarkDisconnected` and
`MarkReconnected` are its only ways in and out; both run in the caller's
transaction under the account's row lock, and repeated events change
nothing. Events from before the last change (webhooks arrive out of order)
are ignored. While it lasts:

- messages from customers are stored and shown as always;
- inbox, AI and automation messages are `held` without a task. After the
  reconnect they are sent, each one checked again: a free-form message whose
  24-hour window closed meanwhile fails with `OUTSIDE_SERVICE_WINDOW`;
- sends with an API key and partner sends are refused (`409
  channel_disconnected`, before credits are taken); the ones already queued
  fail with that code at once, and partner credits are released;
- running campaigns (and those waiting for the messaging limit) are paused
  with reason `channel_disconnected`. The open row in `campaign_pauses`
  keeps the account, the reason and the previous status in `detail`. A pause
  by a person stays theirs. Starting or resuming is refused; scheduling is
  allowed, and a campaign whose time comes pauses with the same reason;
- the inbox shows a banner, and the people with `channels.manage` get one
  notification (`channel.disconnected`);
- the token check and the syncs leave the state alone.

`ACCOUNT_RECONNECTED`, finishing the connection with Meta again, or saving a
new access token that works ends it. An account without a token is never
connected by the event alone; a send that finds no token disconnects the
account (`token_lost`) and waits. **Check connection** ends it only for
`token_lost`. Switching the account off ends it too: what waited then fails
with `ACCOUNT_DISABLED`. Switching it on again asks Meta about the stored
token first and is refused (`409 channel_disconnected`) when it is missing or
no longer works. A number that moves to another account (connected
there, or found there by a sync) takes its waiting messages with it, and the
campaign reaper releases within a minute any message that is still `held`
although its account is connected and its campaign is not paused.

#### Connecting it again

Nothing is deleted. **Reconnect** on the channel needs `channels.manage`:

- an account connected through Messora's app opens Meta's window again. The
  browser sends the account with the result (`reconnect_account_id`), so
  another number (`409 RECONNECT_OTHER_NUMBER`) or another WhatsApp Business
  Account (`409 RECONNECT_OTHER_WABA`) is refused with an explanation and
  nothing changes. The number's known PIN is used again;
- an account with the company's own app gets a new access token;
- when one of its numbers now belongs to another WhatsApp Business Account of
  the company, that account is connected as usual and the number moves there
  with what waits for it. Once the former, disconnected account has no
  number left, it is switched off (`disabled`) and its token, templates and
  route are removed; with another number it keeps them and can be connected
  again. An account of another workspace is never taken over.

For 10 minutes after a reconnect (`channels.ReconnectGrace`, counted from
`reconnected_at`) a new token is not judged: the scheduled checks and syncs
skip the account, and a send Meta refuses waits without counting.

The campaigns the disconnect paused go on by themselves
(`campaign:resume_reconnected`, and a sweep each minute for a pause stored
just after the reconnect or a number that moved). Only people who are left
get the message; someone whose message may have reached Meta without an answer
(`unknown`) is not sent to again.

| At the reconnect | What the campaign does |
| --- | --- |
| nothing in the way | resumes; notification `campaign.resumed` |
| quiet hours | waits, `resume_at` is their end |
| its offer, or the limited-time offer in its parameters, ended | `cancelled` with `end_reason` `ended_while_disconnected`, or `offer_ended` if it ended after the reconnect (while waiting for quiet hours); first every message on its way gets its result; the people left are cancelled recipients (class `never_sent`); `campaign.not_resumed` |
| Meta restricted the account after the pause, and campaign protection stops on that | stays paused with `spam_protection`; `campaign.not_resumed` |
| its template moved to another category | stays paused with `template_category_changed` until a person decides; `campaign.category_changed` |
| its template is missing or not approved | stays paused with `template_unavailable`; `campaign.not_resumed` |
| the workspace may not send | stays paused with that reason; `campaign.not_resumed` |
| a person paused it (also while disconnected), cancelled it or chose a time | what the person chose |

A file a customer sends while the token is dead is fetched later, for as
long as Meta keeps it (7 days).

## Webhooks

`GET /api/v1/channels/meta-connection` (panel: Settings → WhatsApp / Meta)
shows the workspace's own values for the Meta App dashboard:

| Field | Value |
|---|---|
| Callback URL | `https://hooks.<TENANT_BASE_DOMAIN>/meta/<webhook key>` — unique to the workspace, unguessable (32 random bytes). Base: `HOOKS_PUBLIC_URL`, default `https://hooks.<TENANT_BASE_DOMAIN>`, or `<PUBLIC_APP_URL>/webhooks` without a base domain. The same key also answers under `/webhooks/meta/<key>`. |
| Verify token | generated per workspace, rotatable |
| Fields | `messages`, `message_template_status_update`, `message_template_quality_update`, `message_template_components_update`, `template_category_update`, `phone_number_quality_update`, `phone_number_name_update`, `account_update`, `business_capability_update`, `user_preferences` |

Subscribe the app to **every** field in the list (Meta App dashboard →
WhatsApp → Configuration → Webhook fields → *Subscribe*). Fields that are not
subscribed are simply never sent: Messora cannot detect it. What each field
is used for:

| Field | Used for |
|---|---|
| `messages` | inbound messages and delivery statuses, including the `pricing` object (see [Cost and account signals](#cost-and-account-signals)) |
| `message_template_status_update` | template review results with Meta's explanation, pausing, disabling and the category |
| `message_template_quality_update` | template quality score (`GREEN`/`YELLOW`/`RED`/`UNKNOWN`) on the template |
| `message_template_components_update` | a template was changed in WhatsApp Manager: its account's templates are read again |
| `template_category_update` | Meta changed a template's category, or announces that it will ([Templates](#keeping-templates-current)) |
| `phone_number_quality_update` | portfolio messaging limit and throughput upgrades; triggers a re-read of the number's quality rating |
| `phone_number_name_update` | Meta reviewed a display name: the status is read again and an approved name takes effect (see below) |
| `business_capability_update` | portfolio messaging limit changes |
| `account_update` | restrictions, violations, bans, offboarding … — stored as account events |
| `history`, `smb_app_state_sync`, `smb_message_echoes` | numbers that stay in the WhatsApp Business app (through Messora's app only): chat history, contacts and messages sent from the phone, see [Phone app data](#phone-app-data) |
| `user_preferences` | a customer stopped or resumed marketing messages in WhatsApp |

Every POST must carry a valid `X-Hub-Signature-256` made with the app secret
of one of **that workspace's** accounts. **Without an app secret all
webhooks are rejected** — Messora never accepts unsigned events. Entries for
a WhatsApp Business Account the workspace has not connected are dropped and
counted (Settings → WhatsApp / Meta → Connection health), so one company's
app cannot inject events into another company's account. The security model
is in SECURITY.md ("Meta webhook'ları").

The workspace's own address (`https://<workspace host>/webhooks/whatsapp`,
also `/webhooks/meta`) accepts the same webhooks, resolved by host, for
existing set-ups. The keyed address is preferred: it does not depend on the
domain. **New address** rotates the key; the previous address keeps working
for a chosen grace period (0–168 hours). **New verify token** replaces the
verify token at once (Meta asks for it only when the URL is verified).

Processing:

- The raw body is stored (`webhook_events`) before `200 OK` is returned, and a
  worker task processes it. Meta retries for up to 7 days; identical bodies are
  stored once, and inbound messages are unique by WhatsApp message ID, so
  retries never create duplicates.
- The raw body is kept for debugging: **30 days** after it came when it was
  processed (`RETENTION_WEBHOOK_EVENTS_DAYS`), **90 days** (or the setting,
  when that is longer) when it was not, whether it failed or is still
  waiting. Only one a worker has at that moment is left for the next run.
  `whatsapp:webhook_cleanup` deletes in small batches every 6 hours. The data
  of the WhatsApp Business app is taken out of the body as soon as it is
  applied, staged or dropped; the hash of the original stays, so a redelivery
  is still recognised.
- A deleted contact leaves the raw bodies too: the deletion writes a keyed
  hash of their phone, user ids and username (`webhook_forget`), and the next
  run of the same job, **within 6 hours**, goes through the bodies once for
  everybody deleted before it began. A body that is still waiting to be
  processed is handled in a run after that; until then the hash stays, at
  most the 90 days the body itself can stay.
- Delivery statuses are applied **monotonically** (sent → delivered → read).
  Meta does not guarantee order: a late `delivered` after `read` only fills in
  `delivered_at`; `failed` is accepted only before delivery.
- A status for a message Messora has not yet matched (the send response may
  still be in flight) is retried for 15 minutes before it is dropped.
  The log then says "dropped status updates for messages Messora did not send"
  with the number, `sent_by` (`none`: sent without callback data, so by another
  app or the phone; `other_app`; `messora`: it carries an id like ours, but the
  message is not here), the kinds, Meta's pricing category and the age.

## Sending and delivery guarantees

`POST /api/v1/messages` stores the message and schedules sending in the same
transaction, then returns `202` with status `pending`. Use an
`Idempotency-Key` header to retry the request itself safely.

Meta's send API has no idempotency key, so Messora is careful about what it
retries:

| Outcome | Examples | What happens |
|---|---|---|
| Accepted | Meta returned a message ID | `sent`; webhooks advance it |
| Definitely not sent | connection refused, DNS failure, `130429` throughput, `131056` pair rate, `131000`/`131016`/`133004` transient, HTTP 429 | back to `pending`, retried with backoff (up to 8 attempts) |
| Rejected | `131047` outside 24 h window, `132xxx` template errors | `failed` with Meta's code (`failure_class` `rejected_by_meta`) |
| Rejected for this customer | `131050` stopped marketing in WhatsApp, `131026` undeliverable | `failed`; the contact is flagged (stopped marketing / undeliverable) and further sends of that kind are refused before Meta — see [CONSENT.md](CONSENT.md) |
| Ecosystem limit | `131049` marketing withheld for this user | a campaign's message: `failed` (`ecosystem_limit`), its recipient gets a new one no earlier than 24 h later, as the campaign's plan says ([CAMPAIGN_ANALYTICS.md](CAMPAIGN_ANALYTICS.md#planning-the-later-tries)); any other: `deferred`, retried no earlier than 24 h later, `failed` after three attempts |
| Blocked by consent | the contact opted out after the message was queued | `skipped` right before sending (`failure_class` `blocked_by_consent`, reason in `error_code`) |
| Account problem | `0`/`190` token, `10`/`200-299` permission, `368`/`131031` restriction | `failed`; the account is flagged `error` with a readable reason (expired, invalidated, missing permission), owners and admins are e-mailed, and further sends fail fast until the connection check passes or the token is replaced |
| **Unknown** | timeout after the request was written, connection reset, gateway 5xx without Meta's error body, worker crash mid-send | `unknown`; **never re-sent automatically** |

Unknown messages are reconciled by the status webhook: Messora puts its own
message ID in `biz_opaque_callback_data`, which Meta echoes in status
updates, so a message whose response was lost still becomes `sent`,
`delivered` or `read`.

Outside the 24-hour customer service window only approved templates are
accepted (`422 OUTSIDE_SERVICE_WINDOW`); the window opens with the
customer's last inbound message to the sending number (reactions and system
notices do not open it).

### Contacts without a phone number

Someone who hides their number in WhatsApp is a contact with an empty phone,
a business-scoped user id (BSUID) and often a username
(`contact_identities`). `messaging/recipient.go` decides where a message
goes:

- A contact with a phone is always sent to the phone (`to`).
- Without one, the message goes to the user id of the sending account's
  business portfolio, in `recipient` (with `recipient_type: individual`).
  A user id is **never** put in `to`: Meta answers 200 with a wamid and
  drops the message. The test double refuses it.
- Without either, the message is refused before Meta is called
  (`422 CONTACT_NOT_REACHABLE`). An id that another portfolio got does not
  count: Meta knows it to that portfolio only.
- Authentication templates (one-tap, zero-tap, copy-code) need a phone
  (`422 TEMPLATE_NEEDS_PHONE`). Meta's own refusal is `131062`: the message
  fails for good, the account is not flagged.
- A contact can have several user ids and usernames. The one WhatsApp named
  last in a message is shown and sent to (`contact_identities.last_seen_at`,
  written only when it was not the shown one already); ids in a status do not
  count, as a status can be late.
- The address is looked up again when the message is sent, so a phone that
  became known while it waited is used.

`POST /messages` takes `contact_id` in place of `to`. API answers and
webhooks keep `phone` as a string (empty here) and add `wa_user_id` and
`wa_username`; searches find `@username`. Campaigns skip who cannot be
addressed (reasons in CONSENT.md), and the wizard counts them beforehand.

## Cost and account signals

### Message cost

Meta charges per delivered message (per-message pricing). The status webhook
carries a `pricing` object — on the `sent` **or** the `delivered` status,
never both — with `type` (`regular` = charged; `free_customer_service`,
`free_entry_point`, … = free), `category` (`marketing`, `utility`,
`authentication`, `authentication-international`, `service`, …),
`pricing_model` and the deprecated `billable`. **It contains no amount.**

Messora stores these on the message (`pricing_type`, `pricing_category`,
`pricing_model`, `billable`) together with the recipient's country
(`recipient_country`, derived from the number's calling code), and prices it:

- a free type costs `0` (`cost_source = free`);
- a `regular` message gets the price of the imported **rate card** for the
  recipient's market and the category, in the account's currency, valid on
  the day the message was sent (`cost_source = rate_card`). For tiered
  categories (utility, authentication) the tier is chosen by how many billable
  messages of the same category went to the same market earlier in the
  calendar month;
- without a matching rate the cost stays empty — Messora never guesses.

A later status without `pricing` never clears stored values. The message API
returns `pricing_category`, `pricing_type`, `cost_amount` (decimal string)
and `cost_currency`.

### Rate card

Meta publishes no pricing API; prices are published as a rate card per
currency (<https://developers.facebook.com/docs/whatsapp/pricing>) and change
at the start of quarters. Messora ships **no prices**. Convert Meta's card
into the CSV below and import it under **Settings → Meta rate card** (or
`POST /api/v1/settings/meta-rates/import`, multipart field `file`, permission
`settings.update`). `GET /api/v1/settings/meta-rates` lists what is stored;
the optional `country` (prices that apply there: its market's, otherwise
`Other`), `market`, `category`, `currency` and `current=true` (only today's
prices) narrow it.

The daily price check (docs/AI.md "Price check") reads the dates of the current
and the announced cards from
<https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md>
and warns (Admin → Meta rate card, alert `price_check`) when one is not
imported. It cannot import the card: Meta links the files only through signed,
expiring addresses in the rendered page.

```csv
market,countries,category,price,currency,effective_from,tier_lower,tier_upper,source
Turkey,TR,marketing,0.0000,USD,2026-10-01,,,Meta rate card 2026-10
Turkey,,utility,0.0000,USD,2026-10-01,1,100000,Meta rate card 2026-10
Turkey,,utility,0.0000,USD,2026-10-01,100001,,Meta rate card 2026-10
Rest of Western Europe,AT;BE;CH;…,marketing,0.0000,USD,2026-10-01,,,Meta rate card 2026-10
Other,,marketing,0.0000,USD,2026-10-01,,,Meta rate card 2026-10
```

| Column | Meaning |
|---|---|
| `market` | Meta's market name: a country ("Turkey") or a group ("Rest of Western Europe"). Countries without their own row use the market `Other`. |
| `countries` | ISO 3166 alpha-2 codes of the market, separated by spaces, `;` or `\|`. Needed on one row of the market only; a country belongs to one market. |
| `category` | `marketing`, `utility`, `authentication`, `authentication-international` or `service` |
| `price` | price per message, dot decimal, at most 6 decimals (`0.0436`) |
| `currency` | ISO 4217 code; must be your WhatsApp account's currency (shown under Channels; read from Meta) |
| `effective_from` | first day the price applies (`YYYY-MM-DD`). A price is valid until the next `effective_from` of the same currency, market and category, so importing a new quarter keeps the history. |
| `tier_lower`, `tier_upper` | optional volume tier: the message's number within the calendar month, inclusive (`1`–`100000`, then `100001`–empty). Leave both empty for untiered prices. |
| `source` | optional note (e.g. which card the row came from) |

The delimiter may be `,` or `;` (as Excel saves it in many locales). The
whole file is rejected, with every problem listed, when any row is invalid;
re-importing the same file changes nothing.

**One card for the whole platform (Phase 17 WP8).** The card is platform
data: the platform admin panel imports it (`POST /platform/meta-rates/import`),
every company reads the same card for message prices, cost estimates,
forecasts and analytics, and no company can change it. It is published:

- in every workspace: Settings → **Meta ücretleri** (read-only, with the
  effective dates);
- as public JSON on any host, without authentication:
  `GET /api/v1/meta-rates` (same shape as `/settings/meta-rates`:
  `{"data": [MetaRate…]}` with `effective_from` / `effective_to`),
  `Cache-Control: public, max-age=300`, `Access-Control-Allow-Origin: *`,
  60 requests per minute per client address.

### Meta's own cost (reconciliation)

Once a day (`meta_cost_reconcile`) Messora asks Meta's `pricing_analytics`
for the last three days (daily granularity, broken down by phone number,
country, pricing category and pricing type; metrics `COST` and `VOLUME`)
and stores the figures in `meta_cost_daily`. Meta calls these costs
approximate; they are in the account's currency. Accounts that use a
solution partner's credit line get volumes without cost — the cost column
stays empty.

### Number and account signals

Every hour (`whatsapp_signal_sync`), after an account is connected and on
**Sync**, Messora reads per number the `quality_rating`, the messaging
limit (`whatsapp_business_manager_messaging_limit`, which is the business
portfolio's) and the `throughput` level (`STANDARD` = 80, `HIGH` = 1,000
messages per second), and the account's `currency`. The send throttle uses
each number's throughput as its ceiling (80 while unknown) and still halves
the rate on Meta's throughput error.

An empty messaging limit in Meta's answer keeps the stored one. While a
number has none (or one Messora cannot read), its campaigns use the limit
another number of the account has, else **250 people a day**; the default is
never stored, and the API marks it with `assumed: true` (`campaign_limit` of
a phone number, `limit` of the forecast, the queue and the resume preview).

Webhooks keep these current between syncs: `phone_number_quality_update`
(limit changes, `THROUGHPUT_UPGRADE`; it also triggers a sync because it
does not carry the quality rating), `business_capability_update` (limit),
`message_template_quality_update` (the template's `quality_score`).
`phone_number_name_update` (the result of a display name review; it also
triggers a sync).
These and `account_update` alerts (restrictions, violations, bans,
offboarding …) are kept in `whatsapp_account_events`.

**Display name.** Every sync also reads `name_status` and `new_name_status`.
While the name is in review, declined or expired, Meta refuses messages with
error `131037`; the number's row, the campaign check and the error text say
so. An approved name only takes effect once the number is registered again,
within 14 days: Messora does that by itself with the PIN it registered the
number with (every 12 hours until it works). A number of the company's own
Meta app, whose PIN Messora does not know, is registered again by the company.
A number that stays in the WhatsApp Business app is never registered.

`user_preferences` (a customer chose *Stop* or *Resume* for the business's
marketing messages in WhatsApp) is stored append-only in
`meta_user_preferences` and raised as the internal event
`meta.user_preference`, which sets the contact's "stopped marketing in
WhatsApp" flag (Resume clears it; see [CONSENT.md](CONSENT.md)). Meta then rejects marketing templates to that
customer with error `131050`.

## Inbox

Messages are grouped into **conversations**, one per customer and business
number. A conversation is never stored separately from its messages: every
inbound or outbound message write updates it in the same transaction
(`apps/backend/internal/modules/messaging/conversation.go`).

- **Window.** `last_inbound_at` is the last window-opening customer message;
  `window_open` / `window_expires_at` (= `last_inbound_at` + 24 h) tell the
  panel whether a free-form reply is possible. The same value is what
  `messaging.Queue` checks for every non-template message, from the inbox
  and from `POST /messages` alike. Consent is checked for every message
  (`422 CONTACT_OPTED_OUT`, `MARKETING_STOPPED`, `CONTACT_UNDELIVERABLE`,
  `OPT_OUT_REQUESTED`, `CONSENT_UNKNOWN`); the rules per category are in
  [CONSENT.md](CONSENT.md).
- **Visibility.** `conversations.read_all` (owner, admin, manager) sees
  everything. With only `conversations.read` (agent) a user sees
  conversations assigned to them or to nobody, on every endpoint: list,
  detail, history, media, events, mark read, reply and the
  `conversation:<id>` realtime channel. Anything else answers `404`, the same
  as a conversation that does not exist. API keys follow the same rule (a key
  is never an assignee, so `conversations.read` gives the unassigned ones).
- **Assignment and status** need `conversations.assign`, which every built-in
  role that answers customers has (agents too: they take, hand over and
  close the conversations they see). `GET /conversations/assignees` lists who
  can be chosen, with their open conversations. Assignees must be active
  users who can read conversations. The
  next customer message reopens the conversation automatically (recorded as
  a `reopened` event without an actor). Outbound messages never reopen.
  Every change is kept in the conversation's history and in the audit log.
- **Unread** counts customer messages for the whole team and is reset by
  `POST /conversations/{id}/read` (the panel does it when a conversation is
  opened).
- **Media** of inbound messages is downloaded by the worker and served by
  `GET /conversations/{id}/media/{mediaId}` after the visibility check, with a
  parsed Content-Type, `inline` disposition only for common image, video and
  audio types (everything else, including SVG and HTML, is an attachment),
  `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`.
  The panel loads files through the `/bff/media/...` route, never directly.
- **Realtime.** `conversation.updated` (IDs, status, assignee, unread count)
  goes to `inbox:all` and `conversation:<id>`; message events carry
  `conversation_id`. Events on `inbox:all` contain identifiers only; the
  panel re-reads the data through the API with the user's permissions.

### Messages WhatsApp does not pass on

For some things a customer does, Meta sends only a message of type
`unsupported` (error 131051) with a kind and no content. Messora stores the
kind (`unsupported_kind` on the message and in the list's `last_message`, in
Meta's words; a kind or form that is new breaks nothing).

| Kind | In the inbox |
| --- | --- |
| `revoke` (deleted for everyone), `edit`, `pin`, `keep_in_chat`, `poll_update` | an event: a line in the conversation. It is not unread, starts no wait and reopens nothing; no notification, automation, AI turn or `message.received` webhook; the list keeps the message before it |
| `poll_creation`, `gif`, `group_invite` and everything else, known or not | a message of the customer: unread, reopens, and waits for an answer. It opens no service window |

Meta does not say which message a deletion or an edit was about, so the panel
marks none. `placeholder: view_in_app` (131060, below) is something else.
Migration 00281 filled in the kind of older rows whose raw event was still
stored.

### Reactions

Reactions behave like in WhatsApp: each side (the customer and the
business) has at most one reaction per message; a new emoji replaces the
side's previous one and an empty emoji (Meta sends `""`) removes it.

- **Storage.** A reaction is still a message of type `reaction`: inbound
  from the webhook, outbound from `POST /messages` (target by wamid) or
  `POST /conversations/{id}/messages` with `type: reaction` and
  `reaction: {message_id, emoji}` (target by Messora message id, which must
  belong to the conversation and have reached WhatsApp). Both payloads keep
  the target's wamid at `payload.reaction.message_id`; the partial index
  `messages_reaction_target_idx` (migration 00071) serves the lookups. A
  reaction does not open the service window and, from the panel, does not
  take a conversation over from the AI.
- **API.** Every message carries `reactions`: the current reaction of each
  side (`emoji`, `direction`, `by` = contact, member or system, `at`), the
  side's latest reaction that was not refused (`failed`, `skipped`,
  `cancelled` do not count). A reaction message carries `reaction`:
  `target_message_id` (null when the target is not stored), `target_wamid`
  and `emoji`.
- **History.** `GET /conversations/{id}/messages` leaves out reaction
  messages whose target is stored; they are shown on the target. A reaction
  to a message older than the history stays a row of its own (the panel
  draws a compact line).
- **Realtime.** A new, replaced, removed or refused reaction publishes
  `message.updated` (`changed: reactions`) for the target message on the
  conversation's channels, besides the reaction's own `message.created` /
  `message.status`.
- **Engagement.** Positive and negative emojis still raise the automation
  reaction trigger and campaign analytics as before (`engagement.go`).

## Media

Inbound media (image, video, audio, document, sticker) is downloaded by the
worker into the private object store ([STORAGE.md](STORAGE.md); the
`messora-media` volume with the default local driver) before Meta's 7-day
expiry, with size (100 MB) and checksum checks. Outbound media is sent by Meta
media ID or by HTTPS link.

The thread shows what was sent, too. `InboxMessage.media` is filled for

- a library file (`media.asset_id`: an offer's image, a file picked from the
  library): `media.id` is the library file's id, read from the stored payload
  when the history is read, so messages sent earlier show it as well. Whoever
  reads the conversation may open it, also when the file is private;
- a file uploaded in the composer (`POST /media`, then its id, from a member):
  the worker keeps a copy like it does for inbound media. API keys and
  automations get no copy: they send one file to many customers.

`GET /conversations/{id}/media/{mediaId}` serves both, and the pictures of link
previews. When a file was stored, `message.updated` (`changed: media`) tells
open threads.

## Phone app data

A number that stays in the WhatsApp Business app (docs/TECH_PROVIDER.md §8)
sends three more webhooks. Meta sends their content **once**, so nothing is
dropped because it could not be applied: it stays in `coexistence_events`
with the reason (`last_error`), is tried again (after a minute, then ever
longer, at most daily) and is deleted after **30 days**. What was imported is
deleted from there at once. Deleting a contact also takes the person out of
what is still waiting.

**People deleted during an import do not come back.** While the import of a
number can still receive or retry a part, deleting a contact for good (at once,
from the trash or after 30 days; [INBOX.md](INBOX.md#contacts-in-the-trash)) also writes a row per phone, user id and username to
`coexistence_forgotten`: an HMAC with a key derived from
`APP_ENCRYPTION_KEY`, so the row names nobody. The import leaves these people
and their messages out and counts them (`coexistence_imports.skipped`); the
others of the same part are imported. WhatsApp may name a person by a phone
in one part and by a user id in the next: when a kept or later part gives a
deleted person both, all their names are remembered, as of the deletion.
**What remains:** when nothing ever links the two, or a part with only the
unknown name is imported before the link comes, nobody can tell that it is
the deleted person, and they become a contact again. The other way round, when
the kept data gives one phone two user ids (a number that changed hands), both
count as the deleted person: the old history of both stays out. More than 10
further names for one person are a mistake in the data and are not followed;
then only the names the contact has are used. The workspace's own numbers are
never remembered, and whom a message quotes says nothing about who it is from
or to. The rows go when the import is over for good, and after **38 days** at the latest: 8 days in which Meta can still
deliver and 30 in which a failed part is tried again. After a change of
`APP_ENCRYPTION_KEY` the rows written before are not recognised any more. A
message exchanged after the deletion, a contact the team creates and a CSV
import may create the person again; their old history still stays out.
Merging two contacts is not a deletion.

**Messages written on the phone** (`smb_message_echoes`) are applied with the
webhook and appear live in the inbox: outbound, `source` and `sent_by`
`phone`, once per WhatsApp message id. They count as the business's answer,
but:

- they open or extend no service window, start no automation and have no
  cost; they are in no usage, campaign, partner or response figure
  (`from_phone` of `GET /ops/overview` counts them apart), and their
  delivery statuses go to no outgoing webhook;
- the AI and automatic replies step back: unsent ones to that person, also
  those held by a pause or a lost connection, are `skipped` with
  `replied_from_phone` (checked again right before sending; what a person of
  the team wrote is always sent), a conversation of the AI goes to the
  team, and an automation started by a message does not answer it any more
  (templates and what follows a delay step are still sent);
- an echo with the text of a message that is being sent right now waits half
  a minute: it may be that one;
- edits and deletions change the stored message (`edited_at`, `revoked_at`);
  the file of a deleted message is deleted as well.

A live message or echo whose copy came with the history first takes that copy
over and counts as new: it opens the conversation, notifies, and starts
automations, the AI and STOP like any other.

A message the Cloud API does not get (error 131060) is stored as
`unsupported` with `placeholder: view_in_app`.

**The address book and the history** (`smb_app_state_sync`, `history`) are
imported by `whatsapp:history_import`, one number at a time, in batches of
at most 200 messages or 100 people: first echoes that had to wait, then the
address book, then the history by `phase` and `chunk_order`. A part that
keeps failing for a reason outside its data is put off after five tries, so
that it does not hold up the others. `next_item` holds the place, so an import goes
on where a crash stopped it, and messages are unique by their WhatsApp id.

- The address book's name is kept in `contacts.address_book_name` and never
  replaces the name the team gave. `remove` clears it, the contact stays.
- A person Messora did not know becomes a contact with the tag
  `imported_from_phone` and **both consents off** (docs/CONSENT.md). They do
  not count towards the plan's contacts until a message goes through Messora
  (docs/ENTITLEMENTS.md).
- All of it is old information: it never changes or moves a phone number,
  user id or username. Contradictions become a review item.
- Imported messages have `source: history` and their real times. Their
  conversations are created closed and read, and nobody is notified; no
  automation, keyword or webhook runs.
- An imported message opens a service window only when the customer wrote it
  **after** the number came to the Cloud API and less than 24 hours ago. Meta
  opens none for a message from before that.
- Files come later, for the last 14 days only: until then the message is a
  `media_placeholder` (`placeholder: view_in_app`). They are downloaded
  by `whatsapp:history_media` behind everything else (queue `bulk`) and count
  towards the workspace's storage.
- `history_import` of `GET /channels/phone-numbers` has the state: `waiting`,
  `running`, `done`, or `declined` (Meta's 2593109: the business did not
  share its history; everything else works). `coexistence_sync` next to it has
  the state of the two requests, which tells why there is no import. After
  `declined`, connecting the number again asks for the history once more
  (docs/TECH_PROVIDER.md §8).

**In the panel and the app.** Coexistence is built but switched off for
customers until the test with a real number passes (docs/TECH_PROVIDER.md
§8).

- A message with `source: phone` carries "Sent from the phone". Imported ones
  carry nothing; one line after the last of them says that the imported chat
  ends there.
- An edited message says so next to its time. A deleted one shows only that
  it was deleted, and cannot be quoted or reacted to. A placeholder says to
  open the message in WhatsApp on the phone.
- Channels shows a card for these numbers: the limit of 20 messages per
  second, the address book, the history with its progress, and what Meta
  changes about such a number. It refreshes itself while something is coming.
- A contact shows its `address_book_name` when it differs from the name.

## Read receipts and typing indicator

- **Read receipt.** When a person opens a conversation with new customer messages
  (`POST /conversations/{id}/read`), the transaction queues `whatsapp:mark_read`.
  The worker marks the newest customer message read at Meta; one call covers the
  earlier ones. Messages older than 30 days are skipped.
- **Typing.** `POST /conversations/{id}/typing` (needs `conversations.reply` and a
  visible conversation) shows "typing..." for up to 25 seconds and marks the latest
  customer message read. The panel and the app call it while an agent types, at most
  once per 20 seconds; the server also forwards at most one per conversation per 20
  seconds (a Redis key with a 20 s expiry).
- **Setting.** Workspace setting `send_read_receipts` (on by default; Settings, General)
  turns both off for companies that do not want blue ticks.
- **Failures** at Meta are logged, never shown and never retried; the next open or
  keystroke tries again.

## Link previews

A text message with a link shows the page's title, description and picture
(`InboxMessage.link_preview`), for its first link, received or sent.

- **When.** Storing the message queues `whatsapp:link_preview`; the worker reads
  the page and publishes `message.updated` (`changed: link_preview`). The result
  is kept per workspace and address (`link_previews`, by the address's SHA-256)
  and shown on every message with that link. A new message with the same link
  reads the page again after a week, or after an hour when it had no preview.
  Campaign and template messages are not looked up.
- **What is read.** Only `text/html` with status 200, at most 1 MB: Open Graph,
  then Twitter cards, then `<title>` and the description. Without a title there
  is no preview.
- **The picture** is fetched by the worker (at most 5 MB and 16 megapixels),
  decoded, scaled to 800 pixels and stored as a JPEG. Phones and browsers load
  it from Messora, never from the page's server.
- **Protection.** The addresses come from strangers. Requests go through
  `platform/safehttp`: every resolved address must be public (no loopback,
  private, link-local, metadata or carrier ranges), the connection goes to the
  checked address, and each of at most four redirects is checked again. Only
  http and https on ports 80 and 443, eight seconds, no cookies, credentials or
  referrer.
- **Signed links** are never opened: an address with a user name, a presigned
  object store query (`X-Amz-…`, `X-Goog-…`, `Signature`, `sig` …) or a token,
  password or key parameter. This holds for redirects and pictures too. No
  address is logged or put into a queue payload.

## Testing without Meta

- `apps/backend/internal/modules/whatsapp/whatsapptest` is a programmable Graph API mock:
  it scripts Meta error codes, slow answers, dropped connections and gateway
  errors, and builds signed webhook payloads (statuses with a `pricing`
  object, `user_preferences`, quality, capability, account and template
  quality updates). It also answers `GET /{waba}?fields=currency` and a
  scriptable `pricing_analytics`. The integration tests in
  `apps/backend/internal/app/whatsapp_integration_test.go` and
  `apps/backend/internal/app/metacost_integration_test.go` drive the whole flow with it.
- `META_DRY_RUN=true` refuses every request to Meta's hosts; it is forced on
  when `APP_ENV=test`, so tests can never message real customers.
- `META_GRAPH_BASE_URL` points the client at another host (the mock).

## Manual smoke test with a real test number

Run only with a Meta **test** number and recipients who agreed to receive test
messages.

1. Create a Meta app with the WhatsApp product; note the test number's phone
   number ID, the WABA ID, a System User token and the app secret (a
   temporary token works for a quick test but expires within a day).
2. Expose Messora over public HTTPS (`SITE_ADDRESS=your.domain`).
3. Connect the account in the panel; confirm the number and templates appear.
4. In the Meta App dashboard subscribe the webhook with the values from
   Settings → WhatsApp / Meta; Meta's verification request must succeed,
   and **Test connection** must pass.
5. From the recipient's phone send "hi" to the test number; the message appears
   in `messages` with status `received`.
6. Send a text reply via `POST /api/v1/messages`; it becomes `sent`, then
   `delivered` and `read` as the recipient opens it.
7. Send the `hello_world` template to a recipient who has not written in 24 h.
8. Send an image from the phone; the file appears under the media volume.
9. Rotate the token in the panel; sending keeps working.

## Templates with variables and media

Campaigns, inbox replies and automation steps fill a template the same way
(`template_params`, or `template.params` on an inbox reply):

| Field | Fills |
|---|---|
| `header` / `body` | variables: a list for `{{1}}` templates, an object for named ones. Values are fixed text or contact placeholders: `{{name}}`, `{{first_name}}`, `{{phone}}`, `{{email}}`, `{{var1}}`…`{{var5}}`, `{{attr:<key>}}` |
| `buttons` | the dynamic end of URL buttons, by button position (`["", "summer-sale"]` fills button 2) |
| `fallback` | a value for a placeholder that is empty for a contact; without it the contact is skipped |
| `header_media` | the image, video or document of a media header: an uploaded media `id` (kept 30 days by Meta) or a public `https` `link` |
| `location` | a location header: `latitude`, `longitude` (decimal degrees, sent as strings like Meta's examples), optional `name` and `address` (placeholders allowed) |
| `coupon_code` | the code of the copy code button (15 characters in limited-time offers) |
| `expiration_time_ms` | when a limited-time offer ends (Unix milliseconds); WhatsApp counts down to it |
| `cards` | carousel cards in order: each `header_media`, `body` and `buttons` (URL suffix, or a quick reply's payload, by button position) |
| `otp_code` | the code of an authentication template; Meta's body and the OTP button both take it |
| `flow` | a Flow button: `flow_token` (Meta's default `unused`) and `flow_action_data` for the first screen |

Before a campaign starts (and before an inbox reply or automation step is
sent) the values are checked against the template: a missing header image,
location, variable, URL button suffix, coupon, offer end or card is reported
instead of failing at Meta for every recipient.

The send payload follows Meta's examples: components in the order header,
body, `limited_time_offer`, buttons by index, `carousel`. Button `index` is
the button's position in the template, so in a limited-time offer with a
copy code button the URL button is index 1 (Meta: "if the template uses a
copy code button, value must be 1"). Messora sends indexes as strings; Meta's
own examples use both (carousel: strings, LTO: numbers).

Creating a media-header template needs an example file for Meta's review:
the panel uploads it with `POST /api/v1/templates/samples` (Meta's Resumable
Upload API, which needs the account's App ID). The file is also kept in the
library and chosen already when the template is sent.

## Keeping templates current

Templates are Meta's; `message_templates` mirrors them. Two ways lead in:

- **Webhooks** (`channels/template_changes.go`): status, quality, category and
  content changes. The status webhook also carries what the API does not say:
  the rejection's explanation and recommendation (`rejection_info`) and the
  details of a pause or a coming disable. `REINSTATED` and `UNARCHIVED` are
  stored as `APPROVED`, as Meta's API reports them.
- **Sync** (`channels:template_sync`): every hour for each active account
  (`whatsapp_template_sync`), at the account's own minute within the first 50,
  so accounts do not all ask at once; also after a quality or content webhook
  and an edit, when connecting and on **Sync**.

Both store the change under a lock and report the difference to what was
stored: the `template.status` event, an entry in `whatsapp_account_events`
(`template_change`, `template_category`: the template's timeline) and the
`template.*` notifications ([NOTIFICATIONS.md](NOTIFICATIONS.md)). Whoever
comes second finds no difference, so a change is told once. A webhook older
than the stored status is dropped; a sync leaves a row alone that a webhook or
an edit changed after the sync began. Templates seen for the first time are
never announced, and more than three changes of one kind in one sync become one
notification.

A sync also queues `library:template_files`, which finds the library file behind
each media header ([LIBRARY.md](LIBRARY.md#the-file-behind-a-template)), and
counts when the account's templates were last used: `last_used_at` is stored
for sends outside campaigns up to `template_use_counted_at`. Lists add the
campaigns and the messages since then, at most 30 days back.

`newest_at` orders templates by age. Meta does not say when a template was
made: it is the date it was submitted here, else the earlier of Meta's last
change and the time Messora first saw it. It is not a creation date and must not
be shown as one.

A category matters for the price. When Meta announces a change
(`correct_category`, with a time in the webhook) it is kept in
`announced_category` until it happens; then `previous_category` says what it was.
Campaigns sending the template stop and ask again
([CAMPAIGN_ANALYTICS.md](CAMPAIGN_ANALYTICS.md#the-templates-category)).

**Tags** (`template_tags`, `template_tag_links`) are Messora's own and never go
to Meta. A tag is on the template's *name* within its account, not on one
language version: the versions are one template to the people who sort them, and
a version that a sync removes and brings back keeps its tags.

**Figures** (`GET /templates/{id}/stats`) come from Messora's own messages and
campaign recipients. Meta's template analytics are not used: once enabled they
cannot be switched off, and they are not available for accounts in the EU.

### Editing a submitted template

`PATCH /templates/{id}` replaces every component (`channels/template_edit.go`).
Meta's rules, checked before Meta is asked:

| Rule | Answer |
|---|---|
| Only approved, rejected and paused templates | `TEMPLATE_NOT_EDITABLE` |
| Approved: once in 24 hours, 10 times in 30 days. Meta does not say how many are left, so Messora counts the edits it sent (`template_edits`); edits made in WhatsApp Manager are unknown to it, and Meta's own refusal is shown | `TEMPLATE_EDIT_LIMIT` with the time of the next one |
| No scheduled, running or paused campaign uses it (Messora's own rule: the template may go back to review) | `TEMPLATE_IN_CAMPAIGN` naming them |
| Name and language never change; the category only of rejected and paused ones | validation error |

A media example that stays is sent as the address `GET /templates/{id}`
returned: Messora reads it from Meta's CDN and uploads it again, because Meta
takes only a fresh handle. The edit is recorded before Meta is asked, so two at
once cannot pass the limit, and the record is removed when Meta refuses.
Members who need approval for a new template need it for an edit
(`template.update`).

**When Meta refuses.** The log gets a warning `meta refused a template request`
for an edit, a creation and a deletion, with `operation`, `account_id`,
`template_id` (not for a creation), `http_status`, `code`, `subcode` and
`fbtrace_id`; never Meta's message (it may quote the template), the template's
text or the token. An edit refused with code 100 is not counted, the template
is read from Meta again (Meta may have changed its status or category), and the
answer carries the explanation `template_edit_refused` in the panel's six
languages. The panel keeps what was typed and offers **Submit as a new
template**: the same content under a free name on `/templates/new`, carried in
the browser tab. The template's own media examples are chosen again.

Why Meta refuses an edit that its rules allow is not known. Seen once: an
approved template whose category Meta had changed during review, edited about
eleven minutes after its approval. Another could be edited half an hour after it
was submitted, so nothing here waits for a time. Meta's error list has a similar
message under subcode 2388039; whether an edit gets that subcode has not been
confirmed, so no code depends on it: read the `subcode` in the log first.

## Template components

`POST /api/v1/templates` checks the components against the limits Meta
documents before anything is submitted
(`apps/backend/internal/modules/channels/components.go`); a violation is a
`VALIDATION_ERROR` whose `field` names the component, e.g.
`components.2.buttons.1.text`. The panel's builder (`/templates/new`)
checks the same limits as you type.

| Component | Rules |
|---|---|
| Header | `TEXT` (60 characters, one variable with a sample), `IMAGE` / `VIDEO` / `DOCUMENT` (sample `header_handle` from `POST /templates/samples`), `LOCATION` (utility and marketing only; the place is given when sending). `GIF` is refused (Marketing Messages API only). |
| Body | required; 1024 characters (600 in limited-time offers); `{{1}}, {{2}}…` without gaps or named `{{first_name}}` matching `parameter_format`; a sample for every variable |
| Footer | 60 characters, no variables; not in limited-time offers or carousels |
| Buttons | at most 10: quick reply ≤ 10 (kept in one block, before or after the others), URL ≤ 2 (one variable, at the end, with a sample), phone number ≤ 1 (20 characters), copy code ≤ 1 (sample ≤ 20), `VOICE_CALL` (label ≤ 20, `ttl_minutes` 1440–43200), `FLOW` (exactly one of `flow_id`, `flow_name`, `flow_json`; `flow_action` `navigate` or `data_exchange`). Labels ≤ 25 characters. |
| Catalog | `MPM`, `SPM`, `CATALOG` buttons are refused: they need a connected product catalog, which Messora does not manage |
| Carousel | marketing only; a body and 2–10 cards and nothing else; every card has an image or video header (all the same), an optional body (≤ 160, on all cards or none) and up to two quick reply / URL / phone buttons in the same order on every card |
| Limited-time offer | marketing only; no footer; header optional, image or video; `limited_time_offer.text` ≤ 16; buttons: an optional copy code (sample ≤ 15) and exactly one URL button. The end is not part of the template: each message carries `expiration_time_ms`. WhatsApp web and desktop show that the offer is not supported. |
| Authentication | Meta writes the body ("<code> is your verification code.") and footer: `BODY` takes only `add_security_recommendation`, `FOOTER` only `code_expiration_minutes` (1–90); exactly one `OTP` button: `COPY_CODE`, `ONE_TAP` or `ZERO_TAP` (the last two need 1–5 `supported_apps` with `package_name` and an 11-character `signature_hash`; zero-tap needs `zero_tap_terms_accepted: true`). Meta stores the OTP button as a URL button, which is how Messora recognises it after a sync. |

Not verified against a live account (taken from Meta's reference pages):
the maximum of one `VOICE_CALL` and one `FLOW` button per template (Meta
names none; Messora allows one each), and whether utility templates may
carry a copy code button.

## Sent templates in the inbox

A template message is stored with a **snapshot** of what the customer saw
(`messages.template_snapshot`, migration 00038,
`apps/backend/internal/modules/messaging/template_snapshot.go`). It is taken in the same
transaction that queues the message, on every path (inbox composer,
`POST /messages`, campaigns, automations, AI steps), from the approved
definition and the parameters actually sent:

- identity: template id, Meta id, name, language, category, parameter format;
- header: text (resolved text, raw text and values), media (Meta id, link or
  media library `asset_id`, file name, MIME type) or location;
- body: resolved text, raw text and the value of each variable; footer;
- buttons with their final values: URL with its dynamic end filled, phone
  number, copy code, one-time code, quick reply payload, Flow id/action/token;
- carousel cards (header, body, buttons), the limited-time offer's end
  (`expiration_time_ms`) and the one-time code of authentication templates.

The message's `body` is a readable summary (text header, else the body's
first line without formatting markers, else the code or the template's
name) instead of `[template] name`, so the conversation list and the
operations centre read text; older `[template] name` rows are shown as
"Template: name". The AI sees the full text
(header, body, footer, button labels).

`GET /conversations/{id}/messages` returns it as `InboxMessage.template`
(`source: sent`). Messages queued before the snapshot existed are rebuilt
from the template's current definition and the payload's parameters
(`source: reconstructed`, `missing_params` when a value was never stored;
the panel shows `{{n}}` chips and a note); a template that no longer exists
gives `source: missing` with only name and language, which the panel shows
as a "template content not found" card. Header media sent from the inbox by
Meta id is copied like inbound media and served through the conversation
media endpoint (`file_id`); campaign messages keep only the id or link.
A header sent from the media library keeps the library file (`asset_id`
with its MIME type and name, never the Meta id it became nor a signed
link) on every path; the panel shows an image through the library
(docs/LIBRARY.md "Template headers in the inbox"), a video or document
with its placeholder and file name.

The panel draws the snapshot with the same renderer as the template
builder's preview (`TemplateMessage` in `components/whatsapp-preview.tsx`):
WhatsApp formatting (`*bold*`, `_italic_`, `~strike~`, ```` ```mono``` ````,
`` `code` ``, line breaks, links), footer, full-width buttons with icons
(links open in a new tab with `rel="noopener noreferrer"`, copy code and
one-time code buttons copy), the horizontally scrollable carousel, the offer
countdown and a "Template · name · language" line, inside the usual bubble
(time, ticks, status, AI label).

## Offers

An offer (`/api/v1/offers`, permissions `templates.read` / `templates.manage`;
panel: Templates → Offers) is what a campaign promotes: title, description,
discount, product, start and end, image (`image_url` https and/or
`image_media_id`), offer page, coupon and the template it is meant for.

    draft ─publish (status scheduled)→ scheduled ─starts_at→ active ─ends_at→ expired

The panel's and the app's **New offer** is one guided screen that creates
the offer and its limited-time offer template together (`POST /offers` with
`template`: the server builds the template from the offer's title, coupon,
link and image), shows the template's Meta approval and leads to a campaign
with the offer; see [OFFERS.md](OFFERS.md).

The scheduler's `offers:tick` (every minute) moves published offers by the
clock and publishes `offer.updated` on `campaign:all`. Ending an offer by
hand (`PATCH … {"status":"expired"}`) is audited; expired offers are final.

A campaign links one with `offer_id`:

- **Limited-time offer template:** `expiration_time_ms` is always the
  offer's `ends_at`; the copy code button takes the offer's coupon unless
  the campaign set one; an empty image header takes the offer's image.
- **Normal marketing template** (e.g. an image header and body variables):
  the image fills an empty image header, and the placeholders
  `{{offer_title}}`, `{{offer_discount}}`, `{{offer_coupon}}`,
  `{{offer_ends}}` (UTC, `2006-01-02 15:04 UTC`), `{{offer_url}}`,
  `{{offer_product}}` and `{{offer_description}}` can be used in any value.
  Only limited-time offer templates show WhatsApp's countdown.
- Creating or editing a campaign with an ended offer is refused (422);
  starting or resuming one is refused with `409 OFFER_EXPIRED`.
- When the offer ends mid-campaign the dispatcher (or the tick) pauses the
  campaign with the event detail `{"reason": "offer_expired", …}`; the
  remaining recipients wait. A scheduled campaign whose offer ended pauses
  the same way when it starts.

## Quick replies

Answers the whole team inserts in the inbox composer by typing `/`, on the
panel and in the mobile app (`/api/v1/quick-replies`). Table
`quick_replies`: a `shortcut` unique per workspace regardless of case
(`409 QUICK_REPLY_SHORTCUT_TAKEN`), a `title`, a `body` of up to 4096
characters and an optional media library file (`media_asset_id`).

- Permissions: `quick_replies.read` (every role) lists and uses them;
  `quick_replies.manage` (owner, admin, manager) creates, edits and deletes.
  Every change is audited (`quick_reply.create|update|delete`).
- Variables `{{contact.name}}` and `{{agent.name}}` are filled in by the
  client when a reply is picked (the shared rules: a missing name is empty,
  the result is trimmed; `quickreplies.Render` is the reference).
- The mobile app used to keep quick replies on the device. On first use it
  offers to upload them once; the answer (upload or "not now") is remembered
  per workspace. Older app versions keep working: they do not call the API.

## Click-to-WhatsApp ad data

A first message that comes from a Click-to-WhatsApp ad carries Meta's
`referral` object. Every such message stores a `contact_referrals` row (source
id, type and link, headline, body, media and thumbnail URLs, `ctwa_clid`, the
ad's welcome text); a retry of the same message adds nothing, and the rows are
kept for every ad message, not only the first. `GET /contacts/{id}` returns
them as `referrals[]` (newest first), and the panel and the mobile app show
"Came from ad: <headline>" with the thumbnail and a link to the ad.

The segment fields `came_from_ad` (true when any ad message exists) and
`ad_source_id` (any ad the contact ever came from; "is not" means never; is / is not / is one of / is none of only), and the automation conditions
`contact.came_from_ad` and `contact.ad_source_id`, filter on them. Sending
conversions back to Meta is not part of this.
