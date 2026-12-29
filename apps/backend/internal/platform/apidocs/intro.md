The Messora API lets your systems send WhatsApp messages, manage contacts and
audiences, run campaigns, work the shared inbox and receive events as
webhooks. Every operation listed here can be called with an API key; the
panel itself uses the same API.

## Your API address

{{if .Workspace}}This is the API of the **{{.Workspace}}** workspace at its own address. Its base URL is

```
{{.BaseURL}}
```

and every path below is relative to it. The same keys also work at the
shared address `{{.SharedBase}}`.{{else}}Every workspace uses the same API address; your API key tells Messora
which workspace a request is for:

```
{{.BaseURL}}
```

Workspaces on the Kurumsal (Enterprise) plan can also use their own address
(their Messora sub-domain or custom domain, followed by `/api/v1`).{{end}}

## Authentication

Create a key under **API keys** in {{if .Workspace}}the {{.Workspace}} panel{{else}}your workspace's panel{{end}}
and send it as a bearer token:

```shell
curl {{.BaseURL}}/api-keys/whoami \
  -H "Authorization: Bearer msk_live_…"
```

A key belongs to exactly one workspace: every request with it reads and
changes that workspace's data only. It works at the shared address and,
for a Kurumsal workspace, at the workspace's own address; sent to another
workspace's own address it answers `401 API_KEY_INVALID`, like an unknown
key. The secret is shown once, when the key is created. Keys can expire
and can be revoked at any time; a revoked or expired key answers
`401 API_KEY_INVALID`. Call
`GET /api-keys/whoami` to check a key and see its scopes.

## Scopes

A key is created with a list of **scopes**, the same permission keys the
panel's roles use (`messages.send`, `contacts.read`, `campaigns.start`, …).
Each operation states the scope it needs (also in `x-required-scopes`); when
several are listed, any one of them is enough. A key without the scope gets
`403 FORBIDDEN` with the missing permission in the message.

## Rate limits

Each API key may make **{{.APIKeyPerMinute}} requests per minute**, with bursts of up to
the same number (generic cell rate algorithm, shared by all API replicas).
Every response reports the budget in the headers of the IETF
[RateLimit header fields](https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/) draft:

| Header | Meaning |
|---|---|
| `RateLimit-Limit` | Requests allowed in a burst (the per-minute budget). |
| `RateLimit-Remaining` | Requests you can still make right now. |
| `RateLimit-Reset` | Seconds until the full budget is available again. |
| `RateLimit-Policy` | The policy, e.g. `{{.APIKeyPerMinute}};w=60` ({{.APIKeyPerMinute}} per 60 seconds). |

Over the limit the API answers `429 RATE_LIMITED` with `Retry-After`
(seconds until the next request is allowed). Wait at least that long before
retrying; spread bulk work out instead of retrying in a tight loop.

## Plans

The budget above is the default; a workspace's plan may set others, and a
plan may cap the API calls of all of the workspace's keys per calendar
month (UTC). With such a quota every response carries
`X-Messora-Quota-Limit` and `X-Messora-Quota-Remaining`; once it is used up
the API answers `429 QUOTA_EXCEEDED` with `Retry-After` until the next month.
An operation whose feature is not in the plan answers
`403 FEATURE_NOT_IN_PLAN` with the feature key in `error.details`
(`{"field": "feature", "code": "webhooks"}`; `public_api` for every call
with an API key), and creating more of something than the plan allows
answers `409 PLAN_LIMIT_REACHED` (`{"field": "limit", "code":
"webhook_endpoints", "message": "50"}`).

While a workspace's subscription is unpaid past its grace period it is
read-only: reads and exports keep working, but sending, starting campaigns
and creating or changing things answer `402 SUBSCRIPTION_READ_ONLY` until it
is paid (deleting is always allowed). Meta's WhatsApp message fees are
never charged by Messora: every workspace pays Meta itself, with the payment
method in its WhatsApp Business Account, however its number is connected.

## Idempotency

`POST` operations accept an `Idempotency-Key` header (8–200 characters, e.g. a
UUID). A retry with the same key and the same body returns the stored
response of the first successful attempt for 24 hours, marked with
`Idempotent-Replayed: true`, instead of doing the work twice. The same key
with a different body is `409 IDEMPOTENCY_KEY_REUSED`; a retry while the first
attempt is still running is `409 IDEMPOTENCY_IN_PROGRESS`. Failed requests
(4xx/5xx) are not remembered, so a corrected request may reuse its key. Use a
new key for every new action, and always send one when sending messages or
starting campaigns from a job that may retry.

## Responses and errors

Successful responses wrap the result in an envelope:

```json
{ "data": { … }, "meta": { "request_id": "01a2…" } }
```

Errors use one format for every status:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request",
    "details": [{ "field": "to", "code": "invalid", "message": "must be in E.164 format" }]
  },
  "meta": { "request_id": "01a2…" }
}
```

Branch on `error.code` (stable, machine-readable), not on `message` (human
readable, may change). Common codes: `UNAUTHORIZED` (401), `FORBIDDEN` (403),
`NOT_FOUND` (404), `CONFLICT` and other conflict codes (409),
`VALIDATION_ERROR` (422, with field `details`), `RATE_LIMITED` (429),
`INTERNAL_ERROR` (500). Quote `meta.request_id` (also the `X-Request-Id`
header) when you contact support.

## Pagination

List operations return at most `limit` items (default 50, maximum 200). When
more exist, `meta.next_cursor` is set: pass it as `cursor` to get the next
page, until it is absent. Cursors are opaque; do not build them yourself.
Some lists (contacts) also accept `page` for numbered pages, and then report
`meta.total`.

## Campaign drafts from your system

A key with `campaigns.create` but without `campaigns.start` can prepare
campaigns that a person approves:

1. `POST /groups`, then `POST /contacts/batch` with its `group_id`: up to 1,000
   people per request, added or updated by phone number.
2. `POST /campaigns` with the group as the audience and, optionally,
   `suggested_start_at`. The campaign is a draft and nothing starts by itself;
   the members who may start campaigns are notified.
3. Follow it with the webhooks `campaign.scheduled`, `campaign.unscheduled`,
   `campaign.started` and `campaign.completed`, or `GET /campaigns/{campaignId}`.

Once somebody has scheduled or started it, such a key can no longer change it
(`409 CAMPAIGN_APPROVED`).

## Webhooks

Instead of polling, register an HTTPS endpoint (`POST /webhook-endpoints`) and
Messora pushes events such as `message.received` or `campaign.completed`.
Each delivery is a signed `POST`: verify `Messora-Signature`
(`t=<unix seconds>,v1=<hex>`, HMAC-SHA256 with the endpoint secret over
`"<t>.<raw body>"`) against the raw body, in constant time, and reject old
timestamps more than five minutes from your clock (replay window). After a
secret rotation the header carries one `v1` per valid secret during the
overlap; accept the request when any of them matches. Delivery is at least
once and not ordered: drop duplicates by the event `id`. Failed deliveries
are retried for about 24 hours and can be redelivered from the delivery log;
an endpoint whose deliveries keep failing for a day is switched off and the
workspace's admins are told by e-mail.

## Partner API

Notification providers, software companies that send WhatsApp
notifications to their own customers through Messora, use the Partner API
(`/partner/…`): sub-customers, credits, credit-checked sending and usage
reports. It has a reference of its own, with guides:
[Partner API reference]({{.DocsOrigin}}/docs/partner).
