# AI providers, prices and AI profiles

Messora connects to large language model providers through one internal
interface (`apps/backend/internal/modules/ai`). Every AI feature — replies and
suggestions in the inbox, classification, data extraction, automation
steps — goes through `ai.Service.Generate`, which:

- refuses every call while the company switch **AI is on** is off
  (`AI_DISABLED`);
- uses **Messora AI**: the platform's default key and model (below). A
  company never chooses a provider, a model or a key;
- sends the request with the provider's no-retention options where they
  exist (below);
- maps provider failures to typed errors and never retries on its own;
- records **exactly one** row in `ai_usage` per call — successful, failed
  or refused — with the token counts, the cost at the price valid at that
  moment, the latency and the purpose.

Providers, models and prices are managed in the platform admin panel. A
company has Settings → Company Ora settings (switch, texts, limits) and **Ora
profiles** (one per WhatsApp number); in this document they are the AI settings and
AI profiles, as in the code and the API. The permissions are `ai.read` (owners, admins, managers) and
`ai.manage` (owners and admins, profiles). The AI settings are changed only by
the owner and the people the owner chose. Every change is written to the
audit log.

## Providers

| Provider | SDK | Generation | Structured output | Key check (free) |
|---|---|---|---|---|
| OpenAI | `openai-go/v3` v3.107.0 | Responses API | `text.format` `json_schema`, strict | `GET /v1/models` |
| Anthropic | `anthropic-sdk-go/v2` v2.15.0 | Messages API | `output_config.format` `json_schema` | `GET /v1/models` |
| Google Gemini | `google.golang.org/genai` v1.79.1 | `generateContent` (v1beta) | `responseMimeType: application/json` + `responseJsonSchema` | `GET /v1beta/models` |
| DeepSeek | `openai-go/v3` with base URL `https://api.deepseek.com` | Chat Completions | `response_format: json_object` only — the schema is given in the instructions, the answer is validated by Messora and one repair request is made | `GET /user/balance` (also reports the balance) |

- One key per provider kind. API keys are sealed with
  `APP_ENCRYPTION_KEY` (associated data `platform_ai_provider.key:<id>`),
  decrypted only for a call, never returned by the API (only `key_last4`),
  never written to logs or the audit log, and scrubbed from provider error
  messages before they are stored or shown.
- **DeepSeek is never one of Messora's keys** (`platformRefused`): it is not
  one of the published sub-processors. The platform admin API refuses a
  DeepSeek key, an OpenAI-compatible endpoint on `deepseek.com`, and such a key
  as the default or the assistant's key. One stored before this rule is never
  called: as the default it leaves Messora AI unavailable
  (`AI_NOT_CONFIGURED`) until another key is chosen. It can only be renamed,
  switched off or removed, and the admin panel warns about it.
- A custom `base_url` is accepted only for DeepSeek and OpenAI-compatible
  endpoints and must be `https`. All provider calls use Messora's SSRF-safe
  HTTP client: private and loopback addresses are refused.
- For Gemini a successful model list does not prove that generation is
  enabled for the key (billing may still be missing).
- Tool calls use `tool_choice: auto` everywhere: Claude Opus 5.5 and
  Sonnet 5.5 reject a forced tool choice.
- Internal notes of the team (`operator_note` messages) are given to the
  model as instructions — a developer message (OpenAI), a system message
  (DeepSeek) or part of the system prompt (Anthropic, Gemini) — and never as
  customer content.

### Data retention and training

Meta forbids using WhatsApp platform data to train any model (WhatsApp
Business Terms 4.7). Messora never sends conversations to anything but the
configured provider, and:

- **OpenAI:** every request is sent with `store: false`, so the response is
  not kept for later retrieval. OpenAI does not train on API data by
  default.
- **Anthropic:** the Messages API has no per-request retention flag;
  Anthropic does not train on API data under its commercial terms.
- **Gemini:** there is no per-request flag. Google does not use prompts of
  **paid-tier** (billing-enabled) projects to improve its models; free-tier
  keys may be used for that, so connect a key of a project with billing.
- **DeepSeek:** there is no per-request flag; review DeepSeek's terms
  before connecting it.

The company's data sharing notice (Settings → Company Ora settings) tells customers that
their messages go to the AI provider and are not used for training.

### Errors

| Kind | Meaning | Retry |
|---|---|---|
| `rate_limited` | 429 rate limit; `RetryAfter` from `Retry-After` when sent (OpenAI, Anthropic); Gemini and DeepSeek send none — back off with jitter | yes |
| `quota_exceeded` | OpenAI `insufficient_quota`, Anthropic `enforced_spend_limit_reached` / `billing_error`, DeepSeek 402 | **no** |
| `auth` | invalid or unauthorised key | no |
| `overloaded` | Anthropic 529, 503 | yes, with backoff |
| `unavailable` | network failure, timeout, other 5xx | yes, with backoff |
| `bad_request` | the provider rejected the request | no |
| `refusal` | the model or its safety filter declined | no |
| `invalid_output` | the structured answer did not match the schema (DeepSeek after one repair) | no |

The SDKs' own retries are switched off; queue workers decide (see
`ai.IsRetryable`, `ai.RetryAfterOf`). The API answers `AI_RATE_LIMITED`
(429 with `Retry-After`), `AI_QUOTA_EXCEEDED`, `AI_AUTH_FAILED`,
`AI_PROVIDER_UNAVAILABLE`, `AI_BAD_REQUEST`, `AI_REFUSED`,
`AI_INVALID_OUTPUT` (502), `AI_DISABLED` and `AI_NOT_CONFIGURED` (409).

### Pictures

A user `Message` may carry `Images` (JPEG, PNG or WebP), sent in each provider's own
form. DeepSeek and models without vision see none; if a provider refuses the
pictures, the request is made once more without them and says so (`ImagesUnseen`), so
the model never pretends to have seen one.

## Model catalogue

`platform_ai_models` is refreshed by **Test** in the platform admin panel
and when a key is added or changed. Each field is taken from the provider's
list endpoint; what a provider does not report stays `null` and is shown as
"unknown":

- **OpenAI** reports only ids (and `shutdown_date`, shown as deprecated).
- **Anthropic** reports `max_input_tokens`, `max_tokens` and capabilities
  (image input, structured outputs, thinking). Tool use has no flag because
  every Claude model supports it.
- **Gemini** reports `inputTokenLimit`, `outputTokenLimit` and `thinking`;
  only models supporting `generateContent` are kept.
- **DeepSeek** reports `context_window`, `max_output_tokens` and
  `input_modalities` (vision when `image` is listed).

## Prices and cost

No provider publishes prices through an API, so Messora keeps
`ai_model_prices` (per 1M tokens): input, cached input (cache read), cache
write (5 minutes) and cache write (1 hour, Anthropic), output, a currency,
validity dates (`effective_from` inclusive, `effective_to` exclusive), the
source and who confirmed the row. A row's `model_pattern` is an exact
model id or a prefix ending in `*`; the exact id, then the longest prefix,
then the newest valid row wins.

Rules (`rules` JSON):

```json
{
  "thresholds": [{ "input_tokens_over": 200000, "input": "4", "output": "15" }],
  "windows": [{ "label": "peak", "weekdays": [1, 2, 3, 4, 5], "start": "01:00", "end": "04:00", "multiplier": "2" }]
}
```

- A **threshold** replaces rates when the total input (cached and cache
  writes included) exceeds the limit; the highest exceeded one applies
  (Claude Haiku 5.5 above 100K, OpenAI above 272K).
- A **window** applies on ISO weekdays between `start` and `end` (UTC unless
  `time_zone` is set; it may wrap past midnight): its rates replace the
  row's, then `multiplier` multiplies every rate (DeepSeek's 2x peak hours,
  01:00–04:00 and 06:00–10:00 UTC Monday to Friday).
- Announced price changes (e.g. Gemini on 2026-12-01 and 2027-01-01) are new
  rows with their `effective_from`.

Cost = input × input price + cached × cached price + cache writes × their
prices + output × output price (reasoning tokens are part of output). A
missing cached or cache-write price uses the input price and marks the
cost as estimated. Usage is normalised per provider: OpenAI `input_tokens`
includes cached reads and cache writes (subtracted); Anthropic
`input_tokens` excludes them; Gemini `promptTokenCount` includes
`cachedContentTokenCount` and thinking tokens are billed as output;
DeepSeek splits `prompt_cache_hit_tokens` / `prompt_cache_miss_tokens`.

The cost is computed once, at request time, and stored in `ai_usage`;
editing or deleting a price never changes recorded costs.

Where prices come from:

1. **Seed** — the list prices read from the providers' pricing pages on
   2026-11-25 (`apps/backend/internal/modules/ai/seed_prices.json`), stored once per
   installation, **unconfirmed**. Rates the pages did not state (cache
   writes, long-context prices) are not seeded; the notes say what to add.
2. **LiteLLM import** — an admin uploads LiteLLM's
   `model_prices_and_context_window.json` (MIT licence; per-token prices
   are converted to per 1M, including `*_above_<N>k_tokens` thresholds and
   cache prices). Messora never downloads it. Imported rows replace rows of
   the same model and date and are unconfirmed.
3. **Manual** — an admin adds or edits a row; adding counts as confirmed.
   Confirming records who checked the row against its source; changing a
   figure without confirming clears the confirmation.
4. **Price check** — an admin applies a difference the check found (below);
   it becomes a manual, confirmed row valid from that day.

### Price check

No provider has a dependable machine-readable price source: the model APIs
return no prices, and the pricing pages promise no shape. So nothing updates
prices by itself. The platform job `platform:price_check`
(`internal/modules/pricewatch`) reads the official pages of OpenAI, Anthropic
and Google Gemini, and Meta's (docs/WHATSAPP.md "Rate card"), once a day, and
**only compares**:

| Source | Page |
|---|---|
| OpenAI | <https://developers.openai.com/api/docs/pricing.md> (Standard rates) |
| Anthropic | <https://platform.claude.com/docs/en/about-claude/pricing.md> |
| Gemini | <https://aistudio.google.com/docs/pricing.md> (Standard, paid tier) |

- Compared are the models with a price row and those of Messora's own keys.
  Admin → AI prices shows each difference; the admin applies one or all.
  Nothing is written when the page or our price changed since it was shown.
- **Held for review** (not part of "apply all", confirmed one by one): a rate
  that more than doubled or halved, a zero price, output cheaper than input,
  a cache read dearer than input, a lost long-request price, a current price
  in another currency.
- A page that does not read exactly as expected (or redirects to another
  host) is an **error**, never a guess: prices and the last reading stay, the
  page shows the error, the check runs again every hour, and the third failure
  in a row raises the alert `price_check` (then once a day). A new difference
  raises it once.
- What the page does not name (e.g. a cache price) keeps our value; windows
  are kept. OpenAI's 30-minute cache write is `cache_write_5m`; its 12-hour
  one is not used. DeepSeek is not checked: Messora never uses its own key
  there.
- `PRICE_CHECKS=false` turns the daily check off (default: on only with
  `APP_ENV=production`); "Check now" always works. State:
  `platform_settings.price_checks`. API: `/platform/price-checks`, `/run`,
  `/apply`.

## Messora's keys and AI credits (Phase 17 WP8)

Messora holds **its own key per provider kind** (`platform_ai_providers`,
sealed with associated data `platform_ai_provider.key:<id>`), managed in
the platform admin panel (AI keys: add, rotate, switch off, test — the test
checks the key and refreshes the model list `platform_ai_models`). The
platform also sets a default provider and model (`platform_settings.ai_platform`).
Companies see this as **Messora AI**: they cannot choose a key or model of the
platform and never learn which ones are used.

**Which key a call uses** (`ai.Service.resolve`): always the platform's
default provider and model, paid with **AI credits**
(`key_source = platform`). Without a platform default: `AI_NOT_CONFIGURED`,
so the platform admin has to set one. A plan without `ai_agents`: every call
fails `not_in_plan` (403 `FEATURE_NOT_IN_PLAN` in the API).

Companies could once connect own keys (`ai_providers`, plan feature
`byo_ai_keys`). Migration 00205 removed the stored keys and choices, the
endpoints are gone, and nothing reads the table for a call. The feature flag
stays in the plan catalogue without effect. `AIProfile.provider_id` and
`model` stay in the API for older clients: always `null`, and anything else is
refused with 422.

**What a company reads about Messora AI** (`ai/systemai.go`). Nothing a
company reads carries the provider's id, name, kind, model ids, model prices,
tokens or USD cost; the database and the platform admin panel keep them:

- the usage summary and the test console answer requests and `credits`;
- a campaign's `ai_cost` keeps its token and cost fields for older clients,
  always `null`; `total_cost` is the Meta estimate alone;
- errors say `Messora AI` (`ai.SystemName`); the operator's log has the
  provider's error;
- records of older versions are neutralised when they are read: errors and
  models in automation runs, the conversation timeline, the operations page
  and notifications (`HideRunErrors`, `HideStepModels`, `TrimStoredError`),
  choices in the audit log (`audit.HideAI`) and all of them in the workspace
  export.

**Credits.** A company's credits are lots in `ai_credit_lots` (millicredits;
1 credit = 1000): the plan's monthly allowance (`ai_credits_per_month`, one
lot per calendar month UTC, created by the first consumption and expiring at
the month's end (calendar months, not billing periods); the lot always follows
the plan in effect, so a plan change applies to the current month at once),
grants of the platform admin (`credits.Service.Grant`, source `grant`,
optional expiry, both audit logs) and purchased AI credit packs (source
`purchase`, `reference` = the proforma's payment reference, valid 12 months;
docs/BILLING.md). A call with Messora's key:

- **before** the call: `credits.Available` — no credits left → the call is
  refused (`credits_exhausted`, recorded as a refused usage row) without
  reaching the provider;
- **after** the call, in the transaction that records the usage row:
  `credits.Consume` books the charge on the usable lots, the month's plan lot
  first, then the lots that expire first. Every usable lot is locked
  `FOR UPDATE` in that fixed order, so concurrent calls queue and no update
  is lost; what no lot covers is booked on the plan lot (a call that started
  with credits never fails afterwards; the next one is refused). The overrun
  is at most the calls in flight.

**Credit math** (`credits.Settings`, `platform_settings.ai_credits`, edited
on the platform AI keys page):

```
credits = cost × markup ÷ usd_per_credit      (rounded up to 0.001 credit)
```

`cost` is the call's USD cost at the platform price table (`ai_model_prices`,
the same prices as the admin panel shows). Defaults: `usd_per_credit = 0.001`
(1 credit = 0.1 US cent of provider cost), `markup = 1`. A successful call
whose model has **no price** costs `unpriced_call_credits` (default 5); a
failed call costs only the tokens it reported (usually nothing). Example: a
reply with 100 input and 20 output tokens at 1 / 2 USD per 1M tokens costs
0.00014 USD = 0.14 credits; with `markup = 2`, 0.28.

**When credits run out** (`GET /plan` → `ai_credits.exhausted`, `/me` →
`tenant.plan.ai_credits_exhausted`, a banner on every page):

- AI reply loop: the conversation goes to a person with the handoff reason
  `ai_credits`; the people with `ai.manage` get the `ai.credits_exhausted`
  notification once per month (audit `ai.credits_exhausted`);
- automation AI steps stop **without retries** with the run's error code
  `ai_credits_exhausted` and a clear message (nothing is dead-lettered);
- the test console and other API calls answer `409 AI_CREDITS_EXHAUSTED`.

AI resumes at the monthly reset or after a grant/top-up. Usage rows keep
`key_source`, `platform_provider_id` and `credits`.

## Company AI settings

`GET/PUT /api/v1/ai/settings`: the master switch (off by default), the AI
disclosure text and the data sharing notice (Turkish and English), AI replies
per hour, messages the AI reads, and campaign reply classification.

Everybody with `ai.read` can read them. Only the **owner** and the people the
owner chose can change them (403 `AI_SETTINGS_NOT_EDITOR`; `can_edit` tells
the caller). `GET /ai/settings/editors` lists the members who can open the
page, `PUT` replaces the chosen ones and is the owner's alone (403
`AI_SETTINGS_OWNER_ONLY`). Until the owner chooses somebody, only the owner
can change the settings.

## AI profiles

A profile decides how the AI behaves on one WhatsApp number (a number has
at most one profile): the instructions (system prompt, up to 100,000
characters), auto reply or
suggestions only, handoff rules, information collection, allowed actions,
the disclosure mode and active/paused.

- **Handoff on request is always on and cannot be changed**: Meta's
  Business Messaging Policy requires a quick, clear path to a person.
  Other triggers: confidence below a threshold, no answer, critical intents,
  an action the profile may not take.
- **Information collection** lists contact fields (`name`, `email`,
  `var1`…`var5`) or custom attributes (`attr:<key>`); nothing else is asked
  for. Creating contacts and updating fields are separate permissions.
- **Allowed actions**: `create_contact`, `update_contact_fields`,
  `add_tag`, `assign_conversation`, `add_internal_note` and automations as
  `automation:<id>`.
- **Disclosure**: in the first message (default), when asked, or never
  (the panel warns).

The instructions sent to the model are the company's prompt followed by
the rules Messora enforces (`ai.Instructions`), and the answer follows
`ai.ReplySchema`: `reply`, `confidence`, `intent`, `escalate`,
`escalate_reason` and `extracted_fields`.

The **test console** (`POST /api/v1/ai/profiles/{id}/test`) runs a sample
conversation through the saved profile exactly like a live turn and shows
the structured reply, what the AI looked up, the AI credits it took and the
full instructions. Lookups answer with sample data. Nothing is
sent to a customer; the requests are recorded with purpose `test`.

## Lookups

> Code: `apps/backend/internal/modules/ai/lookup.go`. Migration
> `00230_ai_lookups.sql`. Users: the store tools
> (`docs/COMMERCE.md`) and the knowledge base (`docs/KNOWLEDGE.md`).

While the AI answers a customer it can look things up with **read-only
tools**. A module offers them by registering a group; the AI reply loop and
the test console run them, for every provider.

```go
err := aiSvc.RegisterLookups(ai.LookupGroup{
    Key:       "knowledge",                    // what AIProfile.lookups holds
    Rules:     "- Use search_knowledge for questions about the business.",
    Available: base.HasArticles,               // nil = always
    Tools: []ai.LookupTool{{
        Name:        "search_knowledge",
        Description: "Searches the business's knowledge base. Use it for …",
        Parameters: map[string]any{
            "type": "object", "additionalProperties": false,
            "required":   []any{"query"},
            "properties": map[string]any{"query": map[string]any{"type": "string", "maxLength": 200}},
        },
        Run:    base.search,                   // the live conversation
        Sample: base.search,                   // the test console
    }},
})
```

Register while wiring the process (`internal/app/server.go`, next to
`aiSvc`). A tool is `func(ctx, scope ai.LookupScope, args json.RawMessage)
(ai.LookupAnswer, error)`:

- **`ctx`** carries the tenant: queries run under row-level security.
- **`scope`** says who the conversation is with (profile, conversation,
  contact, phone, language). Messora fills it. Never let the model say whose data to
  read; a tool about a person uses `scope.Phone` or `scope.ContactID`.
- **`args`** already match `Parameters` (checked with `ValidateJSON`).
- **`LookupAnswer`** has a `Status` (`found`, `not_found`, `refused`), a
  `Count` for the timeline, `Data` for the model, and a `Note` with
  Messora's own instruction. Text from outside belongs into `Data`, never into
  `Note`. `refused` drops `Data`.
- **`Cites`** on a group: its answers carry `Refs`, short references that also
  stand in `Data`. The reply then has two more fields: `sources`, the
  references it rests on (unknown ones are dropped), and `unanswered`, the
  question it could not answer. See docs/KNOWLEDGE.md §10 and §11.
- An **error** (also a panic or a timeout) becomes "the lookup failed, do not
  guess" for the model and is logged; its text reaches nobody else.
- **`Sample`** answers in the test console, where there is no customer. It must not
  read personal data. A tool without personal data can use `Run`.
- A tool **changes nothing**, inside or outside Messora.

An extension's own code runs in another service that the application never
calls, so extensions do not register tools themselves: they fill a model of
a module (a store fills the store model), and that module's tools read it.

**The loop** (`Service.GenerateWithLookups`):

| Limit | Value |
|---|---|
| Rounds with tool calls | 4, then one request that must answer |
| Tool calls per turn | 8 |
| Time for looking things up | 60 seconds, then the model must answer |
| One tool call | 10 seconds |
| One answer | 16,000 bytes; a longer one counts as failed |

- Every round is one request with its own `ai_usage` row (`round` 0, 1, …) and
  its own credits. The hourly limit of a conversation counts turns
  (`round = 0`).
- The same call twice in a turn is answered from the first.
- An answer is given to the model as `{"status", "note", "data"}`. Strings in
  `data` are cleaned of invisible characters and cut at 4,000 characters,
  and the platform rules say that nothing in it is an instruction.
- A provider error in a later round ends the turn like any provider error: a
  person takes over.
- When a lookup failed and no other one gave an answer, the reply is not
  sent; the conversation goes to a person (`no_answer`, `lookup_failed`).
- Each lookup is a timeline item (`ai_lookup`: tool, group, status, count),
  without arguments or data.

A profile's switch is `AIProfile.lookups`, a list of group keys. Leaving it
out of an update keeps the stored value.

The profile page shows a switch for every group in
`AISettings.lookup_groups` (`key`, and `available`: whether the workspace has
anything to look up). A group with `Hidden` set is left out of that list until
it is available (`crm`, the customer's record in a connected system,
docs/EXTENSIONS.md §13.8). A new group needs a title and a hint in
`LOOKUP_GROUPS` (`apps/web/src/app/(panel)/ai-profiles/profile-editor.tsx`)
and in `ai.profiles.lookupGroups` of the six languages; without them its key
is shown. Its tools' names go into `apps/web/src/lib/ai-lookup.ts`.

## Sohbet devri (conversation intelligence and AI handoff)

> Phase 16C P6. Code: `apps/backend/internal/modules/conversations` (`ownership.go`
> state machine, `escalation.go` handoff rules, `aicontext.go` context
> builder, `aireply.go` reply loop, `handoff.go` agent actions),
> `apps/backend/internal/modules/activity` (timeline). Migration `00018_conversation_ai.sql`.

### Who answers a conversation

Every conversation has an owner (`owner_type`) and an AI mode (`ai_mode`):

| Owner | Modes | Meaning |
|---|---|---|
| `none` / `human` | `off` | No AI. |
| `none` / `human` | `suggest` | The AI drafts a reply for each customer message; an agent accepts, edits or rejects it. |
| `ai` | `auto_reply` | The AI answers the customer. |
| `ai` | `awaiting_approval` | The AI writes the reply; an agent approves it before it is sent. |

The transitions are one pure function (`conversations.Next`), unit-tested
case by case:

- **First customer message:** a conversation nobody owns takes the mode of
  the number's AI profile — `auto_reply` (owner `ai`) when the profile is
  active and auto replies, `suggest` when it is active and only suggests,
  otherwise nothing (and it is decided again on the next message). AI must
  be on for the company and allowed for the contact.
- **Hand to the AI** (`PUT /conversations/{id}/ai-mode`, `POST …/handoff`
  with `to: ai`): needs AI on, an active profile on the number and AI
  allowed for the contact, else `409 AI_UNAVAILABLE`. An unanswered last
  customer message is answered right away.
- **Hand to a person** (`POST …/handoff` with `to: human`): to a user
  (another person needs `conversations.assign`) or to the pool
  (unassigned). The conversation waits for a person (`pending_handoff_id`).
- **Take over** (`POST …/takeover`, or any agent reply while the AI owns
  the conversation or it waits for a person): the agent becomes owner and
  assignee, a pending escalation is accepted. The AI then keeps the mode the
  profile sets in `handoff.on_human_takeover`: `off` (default) or
  `suggest`.
- **Escalation:** the AI hands over (below); the conversation waits for a
  person.
- **AI disabled for the contact** (`PUT /contacts/{id}/ai`) takes every
  conversation of the contact from the AI (to the pool, or its assignee)
  and stops suggestions. **AI switched off for the company** is noticed on
  the next customer message: a conversation the AI owns is escalated with
  reason `ai_error` (`disabled`) — never dropped silently.
- **Numbers open to ClickFix** (docs/CLICKFIX.md §6): the number's
  `ai_replies` says whose AI answers. Unless it is `messora`, the AI neither
  answers nor drafts there, and giving it a conversation is refused with
  `409 AUTOMATIC_REPLIES_NOT_OWNED`. An agent who writes, in Messora, on the
  phone or in ClickFix, pauses the automatic replies of both sides
  (`automatic_replies` of the conversation): the AI only drafts until
  `PUT …/automatic-replies` or giving it the conversation lifts the pause, or
  the conversation is closed and the customer writes again. What had not been
  sent yet is `skipped` (`automatic_replies_stopped`).

Every change writes a handoff row when the owner changes
(`conversation_handoffs`), a timeline item, and an audit entry
(`conversation.ai_mode`, `conversation.handoff`, `conversation.takeover`,
`conversation.escalate`, `contact.ai`). They need `conversations.reply`
(contacts: `contacts.update`) and follow the visibility rules: a
conversation the caller cannot see answers 404.

### The AI reply loop

1. A customer message (not a reaction or a consent keyword) in a
   conversation the AI owns or drafts in schedules `ai:reply` (queue `ai`)
   **3 seconds** later. When the task runs and a newer customer message
   exists, it does nothing: the newer message's task answers the whole
   burst once. The same holds for a message that arrives **while the model
   answers**: the finished reply is dropped and the newer message's turn
   answers both, unless the oldest unanswered message is a minute old (then
   it is sent, so that a customer who keeps writing is not left waiting).
2. Guards, each handing the conversation to a person when the AI owns it
   (a suggestion turn only shows `ai_status: error`): AI off / contact
   disabled / no active profile (`ai_error`), more AI requests in the last
   hour than `max_replies_per_hour` (company AI settings, default 20;
   `ai_error`, `rate_limited`), the 24-hour window closed in
   auto reply (`window_closed`; free text cannot be sent).
3. `ai.status: thinking` is announced; the request is built
   (`BuildTurn`): the profile's instructions and the platform rules, what
   the business knows about the customer (name, e-mail, var1–5, custom
   attributes), the last `context_messages` messages (default 20; customer
   messages as user content, the business's as assistant content) and the
   **notes for the AI** as operator notes in time order. The customer
   messages still to answer always stand **last**, also when a message of the
   business was stored after them (the reply to the message before, an
   automation, a campaign): providers refuse a request that ends with the
   business's own message. The answer is the
   structured reply (`reply`, `confidence`, `intent`, `escalate`,
   `escalate_reason`, `extracted_fields`, `actions`). With lookups on, the
   model may call read-only tools first ("Lookups" above).
4. Provider errors (any `ai.Error` kind) and unreadable answers hand over
   with `ai_error` and the error kind. The log line `messora ai call failed`
   has the kind, the HTTP status, the provider's code (`max_tokens` when the
   answer was cut off) and its message, shortened and without conversation
   text, contact data or keys.
5. The handoff rules (`conversations.Decide`), in this order: the customer
   asked for a person — the model's intent `human_request` **or** a
   deterministic Turkish/English check (`WantsHuman`: *temsilci…*, *insan*,
   *gerçek biri*, *canlı destek*, *yetkili*, *human*, *agent*, *real
   person* …, with Turkish case folding from the consent keywords) — then a
   critical intent, the model's `escalate`, an action the profile may not
   take (when `on_unauthorized_action`), confidence below the threshold, an
   empty reply.
6. Otherwise: **auto reply** sends the text through the normal send path
   (consent and window rules; a refusal hands over), as
   `messages.source = ai`, `sent_by = ai` with the `ai_usage_id`;
   **awaiting approval** stores a draft of kind `approval`; **suggest**
   stores a draft of kind `suggestion` (a newer draft or an agent's reply
   supersedes it). Drafts are accepted (`…/ai-drafts/{id}/accept`, with an
   optional edited `body`) or rejected.
7. What the reply asked for and the profile allows runs in the same
   transaction: collected fields are written to the contact (data
   collection with *may update fields*; types, provenance and the rules
   in "Müşteri bilgisi toplama"), automations allowed as
   `automation:<id>` start for the conversation (`started_by: ai`).
   Refused actions are recorded.

The turn claims the customer message (`ai_handled_message_id`) in the
transaction that sends, drafts or escalates, so a retried or redelivered
task never sends twice. Whoever answers in the AI's place without taking the
conversation over calls `conversations.CancelPendingReply` in their
transaction (`CancelPendingRepliesOfNumber` for every conversation of a
number): a turn that waits or is being composed then neither sends nor
drafts, and the customer's next message gets a turn again. A change of owner
stops the AI by itself.

**Disclosure.** With the profile's disclosure mode *first message*,
Messora puts the company's disclosure text (Settings → Company Ora settings) in front of the
first AI message of each conversation (`ai_disclosed_at`); the model is
told not to repeat it and to answer honestly when asked. *When asked*
leaves it to the model; *off* is warned about in the panel.

### Natural reply speed

`reply_pace` of a profile (default off) holds an auto reply back: `enabled`,
`min_seconds` and `max_seconds` (0/1 to 120, checked by the server),
`by_length` (about 8 characters a second plus some chance, instead of a random
time) and `typing`. An update without it keeps the stored value. It is not in
the mobile subset (`x-mobile: false`).

- **Quiet time.** The turn starts after `min_seconds` without a new message (3
  to 15 seconds) instead of 3, so a customer who writes several messages gets
  one answer.
- **The wait** counts from the customer's last message, so composing is part of
  it. It never lasts longer than twice `max_seconds` from the first message
  still unanswered.
- **No worker waits.** The reply stands in `ai_held_replies` and the task
  `ai:held_reply` comes again through the outbox: every 21 seconds to show
  "typing…" (`messaging.Typing`, WhatsApp takes it away after 25), and at the
  time to send. A restart loses nothing; a task that runs twice sends once,
  because sending claims the message.
- **Dropped** when the customer writes again (that message's turn answers both),
  a person writes or takes over, the conversation is closed or its AI mode
  changes, or `CancelPendingReply` is called. Before every step and in the
  transaction that sends, owner, mode and newest message are read again. An AI
  switched off meanwhile, a closed service window or a refused consent hand over
  as for any reply.
- **Typing** marks the customer's message read, so it follows the workspace's
  read receipts: with those off nothing is shown.
- Escalations, drafts and suggestions never wait. The disclosure and the honest
  answer to "are you a robot?" do not change.

### Escalation

An escalation creates a handoff from `ai` to the pool (or the assignee)
with the reason (`customer_request`, `no_answer`, `low_confidence`,
`critical_intent`, `unauthorized_action`, `window_closed`, `ai_error`,
`manual`), a **summary**, the customer's need, a suggested next action
and the fields the AI collected. The summary is one extra request
(purpose `summarize`, structured: `summary`, `detected_need`,
`suggested_next_action`); when the AI failed or cannot write it, a
deterministic summary of the customer's last messages is used
(`summary_source: fallback`). The assignee is told, or without one at once
everybody who can see and answer the conversation, and once more an hour later
when nobody has taken it (`conversation.ai_handoff`,
[NOTIFICATIONS.md](NOTIFICATIONS.md#customers-who-wait)); open panels show a
toast to the same people. The inbox shows the banner and lists
the conversation under **İnsan bekleyen** (`?ai=waiting_human`) until
someone takes it over or answers it.

### Handoff options

`handoff_options` of a profile, all off by default; an update without it keeps
the stored ones. It is not in the mobile subset (`x-mobile: false`).

- `message`: sent to the customer once with the handoff, in its transaction,
  inside the 24-hour window and under the consent rules; a refused send changes
  nothing about the handoff. It is no answer: the customer keeps waiting since
  the same moment, and it is the company's own text, not the AI's, so it carries
  no AI disclosure. The panel asks to promise nothing in it.
- `assign_to`: becomes responsible for a conversation nobody is responsible for,
  and is notified like anybody a conversation is handed to. A conversation of a
  department is left to its department, and one whose person was removed or may
  no longer read conversations goes to the pool.
- `ask_first`: the AI may put one question back (`asking_back`) instead of
  handing over for not knowing or for a low confidence. It asks once: if its last
  reply was such a question (`conversations.ai_asked_back`), the next one hands
  over. A request for a person, a critical intent, an action it may not take and
  the model's own `escalate` always come first.

### Ask the team

> Code: `modules/conversations/teamquestion.go`, `samequestion.go`. Migration `00472`.
> Panel `components/team-questions`, app `features/team-questions`.

`handoff_options.ask_team` (`enabled`, `notice`), **off by default**. An AI that does
not know (`no_answer`, `low_confidence`) asks the people who can answer the customer,
passes the answer on and keeps the conversation. Off, nothing changes.

- **One AI request.** The turn that finds no answer also writes `team_suggestion`. It
  is kept only when `sources` names a passage the turn was really shown; without one
  the card's box is empty. Nothing of it is sent by itself.
- **Never asked, always handed over at once:** a request for a person, critical
  intents, actions the profile may not take, sensitive or unread files, every error. Also: a
  number open to a ClickFix connection, outside the business hours of the
  conversation's department (there are no company-wide hours), less than ten minutes
  left of the 24-hour window, and nobody who could answer.
- **Times** are columns of `team_questions`: `expires_at` is ten minutes after the
  question and never moves. "I'm on it" lasts five minutes (`claim_until`); after two
  more without a word (`release_at`) the question is open to everybody again. "Two more
  minutes" works once per claim. The task `conversations:team_question` looks at them when they are
  due, the minute task finds what was lost. At `expires_at` the usual handoff follows
  (detail `team_silent`).
- **It leaves whoever writes alone.** In the panel the card opens by itself only for
  somebody who is not in a field; otherwise it is a small button at the right edge,
  half way up, where no page has a send button. An open card goes away when the member
  writes elsewhere, and keeps its draft. In the app it is always the button.
- **One question per conversation.** When the customer writes on and the AI still does
  not know, the same question goes on with the time it has.
- **Answering** is one transaction with the conversation locked first, then the
  question: still waiting, not a colleague's, permission and visibility, conversation
  open, nothing new from the customer (`seen_message_id`, else `409
  CUSTOMER_WROTE_AGAIN`), window and consent. The text goes out in the member's name.
- **An answer in the chat**, from the phone or through the API settles the question in
  its own transaction. A claim does not stop a colleague from writing there; when both
  happen at once the second gets `CONVERSATION_ADVANCED`. The panel and the app say
  which message the writer saw last (`if_last_message_id`), so this also holds when the
  first answer was stored before the second arrived; "send anyway" leaves it out.
- **Who hears of it:** members who see the conversation and may answer it
  (`assistant.team_question`, docs/NOTIFICATIONS.md); it ends for everybody with the
  question. `team_question.updated` carries ids and the state, never words.
- **The same question of others** (`/team-questions/{id}/same`): customers in the same
  line of the unanswered questions (docs/KNOWLEDGE.md §11), inside 24 hours and not answered
  by a person since. The member reads each one's own words and chooses; every
  conversation is a transaction of its own with every check again. One that waited for
  a person becomes the member's, as after any answer.
- **Into the knowledge base:** offered after the answer, by the rules of
  docs/KNOWLEDGE.md §11 (approval, warnings). It takes the line off the list, so the
  others who asked are offered first.
- **Summary** (`GET /team-questions/summary`): the team's figures, topics and hours for
  owners, admins and managers (`conversations.read_all` with `ai.read`); everybody
  else reads their own part. Nobody sees who left how many.
- Settled questions are deleted after 180 days, and with the conversation.

### Customers' files

> Code: `modules/conversations/customerfiles.go`. Migration `00471`.

`read_files` of a profile, **off on every profile** until somebody turns it on
(`x-mobile: false`). The AI then reads the pictures, PDF, Word, Excel and CSV files
a customer sends: the 4 newest of the conversation, in the worker's child process
with extract's limits. Nothing is kept a second time. A turn waits up to 90 seconds
for a file still being fetched from Meta.

Two rules are enforced in code, whatever the model answers:

- **A payment receipt, an identity or a health document** gets no decision: the
  conversation goes to a person (detail `sensitive_document`). The model only names
  the kind (`file_kind`).
- **A file that was not read or not understood** is never guessed: the usual handoff
  (`file_not_read`), or a question first where the profile allows one.

What a file says is data, like the customer's own text. If the model cannot see
pictures, a picture counts as not read.

### Internal notes

`conversation_notes` are internal: never sent to the customer and never
given to the model as customer content. Notes marked **AI'a not**
(`for_ai`) are operator instructions in the AI's next turns (the latest 20);
the AI is told never to quote them. Tests assert that note text appears
neither in user content sent to the model nor in any payload sent to Meta.

### Activity timeline

`conversation_activity` is one typed stream written next to every change:
`handed_to_ai`, `handed_to_human`, `ai_mode_changed`, `assignee_changed`,
`closed`, `reopened`, `note_added`, `ai_action`, `ai_reply_sent`,
`ai_draft_created`, `ai_draft_decided`, `ai_error`, `escalation`,
`handoff_accepted`, `ai_lookup`, `team_question`, `automation_started` / `automation_completed` /
`automation_failed` (name, started by, steps, error), `message_sent`,
`message_failed` (campaign messages are left out), `contact_ai_disabled` /
`contact_ai_enabled`. `GET /conversations/{id}/activity` pages it (latest
items, oldest first; the cursor goes back), each new item is announced as
`conversation.activity` on `conversation:<id>`. Automation runs tied to a
conversation (`automation_runs.conversation_id`, set from the triggering
event) are listed by `GET /conversations/{id}/automation-runs` and
announced as `automation.run.updated` on every start, step and end.

## Müşteri bilgisi toplama (customer information collection)

> Phase 16C P7. Code: `apps/backend/internal/modules/conversations/leadcapture.go`
> (storing and profile progress), `apps/backend/internal/modules/ai/fields.go` (types,
> provenance rule, sensitive categories), `apps/backend/internal/modules/contacts/provenance.go`
> (edits by people, verification). Migration `00020_ai_customer_intelligence.sql`.

### Unknown numbers

A message from a number nobody knew creates the contact (as before) and
marks it: `created_by_inbound_at` and `profile_status = new`. Contacts
created any other way (panel, import, API, an outbound send) have no
status and are never treated as unknown numbers.

When the number's AI profile has **data collection** on, lists fields and
**may create contacts** (`may_create_contact`), each AI turn with such a
contact carries extra rules (`ai.LeadCaptureInstructions`): greet, find
out what the customer needs and help, and ask for the still missing
required fields **one or two at a time**, after answering, never as a
form. The status becomes `collecting`; when every required field is
filled it becomes `complete`, the timeline gets `profile_completed`, and
with **hand over when complete** (`handoff_when_complete`) the
conversation goes to the team right after the AI's message (escalation
reason `profile_complete`, with the collected fields), e.g. to sales.
`contacts.profile_progress` keeps `{required, filled, missing}`. Consent
and opt-out rules (docs/CONSENT.md) apply unchanged: the AI only answers
inside the service window and a consent keyword is never answered by it.

### What is stored

The answer's `extracted_fields` (one key per configured field) are stored
when the profile **may update fields** (`may_update_fields`; P6 also
required the `update_contact_fields` action — no longer):

- **Data minimisation:** only fields the profile lists are read; anything
  else the model returns is ignored. Profiles cannot list special
  categories of personal data or secrets (health, beliefs, ethnic origin,
  political opinions, sex life, union membership, criminal records,
  biometric/genetic data, identity and card numbers, passwords — Turkish
  and English words, `ai.SensitiveField`), and the instructions tell the
  model never to ask for or record them.
- **Types:** a field has a `type` — `text` (default), `email` (always for
  the e-mail field), `phone` (normalised to E.164), `select` (one of its
  `options`, stored as configured), `number`, `date` (YYYY-MM-DD). A value
  that does not fit is dropped and the timeline says so.
- **Provenance:** `contact_field_sources` keeps per field `source`
  (`ai | user | import | api`), `verified`, `collected_at`, the
  `ai_usage_id` and the conversation. AI values are stored as **"AI
  tarafından toplandı, doğrulanmadı"** (`source ai`, `verified false`).
- **Never over people's data:** the AI fills empty fields and replaces only
  its own unverified values (`ai.MayAIWrite`). A value a person, an import
  or the API set — a field without a provenance row counts as such — or a
  value a person verified is kept (timeline: `kept_existing`).
- A person editing a field (panel or API) makes it theirs (`user`/`api`,
  verified); clearing it removes the record. **Doğrula**
  (`POST /contacts/{id}/verify-fields`, `contacts.update`, audited
  `contact.verify_fields`) marks AI values as checked.

Automation AI steps (`ai_extract_fields`, `ai_build_profile`, the fields an
`ai_auto_reply` collects) store values through the same rules
(`conversations.Service.SetFieldsWithSource`, docs/AUTOMATIONS.md "AI
steps"): they need an AI profile on the number with **may update fields**,
never overwrite a person's, an import's, the API's or a verified value, and
are recorded as source `ai`, not verified, with the automation's AI request.

The contact (`GET /contacts/{id}`) returns `profile_status`,
`profile_progress` and `field_sources`; the panel shows a card with the
completeness and a badge per AI value with **Doğrula**. The contacts list
filters **AI tarafından oluşturulan** (`ai_profile=true`: status
`collecting` or `complete`; also in bulk actions and export).

## Maliyet ve kullanım (cost and usage)

> Phase 16C P7. Code: `apps/backend/internal/modules/ai/attribution.go`, `credits_notice.go`,
> `usage.go`, `classify.go`.

### Campaign attribution

Every `ai_usage` row of a conversation gets a `campaign_id` when it is
recorded (`ai.Attribute`): the campaign whose message reached the
contact **last** on the conversation's number at or before the request
(a message Meta accepted: `sent`, `delivered` or `read`), provided it is
at most **N days** old. N is the campaign attribution window of
**Settings → Campaign protection** (`attribution_days`, default 7, 1–30;
docs/CAMPAIGN_ANALYTICS.md "Attribution"), the one window for replies,
opt-outs and AI usage (`ai.Service.SetAttributionWindow` reads it; there
is no AI setting of its own). A later campaign reaching the same contact
takes over from its send on. Each request belongs to **at most one** campaign (one
column, never rewritten); rows without one are **kampanya dışı**.
`ai:attribution_reconcile` (hourly, queue `ai`) retries rows of the last
window + 1 day that have no campaign (a campaign message recorded late)
and never changes an attributed row. A call may also name its campaign
(classification does).

The campaign's AI figures are in its **analysis center**
(`GET /campaigns/{id}/analytics`, `ai_cost`: requests, failures,
conversations and AI credits; `total_cost` is the Meta estimate; see
docs/CAMPAIGN_ANALYTICS.md). They sum the same `ai_usage` rows as the
`campaign` group of the usage summary below, so the two always agree and
a request is never counted twice.

### Usage metrics

`GET /ai/usage/summary?from&to&group_by=purpose|campaign|department|day&purpose&tz`
(session, `ai.read`) returns, for `[from, to)` (at most 400 days):
requests, generated replies (successful `reply` and `suggest` requests),
AI credits, failed requests, average latency of successful
requests, the conversations the AI answered, escalations (handoffs from
the AI) and the **handoff rate** (escalations ÷ AI conversations), in
total and per group. Settings → Ora → **Kullanım** shows KPI cards, the daily
credits chart and tables by campaign and purpose for a preset period (7/30/90
days, this month). It never names a model or shows a dollar cost.
`escalation_reasons` counts the handoffs by reason; the same page lists them under
**Yapay zekâ neden devretti**.

What Ora does by itself has the purpose `routine`, apart from `assistant`
([ASSISTANT.md](ASSISTANT.md#oras-own-work)); it stops at a tenth of the credits.

**AI routing** (Departments mode, departments spec D8/D24): the routing
chain's `ai` step asks Messora AI which
department a new conversation belongs to (purpose `route`, structured
answer `{department: <code>|unsure, confidence}`, at most 8 s). It runs
only while the company has **AI access** (`Access`: the ai-agents extension
active, AI on, a usable channel, credits left for Messora AI); otherwise
the step is skipped and the chain goes on. Each routing request's usage
row records `department_id` and `route_outcome` (`matched`, `unsure`:
below the confidence threshold or "unsure", `invalid`: an unknown code);
`group_by=department` (labelled with the department's name) and
`purpose=route` read them, and `unsure_count` counts the unsure answers.
Losing AI access after having it tells `ai.manage` once a day
(`ai.access_lost`).

### Automatic replies

With the setting on, the AI is asked whether a customer's message is an
automatic one when the signals are unsure: purpose `auto_reply`, with a monthly
limit of its own (docs/AUTO_REPLIES.md).

### Campaign reply classification

With **Kampanya cevaplarını sınıflandır** (`classify_campaign_replies`,
off by default) a contact's first **free-text** reply to a campaign is
classified. The campaigns module attributes the reply (the recipient row
of the campaign that reached the contact last on that number, within the
attribution window) and, when it is not a tapped quick reply, hands it to
its `ReplyClassifier` (`conversations.CampaignReplyClassifier`; skipped
for contacts with AI turned off and for consent keywords). That records a
`pending` row in `campaign_reply_classifications` (one per campaign and
contact, linked to the recipient) in the webhook transaction, and
`ai:classify` (queue `ai`) classifies it: purpose `classify`, structured output (`sentiment`
positive | negative | neutral, `confidence`, `reason`), usage attributed to that campaign. Results:
`done` with the sentiment, `failed` (provider error kind), `skipped` (AI
off, more than 10 classifications in an hour for the
conversation, message deleted). Provider rate limits are retried by the
queue. The reply text is treated as customer content.

A `done` result is written to the recipient row as its **reaction** with
source `ai` (`campaign_recipients.reaction`), so the campaign counters,
the positive/negative/neutral rates, the recipient table filters and
reaction automations see it like any other reaction. Precedence: a label
set by a person (`manual`) is never replaced, and an AI label never
replaces a tapped quick reply (a quick reply tapped later replaces the AI
label). `campaign_reply_classifications` stays as the job log
(confidence, reason, error, usage row); if writing the reaction fails the
job is retried and only the write is repeated.

## Development and tests

`AI_FAKE_PROVIDER=true` (refused with `APP_ENV=production`) enables the
provider kind `fake`: it answers deterministically ("Fake reply to: …",
structured output built from the schema), fails on demand when the last
customer message is `fake:error:<kind>`, and can be scripted in Go tests
with `Service.SetFakeScript`. `apps/backend/internal/modules/ai/aitest` emulates the
four providers' HTTP APIs with their documented JSON shapes for tests.
`scripts/e2e.sh` runs its stack with `APP_ENV=development` and the fake
provider. Offered tools and a last user message
`fake:tool:<name> <json arguments>`, the fake provider calls that tool;
with the tool results back it answers "Fake answer from the tools …"
quoting them (the AI assistant's E2E spec). On such stacks the platform
admin can add the fake provider as one of Messora's keys.

## The in-panel AI assistant (Phase 18 P11)

The assistant (docs/ASSISTANT.md) calls the model through
`Service.Assist`: always Messora's keys (the platform setting's assistant
model, else the platform default), purpose `assistant`, the company switch,
the AI credits as for every call, one `ai_usage` row
per model call. Requests may carry tool turns: an assistant `Message` with
`ToolCalls` and a `RoleTool` message with `ToolResults`, encoded per
provider (Anthropic `tool_use`/`tool_result`, OpenAI Responses
`function_call`/`function_call_output`, Gemini
`functionCall`/`functionResponse` with the call's thought signature,
DeepSeek `tool_calls`/`tool`). Clients implementing `Streamer` hand the
text over while it is generated (Anthropic, OpenAI, Gemini, fake).
