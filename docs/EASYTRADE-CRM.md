# EasyTrade CRM ↔ Messora: connection contract v1

Revision 2 (30.12.2026): checked against the CRM's code.

Both sides implement exactly this. A side that needs a change proposes it to
the owner first; nobody changes a name or a field alone.

`{crm}` is the CRM's https address, `{hook}` the connection's webhook address
in Messora. JSON everywhere, times RFC 3339 in UTC, phones E.164, ids strings.
Unknown fields are ignored. Values that cannot be read are errors, not guesses.

## 1. Connecting (authorization code with PKCE)

1. In Messora a member with `extensions.manage` enters the CRM address and
   presses Connect. The browser goes to
   `{crm}/messora/connect?response_type=code&client_id=messora&redirect_uri=…&state=…&code_challenge=…&code_challenge_method=S256&workspace=https://<workspace address>`.
2. The CRM asks for sign-in, then shows the consent screen to a user with the
   permission `settings.messora.update`. It shows the workspace address.
   `redirect_uri` must equal the configured value (default
   `https://extensions.messora.tech/oauth/callback`); otherwise an error page
   and no redirect. Approval is a POST with CSRF protection; no framing.
3. Approve: redirect with `code` and `state`. Decline: `error=access_denied`
   and `state`. The code is random, stored hashed, valid 5 minutes, single
   use, bound to the redirect_uri, the challenge and the workspace.
4. Messora: `POST {crm}/api/messora/v1/token`
   `{grant_type:"authorization_code", code, redirect_uri, client_id:"messora", code_verifier}`
   → `{access_token, token_type:"Bearer"}`. The token is opaque, at least 256
   random bits, stored hashed in the CRM, valid until disconnected.
5. Messora: `PUT {crm}/api/messora/v1/connection`
   `{connection_id, workspace:{name, url}, api_base, api_key, hook_url, hook_secret}`
   → `{crm:{name, version}}`. `workspace.url` must equal the approved
   workspace, else `409 WORKSPACE_MISMATCH`. `hook_url` must be https on the
   redirect_uri's host and `api_base` https on the workspace's host. The
   secrets are encrypted at rest. The call is idempotent: Messora repeats it
   to repair a connection. The connection is active only after it.
6. The CRM then registers its notification address through Messora's existing
   `webhooks` API (events in §5) with the received key.

The CRM has one active connection. A new approval replaces the old one only
after step 5 succeeds. Disconnecting in Messora calls
`DELETE {crm}/api/messora/v1/connection`; disconnecting in the CRM sends the
event `connection.revoked`. The token ends at once; the hook address and
secret are deleted after that event is delivered, after 24 hours at the latest. Neither deletes
customers, contacts or history.

**The key Messora issues** is made for the connection and revoked with it.
Scopes: `messages.send`, `templates.read`, `templates.manage`,
`contacts.read`, `contacts.create`, `contacts.update`, `campaigns.read`,
`campaigns.create`, `conversations.read`, `conversations.read_all`,
`webhooks.manage`. **Never `campaigns.start`**: a person in Messora starts
every campaign.

## 2. Messora → CRM: API `{crm}/api/messora/v1`

`Authorization: Bearer <token>`; every write has `Idempotency-Key` (same key
and body → the first answer again; same key, other body → 409
`IDEMPOTENCY_KEY_REUSED`; kept 7 days). Limit 120 requests a minute, `429`
with `Retry-After`. Errors: `{"error":{"code","message","fields?"}}` with
401, 403, 404, 409, 422, 429 or 5xx. No answer ever holds data of a customer
the request did not name.

| Call | Does |
|---|---|
| `GET /ping` | `{ok:true, crm:{name, version}}`; health check |
| `GET /meta` | `{stages, meeting_results, call_outcomes, statuses, representatives, sectors, task_types}`, each a list of `{value,label}`; representatives also have `email`, meeting_results also `writable`. `task_types` may be empty |
| `POST /customers/lookup` | `{phone}` or `{messora_contact_id}` → `{customer\|null, ambiguous}`. POST keeps phones out of logs |
| `POST /customers` | `{phone, name, email?, company?, note?, source:"messora", messora_contact_id}` finds or creates → `{customer, created}`; an existing customer is not changed except for the link. E-mail never matches: used by another customer → `409 EMAIL_IN_USE` without data. Only Turkish mobile numbers: otherwise `422 PHONE_NOT_SUPPORTED` |
| `GET /customers/{id}` | the customer card (§3) |
| `PATCH /customers/{id}` | `{name?, email?, sector?, status?}` → `{customer}`; `sector` and `status` are values of `/meta`, else 422 |
| `PUT /customers/{id}/link` | `{messora_contact_id}` → `{customer}` |
| `POST /customers/{id}/notes` | `{text}` → `{note:{id}}` |
| `POST /customers/{id}/tasks` | `{title, description?, due_at?, assignee_id?}`; default assignee: the representative → `{task:{id}}` |
| `POST /customers/{id}/meetings` | `{stage?, result?, call_outcome?, note?, appointment_at?, follow_up_at?}` → `{meeting:{id}}`; also how the stage changes. A `result` with `writable:false` → 422. Without `call_outcome` it is not a phone call and changes no lock. `call_later` needs `follow_up_at`, which is not an appointment |
| `POST /customers/{id}/transfer-requests` | `{representative_id, reason?}`; the CRM's accept and lock rules decide → `{transfer_request:{id, status:"pending"}}`. The representative changes only when the recipient accepts |
| `PUT /customers/{id}/messaging-consent` | `{marketing:"denied"\|"allowed", at}` → `{customer}` |

Writes go through the same rules as the CRM's own screens (locks, transfer,
pool, required fields) and are shown as made by "Messora"; they do not count in the
representatives' performance figures. A write must not
by itself send an e-mail or SMS to the customer. Nothing deletes, and nothing
touches sales, instalments or payments.

**Matching:** the stored link first, then the phone. Several customers with one
phone: the most recently updated one whose status is not `inactive`, else the
most recently updated, never a deleted one, with `ambiguous:true`. Without a
stored link Messora then writes notes and tasks only; the CRM refuses stage,
status, representative and other fields with `409 CUSTOMER_AMBIGUOUS`.

## 3. The customer object

`{id, name, phone, email, status:{value,label}, source, sector, representative:{id,name,email}|null, stage:{value,label}|null, last_call_outcome:{value,label}|null, next_appointment_at, marketing:"denied"|"unknown"|"allowed", messora_contact_id, url, updated_at}`

`phone` is null when the CRM has none that is valid in E.164; such a customer
is not synchronised to a contact. `next_appointment_at` is a real appointment
only, never a "call again" date.

The card (`GET /customers/{id}`) adds `last_note:{text,at}`,
`open_quotation:{id,number,total,currency,status,sent_at|null}|null`,
`last_sale:{id,total,currency,at}|null`, `open_tasks`.

## 4. CRM → Messora: events, `POST {hook}`

Header `Messora-Signature: t=<unix>,v1=<hex>`: HMAC-SHA256 of
`"<t>.<raw body>"` with `hook_secret`; a time more than 5 minutes off is
refused. Body: `{id, type, occurred_at, origin:"crm"|"messora", bulk:bool, data:{customer:<§3>, …}}`.
`id` is a UUID, the same on every retry.

| Type | Extra `data` |
|---|---|
| `customer.created` | |
| `customer.registered_again` | an existing customer filled in a form again |
| `customer.updated` | `changed:[field]` |
| `customer.representative_changed` | `previous_representative` |
| `customer.consent_changed` | |
| `meeting.stage_changed` | `stage`, `previous_stage` |
| `meeting.result_changed` | `result` |
| `call.outcome_recorded` | `outcome` |
| `appointment.created` | `appointment_at`; sent again when the date changes |
| `appointment.cancelled` | `previous_appointment_at` |
| `appointment.upcoming` | `appointment_at`, `lead` (`24h`, `2h`); the CRM checks that the appointment still stands |
| `quotation.sent`, `quotation.accepted`, `quotation.rejected` | `quotation:{id,number,total,currency}`; outgoing quotations only, `sent` when the status becomes "sent" |
| `sale.created` | `sale:{id,total,currency}`; one event per sale group, none for cancelled or returned |
| `instalment.due` | `instalment:{id,amount,currency,due_on}`, `timing` (`before_3d`, `today`, `after_3d`); unpaid only, at 09:00 Europe/Istanbul |
| `task.due` | `task:{id,title,due_at,assignee}` |
| `connection.revoked` | no customer |

An event the CRM's data cannot produce truthfully is reported, not invented.
Events are written to an outbox in the transaction of the change and sent by
the queue: 2xx done; 410 stops and marks the connection broken; 408, 429, 5xx
and network errors retry with growing waits for 24 hours, then "failed" with a
Retry button. Other 4xx fail at once. Order is per customer.

**Loops:** a change made through §2 has `origin:"messora"`; Messora updates its
copy and starts no automation. **Bulk:** Excel imports send `bulk:true`;
Messora updates its copy and starts no automation. Reminders are sent once per
object, time and lead.

## 5. Messora → CRM: notifications

The existing address and signature of Messora's webhooks. Events:
`message.status`, `message.received`, `template.status`, `campaign.scheduled`,
`campaign.unscheduled`, `campaign.started`, `campaign.completed`,
`campaign.failed`, `campaign.cancelled`, `contact.opted_out`,
`contact.opted_in`.

**Opt-out:** `contact.opted_out` or §2 consent marks the customer. The CRM then
leaves the customer out of bulk SMS, marketing rules and WhatsApp campaigns.
Payment links and other transactional messages continue. A CRM change to
"allowed" never opts a person in at Messora by itself.

## 6. Privacy

Logs hold ids, types, status codes and times: no message text, phone, e-mail,
token or key. Payloads of finished events are deleted after 30 days.
