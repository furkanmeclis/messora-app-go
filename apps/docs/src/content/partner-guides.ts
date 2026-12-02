/**
 * The Partner API guides (docs/PARTNERS.md): Markdown pages of the Partner
 * API reference (/docs/partner/guides/<slug>), listed after its
 * introduction and before the generated operations. English only, and no
 * links to the panel: the reference is served on every workspace's
 * address. Links are routes below the base path (/partner/…);
 * {{BASE_URL}} becomes the document's API address.
 */
export type Guide = {
    /** The page's path: /docs/partner/guides/<slug>. */
    slug: string;
    title: string;
    description: string;
    /** Markdown (GFM). */
    body: string;
};

export const partnerGuides: Guide[] = [
    {
        slug: "onboarding",
        title: "Onboarding",
        description:
            "From the application to the first send: your number, an API key, a webhook endpoint, the tariff and your first sub-customer.",
        body: `Provider accounts are opened by application. Once yours is approved,
these steps take you to the first notification. Steps 2 and 4 to 6 call
the API: create the key of step 3 first if you work without the panel.

## 1. Apply

Apply through the provider programme form on the Messora website. You get a
reference (\`PA-XXXXXXXX\`) and an e-mail confirming that the application
was received. The Messora team reviews it; on approval your workspace (a
new one, or one you already own) gets a plan with the partner feature and
you are e-mailed. A rejection comes with a reason.

## 2. Connect your number

Connect your WhatsApp Business number and get your templates approved by
Meta (see "Your templates" below). Then switch the number to **notification mode**:
[List numbers](/partner/setup/numbers/list-numbers) shows its \`id\`, and
[Set a number's notification mode](/partner/setup/numbers/set-number-notification-mode)
switches it with \`{"enabled": true}\`.

A number in notification mode only sends notifications: its conversations
stay out of the inbox, no AI or automation answers on it, and no auto-reply
is sent. Replies are still stored and reach your webhooks as
\`reply.received\`.

**Who pays Meta** depends on how the number is connected. With your own
Meta app, Meta bills your WhatsApp account directly. Through Messora's
Meta app, the messages are paid from your workspace's **message balance**
(under Billing in the panel): top it up before the first send, because
without a balance a send answers \`402 MESSAGE_BALANCE_EXHAUSTED\`.

### Your templates

Templates belong to your WhatsApp Business account and serve every
sub-customer, so you create them with the main Messora API, not the Partner
API: [Submit a template for Meta's review](/api/messaging/templates/create-template)
(\`POST /templates\`, scope \`templates.manage\`). Its \`account_id\` is a
number's \`account_id\` from
[List phone numbers](/api/messaging/channels/list-phone-numbers)
(\`GET /channels/phone-numbers\`). Name the variable that carries the
company name \`{{company_name}}\` and it is filled without any mapping.

Meta's review result arrives as the \`template.status\` webhook event
(approved, rejected with its reason, paused, disabled): add it to your
endpoint's \`standard_event_types\` (step 4), no polling needed. Once
\`APPROVED\`, the template is listed by
[List templates with their cost](/partner/sending/templates/list-templates)
and can be sent.

## 3. Create an API key

Create a key under **API keys** in the panel with the scopes your system
needs (see the [introduction](/partner#scopes)): \`partner.manage\` for
everything, \`partner.send\` for a sending system that should see nothing
else, \`webhooks.manage\` for the webhook endpoints and
\`templates.manage\` to create templates.
[Check a key](/partner/setup/api-keys/get-api-key-self) to see its scopes.

## 4. Register a webhook endpoint

[Create a webhook endpoint](/partner/events/webhooks/create-webhook-endpoint)
for the Partner API's events, at least \`message.delivered\`,
\`message.failed\` and \`credit.low\`, and \`template.status\` in
\`standard_event_types\` to learn Meta's template reviews. Keep the signing secret: it is shown
once. See [Webhook events](/partner/guides/webhooks) for the payloads.

## 5. Set the tariff

Every send of a template costs a sub-customer credits: 1 unless you set
another cost ([Set a template's cost](/partner/sending/templates/set-template-cost),
per template or per language; 0 makes it free).
[List templates with their cost](/partner/sending/templates/list-templates)
shows what each one costs and its variables.

If the variable that carries the company name is not called
\`company_name\`, choose it with
[Set a template's company-name variable](/partner/sending/templates/set-template-company-name).

## 6. Create a sub-customer, give it credits and send

The example sends an approved template \`invoice_ready\` whose body is
*Hello, the invoice of \`{{1}}\` dated \`{{2}}\` is ready.* Its \`{{1}}\` is
the company name, so it is chosen first; a template with a
\`{{company_name}}\` variable needs no such step.

\`\`\`shell
# A sub-customer (idempotent on external_id)
curl -X POST {{BASE_URL}}/partner/customers \\
  -H "Authorization: Bearer msk_live_…" -H "Content-Type: application/json" \\
  -d '{"external_id": "acc-1042", "name": "Yıldız Mali Müşavirlik Ltd. Şti.", "display_name": "Yıldız Muhasebe"}'

# 500 credits that expire at the end of January
curl -X POST {{BASE_URL}}/partner/customers/{customerId}/credits \\
  -H "Authorization: Bearer msk_live_…" -H "Idempotency-Key: inv-2026-12-1042" \\
  -H "Content-Type: application/json" \\
  -d '{"amount": 500, "expires_at": "2027-01-31T21:00:00Z", "reason": "December package"}'

# The company name goes into the body's {{1}} (once per template)
curl -X PUT {{BASE_URL}}/partner/templates/invoice_ready/company-name \\
  -H "Authorization: Bearer msk_live_…" -H "Content-Type: application/json" \\
  -d '{"variable": "body.1"}'

# An invoice notification for that sub-customer
curl -X POST {{BASE_URL}}/partner/messages \\
  -H "Authorization: Bearer msk_live_…" -H "Idempotency-Key: invoice-1042-2026-12" \\
  -H "Content-Type: application/json" \\
  -d '{"external_id": "acc-1042", "to": "+905551112233", "template": {"name": "invoice_ready", "language": "tr"}, "variables": {"body": {"2": "1 Aralık"}}}'
\`\`\`

The send answers \`202\` with \`credits.state: "reserved"\`; the credits are
charged when Meta reports the message sent. See [Credits](/partner/guides/credits)
and [Sending](/partner/guides/sending).

## Your brand, everywhere

- Messages go from your number, with your verified name.
- A sub-customer's \`display_name\` fills the template's company-name
  variable, so one template carries every customer's own name.
- Your sub-customers and their recipients are never e-mailed or notified by
  anyone but you.

## Out of scope

No inbox or AI for notification numbers, no logins for sub-customers and
no İYS integration. The Meta cost the usage report shows is an estimate,
not an invoice.
`,
    },
    {
        slug: "credits",
        title: "Credits",
        description:
            "Lots with an expiry, spent soonest expiry first, reserved for a send and settled once by Meta's report.",
        body: `Each sub-customer has its own credits. You decide what you sell them for;
Messora keeps the ledger.

## Lots and expiry

Credits come in **lots**. Every [grant](/partner/customers-and-credits/credits/grant-credits)
creates one:

\`\`\`http
POST /partner/customers/{customerId}/credits
Idempotency-Key: inv-2026-12-1042

{"amount": 500, "expires_at": "2027-01-31T21:00:00Z", "reason": "December package"}
\`\`\`

- \`expires_at\` is **required**, in the future and at most ten years ahead;
  otherwise \`422 CREDIT_EXPIRY_REQUIRED\`.
- The \`Idempotency-Key\` header is required. The same key returns the first
  grant (\`200\`) for good; the same key with a different amount, expiry or
  reason is \`409 IDEMPOTENCY_KEY_REUSED\`.
- A lot at or past its expiry is never spent. Its remainder is written off
  by an \`expire\` entry within minutes of the expiry, and
  \`credit.expired\` tells you how much.

## Spending order (FEFO)

A send takes its credits from the lot that **expires first** (ties: the
older lot), over as many lots as it needs. A negative adjustment does the
same.

## Balance

[Get a sub-customer's credits](/partner/customers-and-credits/credits/get-customer-credits)
returns the balance, the open lots in spending order and the ledger's
entries, newest first.

| Field | Meaning |
|---|---|
| \`available\` | Credits that can be spent now: the remainders of unexpired lots. |
| \`reserved\` | Credits held by sends in flight. |
| \`next_expiry\` | When the soonest available credits expire. |
| \`next_expiry_amount\` | How many expire then. |

The balance never goes below zero: a send or a negative adjustment that
needs more than \`available\` fails with \`402 INSUFFICIENT_CREDITS\` and
changes nothing.

## Reservation and settlement

Every send goes through three steps:

1. **Reserve.** \`POST /partner/messages\` holds the template's cost
   (\`credits.state: "reserved"\`) in the same step that queues the message.
   A template that costs 0 reserves nothing (\`"free"\`).
2. **Settle**, exactly once, by Meta's reports:
   - Meta reports the message \`sent\`, \`delivered\` or \`read\`: the credits are
     **consumed** (\`"consumed"\`). Meta merely accepting the request is not
     a report; nothing is charged until Meta's status says so.
   - Meta reports it \`failed\`, or the attempt fails (a permanent error, a
     consent block, the account in error): the credits are **released**
     (\`"released"\`) and given back.
   - **No outcome for 7 days:** a send whose reservation is still open seven
     days after it was made is released, so your customer is never charged
     for an outcome nobody knows. You get \`message.unknown\`. If Meta reports
     the message later after all, nothing is charged; the matching event
     (\`message.delivered\`, …) still arrives, with \`credits.state:
     "released"\`.
3. Repeated or concurrent status webhooks never charge or refund twice.

## Adjustments

[Adjust credits](/partner/customers-and-credits/credits/adjust-credits)
(\`POST /partner/customers/{customerId}/credits/adjustments\`) corrects a
balance with a signed \`amount\` and a required \`reason\`. A positive one
creates a lot and needs \`expires_at\`; a negative one takes credits FEFO and
cannot exceed \`available\`.

## The ledger

Every change is an append-only entry, one per lot touched:

| Kind | Effect |
|---|---|
| \`grant\` | A new lot. |
| \`reserve\` | Credits held for a send. |
| \`consume\` | Held credits charged (Meta sent it). |
| \`release\` | Held credits given back (failed, or no outcome for 7 days). |
| \`expire\` | An expired lot's remainder written off. |
| \`adjust\` | A signed correction. |

For every lot, the entries add up to its state, and entries are never
changed or deleted.

## Low credit

\`credit.low\` fires **once** when a customer's available credits fall below
its threshold: its own \`credit_low_threshold\`
(\`PATCH /partner/customers/{customerId}\`), else your default
(\`PATCH /partner/settings\` with \`{"credit_low_threshold": 100}\`; \`null\`
turns it off). It fires again only after the balance went back to or above
the threshold and fell below it once more.

## Unlimited credits

For a customer you bill afterwards, or do not bill at all, switch the credit
check off:

\`\`\`http
PATCH /partner/customers/{customerId}

{"unlimited_credits": true}
\`\`\`

You can also send \`unlimited_credits\` when you create the customer.

- Sends are never refused with \`402 INSUFFICIENT_CREDITS\`, and nothing is
  taken from the balance. Credits the customer already has are kept, but
  still expire.
- Every send keeps its cost and its state, with
  \`credits.unlimited: true\`. The usage report adds up the cost of what Meta
  sent in \`credits.unlimited\`, so you can invoice by usage.
- \`credit.low\` does not fire. The daily limit, opt-outs and a suspension
  still apply, so set a \`daily_limit\` if you want a ceiling.
- Send \`{"unlimited_credits": false}\` to charge the balance again from the
  next send on.
`,
    },
    {
        slug: "sending",
        title: "Sending",
        description:
            "One request checks the customer, the recipient, the template, the daily limit and the credits, then queues the message.",
        body: `\`\`\`http
POST /partner/messages
Idempotency-Key: invoice-1042-2026-12

{"external_id": "acc-1042", "to": "+905551112233",
 "template": {"name": "invoice_ready", "language": "tr"},
 "variables": {"body": {"2": "1 Aralık"}, "buttons": {"0": "inv-1042"}},
 "header_media": {"link": "https://files.example/fatura.pdf", "filename": "fatura.pdf"}}
\`\`\`

This template has a document header, a body with \`{{1}}\` (the company name)
and \`{{2}}\`, and a URL button with a variable. Send only what your template
has: a value for a part it lacks is \`422\`. A text header's variable is
\`"header": {"1": "Fatura"}\` in \`variables\`, without \`header_media\`.

- The customer is \`customer_id\` or \`external_id\` (exactly one).
- \`variables\` holds text values by variable name (\`{{first_name}}\`) or
  number (\`{{1}}\`), as \`GET /partner/templates\` lists them; \`buttons\` fills
  URL buttons with a variable by position; \`header_media\` is the https file
  of an image, video or document header.
- Without \`phone_number_id\` the send goes from your only number in
  notification mode, else your default number.

The answer is \`202\` with the send ([Send a template](/partner/sending/messages/send-message));
[Get a send](/partner/sending/messages/get-message) returns the same object
later, and [List sends](/partner/sending/messages/list-messages) lists them
newest first (filter by customer, status and days).

\`\`\`json
{"id": "019a8c2e-…", "customer": {"id": "019a8c2e-…", "external_id": "acc-1042", "display_name": "Yıldız Muhasebe"},
 "to": "+905551112233", "phone_number_id": "019a8c2e-…", "template": {"name": "invoice_ready", "language": "tr"},
 "status": "queued", "wamid": null, "credits": {"amount": 2, "state": "reserved", "unlimited": false}, "error": null,
 "created_at": "2026-12-02T09:00:00Z", "sent_at": null, "delivered_at": null, "read_at": null, "failed_at": null}
\`\`\`

\`status\` is \`queued\`, \`accepted\` (Meta took the request and has not
reported on it yet), \`sent\`, \`delivered\`, \`read\`, \`failed\` or \`unknown\`;
\`credits.state\` is \`reserved\`, \`consumed\`, \`released\` or \`free\`.

## The checks, in order

All of it happens in one transaction; any refusal changes nothing (no
credits are held, nothing is queued).

1. **Idempotency.** A send made earlier with the same \`Idempotency-Key\` is
   returned (\`200\`).
2. **Active customer**, else \`409 PARTNER_CUSTOMER_SUSPENDED\`.
3. **Opt-outs.** The recipient has not opted out of every customer or of
   this one, else \`422 RECIPIENT_OPTED_OUT\`.
4. **Template.** Approved on the sending number's account, and every
   variable gets a value, else \`422\` naming what is missing.
5. **Cost** from your tariff.
6. **Daily limit**, else \`429 PARTNER_DAILY_LIMIT\`.
7. **Credits** reserved, else \`402 INSUFFICIENT_CREDITS\`.
8. **The regular sender's checks**, as for every message: the message
   balance of a number connected through Messora's Meta app, else
   \`402 MESSAGE_BALANCE_EXHAUSTED\`; and what is known about the recipient,
   else \`422 CONTACT_UNDELIVERABLE\`, \`CONTACT_OPTED_OUT\` or
   \`MARKETING_STOPPED\` (see [Error codes](/partner/guides/errors)). Then it is
   queued.

## Idempotency

\`Idempotency-Key\` (8–200 characters) is required and **unique per provider
for good**, not only for a day:

- the same key and the same request returns the first send (\`200\`), so a
  retry after a timeout never sends twice or charges twice;
- the same key with a different request (another recipient, template,
  customer or variables) is \`409 IDEMPOTENCY_KEY_REUSED\`.

Use a key that names the notification in your system, e.g.
\`invoice-1042-2026-12\`.

## The company name

Every send fills one template variable with the sub-customer's
\`display_name\`, so one template carries every customer's own name. The
variable is chosen in this order:

1. a value the request gives for that variable always wins;
2. the variable you chose for the template:
   \`PUT /partner/templates/{templateName}/company-name\` with
   \`{"variable": "body.1"}\` (\`header.<key>\` or \`body.<key>\`, the key being
   the variable's name or number; for every language of the template;
   \`null\` removes the choice; a variable the template does not have is
   \`422\`);
3. without a choice, a header or body variable named \`company_name\` (the
   body's first);
4. otherwise nothing is filled, and the request must give every value.

\`GET /partner/templates\` shows each template's choice as
\`company_name: {"variable": "body.1", "source": "mapped" | "convention" | "none"}\`.

## The daily limit

Your number's quality rating and Meta's messaging limit are shared by all
your sub-customers. \`daily_limit\` on a sub-customer
(\`PATCH /partner/customers/{customerId}\`, 1–10,000,000, \`null\` removes it)
caps its sends per calendar day in your workspace's time zone.

A send over the limit is **refused**, not queued for later:
\`429 PARTNER_DAILY_LIMIT\` with \`details\` \`daily_limit\` and \`resets_at\` (the
start of the next day) and a \`Retry-After\` header with the seconds until
then. Sends whose credits were released (failed) do not count.

## Opt-outs

A recipient on your opt-out list cannot be messaged:

- **global** (\`customer\` null): from no sub-customer at all;
- **per customer**: from that sub-customer only.

[Record an opt-out](/partner/sending/opt-outs/create-opt-out) adds one,
[List opt-outs](/partner/sending/opt-outs/list-opt-outs) lists them and
[Remove an opt-out](/partner/sending/opt-outs/delete-opt-out)
(\`DELETE /partner/opt-outs?phone=…[&customer_id=…]\`) removes the global one
or the customer's. A stop word the recipient sends records a global opt-out
(see Webhooks) and also ends their consent to marketing; removing the global
opt-out restores it.

## Templates the Partner API cannot send

Templates that need what a send request does not carry are refused with
\`422\`: one-time passwords, copy-code buttons, Flows, limited-time offers,
carousels and location headers.
`,
    },
    {
        slug: "webhooks",
        title: "Webhook events",
        description:
            "Every state of a send, low and expired credits, opt-outs and replies, each naming the sub-customer.",
        body: `Register an endpoint for the Partner API events
([Create a webhook endpoint](/partner/events/webhooks/create-webhook-endpoint)):

\`\`\`http
POST /partner/webhook-endpoints

{"url": "https://hooks.example/messora",
 "event_types": ["message.delivered", "message.failed", "message.unknown", "credit.low", "reply.received"]}
\`\`\`

The secret is returned once. [List event types](/partner/events/webhooks/list-webhook-event-types)
lists the events, [Set an endpoint's events](/partner/events/webhooks/set-webhook-events)
replaces an endpoint's events, and \`standard_event_types\` adds the workspace's other
events (such as \`message.received\`, or \`template.status\` for Meta's template
reviews; see [the event catalogue](/api/automation-and-integrations/webhooks/list-webhook-event-types))
to the same endpoint.

Partner events are delivered exactly like the workspace's other webhooks
(see [Webhooks](/api#webhooks) in the API reference):
the same envelope (\`id\`, \`type\`, \`version\`, \`created_at\`, \`data\`), the same
\`Messora-Signature\` header (HMAC-SHA256 of \`"<t>.<raw body>"\` with the
endpoint secret), the same retries and delivery log. Delivery is at least
once and not ordered: drop duplicates by the envelope's \`id\`.

\`\`\`json
{"id": "019a8c2e-…", "type": "message.delivered", "version": 1, "created_at": "2026-12-02T09:00:07Z", "data": {…}}
\`\`\`

**Every payload names the sub-customer** as
\`customer: {"id", "external_id", "display_name"}\`. It is \`null\` only when no
customer can be named (a reply from someone none of your customers
messaged, a global opt-out made without one).

## Events

| Event | When |
|---|---|
| \`message.sent\` | Meta reported the send sent (its credits are charged). |
| \`message.delivered\` | Delivered to the recipient's phone. |
| \`message.read\` | The recipient read it. |
| \`message.failed\` | Meta reported a failure, or the attempt failed (its credits are given back). |
| \`message.unknown\` | Meta reported no outcome within 7 days (its credits are given back). |
| \`credit.low\` | A customer's available credits fell below its threshold (once per crossing). |
| \`credit.expired\` | Some of a customer's credits expired. |
| \`recipient.opted_out\` | A recipient opted out (a stop word or the API). |
| \`reply.received\` | A recipient answered a number in notification mode. |

Each state of a send reaches you once.

## Message events

\`message.sent\`, \`message.delivered\`, \`message.read\`, \`message.failed\` and
\`message.unknown\` carry the send as \`GET /partner/messages/{messageId}\`
returns it, with \`credits.state\` after settlement.

\`\`\`json
{"id": "019a8c2e-4f1b-7a00-9c3d-5e7a10000501",
 "customer": {"id": "019a8c2e-4f1b-7a00-9c3d-5e7a10000001", "external_id": "acc-1042", "display_name": "Yıldız Muhasebe"},
 "to": "+905551112233", "phone_number_id": "019a8c2e-4f1b-7a04-9c3d-5e7a10000004",
 "template": {"name": "invoice_ready", "language": "tr"},
 "status": "failed", "wamid": "wamid.HBgM…", "credits": {"amount": 2, "state": "released", "unlimited": false},
 "error": {"code": "131026", "title": "Message undeliverable"},
 "created_at": "2026-12-02T09:00:00Z", "sent_at": null, "delivered_at": null, "read_at": null,
 "failed_at": "2026-12-02T09:00:04Z"}
\`\`\`

\`message.unknown\` has the same shape with \`credits.state: "released"\` and
the status the message last had (Meta took the request, but never reported it sent, delivered, read or failed). If Meta
reports the message later after all, its event still arrives and nothing is
charged.

## credit.low

\`\`\`json
{"customer": {"id": "019a8c2e-…", "external_id": "acc-1042", "display_name": "Yıldız Muhasebe"},
 "threshold": 100,
 "balance": {"available": 96, "reserved": 4, "next_expiry": "2027-01-31T21:00:00Z", "next_expiry_amount": 96}}
\`\`\`

## credit.expired

\`\`\`json
{"customer": {"id": "019a8c2e-…", "external_id": "acc-1042", "display_name": "Yıldız Muhasebe"},
 "expired": 40,
 "balance": {"available": 460, "reserved": 0, "next_expiry": "2027-02-28T21:00:00Z", "next_expiry_amount": 460}}
\`\`\`

## recipient.opted_out

\`\`\`json
{"customer": {"id": "019a8c2e-…", "external_id": "acc-1042", "display_name": "Yıldız Muhasebe"},
 "phone": "+905551112233", "scope": "global", "source": "keyword", "reason": "Keyword: İPTAL",
 "opted_out_at": "2026-12-02T10:15:00Z", "attribution": "last_sent"}
\`\`\`

- \`scope\`: \`global\` (no sub-customer may message the recipient) or
  \`customer\` (the one named).
- \`source\`: \`api\` (\`POST /partner/opt-outs\`) or \`keyword\` (a stop word).
- For a stop word, \`customer\` is the sub-customer the stop word answered,
  found by the reply attribution below (\`attribution\`).

**Stop words are global for the whole number.** When a recipient sends a
stop word (İPTAL, DUR, STOP, … in any case, Turkish letters or not) to your
number, the opt-out covers **every** sub-customer that sends from that
number, not only the one it answered: the recipient cannot tell your
customers apart, since they all write from your number. Remove it with
\`DELETE /partner/opt-outs?phone=…\` if the recipient asks to hear from you
again. No confirmation message is sent. The same happens on a number not in
notification mode when one of your sub-customers had messaged the
recipient from it.

## reply.received

\`reply.received\` fires **only for numbers in notification mode**. A reply
to any other number of your workspace belongs to the inbox and reaches you
as the workspace's own \`message.received\` event (subscribe it with
\`standard_event_types\`). On a number in notification mode both events
fire.

\`\`\`json
{"customer": {"id": "019a8c2e-…", "external_id": "acc-1042", "display_name": "Yıldız Muhasebe"},
 "attribution": "quoted", "in_reply_to": "019a8c2e-4f1b-7a00-9c3d-5e7a10000501",
 "other_customers": [{"id": "019a8c2e-…", "external_id": "acc-2210", "display_name": "Deniz Lojistik"}],
 "message_id": "019a8c2e-…", "wamid": "wamid.HBgM…", "phone_number_id": "019a8c2e-…",
 "from": "+905551112233", "profile_name": "Ayşe", "message_type": "text", "text": "Teşekkürler",
 "media": null, "reply_to_wamid": "wamid.HBgL…", "received_at": "2026-12-02T09:05:00Z"}
\`\`\`

\`media\` (for an image, document, audio or video reply) is
\`{"file_id", "mime_type", "filename", "sha256", "caption"}\`; a reaction adds
\`reaction_to\` (the wamid it reacts to).

### Reply attribution

All your sub-customers share your number, so every reply is attributed to
one of them:

| \`attribution\` | Rule |
|---|---|
| \`quoted\` | The recipient quoted (swiped to reply to) or reacted to one of your sends: that send's customer. \`in_reply_to\` is the send's id. |
| \`last_sent\` | Otherwise: the customer whose send reached the recipient **last** from the same number. |
| \`none\` | None of your customers messaged the recipient from that number: \`customer\` is \`null\`. |

\`other_customers\` lists the other customers that messaged the recipient
from the number in the last 30 days, the latest first, so you can show the
reply to each of them if you prefer.

There is no automatic answer to replies.
`,
    },
    {
        slug: "usage",
        title: "Usage reports",
        description:
            "Messages, credits and Meta's estimated cost per sub-customer and per period, as JSON or CSV.",
        body: `[Get the usage report](/partner/reporting/usage/get-usage)
(\`GET /partner/usage\`) reports what your sub-customers sent and spent in
a range of days, with totals, a series by period and a page of customers.

\`\`\`http
GET /partner/usage?from=2026-11-01&to=2026-11-30&group_by=week
\`\`\`

## Parameters

| Parameter | Meaning |
|---|---|
| \`from\`, \`to\` | The first and last day (inclusive), in your workspace's time zone. Default: the last 30 days up to today. At most 366 days. |
| \`group_by\` | The series' period: \`day\` (default), \`week\` (from Monday) or \`month\`. |
| \`customer_id\` / \`external_id\` | One customer: every figure is that customer's. |
| \`q\`, \`status\` | Several customers: external id, name or display name contains \`q\`; \`active\` or \`suspended\`. The totals and the series follow the filter too. |
| \`cursor\`, \`limit\` | Pages of customers (newest first; \`meta.next_cursor\`). |
| \`format\` | \`csv\` for the CSV export (also \`Accept: text/csv\`). |

## The answer

\`\`\`json
{"from": "2026-11-01", "to": "2026-11-30", "group_by": "week", "timezone": "Europe/Istanbul",
 "customers_total": 1, "customers_active": 1,
 "totals": {"messages": {…}, "credits": {…}, "meta_cost": {…}},
 "periods": [{"period": "2026-10-26", "messages": {…}, "credits": {…}, "meta_cost": {…}}, …],
 "customers": [{"customer": {"id": "…", "external_id": "acc-1042", "display_name": "Yıldız Muhasebe"},
   "name": "Yıldız Mali Müşavirlik", "status": "active", "unlimited_credits": false, "credit_low_threshold": null,
   "last_sent_at": "2026-11-30T15:04:05Z",
   "balance": {"available": 260, "reserved": 0, "next_expiry": "2027-01-31T21:00:00Z", "next_expiry_amount": 260, "expiring_soon": 0},
   "messages": {…}, "credits": {…}, "meta_cost": {…}}]}
\`\`\`

- \`periods\` lists **every** period of the range, oldest first, also empty
  ones; a period is named by its first day.
- \`customers\` lists customers without sends too, with zeros.
  \`customers_total\` is how many match the filter, \`customers_active\` how
  many of them sent in the range.

### messages

Sends created in the range, by their **current** status. The statuses add
up to \`total\`.

\`\`\`json
{"total": 120, "queued": 0, "sent": 4, "delivered": 70, "read": 40, "failed": 6, "unknown": 0}
\`\`\`

### credits

The ledger's entries written in the range, by kind:

\`\`\`json
{"granted": 500, "consumed": 228, "released": 12, "reserved": 240, "expired": 0, "adjusted": 0, "unlimited": 0}
\`\`\`

\`reserved\` is what was held when sends were made; each held credit is later
either \`consumed\` or \`released\` (failed, or no outcome for 7 days).
\`adjusted\` is the net of the adjustments (signed). \`unlimited\` is not a
ledger entry: it adds up the cost of what customers with
[unlimited credits](/partner/guides/credits) sent, for your invoice.

### balance

The customer's balance **now** (not at the end of the range):
\`available\`, \`reserved\`, \`next_expiry\`, \`next_expiry_amount\`, and
\`expiring_soon\`, the available credits that expire in the next 30 days.

### meta_cost

\`\`\`json
{"estimated": true, "amounts": [{"currency": "USD", "amount": "1.218000"}], "priced": 114, "unpriced": 0}
\`\`\`

\`meta_cost\` is Messora's **estimate** of what Meta charges: each message's pricing category as Meta reports
it, priced with the imported rate card in your account's currency. It is
always \`estimated: true\`, with one amount per currency. \`priced\` counts the
sends with a cost (free ones count with 0); \`unpriced\` the sends Meta took
without a known price (no rate yet, or no pricing reported yet). The
estimate is not an invoice: with your own Meta app, Meta's billing is
authoritative; through Messora's, what was taken from your message balance.

## CSV export

\`GET /partner/usage?format=csv\` (or \`Accept: text/csv\` without \`format\`)
returns one row per customer of the filter (no paging, at most 10,000) and
a final \`total\` row, as UTF-8 CSV with a header row:

| Column | Meaning |
|---|---|
| \`customer_id\`, \`external_id\`, \`name\`, \`display_name\`, \`status\` | The customer (\`total\` in \`customer_id\` for the totals row). |
| \`from\`, \`to\` | The range. |
| \`messages_total\`, \`messages_queued\`, \`messages_sent\`, \`messages_delivered\`, \`messages_read\`, \`messages_failed\`, \`messages_unknown\` | Sends by current status. |
| \`credits_granted\`, \`credits_consumed\`, \`credits_released\`, \`credits_reserved\`, \`credits_expired\`, \`credits_adjusted\` | Ledger entries by kind. |
| \`balance_available\`, \`balance_reserved\`, \`balance_expiring_soon\`, \`next_expiry\` | The balance now (empty in the totals row). |
| \`last_sent_at\` | The customer's latest send. |
| \`meta_cost_estimate\`, \`meta_cost_currency\` | The estimate; several currencies are joined with \`\\|\` in the same order. |
| \`meta_cost_unpriced\` | Sends without a known price. |
| \`unlimited_credits\` | \`true\` for a customer with unlimited credits now. |
| \`credits_unlimited\` | The cost of what it sent with unlimited credits. |

Values that start with \`=\`, \`+\`, \`-\` or \`@\` are prefixed with \`'\` so that
spreadsheets do not run them as formulas.

## The list of sends

[List sends](/partner/sending/messages/list-messages) lists the sends
behind the figures, newest first,
filtered by customer (\`customer_id\` or \`external_id\`), \`status\` and days
(\`from\`, \`to\`).
`,
    },
    {
        slug: "errors",
        title: "Error codes",
        description:
            "The Partner API's own error codes, on top of the API's common ones.",
        body: `Errors use the API's common envelope (see
[Responses and errors](/partner#responses-and-errors)):
\`{"error": {"code", "message", "details": [{"field", "code", "message"}]}}\`.
These codes are the Partner API's own.

| Code | Status | When |
|---|---|---|
| \`PARTNER_NOT_ENABLED\` | 403 | The workspace's plan does not include the partner feature (\`details\`: \`{"field": "feature", "code": "partner"}\`). |
| \`FORBIDDEN\` | 403 | The key lacks the operation's scope (\`partner.read\`, \`partner.manage\` or \`partner.send\`). |
| \`INSUFFICIENT_CREDITS\` | 402 | A send or a negative adjustment needs more than the available credits (\`details\`: the available amount). |
| \`MESSAGE_BALANCE_EXHAUSTED\` | 402 | A send from a number connected through Messora's Meta app while your workspace's message balance is used up. Top it up under Billing; the customer's credits are not touched. |
| \`CREDIT_EXPIRY_REQUIRED\` | 422 | A grant or positive adjustment without a future \`expires_at\` (at most ten years ahead). |
| \`PARTNER_CUSTOMER_SUSPENDED\` | 409 | A send for a suspended customer. |
| \`RECIPIENT_OPTED_OUT\` | 422 | A send to a recipient that opted out of every customer or of this one. |
| \`CONTACT_UNDELIVERABLE\` | 422 | Meta could not deliver to this number before (error 131026): nothing is sent until the recipient writes to you. |
| \`CONTACT_OPTED_OUT\` | 422 | The recipient opted out with your workspace itself, e.g. a stop word before any of your customers messaged them, or a change in the panel. |
| \`MARKETING_STOPPED\` | 422 | A marketing template to a recipient who chose "Stop" for your business in WhatsApp. |
| \`PARTNER_DAILY_LIMIT\` | 429 | A send over the customer's daily limit (\`details\`: \`daily_limit\`, \`resets_at\`; \`Retry-After\` header). |
| \`IDEMPOTENCY_KEY_REUSED\` | 409 | An \`Idempotency-Key\` used before for a different send or grant. |
| \`PARTNER_RESERVATION_SETTLED\` | 409 | A reservation settled a second time (internal; you do not see it from sends). |
| \`VALIDATION_ERROR\` | 422 | Invalid input, e.g. a template that is not approved, a missing variable, an unsupported template kind, a usage range longer than 366 days. |
| \`NOT_FOUND\` | 404 | An unknown customer, send or opt-out (also another provider's: providers never see each other's data). |

Retry \`429\` after \`Retry-After\`; never retry \`402\`, \`409\` or \`422\`
unchanged. A send retried with the same \`Idempotency-Key\` after a timeout
is always safe.
`,
    },
];
