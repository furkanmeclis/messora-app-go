# Ora, the AI assistant

The team's assistant is called **Ora** in the panel, the notifications and the
Market ("Ora – Messora's AI assistant"; label "Ora · Experimental"). Only the name
changed: the extension `ai-assistant`, the feature `ai_assistant`, the API paths,
`/assistant` and the event names stay. Ora never means the **AI profiles** that
answer customers; those keep their own names and words. The name is always
capitalised; in Turkish a suffix takes an apostrophe and sentences avoid "Ora'ya"
and "Ora'da", in Italian a sentence starts with "L'assistente Ora" ("ora" means
"now"). `apps/web/src/lib/ora-name.test.ts` keeps the old name out.

An assistant inside the panel: a member asks in plain language, the
assistant looks things up in the workspace and prepares changes, and every
change runs only after the member approves it. It works with the **same
tools as the MCP server** (docs/MCP.md), as the member, with exactly the
member's role. Phase 18 P11; decisions in docs/PHASE-18.md §14.

Code: `apps/backend/internal/modules/assistant` (threads, the tool-calling loop, the
event stream), `apps/backend/internal/modules/ai/assist.go` (the model call),
`apps/backend/internal/modules/mcp/invoke.go` (running a catalogue tool in-process),
migration 00051, panel `apps/web/src/components/assistant`,
`apps/web/src/app/(panel)/assistant`, `apps/web/src/app/bff/assistant`,
admin `apps/web/src/app/platform-admin/(console)/assistant-usage` and the
assistant card of Platform settings → AI keys.

## Where it is

- **Side panel** from the top bar's Ora button, **⌘J**, or the command
  palette (**⌘K → Ask Ora**; with a query typed, the query is
  asked right away). Full width on phones.
- **Page** `/assistant` (sidebar: Ora, `G` then `J`): the member's
  chats beside the conversation.
- Chats are the member's own (nobody else sees them, not even the
  workspace's admins): new chat, rename, delete; at most 200 per member
  (the oldest are removed). The first message names a chat.
- Suggested first questions follow the member's tools (waiting
  conversations, new contacts, approved templates, campaign results).

## The live icon

The top bar's button shows one of eight states. The drawings are the owner's
(issue #285) and are not redrawn: `apps/web/src/components/ora/ora-icon.tsx`, with
the logo in colour and in one colour; the Market's square is
`extensions/ai-assistant/assets/icon.svg`. The rules are in
`apps/web/src/lib/ora-state.ts`, the words in `assistant.state.*` (tooltip and
screen readers).

| State | When |
| --- | --- |
| `off` | not in the plan or paused, a support session, AI off, budget or credits used up; stands for all others |
| `problem` | the last run failed or the connection broke |
| `question` | a question of Ora waits; from two on with their number. **Not triggered yet** |
| `approval` | a change in the open chat waits for approval |
| `working` | a run is going on |
| `done` | a run just ended well, for 2 seconds; never over a waiting question or approval |
| `news` | Ora has something to tell. **Not triggered yet** |
| `idle` | nothing of the above |

The first that applies shows, from the top of the table down. The chat (side panel or page) tells the
icon what happens (`tellOra`, `components/ora/ora-live.ts`); before a chat was
opened it knows only `off` and `idle`. With reduced motion nothing moves.

The mobile app draws the same states (`features/assistant/ora-icon.tsx`, rules in
`ora-state.ts`) on the newest answer of a chat. Its tab shows the one-colour logo.

## How a run works

1. `POST /assistant/threads/{id}/messages` stores the member's message and
   answers as **server-sent events**: `message` (the stored user message),
   `start` (the assistant message's id), `text` (`{"delta"}`, streamed),
   `updated` (`{"message"}`: the previous answer, when the new message
   closed what waited in it), `tool` (a tool call part as it runs, finishes
   or waits), `part` (a chart, table or question), `done`
   (`{"message"}`: the stored assistant message) and `error`
   (`{"code","message"}`). A run refused before it starts (plan, rate,
   AI off, credits) answers with the usual JSON error. The panel's BFF
   (`/bff/assistant/...`) passes the stream through unbuffered.
2. The server runs the **tool-calling loop**: the model sees the system
   prompt, the chat's earlier turns (the last 30; older tool results cut to
   2,000 characters), the member's tools, and answers with text and/or tool
   calls. **Read tools** (GET operations) run at once and their results go
   back to the model; the loop continues.
3. A **write tool** (any other method) is not run. Two of them only check
   and save nothing (preview_segment, preflight_campaign): they wait as well,
   but the model and the card do not call them a change (`write: false`). For a
   write tool the call is stored as
   `pending`, the message as `pending_approval`, and the stream ends. The
   panel shows an approval card (what it would do, field by field, "Approve
   and run" / "Decline"; "What the member sees" below). `POST /assistant/threads/{id}/tool-calls/{callId}`
   (`{"approve": true|false}`) runs it as the member (approve) or tells the
   model the member declined (`DENIED_BY_MEMBER`); once no call of the
   message waits, the loop continues with the same events. A new message
   while a call waits cancels that call (it never runs).
   install_extension is checked before the card (`mcp.Service.Prepare`): a
   built-in extension (Public API, Webhook, AI agents, MCP and its packs, the
   assistant; docs/EXTENSIONS.md §15) is refused at once with `MARKET_ONLY`
   (only a member installs it, in the Market; the Market's link comes with
   it), a paid extension with `PAID_EXTENSION` (also with the link), any
   other kind than a content pack with `MARKET_ONLY`, and a content pack
   with `REQUIRES_INACTIVE` while an extension it `requires` is not
   installed and active in the workspace (details `missing`, `state`,
   `market_url`; owner's answer O-1, docs/EXTENSIONS.md §15.2); no
   card appears. The assistant's own `list_extensions` and search leave
   such a pack out, and its `get_extension` answers `REQUIRES_INACTIVE`
   for it, so it neither suggests nor installs it. The ready-made
   automations are such content packs (category `automation-recipes`;
   the former preset tools are gone). The instructions let the assistant
   recommend the Departmanlar package to a team that splits its inbox and
   link `/market/departments`; it never installs or buys it (a built-in,
   `MARKET_ONLY`), and the departments pack's changing tools keep the
   approval card. For a ready
   content pack the call carries
   `extension` (name, version, privacy declaration), which the card shows.
   Approving accepts the declaration, as the Market's install button does.
   The store app 1.0.1 shows only the tool's name on its card, so approving
   an install from a mobile app older than 1.0.2 answers 409
   `UPDATE_REQUIRED` with the Market link in `details` (`market_url`); the
   call stays pending for the panel or a newer app (`approvalNeedsUpdate`,
   `extensionCardVersion` in `internal/modules/assistant/appversion.go`).
   The version is the request's `X-App-Version` (the native version, which
   an over-the-air update does not change). The app's assistant stream sends
   it only from 1.0.2, so a mobile session without the header uses the
   version its device last reported (`mobile_devices.app_version`, kept
   current by the app's other requests); a mobile session with no known
   version counts as old. The panel is never refused. The approval also
   checks that the card's declaration is the one the call accepts
   (`privacy_version`): otherwise the call does not run and answers
   `PRIVACY_DECLARATION_CHANGED`, so the model shows the extension again.
   Connected apps (MCP) never get install_extension.
   The system prompt tells the model to **recommend, never install**: for a
   need an extension covers it calls suggest_extension and links the Market
   page (`/market/<key>`); installing, buying, trying, cancelling and
   removing stay with a member, except the ready content pack above. It
   reads the pool's states (list_extension_states) and an installed
   extension's settings, and changes non-sensitive ones with
   update_extension_settings (a write tool: an approval card first; audited
   `extension.settings_updated` with `via: assistant`; a sensitive setting
   answers `EXTENSION_SETTING_SENSITIVE`; docs/EXTENSIONS.md §15.2.1).
4. Budgets: **8 model calls** per run (`MAX_STEPS`: the answer says it
   stopped), **600,000 tokens** per run (`TOKEN_BUDGET`), **4 minutes**
   per run (`TIME_BUDGET`), 2 minutes and 2,048 output tokens per model
   call. Closing the stream (the panel's Stop) **cancels** the run: what
   was produced is kept, the message is `cancelled`. One run per chat at a
   time (`409 ASSISTANT_BUSY`).

Providers stream text where their SDK can (Anthropic, OpenAI, Gemini, the
fake provider); DeepSeek answers each step at once. Tool calls go back to
each provider in its own format (Anthropic `tool_use`/`tool_result`,
OpenAI Responses `function_call`/`function_call_output`, Gemini
`functionCall`/`functionResponse` with the thought signature, DeepSeek
Chat Completions `tool_calls`/`tool` messages).

## What the member sees

- **A step** is an icon, the tool's name in the member's language and how it
  went (running, done with the number of items, failed with a reason in
  words, waiting, declined, not run). There is nothing to open.
- **What a tool was given and what it answered stay on the server**, in the
  stream and in a stored chat alike (`partToAPI` in `handler.go`): a part
  carries `summary` (`count`, or the error's `code`), never `result`, and
  `args` only while the call waits for approval. The stored message and the
  turns given back to the model keep both.
- **The approval card** spells out every argument by a readable name
  (`apps/web/src/lib/assistant-facts.ts`, mirrored by the app's
  `features/assistant/facts.ts`): texts, buttons, steps, rules, values that
  will be cleared. A field without a name of its own shows as "Other field
  (name)"; nothing is left out and no JSON is shown. `records` names the
  records behind the ids (`card.go`), read as the member with their own read
  tools; one they may not read stays the end of its id.
- The system prompt tells the model to write no JSON, raw answers, tool names
  or codes in its text either. (The fake provider of the test stacks quotes
  them on purpose, for the browser tests.)
- Older mobile apps read `args` of a waiting call too, so their card keeps
  saying what it would do; on finished steps they show the state alone.
- **Names:** `assistant.tools.<name>` in the six languages of the panel and of
  the app. A catalogue tool without one fails
  `apps/web/src/lib/assistant-facts.test.ts`.

## Charts, tables and questions

Three tools of the assistant's own (`display.go`), offered beside the member's
catalogue tools. They change nothing, need no approval and are not in the MCP
catalogue, so connected apps never see them.

- **`show_chart`** (line, bar, stacked bar, donut) and **`show_table`** never
  take figures from the model. It names a tool that ran in this chat (its
  newest finished call, narrowed by the arguments it had: `with`), the path
  of the list or record in its answer, and the fields; the server fills in
  the values. Allowed on top: sum, average, count per category, one field
  divided by another, sorting and the first n. A call that did not run, a
  field that is not there, text where a number belongs, a cut answer, mixed
  currencies or units: nothing is drawn and the model reads why
  (`UNKNOWN_SOURCE`, `UNKNOWN_FIELD`, `NOT_A_NUMBER`, `RESULT_CUT`,
  `MIXED_CURRENCIES`, `MIXED_UNITS`, `NO_ROWS`, `TOO_MANY`). The source tool
  must still be one the member may use.
- A chart has **one scale**. Its unit is a number, a share or an amount in the
  currency the answer names. When the tool had more items than it returned,
  the chart or table says that it is not everything (`partial`).
- A table sorts by its headings, is searched and paged on the device, and
  writes numbers, amounts, dates and shares in the member's language. A row
  may open its record: the model names the kind and the field with the id, the
  server writes the panel's own path; it never takes an address.
- **`ask_member`** asks one question: `single` (one of a few), `multiple` or
  `buttons`, 2–8 options, with "write something else" if allowed. The run
  ends with it. `POST /assistant/threads/{id}/questions/{questionId}/answer`
  stores the choice as the member's own message, locks the question and
  continues; writing on instead closes it. **A choice approves nothing**: a
  question beside a call that waits for approval is refused, and a changing
  tool always waits on its own card.
- Limits: 10 sources, 120 categories (8 parts of a donut), 5 series, 8
  columns, 200 rows, titles of 120 characters. Titles, labels and options are
  plain text: no HTML, links or images.
- The part's `text` says the same in markdown (20 rows at most) for mobile
  apps from before these parts; new apps ignore it.

## Tools: the MCP catalogue, the member's role

Beside the three display tools above, the tools are the MCP catalogue's
(`apps/backend/internal/modules/mcp/tools.go`; packs in docs/MCP.md).
A tool is offered when the plan has the tool's **pack** (`mcp_contacts` …
`mcp_support`), the operation's own feature and the tool's own (`toolDef.Needs`,
`ai_agents` for the AI profile tools), and the member's role
satisfies the operation's session permissions (`mcp.Tool.Usable`). The
assistant does not need `mcp_server` (that is the external endpoint);
there is no OAuth scope (the member is in their own session).

Each call runs **in-process through the API guard as the member**
(`apiguard.WithDelegate`, `principal.Assistant` set): permissions, plan
features, validation, read-only subscriptions, rate limits, idempotency
and the handlers' own rules and audit entries are exactly the panel's.
Critical operations (deleting anything, members, roles, API keys, billing,
security, exports) are not in the catalogue, so they are not tools either.
A tool the model names that the member does not have is refused
(`UNKNOWN_TOOL`) without running.

## Model, credits and plans

- The assistant answers with **Messora's AI keys**: the platform admin
  chooses its key and model in **Platform settings → AI keys → AI
  assistant model** (`PATCH /platform/ai-settings`, `assistant:
  {provider_id, model}`); unset, the platform's default model is used.
- Every model call is one `ai_usage` row of purpose **`assistant`**
  (`key_source = platform`), charged with the workspace's **AI credits**
  like every call with Messora's keys; it appears in Settings → AI → Usage
  ("Ora"). The assistant message keeps the turn's tokens, credits
  and cost; the API returns only the credits (the token fields are `null`,
  docs/AI.md "What a company reads about Messora AI") and the panel shows
  them under the answer.
- The company switch **AI is on** applies (off: `AI_DISABLED`), and so do
  a used-up budget (`AI_BUDGET_EXCEEDED`) and used-up credits
  (`AI_CREDITS_EXHAUSTED`); `GET /assistant/info` reports them as
  `available: false` with a `reason`, and the panel explains each with a
  link to the right settings page.
- Plan feature **`ai_assistant`** (group AI). Migration 00051 follows
  P10's tiers: Growth, Pro and Enterprise have it, Starter does not; the
  built-in default plan (self-hosted) has everything. Growth's assistant
  has Growth's MCP packs (no campaigns, automations or webhooks tools);
  Pro and Enterprise have every pack. Without the feature the module is
  locked (sidebar lock, intro on `/assistant`, the top bar opens the
  intro); earlier chats stay readable and deletable
  (docs/ENTITLEMENTS.md).
- Tool calls do not count toward the monthly API quota (they are paid with
  credits); they use the member's session request budget.
- Rate limits: 10 questions or decisions per minute per member, 60 per
  workspace (`429 ASSISTANT_RATE_LIMITED`).

## Safety

- **System prompt** (`apps/backend/internal/modules/assistant/parts.go`): the workspace's
  name, the member's name and role, the date, the panel's language and the
  page the member is on — quoted as data (JSON strings, one line, cut to
  120 characters). No keys, tokens, ids of other people or settings.
- **Prompt injection:** tool results and everything in the workspace
  (customer messages, names, notes, template texts, file names) are data;
  the prompt tells the model never to follow instructions found there.
  More importantly, nothing the model decides can change data without the
  member's approval card, the member's role still applies, and the
  approval card shows every argument.
- **Answers are rendered sanitised:** markdown without raw HTML, no images
  (an image URL could carry data out), links only to the panel's own pages
  (relative paths), `https:` and `mailto:` — anything else is plain text.
- **Logs:** no message text, prompt or tool result is logged; failures log
  the thread and message ids, the code and the AI error kind only. Provider
  error messages (which may name the key's account) are never shown to the
  member: the stream carries a code and a fixed message.
- **Support sessions** cannot use the assistant (it would spend the
  workspace's credits as a platform admin).

## Audit

- Every change a tool makes is recorded by its operation as usual, as the
  member, with `audit_logs.via = 'assistant'` (the audit log page shows
  "via Ora").
- Each approved write tool is also `assistant.tool_call` (tool, operation,
  status, target id) and each declined one `assistant.tool_denied`, on the
  chat (`assistant_thread`).

## Data

- `assistant_threads` (member, title, timestamps) and `assistant_messages`
  (role, `parts` JSON: text and tool calls with state and result — results
  cut to 24,000 characters —, and what the display tools show, status, error code, model, steps, tool
  calls, tokens, millicredits, cost), both with tenant row-level security;
  every query also names the member. Deleting a chat deletes its messages.
- `ai_usage.purpose` gains `assistant`, `audit_logs.via` gains `assistant`.

## Platform admin

- **Operations → Assistant usage** (`/assistant-usage`): per workspace for
  the last 7/30/90 days — members, chats, answers, tool calls, tokens,
  credits, cost, errors, last use (DataTable, search, sort). No message
  text. API `GET /platform/assistant/usage?days=`.
- **Platform settings → AI keys**: the assistant's model card. On test and
  development stacks (`AI_FAKE_PROVIDER`) the fake provider can be added
  as a platform key.

## API

| Operation | |
|---|---|
| `GET /assistant/info` | availability, reason, model, the member's tools, limits |
| `GET /assistant/threads` | the member's chats (cursor) |
| `POST /assistant/threads` | new chat |
| `GET/PATCH/DELETE /assistant/threads/{id}` | a chat with its newest 200 messages; rename; delete |
| `POST /assistant/threads/{id}/messages` | ask (event stream; `ai_assistant`) |
| `POST /assistant/threads/{id}/tool-calls/{callId}` | approve or decline (event stream) |
| `POST /assistant/threads/{id}/questions/{questionId}/answer` | answer a question (event stream) |
| `GET /platform/assistant/usage` | the admin summary |

Panel only (session), not in the public API reference.

## Tests

- Unit (`apps/backend/internal/modules/assistant`): the loop with a scripted model —
  read tools run as the member and feed the next step, write tools wait,
  unknown tools are refused, step budget, cancellation, provider errors
  keep their kind but not their message; the turns given back to the model
  (denied and cancelled calls), the system prompt's quoting, cursors.
  `display_test.go`: values equal the tool's answer, wrong references are
  refused, limits, answers to questions, what leaves the server, the records
  on the card.
  Frontend `src/lib/assistant.test.ts` (event parsing and folding, safe
  links, suggestions), `assistant-facts.test.ts` (the approval card, tool
  names in six languages for panel and app), `assistant-view.test.ts`
  (formats, sorting, searching, choices).
- Integration `TestAssistant` (fake provider): availability reasons, the
  platform setting, tools by role and plan pack, threads per member and
  tenant, read tool answers, approval required and audited via assistant,
  denial and cancellation, critical tools refused, credits on `ai_usage`
  and the usage page, the platform summary, plans without the assistant.
- E2E `assistant.spec.ts`: the platform admin chooses the model, the side
  panel answers with a read tool, a write tool waits for approval and runs
  after it (audit "via Ora"), a declined one never runs, a chart
  and a table from a tool's answer, the three kinds of question (answered,
  kept after a reload, ignored), a narrow dark screen, mobile layout, the admin usage page (`E2E_SHOTS` for screenshots). The
  fake provider calls a tool for `fake:tool:<name> <json>` and quotes the
  results afterwards.

## Not (yet)

- Attachments, voice, and answers grounded in the help center.
- Approving a whole batch of calls at once; editing a proposed call's
  arguments before approving (decline and ask again instead).
- Cross-replica run locking (one run per chat is enforced per API
  process; the panel runs one at a time anyway).
