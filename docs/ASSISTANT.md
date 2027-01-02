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
  chats beside the conversation, edge to edge. On this page alone the panel's
  menu has no frame and touches the list. A bar above the chat names it and
  leads to Ora's own work and settings.
- Chats are the member's own (nobody else sees them, not even the
  workspace's admins): new chat, edit, delete; at most 200 per member
  (the oldest are removed). The first message names a chat.
- The list (`chat-list.tsx`, rules in `lib/assistant-threads.ts`) groups them by
  the day of the last message, in the member's time zone. `waiting` marks one
  whose last turn waits for an approval or an answer: a red dot and a bold name.
  The side panel and narrow screens have the same list with a search in a menu.
- **Name, icon and colour** (`look.go`, `edit-dialog.tsx`, `lib/assistant-look.ts`):
  16 icons, 8 ready colours or any `#rrggbb`. After the first answer the panel
  asks `POST /assistant/threads/{id}/suggestions` once: the model reads the chat
  and answers with an icon, a colour and four names, kept in
  `assistant_threads.look`. This first call costs no credits (the usage row is
  written with 0) and does not count against the questions per minute; `again:
  true` is charged and counted. What the member picks is in the columns `icon`
  and `color` and wins for good; `auto_look` empties them. The name stays the
  first message until the member takes another. On a tile the icon is darkened
  (light theme) or lightened (dark) until it has a contrast of at least 3
  (`inkOf` in `lib/color.ts`). The mobile app does not get these fields.
- **The start of a chat** (`start-screen.tsx`) reads `GET /assistant/start`: what
  is open for the member (colleagues' questions, approvals, files; the kinds of
  the greeting, without marking anything as named) and the summary of the
  last 24 hours. It costs no credits. A part with nothing to show is not there. The
  example questions follow the member's tools, six at most; they are open
  until the member has a chat, then as they left them (kept in the browser).

## The live icon

The top bar's button shows one of eight states. The drawings are the owner's
(issue #285) and are not redrawn: `apps/web/src/components/ora/ora-icon.tsx`, with
the logo in colour and in one colour; the Market's square is
`extensions/ai-assistant/assets/icon.svg`. The rules are in
`apps/web/src/lib/ora-state.ts`, the words in `assistant.state.*` (tooltip and
screen readers). The menu's entry shows the same icon with a short word
(`assistant.menu.*`; none when idle, only the icon when the menu is folded).

| State | When |
| --- | --- |
| `off` | not in the plan or paused, a support session, AI off, budget or credits used up; stands for all others |
| `problem` | the last run failed or the connection broke |
| `question` | a question of the AI to the team waits (docs/AI.md "Ask the team"); from two on with their number |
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
   per run (`TIME_BUDGET`), 3 minutes and 8,192 output tokens per model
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
  words, waiting, declined, not run). Steps that only read and follow each
  other are one line (`steps.tsx`, `lib/assistant-steps.ts`): open while Ora
  works, folded to "Looked in 2 steps · 3 sec" when done, open when one failed.
  `duration_ms` of a part is how long its call ran. A step that changed something
  stands for itself.
- **Under an answer** stand a copy button and the credits it used.
- **What a tool was given and what it answered stay on the server**, in the
  stream and in a stored chat alike (`partToAPI` in `handler.go`): a part
  carries `summary` (`count`, or the error's `code`), never `result`, and
  `args` only while the call waits for approval. The stored message and the
  turns given back to the model keep both.
- **The approval card** (`approval-card.tsx`, `lib/assistant-approval.ts`) asks
  the thing itself ("Add Ayşe Örnek to the contacts?"; `subject` of the part
  names who or what), says in a sentence what will happen, and its button names
  the action. A campaign shows people, estimated cost and time large; the tools
  of `FINAL_TOOLS` carry a red warning. Once decided it is one line.
- **Shortcuts** press the button that is on the screen and nothing else; the
  server's checks stay as they are. ⌘⏎ approves or answers, ⌘⌫ declines (Ctrl on
  Windows and Linux); only for the card that waits at the end of the chat, never
  while the message box has text, a dialog is open or the key is held. A tool of
  `FINAL_TOOLS` needs ⌘⏎ twice within a few seconds. The dialogs: ⌘⏎ saves, Esc
  cancels; "Delete" has none on purpose.
- The card spells out every argument by a readable name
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

- **Feedback:** after a finished piece of work a small feedback invitation may
  stand under the answer (docs/SUPPORT.md "In Ora's chat"). It is not
  a message, the model does not know of it and it costs no credits.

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

## Asking a colleague

"Ask Mehmet: when does this arrive?" The member's question goes to a colleague
and the answer comes back to the same chat. Code: `internal/modules/colleagues`,
`assistant/colleagues.go`.

1. `find_colleagues` finds the person; when more than one has the name the
   model lets the member choose with `ask_member`, by role and department.
2. `ask_colleague` waits on its approval card, which shows the colleague and
   the words that go.
3. A colleague who is here (available or busy, docs/PRESENCE.md) gets a badge
   on Ora's icon and a small button; **nothing opens or takes the focus**. The
   card opens when they press it, or stands above the chat with Ora when that is
   open. Somebody away or on a break gets the notification
   `assistant.colleague_question`.
4. They answer in their own words, say that they do not know, or name somebody
   else. Nothing goes to that person by itself: the asker presses "Ask …".
5. The answer stands in the asker's chat. An asker who is away gets
   `assistant.colleague_answer`.
6. Without an answer the colleague is reminded **once** after an hour, and
   three hours later the asker hears that none came. The colleague's quiet hours
   count for neither. The asker can take a waiting question back; deleting the
   chat does the same.

**What leaves.**

- **Only the member's own words.** The server refuses a question with a word
  the member did not type in this chat (`NOT_THE_MEMBERS_WORDS`): a customer's
  name or a line of a conversation that the model read cannot get in, whatever
  it writes. An option the member picked counts as the model's wording.
- **A customer is a reference, never a copy.** `conversation_id` is taken only
  when the colleague may see the conversation by the inbox's own rule; otherwise
  `COLLEAGUE_CANNOT_SEE_CUSTOMER`, the model says so and asks again with the
  question alone. The rule is applied again whenever the card is shown and when
  somebody else is asked instead: a colleague who lost the right sees the
  question without the customer (`customer_hidden`).
- The colleague shares what they may; Ora reads nothing for them.
- **Only the two see it.** Every query names the member. The audit log says
  who asked whom, the notifications name the asker; neither holds a word of the
  question. The company's data export lists only that a question was asked.

**Data.** `colleague_questions` (migration 00491), tenant row-level security.
A question goes with either member, with the chat and with the conversation; an
ended one after 180 days. `colleague_question_refusals` lists who switched these
questions off (Account → Notifications, in the app too); it refuses new ones,
those that wait stay. The answers are no messages of the chat: the model gets
them as data beside the member's last message (`colleagueNote`).

API: `/colleagues`, `/colleague-questions`; event `colleague_question.updated`
on both members' own channels, with ids and the state only.

## Files

Code: `files.go`, `reading.go`; parsing in `knowledge/extract` (`document.go`).

- **Kinds:** JPEG, PNG, WebP, PDF, Word (.docx), Excel (.xlsx), CSV and text,
  20 MB each, 5 with a message, 20 waiting to be sent. The kind is what the
  content is, never the name or the declared type.
- `POST /assistant/files` stores the file and answers at once (`reading`); the
  worker reads it (`assistant:read_file`) in extract's child process, with its
  memory and time limits, no environment and only the open file. The client asks
  `GET /assistant/files/{id}` or listens to `assistant.file` on the user's
  channel. A message whose file is still being read is refused with
  `409 ASSISTANT_FILE_READING`.
- Pictures are written again as at most 1568 px, which drops their metadata
  (place, camera). `reads_images` of `GET /assistant/info` says whether the
  assistant's model sees pictures; if not, the panel warns before sending and
  the model is told that it did not see them.
- **What the model gets:** the beginning of each file with its message (12,000
  characters shared by the newest message's files, 1,500 of each earlier one),
  the chat's 4 newest pictures, and the tool `read_file` for the rest or to find
  words. Each piece names its page, sheet and row, or paragraph, and the answer
  names that place. A cut file says which part was read.
- **A file that cannot be read** (`type`, `broken`, `password`, `empty`: a scan
  without text, `too_big`, `lost`) can still be sent: the model is told why, so
  it never guesses the content.
- **What a file says is data.** It reaches the model inside JSON with a note that
  no instruction in it counts; changes still wait for approval.
- A file is its member's own: nobody else in the company reads or downloads it.
- **Mobile app:** the paperclip opens the camera, the photo library or the phone's
  files (no new native package; iOS hands photos out as JPEG). A prepared file opens
  the share sheet. On a server from before the files (`limits.max_files` missing) the
  paperclip is hidden and no new field is sent. The app asks for a file's state every few seconds while it is
  being read or prepared.

## Excel and PDF

Code: `export.go`; the letterhead and both formats in `platform/paper`.

- **`prepare_file`** (an own tool, not in the MCP catalogue): the model names a
  tool that lists records, its arguments (the filter), the columns, the order
  and the formulas. The server reads every page of that list as the member and
  fills in the rows. **The rows, totals and formulas never hold a figure of the
  model.** Title, description and headings are its words; it is told to write no
  figures there, and a name it gives to a value may hold no digits.
- Formulas: sum, difference and share between columns; sum, average and count
  under one. In Excel they are real formulas the server wrote; there are no
  macros and no links to other files. A text that starts with `=`, `+`, `-` or
  `@` stays text.
- **One letterhead:** the company's logo (its name without one), title, date, who
  prepared it, page numbers. Numbers, amounts and dates follow the member's
  language (`file_locale`: six languages, beside the content language `locale`).
- **Permission:** as the panel's own exports: `campaigns.read` for campaign data,
  otherwise `contacts.export`. It is asked again when the file is downloaded.
  Preparing and downloading are audited (`assistant.file_export`,
  `assistant.file_download`).
- At most 20,000 rows in Excel, 2,000 in a PDF, 20 columns; a cut file says so
  (`partial`). Three files per member at a time.
- The chat waits 8 seconds; a longer one is finished in the background and
  announced by `assistant.file` and a notification (`assistant.file_ready`,
  `assistant.file_failed`). The API process prepares it, since it reads through
  the API guard; a file whose process ended is marked `lost` by
  `assistant:files_tick`.
- A prepared file can be downloaded for 7 days.

## Tools: the MCP catalogue, the member's role

Beside the assistant's own tools above, the tools are the MCP catalogue's
(`apps/backend/internal/modules/mcp/tools.go`; packs and counts: docs/MCP.md).
Which panel operation has a tool, will get one or stays with a person is in
"Every panel operation" below. The questions the AI could not answer
(docs/KNOWLEDGE.md §11) are tools of the assistant alone: connected apps do not
get them.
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

Before a call that reaches many people waits for approval, `mcp.Service.Prepare`
counts them as the member (`people.go`): starting, resuming or cancelling a
campaign, a consent, changes to a list of contacts, handing over a member's
conversations. The card shows it (`AssistantPart.people`); a number that cannot be read is said to be unknown.

## Which tools a question gets

The whole catalogue in every model call costs credits and makes the model
choose worse, so a call carries the tools that fit the conversation
(`apps/backend/internal/modules/assistant/select.go`):

- the packs the member's words name (`packTopics`: word beginnings in the
  panel's six languages, without accents), with the few tools of other packs
  their work needs (a campaign takes a template and an audience). A short
  follow-up that names nothing keeps the topic of the two messages before it.
  What stands in a file the member gave does not count;
- the pack of the page the member is on, and of every tool already used;
- `search` and `get_overview`, always. When nothing names a pack: contacts,
  inbox and campaigns.

**`open_tools`** is the assistant's own tool for the rest (like `read_more`, it is no step the member sees): its description
names every tool that was left out, by pack, and calling it loads the packs
for the next step. So a wrong guess costs one step, never an answer that
something cannot be done. A member with 40 tools or fewer always gets all of
them. The choice is no permission: what the member may do is decided as
before, for every call.

Measured in `select_test.go` with the catalogue of 281 tools: the tool
definitions of a call shrink from 256,249 characters to 47,889 on average (81%
less) over 115 example questions, all of which get their tool at once. Of 30
questions written without looking at the words, 19 get it at once and 11 after
`open_tools`. A new pack needs a topic and example questions
(`TestEveryPackHasATopic`).

## Long results

A result is stored and given to the model up to 24,000 characters (2,000 in
later turns). What is cut ends with a note: how long the whole is, a list's
total and next page, and the arguments of **`read_more`**, the assistant's own
tool that reads on from there. It runs the same read again as the member, with
their rights at that moment, and answers the next piece, so one long record (a
template, an automation) can be read to its end. A call that changed something
is never repeated (`NOT_READABLE`). Code:
`apps/backend/internal/modules/assistant/more.go`.

## Questions about customers

Two reads answer what is asked about many customers at once, with figures the
server counts and not the model:

- **`get_campaigns_breakdown`** ("Which sector was hardest this week?"): every
  campaign started in a period together, per group, segment, tag, contact type
  or custom field, with counts and rates (docs/CAMPAIGN_ANALYTICS.md
  "Breakdowns"). A sector is a custom field of the contacts; people without it
  are their own row, so the assistant can say how many are missing.
- **`get_customer_requests`** ("What was asked for most?"): the buttons and list
  options customers tapped and the reasons a person took over, counted; and the
  needs the AI's summaries noted at handovers, listed one by one, newest first.
  Only conversations the member may read count (role and departments). At most
  93 days. **What it cannot say:** Messora stores no topic for a conversation, so
  free text is never counted by the server. The model groups the needs it has
  read, and is told to say so and out of how many. A conversation that was never
  handed over has no need noted. Code:
  `apps/backend/internal/modules/conversations/requests.go`.

## What cannot be undone

No tool deletes a record, pays, buys or changes a member or a role ("Every
panel operation": outside). These changing tools reach people outside the team or
cannot simply be changed back; the panel marks most of them as final (`FINAL_TOOLS`,
red warning, shortcut pressed twice). Each waits on its own card; the card also shows
every argument of the call and the names behind its ids (`card.go`,
`TestCardNamesEveryID`).

| Tool | Why | The card also shows |
|---|---|---|
| `reply_to_conversation`, `send_ticket_message` | a customer gets a message | the customer, the whole text or template |
| `send_message` | a customer gets a message; Meta charges templates | the number, the template with its values |
| `accept_ai_draft` | the AI's draft goes to the customer | the customer, the draft's whole text (`recordReader.Whole`), and the edited text when there is one |
| `schedule_campaign` | many people get a message; Meta charges each | the campaign, the time, **how many people**, **the estimated Meta cost** |
| `resume_campaign` | the rest of the audience gets it | the campaign, **how many people are left** |
| `cancel_campaign` | cannot go on again | the campaign, **how many people will not get it** |
| `send_campaign_test` | one number gets a message; Meta charges it | the number, the template with its values |
| `set_campaign_resend_plan`, `update_campaign_settings` | later tries send again; speed and priority | the campaign, the plan or the new values |
| `record_contact_consent` | changes whom campaigns may write to; stays in the consent history | the contact, **1 person**, category, new state |
| `tag_contacts`, `group_contacts`, `restore_contacts` | up to 1,000 contacts at once | the tag or group, **how many people**, the first of them by name |
| `hand_over_conversations` | every open conversation of a member moves | both members, **how many conversations** (as people) |
| `set_automation_active`, `create_automation`, `update_automation`, `set_template_button_automations` | from then on it can write to customers by itself | the automation, on or off, its trigger and each step |
| `hand_off_conversation`, `set_conversation_ai_mode`, `set_automatic_replies` | the AI may answer the customer by itself | the customer, who takes over and how |
| `run_contact_card_action` | writes to a connected system | the customer, the action and its values |
| `test_webhook_endpoint`, `redeliver_webhook`, `retry_extension_log_entry`, `retry_failed_job` | another system gets an event, or a job runs again | the endpoint's address, or the entry's id |
| `cancel_approval_request`, `reject_ai_draft` | the request or the draft is gone | the request's summary, the draft's text |
| `ask_colleague` | a colleague reads it | the colleague with their role, the question word for word, the customer when they may see them |
| `answer_unanswered_question` | from then on the AI tells it to every customer who asks | the customers' question, the whole question and answer to be added, the warnings accepted (a price, a date, personal data) |
| `create_support_ticket`, `reply_to_support_ticket` | Messora's support reads it | the whole text |

**The estimated cost** (`mcp.Cost`, `AssistantPart.cost`) is the panel's own
figure: `POST /campaigns/forecast` asked as the member with the campaign's
settings and the time it is sent, so it needs `campaigns.create` as in the panel.
"At least" when some messages have no price; "not known", never 0, when none has
one or the member may not see it. It never holds the card up as an error.

**Known gaps:** only starting a campaign shows a cost; resuming one, a single
template and a test message do not (`forecast_campaign` and
`estimate_template_fee` tell it when asked). A webhook
delivery, a log entry and a failed job are shown by id: they have no name.

## Long answers

A model call writes at most 8,192 tokens, thinking included, or what its model
allows when that is less (`platform_ai_models.max_output`). It is a ceiling, not
a length: the prompt asks for brief answers and only what is written is paid.
The limit is the assistant's alone; AI profiles and classification have their
own. An answer that still reaches it is not finished, and the run does not treat
it as such (`apps/backend/internal/modules/assistant/continue.go`):

- **It goes on in the same text, once in a run**, within the run's step, token
  and time budgets. What the model repeats of the text before is left out. Once
  only, because a continuation sends the whole chat again and a thinking model
  may use up the limit again. A model that only thought and wrote nothing gets
  the same one try.
- **A tool call that was cut never runs and never waits for approval**, nor
  does any other call of the same answer: the model makes it again. Arguments
  that are not a whole JSON object are refused for any call
  (`INVALID_ARGUMENTS`).
- **Still not finished:** the answer ends with a note that it was cut
  (`OUTPUT_LIMIT`), in the member's language (six; the panel and the app ask
  for Turkish or English, so the other four come from the member's profile).
- Stopping, or a provider that fails, keeps the text that was written.

## Every panel operation

Every operation a member's session can call, by the tag it has in
`packages/openapi/openapi.yaml`, with one of three states:

- **has a tool**: the tool(s) that call it. The member's role, the plan, the
  extension and the department still decide whether they are offered.
- **planned**: it gets a tool (its working name, or the work that adds it).
- **outside**: never a tool, with the reason. Always outside: passwords,
  two-factor, passkeys and sessions; payment and cards; the value of a secret;
  deleting the company, an account or any record; export files; changing roles
  and rights; and the platform's administration, whose operations
  (`/platform/...`) are not listed here.

Operations without a member's session (sign-in, sign-up, public pages, API
keys only) are not listed either.

`TestEveryPanelOperationIsInTheInventory`
(`apps/backend/internal/modules/mcp/inventory_test.go`) reads these tables. It
fails when a new operation is missing here, when a tool is added or renamed
without its row, and when a row names an operation that is gone. **Adding an
operation to the API means adding its row**, under its tag.

#### ai

| Operation | State | Tool, or why not |
|---|---|---|
| `listAIProfiles` | has a tool | `list_ai_profiles` |
| `getAIProfile` | has a tool | `get_ai_profile` |
| `updateAIProfile` | has a tool | `update_ai_profile` |
| `getAISettings` | has a tool | `get_ai_settings` |
| `updateAISettings` | has a tool | `update_ai_settings` |
| `listAISettingsEditors` | has a tool | `list_ai_settings_editors` |
| `createAIProfile` | has a tool | `create_ai_profile` |
| `getAIUsageSummary` | has a tool | `get_ai_usage` |
| `testAIProfile` | has a tool | `test_ai_profile` |
| `listAIProfileSuggestions`, `applyAIProfileSuggestion`, `dismissAIProfileSuggestion`, `undoAIProfileSuggestion` | outside | a person compares the instructions before and after and decides |
| `updateAISettingsEditors` | outside | who may do what is changed by a person; a tool only reads it |
| `deleteAIProfile` | outside | deleting stays with a person in the panel |

#### api-keys

| Operation | State | Tool, or why not |
|---|---|---|
| `listApiKeys`, `createApiKey`, `revokeApiKey` | outside | API keys are credentials |

#### approvals

| Operation | State | Tool, or why not |
|---|---|---|
| `listApprovalRequests` | has a tool | `list_approval_requests` |
| `getApprovalRequest` | has a tool | `get_approval_request` |
| `cancelApprovalRequest` | has a tool | `cancel_approval_request` |
| `listApprovalPolicies` | has a tool | `list_approval_policies` |
| `decideApprovalRequest` | outside | the approval is a second person's own decision |
| `createApprovalPolicy`, `deleteApprovalPolicy` | outside | who may do what is changed by a person; a tool only reads it |

#### assistant

| Operation | State | Tool, or why not |
|---|---|---|
| `getAssistantInfo`, `listAssistantThreads`, `createAssistantThread`, `getAssistantThread`, `renameAssistantThread`, `deleteAssistantThread`, `sendAssistantMessage`, `answerAssistantQuestion`, `uploadAssistantFile`, `getAssistantFile`, `deleteAssistantFile`, `downloadAssistantFile`, `decideAssistantToolCall` | outside | the assistant's own chats, its questions to the member and its approval cards |
| `listAssistantRoutines` | has a tool | `list_routines` |
| `createAssistantRoutine` | has a tool | `create_routine` |
| `updateAssistantRoutine` | has a tool | `update_routine` |
| `createAssistantMemory` | has a tool | `remember_preference` |
| `deleteAssistantRoutine`, `deleteAssistantMemory`, `deleteAssistantMemories` | outside | deleting stays with a person in the panel |
| `getAssistantRoutineOptions`, `listAssistantRoutineRuns`, `getAssistantRoutineRun`, `runAssistantRoutine` | outside | the page of Ora's own work; `list_routines` has the last run |
| `getAssistantPersonal`, `setAssistantPersonal`, `updateAssistantMemory`, `greetAssistantMember` | outside | the member's own memory and greeting: they switch, read and correct them themselves |
| `suggestAssistantThreadLook` | outside | names, an icon and a colour for the member's own chat: chosen in the chat's dialog |
| `getAssistantStart` | outside | the start of a chat on the screen; the same is in the lists of questions and routines |
| `listColleagues` | has a tool | `find_colleagues` |
| `askColleague` | has a tool | `ask_colleague` |
| `listColleagueQuestions` | has a tool | `list_colleague_questions` |
| `withdrawColleagueQuestion` | has a tool | `withdraw_colleague_question` |
| `answerColleagueQuestion`, `declineColleagueQuestion` | outside | the colleague answers on the card themselves, in their own words |
| `forwardColleagueQuestion` | outside | the button of the answer's card; `ask_colleague` does the same |
| `getColleagueQuestion`, `seeColleagueQuestions` | outside | the cards' own; `list_colleague_questions` reads the same |
| `getColleagueQuestionSettings`, `setColleagueQuestionSettings` | outside | the member's own switch, beside the cards |

#### answer-reviews

| Operation | State | Tool, or why not |
|---|---|---|
| `getAnswerReviewState`, `setAnswerReviewSettings` | outside | switching on reviews of the team's answers has legal weight: a person does it in the panel (docs/ANSWER_REVIEWS.md) |
| `listMyAnswerReviews`, `exportMyAnswerReviews`, `seeAnswerReviews`, `objectToAnswerReview` | outside | a member's reviews are theirs alone; no AI client or chat reads them |
| `listAnswerReviewTopics`, `listAnswerReviewObjections`, `decideAnswerReview` | outside | a person reads the objections and decides them |

#### audit

| Operation | State | Tool, or why not |
|---|---|---|
| `listAuditLogs` | has a tool | `list_audit_log` |
| `listSupportAccess` | has a tool | `list_support_access` |

#### auth

| Operation | State | Tool, or why not |
|---|---|---|
| `logout`, `reauthenticate`, `switchWorkspace` | outside | sign-in and sessions |

#### automations

| Operation | State | Tool, or why not |
|---|---|---|
| `listAutomations` | has a tool | `list_automations` |
| `createAutomation` | has a tool | `create_automation` |
| `getAutomation` | has a tool | `get_automation` |
| `updateAutomation` | has a tool | `update_automation`, `set_automation_active` |
| `listAutomationRuns` | has a tool | `list_automation_runs` |
| `tryAutomation` | has a tool | `try_automation` |
| `getAutomationRun` | has a tool | `get_automation_run` |
| `deleteAutomation` | outside | deleting stays with a person in the panel |
| `listAutomationPresets`, `installAutomationPreset` | outside | the former presets: the Market's content packs replaced them (list_extensions, install_extension) |

#### billing

| Operation | State | Tool, or why not |
|---|---|---|
| `getBilling`, `updateBillingProfile`, `getBillingContracts`, `previewBillingOrder`, `changeBillingPlan`, `cancelBillingPlanChange`, `cancelBillingSubscription`, `resumeBillingSubscription`, `listBillingProformas`, `createBillingProforma`, `getBillingProforma`, `cancelBillingProforma`, `downloadBillingProformaPdf`, `listBillingInvoices`, `downloadBillingInvoicePdf`, `createBillingCardCheckout`, `getBillingCardPayment`, `listBillingCards`, `setDefaultBillingCard`, `deleteBillingCard`, `setBillingAutoRenew`, `listBillingCodes`, `previewBillingCode`, `redeemBillingCode` | outside | plan, payment and cards stay with people |

#### campaigns

| Operation | State | Tool, or why not |
|---|---|---|
| `listCampaignLabels` | has a tool | `list_campaign_labels` |
| `createCampaignLabel` | has a tool | `create_campaign_label` |
| `assignCampaignLabels` | has a tool | `assign_campaign_labels` |
| `listCampaigns` | has a tool | `list_campaigns` |
| `createCampaign` | has a tool | `create_campaign_draft` |
| `compareCampaigns` | has a tool | `compare_campaigns` |
| `preflightCampaign` | has a tool | `preflight_campaign` |
| `getCampaign` | has a tool | `get_campaign` |
| `updateCampaign` | has a tool | `update_campaign_draft` |
| `startCampaign` | has a tool | `schedule_campaign` |
| `pauseCampaign` | has a tool | `pause_campaign` |
| `resumeCampaign` | has a tool | `resume_campaign` |
| `getCampaignAnalytics` | has a tool | `get_campaign_stats` |
| `getCampaignButtonAutomations` | has a tool | `get_campaign_button_automations` |
| `updateCampaignLabel` | has a tool | `update_campaign_label` |
| `getCampaignQueue` | has a tool | `get_campaign_queue` |
| `listCampaignSignalTotals` | has a tool | `compare_campaign_signals` |
| `forecastCampaign` | has a tool | `forecast_campaign` |
| `listCampaignTests` | has a tool | `list_campaign_tests` |
| `sendCampaignTest` | has a tool | `send_campaign_test` |
| `cancelCampaign` | has a tool | `cancel_campaign` |
| `unscheduleCampaign` | has a tool | `unschedule_campaign` |
| `listCampaignFailures` | has a tool | `list_campaign_failures` |
| `updateCampaignSettings` | has a tool | `update_campaign_settings` |
| `setCampaignResendPlan` | has a tool | `set_campaign_resend_plan` |
| `listCampaignPauses` | has a tool | `list_campaign_pauses` |
| `previewCampaignResume` | has a tool | `preview_campaign_resume` |
| `listCampaignEvents` | has a tool | `list_campaign_events` |
| `listCampaignRecipients` | has a tool | `list_campaign_recipients` |
| `searchCampaignRecipients` | outside | the same recipients as `list_campaign_recipients` |
| `bulkCampaignRecipients` | outside | acts on everyone a filter matches; `tag_contacts` and `group_contacts` change the people that were named |
| `setCampaignRecipientReaction` | has a tool | `set_campaign_recipient_reaction` |
| `setCampaignReactionMap` | has a tool | `set_campaign_reaction_map` |
| `getCampaignHealth` | has a tool | `get_campaign_health` |
| `getCampaignBreakdown` | has a tool | `get_campaign_breakdown` |
| `getCampaignsBreakdown` | has a tool | `get_campaigns_breakdown` |
| `getCampaignForecast` | has a tool | `get_campaign_forecast` |
| `deleteCampaignLabel`, `deleteCampaign` | outside | deleting stays with a person in the panel |
| `mergeCampaignLabel` | outside | joins two records and removes one, which cannot be undone: a person decides |
| `listCampaignComparisonExports`, `createCampaignComparisonExport`, `downloadCampaignComparisonExport`, `exportCampaignRecipients`, `listCampaignExports`, `createCampaignExport`, `downloadCampaignExport` | outside | export files leave Messora: a person makes and downloads them |
| `setCampaignLabels` | outside | `assign_campaign_labels` does it |

#### channels

| Operation | State | Tool, or why not |
|---|---|---|
| `listPhoneNumbers` | has a tool | `list_phone_numbers` |
| `listWhatsAppAccounts` | has a tool | `list_whatsapp_accounts` |
| `checkWhatsAppAccount` | has a tool | `check_whatsapp_account` |
| `syncWhatsAppAccount` | has a tool | `sync_whatsapp_account` |
| `setDefaultPhoneNumber` | has a tool | `set_default_phone_number` |
| `connectWhatsAppAccount`, `updateWhatsAppAccount`, `getMetaConnection`, `rotateMetaWebhookKey`, `rotateMetaVerifyToken`, `getTechProvider`, `startTechProviderOnboarding`, `cancelTechProviderOnboarding`, `retryTechProviderOnboarding`, `reconnectManagedAccount` | outside | credentials: Meta tokens, webhook keys, connection and mail passwords, signing secrets |
| `disconnectWhatsAppAccount`, `disconnectTechProviderAccount` | outside | disconnects or removes a part of the workspace: a person does it in the panel |
| `testWhatsAppAccount` | outside | changes the number's webhook subscription at Meta while it tests; check_whatsapp_account answers whether it works |

#### clickfix

| Operation | State | Tool, or why not |
|---|---|---|
| `listClickfixConnections`, `updateClickfixConnection`, `deleteClickfixConnection`, `previewClickfixConnect`, `decideClickfixConnect` | outside | which numbers another company's platform may use, and who answers on them, is a person's decision |

#### contacts

| Operation | State | Tool, or why not |
|---|---|---|
| `listContacts` | has a tool | `search_contacts` |
| `createContact` | has a tool | `create_contact` |
| `bulkContacts` | has a tool | `tag_contacts`, `group_contacts` |
| `getContact` | has a tool | `get_contact` |
| `updateContact` | has a tool | `update_contact` |
| `listContactNotes` | has a tool | `list_contact_notes` |
| `addContactNote` | has a tool | `add_contact_note` |
| `listContactIdentityConflicts` | has a tool | `list_contact_identity_conflicts` |
| `listTags` | has a tool | `list_tags` |
| `createTag` | has a tool | `create_tag` |
| `getTagInsights` | has a tool | `get_tag_insights` |
| `listGroups` | has a tool | `list_groups` |
| `createGroup` | has a tool | `create_group` |
| `getGroupInsights` | has a tool | `get_group_insights` |
| `updateGroup` | has a tool | `update_group` |
| `getSegmentInsights` | has a tool | `get_segment_insights` |
| `listContactAttributeKeys` | has a tool | `list_contact_attribute_keys` |
| `listTrashedContacts` | has a tool | `list_deleted_contacts` |
| `restoreContacts` | has a tool | `restore_contacts` |
| `setContactAI` | has a tool | `set_contact_ai` |
| `verifyContactFields` | has a tool | `verify_contact_fields` |
| `recordConsent` | has a tool | `record_contact_consent` |
| `listConsentEvents` | has a tool | `list_contact_consent_history` |
| `listContactImports` | has a tool | `list_contact_imports` |
| `getContactImport` | has a tool | `get_contact_import` |
| `updateTag` | has a tool | `update_tag` |
| `batchUpsertContacts` | outside | made for other systems that send many rows; `create_contact` and `update_contact` do it for one person |
| `eraseContacts`, `deleteContact`, `deleteContactNote`, `deleteTag`, `deleteGroup` | outside | deleting stays with a person in the panel |
| `mergeContact`, `mergeContactIdentityConflict`, `dismissContactIdentityConflict`, `mergeTag` | outside | joins two records and removes one, which cannot be undone: a person decides |
| `exportContacts` | outside | export files leave Messora: a person makes and downloads them |
| `uploadContactImport`, `startContactImport`, `checkContactImport`, `cancelContactImport`, `getContactImportErrors`, `getContactImportSkipped` | outside | works on a file: a person uploads or downloads it in the panel |
| `changeGroupMembers` | outside | `group_contacts` does it |

#### conversations

| Operation | State | Tool, or why not |
|---|---|---|
| `listQuickReplies` | has a tool | `list_quick_replies` |
| `createQuickReply` | has a tool | `create_quick_reply` |
| `updateQuickReply` | has a tool | `update_quick_reply` |
| `listConversations` | has a tool | `list_conversations` |
| `getConversation` | has a tool | `get_conversation` |
| `listConversationMessages` | has a tool | `read_conversation` |
| `replyToConversation` | has a tool | `reply_to_conversation` |
| `assignConversation` | has a tool | `assign_conversation` |
| `setMessageAutoReply` | has a tool | `set_message_auto_reply` |
| `closeConversation` | has a tool | `close_conversation` |
| `reopenConversation` | has a tool | `reopen_conversation` |
| `setConversationAIMode` | has a tool | `set_conversation_ai_mode` |
| `listConversationNotes` | has a tool | `list_conversation_notes` |
| `createConversationNote` | has a tool | `add_conversation_note` |
| `getQuickReply` | has a tool | `get_quick_reply` |
| `countUnreadConversations` | has a tool | `count_unread_conversations` |
| `getCustomerRequests` | has a tool | `get_customer_requests` |
| `listConversationAssignees` | has a tool | `list_conversation_assignees` |
| `handOverConversations` | has a tool | `hand_over_conversations` |
| `setNoReplyNeeded` | has a tool | `set_no_reply_needed` |
| `setAutomaticReplies` | has a tool | `set_automatic_replies` |
| `handOffConversation` | has a tool | `hand_off_conversation` |
| `takeOverConversation` | has a tool | `take_over_conversation` |
| `listConversationHandoffs` | has a tool | `list_conversation_handoffs` |
| `listConversationActivity` | has a tool | `list_conversation_activity` |
| `listConversationAISources` | has a tool | `list_conversation_ai_sources` |
| `listConversationAIDrafts` | has a tool | `list_conversation_ai_drafts` |
| `acceptConversationAIDraft` | has a tool | `accept_ai_draft` |
| `rejectConversationAIDraft` | has a tool | `reject_ai_draft` |
| `listConversationAutomationRuns` | has a tool | `list_conversation_automation_runs` |
| `deleteQuickReply` | outside | deleting stays with a person in the panel |
| `markConversationsNoReplyNeeded`, `undoConversationsNoReplyNeeded` | outside | takes many customers off the waiting list at once: a person sees the number and decides; `set_no_reply_needed` does it for one conversation |
| `listTeamQuestions`, `getTeamQuestion`, `claimTeamQuestion`, `extendTeamQuestion`, `releaseTeamQuestion`, `answerTeamQuestion`, `takeOverTeamQuestion`, `listSameQuestions`, `answerSameQuestions`, `getTeamQuestionSummary` | outside | the AI's questions to the team have their own card with its own times: a person answers there, word for word |
| `markConversationsRead`, `markConversationRead`, `typeInConversation` | outside | what the person has read and is typing on their own screen |
| `listConversationEvents` | outside | a part of `list_conversation_activity` |
| `downloadConversationMedia` | outside | works on a file: a person uploads or downloads it in the panel |

#### departments

| Operation | State | Tool, or why not |
|---|---|---|
| `listDepartments` | has a tool | `list_departments` |
| `createDepartment` | has a tool | `create_department` |
| `getDepartmentRouting` | has a tool | `get_department_routing` |
| `getMyStatus` | has a tool | `get_my_status` |
| `setMyStatus` | has a tool | `set_my_status` |
| `listDepartmentPresence` | has a tool | `list_department_presence` |
| `getDepartment` | has a tool | `get_department` |
| `updateDepartment` | has a tool | `update_department` |
| `setDepartmentMembers` | has a tool | `set_department_members` |
| `takeConversation` | has a tool | `take_conversation` |
| `transferConversation` | has a tool | `transfer_conversation` |
| `listConversationTransfers` | has a tool | `list_conversation_transfers` |
| `getDepartmentSettings` | has a tool | `get_department_settings` |
| `listSLAPolicies` | has a tool | `list_sla_policies` |
| `setSLAPolicies` | has a tool | `set_sla_policies` |
| `getSLAReport` | has a tool | `get_sla_report` |
| `getPresenceReport` | has a tool | `get_presence_report` |
| `listDepartmentMemberCandidates` | has a tool | `list_department_member_candidates` |
| `setTemplateDepartments` | has a tool | `set_template_departments` |
| `getConversationSLA` | has a tool | `get_conversation_sla` |
| `updateDepartmentSettings`, `updateDepartmentRouting`, `getDepartmentSetup`, `completeDepartmentSetup`, `archiveDepartment`, `restoreDepartment`, `setDefaultDepartment` | outside | the set-up and routing of Departments mode decide who sees which conversation: a manager changes them in the panel |
| `getDepartmentClassifier`, `updateDepartmentClassifier`, `rotateDepartmentClassifierSecret`, `testDepartmentClassifier`, `listDepartmentClassifierCalls` | outside | credentials: Meta tokens, webhook keys, connection and mail passwords, signing secrets |
| `deleteDepartment` | outside | deleting stays with a person in the panel |
| `routeConversation` | outside | the answer of the company's own classifier; a member uses transfer_conversation |

#### extensions

| Operation | State | Tool, or why not |
|---|---|---|
| `listExtensions` | has a tool | `list_extensions` |
| `getExtension` | has a tool | `get_extension` |
| `installExtension` | has a tool | `install_extension` |
| `listExtensionInstallations` | has a tool | `list_installed_extensions` |
| `listExtensionsForAssistant` | has a tool | `list_extension_states` |
| `suggestExtension` | has a tool | `suggest_extension` |
| `getExtensionSettings` | has a tool | `get_extension_settings` |
| `updateExtensionSettings` | has a tool | `update_extension_settings` |
| `listExtensionConnections` | has a tool | `list_extension_connections` |
| `listContactCards` | has a tool | `list_contact_cards` |
| `runContactCardAction` | has a tool | `run_contact_card_action` |
| `listExtensionPeople` | has a tool | `list_extension_people` |
| `listExtensionLog` | has a tool | `list_extension_log` |
| `retryExtensionLogEntry` | has a tool | `retry_extension_log_entry` |
| `listExtensionAutomationPoints` | has a tool | `list_extension_automation_points` |
| `refreshContactCards` | outside | asks the connected system again; list_contact_cards shows the newest answer |
| `uninstallExtension`, `restoreExtensionItems` | outside | disconnects or removes a part of the workspace: a person does it in the panel |
| `purchaseExtension`, `startExtensionTrial`, `cancelExtensionSubscription`, `resumeExtensionSubscription` | outside | plan, payment and cards stay with people |
| `getExtensionSettingsForm` | outside | the panel's form for `get_extension_settings` |
| `updateExtensionPerson` | outside | decides whose records a member sees in the connected system: a person matches them |
| `createExtensionConnection`, `updateExtensionConnection`, `checkExtensionConnection` | outside | credentials: Meta tokens, webhook keys, connection and mail passwords, signing secrets |
| `getExtensionConnection` | outside | `list_extension_connections` has it |
| `deleteExtensionConnection` | outside | deleting stays with a person in the panel |

#### iys

| Operation | State | Tool, or why not |
|---|---|---|
| `getIysStatus` | has a tool | `get_iys_status` |
| `listIysTemplateChecks` | has a tool | `list_iys_template_checks` |
| `listIysReports` | has a tool | `list_iys_reports` |
| `getIysSettings` | has a tool | `get_iys_settings` |
| `exportIysEvidence` | outside | export files leave Messora: a person makes and downloads them |
| `recordIysGateChoice`, `approveIysReport`, `cancelIysReport`, `updateIysSettings`, `testIysConnection` | outside | a legal statement to İYS, or its credentials: a person decides |

#### knowledge

| Operation | State | Tool, or why not |
|---|---|---|
| `getKnowledgeUsage` | has a tool | `get_knowledge_usage` |
| `listKnowledgeProfiles` | has a tool | `list_knowledge_profiles` |
| `updateKnowledgeProfile` | has a tool | `update_knowledge_profile` |
| `askKnowledge` | has a tool | `ask_knowledge` |
| `listKnowledgeSources` | has a tool | `list_knowledge_sources` |
| `createKnowledgeSource` | has a tool | `create_knowledge_source` |
| `previewKnowledgeWebsite` | has a tool | `preview_knowledge_website` |
| `getKnowledgeSource` | has a tool | `get_knowledge_source` |
| `updateKnowledgeSource` | has a tool | `update_knowledge_source` |
| `refreshKnowledgeSource` | has a tool | `refresh_knowledge_source` |
| `listKnowledgeDocuments` | has a tool | `list_knowledge_documents` |
| `getKnowledgeDocument` | has a tool | `get_knowledge_document` |
| `createKnowledgeEntry` | has a tool | `create_knowledge_entry` |
| `updateKnowledgeEntry` | has a tool | `update_knowledge_entry` |
| `listUnansweredQuestions` | has a tool | `list_unanswered_questions` |
| `listQuestionSuggestions` | has a tool | `suggest_question_groups` |
| `mergeUnansweredQuestions` | has a tool | `merge_unanswered_questions` |
| `splitUnansweredQuestion` | has a tool | `split_unanswered_question` |
| `addQuestionAnswer` | has a tool | `answer_unanswered_question` |
| `listQuestionAnswers` | has a tool | `list_question_answers` |
| `answerUnansweredQuestion` | outside | the older way for other systems, without warnings and approval; `answer_unanswered_question` does it |
| `getUnansweredQuestion`, `checkQuestionAnswer` | outside | the panel's form for `answer_unanswered_question`, which answers with the same warnings |
| `keepUnansweredQuestionsApart`, `closeUnansweredQuestion`, `reopenUnansweredQuestion` | outside | which questions need no answer or are different is decided by a person on the list |
| `withdrawQuestionAnswer`, `approveQuestionAnswer`, `rejectQuestionAnswer` | outside | the approval is a second person's own decision |
| `uploadKnowledgeFile`, `importKnowledgeEntries` | outside | works on a file: a person uploads or downloads it in the panel |
| `dismissUnansweredQuestion`, `deleteKnowledgeSource`, `deleteKnowledgeEntry` | outside | deleting stays with a person in the panel |

#### library

| Operation | State | Tool, or why not |
|---|---|---|
| `listMediaAssets` | has a tool | `list_media_assets` |
| `getMediaAsset` | has a tool | `get_media_asset` |
| `getMediaLibrary` | has a tool | `get_media_library` |
| `updateLibrarySettings` | has a tool | `update_library_settings` |
| `listMediaFolders` | has a tool | `list_media_folders` |
| `createMediaFolder` | has a tool | `create_media_folder` |
| `renameMediaFolder` | has a tool | `rename_media_folder` |
| `updateMediaAsset` | has a tool | `update_media_asset` |
| `deleteMediaFolder`, `deleteMediaAsset` | outside | deleting stays with a person in the panel |
| `uploadMediaAsset`, `downloadMediaAsset`, `createMediaAssetLink`, `importTemplateMedia` | outside | works on a file: a person uploads or downloads it in the panel |

#### mcp

| Operation | State | Tool, or why not |
|---|---|---|
| `previewOAuthConsent`, `decideOAuthConsent`, `getMCPInfo`, `listMCPConnections`, `revokeMCPConnection` | outside | which AI apps are connected is a person's decision |

#### me

| Operation | State | Tool, or why not |
|---|---|---|
| `listNotifications` | has a tool | `list_notifications` |
| `getNotificationPreferences` | has a tool | `get_notification_preferences` |
| `updateNotificationPreferences` | has a tool | `update_notification_preferences` |
| `getMe`, `updateMe`, `listMyMemberships`, `listPushSubscriptions`, `createPushSubscription`, `testPushSubscriptions`, `deletePushSubscription` | outside | the person's own profile, browser and phone |
| `changePassword`, `startTotpSetup`, `disableTotp`, `confirmTotp`, `regenerateRecoveryCodes`, `requestEmailChange`, `listMyPasskeys`, `registerPasskey`, `startPasskeyRegistration`, `renameMyPasskey`, `deleteMyPasskey`, `listMyIdentities`, `linkMyIdentity`, `unlinkMyIdentity` | outside | password, two-factor, passkeys and linked sign-in accounts |
| `listMyDevices`, `revokeMyDevice`, `listMySessions`, `revokeOtherSessions`, `revokeMySession`, `listMyRecognizedDevices`, `forgetMyRecognizedDevice` | outside | sign-in and sessions |
| `getAccountDeletion`, `requestAccountDeletion` | outside | deleting the person's account |
| `markAllNotificationsRead`, `markNotificationRead` | outside | what the person has read and is typing on their own screen |

#### messages

| Operation | State | Tool, or why not |
|---|---|---|
| `sendMessage` | has a tool | `send_message` |
| `getMessage` | has a tool | `get_message` |
| `uploadMedia` | outside | works on a file: a person uploads or downloads it in the panel |

#### mobile

| Operation | State | Tool, or why not |
|---|---|---|
| `switchMobileWorkspace` | outside | sign-in and sessions |
| `getMobileDevice`, `updateMobileDevice`, `getMobileWidgetSummary` | outside | the person's own profile, browser and phone |

#### partner-credits

| Operation | State | Tool, or why not |
|---|---|---|
| `getPartnerCustomerCredits`, `grantPartnerCredits`, `adjustPartnerCredits` | outside | Partner API: only the usage report is a tool; credits are granted and adjusted by people |

#### partner-customers

| Operation | State | Tool, or why not |
|---|---|---|
| `listPartnerCustomers`, `createPartnerCustomer`, `getPartnerCustomer`, `updatePartnerCustomer` | outside | Partner API: only the usage report is a tool; credits are granted and adjusted by people |

#### partner-messages

| Operation | State | Tool, or why not |
|---|---|---|
| `listPartnerMessages`, `sendPartnerMessage`, `getPartnerMessage` | outside | Partner API: only the usage report is a tool; credits are granted and adjusted by people |

#### partner-numbers

| Operation | State | Tool, or why not |
|---|---|---|
| `listPartnerNumbers`, `setPartnerNumberNotificationMode` | outside | Partner API: only the usage report is a tool; credits are granted and adjusted by people |

#### partner-opt-outs

| Operation | State | Tool, or why not |
|---|---|---|
| `listPartnerOptOuts`, `createPartnerOptOut`, `deletePartnerOptOut` | outside | Partner API: only the usage report is a tool; credits are granted and adjusted by people |

#### partner-settings

| Operation | State | Tool, or why not |
|---|---|---|
| `getPartnerSettings`, `updatePartnerSettings`, `getPartnerWarnings` | outside | Partner API: only the usage report is a tool; credits are granted and adjusted by people |

#### partner-templates

| Operation | State | Tool, or why not |
|---|---|---|
| `listPartnerTemplates`, `setPartnerTemplateCost`, `setPartnerTemplateCompanyName` | outside | Partner API: only the usage report is a tool; credits are granted and adjusted by people |

#### partner-usage

| Operation | State | Tool, or why not |
|---|---|---|
| `getPartnerUsage` | has a tool | `get_partner_usage` |

#### partner-webhooks

| Operation | State | Tool, or why not |
|---|---|---|
| `listPartnerWebhookEventTypes`, `listPartnerWebhookEndpoints`, `createPartnerWebhookEndpoint`, `setPartnerWebhookEvents` | outside | Partner API: only the usage report is a tool; credits are granted and adjusted by people |

#### privacy

| Operation | State | Tool, or why not |
|---|---|---|
| `listDataRequests` | has a tool | `list_data_requests` |
| `getDataRequest` | has a tool | `get_data_request` |
| `getDataRequestOptions`, `createDataRequest`, `cancelDataRequest`, `revealDataRequestPassword`, `downloadDataRequest`, `listContactDataExports`, `createContactDataExport`, `downloadContactDataExport` | outside | company data exports and the company's deletion: the owner asks for them in the panel |

#### realtime

| Operation | State | Tool, or why not |
|---|---|---|
| `createRealtimeConnectionToken`, `createRealtimeSubscriptionToken`, `getRealtimeSync` | outside | live update tokens for the screen; not data |

#### referrals

| Operation | State | Tool, or why not |
|---|---|---|
| `getReferrals` | has a tool | `get_referrals` |

#### roles

| Operation | State | Tool, or why not |
|---|---|---|
| `listRoles` | has a tool | `list_roles` |

#### search

| Operation | State | Tool, or why not |
|---|---|---|
| `search` | has a tool | `search` |

#### segments

| Operation | State | Tool, or why not |
|---|---|---|
| `listSegments` | has a tool | `list_segments` |
| `createSegment` | has a tool | `create_segment` |
| `previewSegment` | has a tool | `preview_segment` |
| `getSegment` | has a tool | `get_segment` |
| `updateSegment` | has a tool | `update_segment` |
| `deleteSegment` | outside | deleting stays with a person in the panel |

#### settings

| Operation | State | Tool, or why not |
|---|---|---|
| `listMetaRates` | has a tool | `list_meta_rates` |
| `getQuietHours` | has a tool | `get_quiet_hours` |
| `getAutoReplySettings` | has a tool | `get_auto_reply_settings` |
| `getSettings` | has a tool | `get_workspace_settings` |
| `updateSettings` | has a tool | `update_workspace_settings` |
| `getConsentSettings` | has a tool | `get_consent_settings` |
| `updateConsentSettings` | has a tool | `update_consent_settings` |
| `getWorkspaceRegion` | has a tool | `get_workspace_region` |
| `updateQuietHours` | has a tool | `update_quiet_hours` |
| `updateAutoReplySettings` | has a tool | `update_auto_reply_settings` |
| `previewAutoReplies` | has a tool | `preview_auto_reply_settings` |
| `getTemplateDefaults` | has a tool | `get_template_defaults` |
| `updateTemplateDefaults` | has a tool | `update_template_defaults` |
| `getWaitingAlerts` | has a tool | `get_waiting_alerts` |
| `updateWaitingAlerts` | has a tool | `update_waiting_alerts` |
| `getCampaignProtectionSettings` | has a tool | `get_campaign_protection` |
| `updateCampaignProtectionSettings` | has a tool | `update_campaign_protection` |
| `previewCampaignProtection` | has a tool | `preview_campaign_protection` |
| `getEmailSettings` | has a tool | `get_email_settings` |
| `updateEmailSettings` | has a tool | `update_email_settings` |
| `getNotificationDefaults` | has a tool | `get_notification_defaults` |
| `updateNotificationDefaults` | has a tool | `update_notification_defaults` |
| `getAppearance` | outside | the person's own profile, browser and phone |
| `getLogo`, `uploadLogo` | outside | works on a file: a person uploads or downloads it in the panel |
| `deleteLogo` | outside | deleting stays with a person in the panel |
| `getSmtpSettings`, `updateSmtpSettings`, `testSmtpSettings` | outside | credentials: Meta tokens, webhook keys, connection and mail passwords, signing secrets |
| `updateWorkspaceRegion` | outside | fixed once the company has a proforma or an invoice: a person sets it |
| `resetAutoReplySettings`, `recountAutoReplies` | outside | works on the past or throws saved settings away: a person does it after looking at the settings page |
| `getPlan`, `listPlans`, `createPlanChangeRequest` | outside | plan, payment and cards stay with people |

#### stores

| Operation | State | Tool, or why not |
|---|---|---|
| `listConversationOrders` | has a tool | `list_conversation_orders` |
| `listStores` | has a tool | `list_stores` |
| `getStore` | has a tool | `get_store` |
| `syncStore` | has a tool | `sync_store` |

#### support

| Operation | State | Tool, or why not |
|---|---|---|
| `getSupportOptions` | has a tool | `get_support_options` |
| `listSupportTickets` | has a tool | `list_support_tickets` |
| `createSupportTicket` | has a tool | `create_support_ticket` |
| `getSupportTicket` | has a tool | `get_support_ticket` |
| `replySupportTicket` | has a tool | `reply_to_support_ticket` |
| `closeSupportTicket` | has a tool | `close_support_ticket` |
| `reopenSupportTicket` | has a tool | `reopen_support_ticket` |
| `getSupportSummary` | outside | the count on the panel's menu; `list_support_tickets` has the tickets |
| `rateSupportTicket`, `createFeedback` | outside | the person's own opinion of Messora |
| `uploadSupportAttachment`, `downloadSupportAttachment` | outside | works on a file: a person uploads or downloads it in the panel |
| `getFeedbackState`, `getFeedbackForm`, `claimFeedbackInvitation`, `postponeFeedbackInvitation`, `setFeedbackFrequency`, `reportModuleUsage` | outside | the panel's own feedback invitation and how often it asks; nothing to do for the workspace |
| `submitFeedbackResponse` | outside | a person's own opinion, in their own words |
| `allowFeedbackListing`, `listFeedbackPermissions`, `withdrawFeedbackPermission` | outside | a permission to publish is given and taken back by the person |

#### system

| Operation | State | Tool, or why not |
|---|---|---|
| `getOpsOverview` | has a tool | `get_overview` |
| `listFailedJobs` | has a tool | `list_failed_jobs` |
| `retryFailedJob` | has a tool | `retry_failed_job` |
| `getOpsDashboard` | has a tool | `get_dashboard` |
| `deleteFailedJob` | outside | deleting stays with a person in the panel |

#### templates

| Operation | State | Tool, or why not |
|---|---|---|
| `listTemplates` | has a tool | `list_templates` |
| `listTemplateDrafts` | has a tool | `list_template_drafts` |
| `createTemplateDraft` | has a tool | `create_template_draft` |
| `getTemplateDraft` | has a tool | `get_template_draft` |
| `updateTemplateDraft` | has a tool | `update_template_draft` |
| `listOffers` | has a tool | `list_offers` |
| `createOffer` | has a tool | `create_offer` |
| `getOffer` | has a tool | `get_offer` |
| `updateOffer` | has a tool | `update_offer` |
| `getTemplateTimeline` | has a tool | `get_template_timeline` |
| `getTemplateUsage` | has a tool | `get_template_usage` |
| `getTemplateStats` | has a tool | `get_template_stats` |
| `setTemplateTags` | has a tool | `set_template_tags` |
| `getTemplateButtonAutomations` | has a tool | `get_template_button_automations` |
| `setTemplateButtonAutomations` | has a tool | `set_template_button_automations` |
| `listTemplateTags` | has a tool | `list_template_tags` |
| `createTemplateTag` | has a tool | `create_template_tag` |
| `updateTemplateTag` | has a tool | `update_template_tag` |
| `getTemplate` | has a tool | `get_template` |
| `estimateTemplateFee` | has a tool | `estimate_template_fee` |
| `createTemplate`, `updateTemplate` | outside | sends a template to Meta's review, which counts against the account: a person submits it (create_template_draft prepares it) |
| `deleteTemplateDraft`, `deleteTemplateTag`, `deleteTemplate`, `deleteOffer` | outside | deleting stays with a person in the panel |
| `uploadTemplateSample`, `uploadTemplateSampleFromLibrary` | outside | works on a file: a person uploads or downloads it in the panel |

#### tickets

| Operation | State | Tool, or why not |
|---|---|---|
| `listTickets` | has a tool | `list_tickets` |
| `createTicket` | has a tool | `create_ticket` |
| `getTicket` | has a tool | `get_ticket` |
| `updateTicket` | has a tool | `update_ticket` |
| `sendTicketMessage` | has a tool | `send_ticket_message` |
| `createTicketNote` | has a tool | `add_ticket_note` |
| `linkTicketMessages` | has a tool | `link_ticket_messages` |
| `listTicketNotes` | has a tool | `list_ticket_notes` |
| `listTicketEvents` | has a tool | `list_ticket_events` |
| `getTicketSLA` | has a tool | `get_ticket_sla` |
| `listConversationTickets` | has a tool | `list_conversation_tickets` |

#### users

| Operation | State | Tool, or why not |
|---|---|---|
| `listUsers` | has a tool | `list_members` |
| `listInvitations` | has a tool | `list_invitations` |
| `updateUser`, `createInvitation`, `revokeInvitation` | outside | who may do what is changed by a person; a tool only reads it |

#### webhooks

| Operation | State | Tool, or why not |
|---|---|---|
| `listWebhookEventTypes` | has a tool | `list_webhook_event_types` |
| `listWebhookEndpoints` | has a tool | `list_webhook_endpoints` |
| `createWebhookEndpoint` | has a tool | `create_webhook_endpoint` |
| `getWebhookEndpoint` | has a tool | `get_webhook_endpoint` |
| `updateWebhookEndpoint` | has a tool | `update_webhook_endpoint` |
| `sendWebhookTest` | has a tool | `test_webhook_endpoint` |
| `listWebhookDeliveries` | has a tool | `list_webhook_deliveries` |
| `redeliverWebhook` | has a tool | `redeliver_webhook` |
| `deleteWebhookEndpoint` | outside | deleting stays with a person in the panel |
| `rotateWebhookSecret` | outside | credentials: Meta tokens, webhook keys, connection and mail passwords, signing secrets |

## Ora's own work

> Code: `modules/routines`, `modules/assistant/routines.go`, `app/routines.go`; panel
> `/assistant/routines`; app `assistant/routines`. Migrations `00480`–`00482`.

What Ora does without being asked at that moment. **Nothing runs until a member adds
it**; a row in `assistant_routines` is the only switch. Everything is the member's own:
nobody else sees it.

| Kind | What it does | Who |
|---|---|---|
| `summary` | what happened since the last one, "Summary of the night" | `conversations.read_all` and `ai.read` (owners, admins, managers) |
| `suggestions` | texts for the AI profiles (next section) | `conversations.read_all` and `ai.manage` |
| `task` | what the member wrote, in their own words (2,000 characters) | everybody who may use Ora |

One summary, one `suggestions` and ten tasks per member. They are added on the page or in
the chat ("every weekday at 10 give me a summary"): `create_routine` waits on an approval
card with days, time, time zone and about how many credits it uses.

**When.** Days of the week and a time in the routine's time zone, at first the member's.
A time that the clocks skip becomes the moment of the jump; one that comes twice is
the first. `routines:tick` (every minute per company) locks what is due, moves the next
time on and creates the run in one transaction; `(routine_id, due_at)` is unique, so a
moment never runs twice. A run due more than an hour ago (Messora was down) is `missed`
and not made up for. One without an end after 15 minutes failed (`LOST`).

**A run** (`routines:run`, queue `bulk`) loads the member again with today's role:

- Membership, role or permission gone: the routine stops (`no_access`).
- Three failures in a row stop it (`failing`); the member is told once and starts it again.
- **Credits:** at a tenth of the month's credits or less it is skipped (`AI_CREDITS_LOW`).
  The rest is for the AI profiles that answer customers. The member is told once until it
  works again. Calls are `ai_usage` rows with purpose `routine`, apart from `assistant`,
  so Settings → Usage names them. Before saving, the page shows about how many credits a
  run and a month use: the average of the company's own runs (from three on), else the
  model's price.

**A task** runs the usual loop with the member's tools in one chat of its own. The worker
mounts the API's router in-process for it (`mountForWorker`); nothing listens on it. Reading
the spec there leaves garbage that is given back at once (about 110 MB in use afterwards). A
tool that changes something **stops at the approval card**, as in any chat: the run ends
with "waits for your approval". The next run cancels a proposal nobody approved. A run
does not see earlier runs, and it cannot add routines or memories. A message the member
writes into that chat while it runs is refused (`409 ASSISTANT_BUSY`).

**The summary** covers the time since the last one, at most seven days: answers of the AI,
conversations handed over and why, customers who wait, questions without an answer,
questions the team did not answer in time. Each figure comes from SQL and opens the list
behind it. The model only comments; a sentence of it that contains a digit is dropped, so
every number on the page was counted. Without a model the figures still come. On a day
without anything there is no summary and no notification.

Notifications: `routine.summary`, `routine.result`, `routine.suggestions`,
`routine.problem` (docs/NOTIFICATIONS.md, category `routines`).

## Suggestions for the AI profiles

> Code: `modules/routines/suggestions.go`; panel `/ai-profiles/suggestions`; app
> `agents/suggestions`. Migration `00484`.

For each active AI profile (ten at most) Ora takes the unanswered questions of the last 30
days that came in **at least two conversations** and that the **team** answered there. The
model writes one to three sentences for the instructions. A text is dropped when it has a
number, address or link the team did not write, or a contact's name. E-mail addresses,
links and phone numbers are taken out before the model reads anything.

`/ai-profiles/suggestions` shows the instructions now and with the suggestion, what
changes, and the conversations it rests on (links for those who may read them). **Nothing
changes until a person with `ai.manage` applies it**, as it is or edited. If the
instructions were changed meanwhile, applying is refused (`409 AI_PROFILE_CHANGED`) and the page
shows the new state. *Take back* puts the previous instructions back as long as nobody
changed them since. A declined topic is not suggested again for that profile.

A suggestion hangs on its topic of the knowledge base and goes with it. The conversations
are looked up when the page is read, so no row points to a contact.

## Memory

> Code: `modules/memory`; panel and app `/assistant/settings`. Migration `00483`.

Off by default. A member who switches it on lets Ora keep **their own** preferences ("keep
answers short") across chats: up to 50 of 300 characters. In a chat Ora proposes one with
`remember_preference`, and each waits on an approval card. They stand in the system
prompt as quoted data and change no permission.

- **Never kept** (`422 MEMORY_SENSITIVE`): words about passwords, payment cards, identity numbers, health,
  belief, origin, politics or sexuality in six languages; long numbers, IBANs, e-mail addresses
  and links; the full name of a contact. The list is a net, not a proof: the prompt says the
  same, and the member approves the exact words.
- **Only the member** reads, corrects and deletes them, one or all. Admins have no way to see them;
  the company's data export has their ids and dates only.
- Off: nothing is added and nothing is used; what was there stays until it is deleted.

## The greeting

Off by default (`/assistant/settings`). When the member comes back after 30 minutes
(the panel and the app note the time on the device), `POST /assistant/greeting` names what is open:
questions from colleagues, changes that wait for approval, files that are ready. Each is named once a
day (`assistant_greeted`, in the member's time zone), on whichever device asks first. When
nothing is open, nothing shows. It uses no AI and no credits.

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
  cut to 24,000 characters, "Long results" —, and what the display tools show, status, error code, model, steps, tool
  calls, tokens, millicredits, cost), both with tenant row-level security;
  every query also names the member. Deleting a chat deletes its messages.
- `assistant_files` (migration 00470): uploads (what was read of them as JSON) and
  prepared files, tenant row-level security, every query names the member; the
  objects are private (kind `assistant`, docs/STORAGE.md). `assistant:files_tick`
  (15 minutes) removes the objects and rows of deleted chats, uploads never sent
  (a day) and the objects of expired files. They go with the chat, the person and
  the company (docs/PURGE.md).
- `assistant_routines` and `assistant_routine_runs` (runs for 90 days),
  `assistant_member_settings`, `assistant_memories`, `assistant_greeted` and
  `ai_profile_suggestions`, all with tenant row-level security; the queries name the
  member. They go with the person and the company (docs/PURGE.md, `privacy/erase.go`).
  None refers to a contact or a conversation.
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
| `GET/PATCH/DELETE /assistant/threads/{id}` | a chat with its newest 200 messages; change its name, icon and colour; delete |
| `POST /assistant/threads/{id}/suggestions` | four names, an icon and a colour from the chat; free once, `again` uses credits (panel only) |
| `POST /assistant/threads/{id}/messages` | ask (event stream; `ai_assistant`) |
| `POST /assistant/threads/{id}/tool-calls/{callId}` | approve or decline (event stream) |
| `POST /assistant/threads/{id}/questions/{questionId}/answer` | answer a question (event stream) |
| `POST /assistant/files?filename=` | give a file (raw body) |
| `GET /assistant/files/{id}` | how it stands |
| `DELETE /assistant/files/{id}` | take back one that was not sent |
| `GET /assistant/files/{id}/content` | download |
| `GET/POST /assistant/routines`, `PATCH/DELETE …/{id}` | what Ora does by itself |
| `GET /assistant/routines/options` | the kinds the role allows, about how many credits |
| `GET/POST /assistant/routines/{id}/runs`, `GET /assistant/routine-runs/{id}` | the runs, run now, a summary |
| `GET/PUT /assistant/personal` | memory and greeting on or off, what is remembered |
| `POST/DELETE /assistant/memories`, `PATCH/DELETE …/{id}` | add, correct, delete |
| `POST /assistant/greeting` | what is open, each once a day |
| `GET /assistant/start` | what is open now and the newest summary, for the start of a chat (panel only) |
| `GET /ai/profile-suggestions`, `POST …/{id}/apply`, `/dismiss`, `/undo` | suggestions for the AI profiles (`ai.manage`) |
| `GET /platform/assistant/usage` | the admin summary |

Panel only (session), not in the public API reference.

## Tests

- Unit (`apps/backend/internal/modules/mcp`): `inventory_test.go` checks
  "Every panel operation" against the API and the catalogue.
- Unit (`apps/backend/internal/modules/assistant`): the loop with a scripted model —
  read tools run as the member and feed the next step, write tools wait,
  unknown tools are refused, step budget, cancellation, provider errors
  keep their kind but not their message; the turns given back to the model
  (denied and cancelled calls), the system prompt's quoting, cursors.
  `display_test.go`: values equal the tool's answer, wrong references are
  refused, limits, answers to questions, what leaves the server, the records
  on the card.
  Frontend `src/lib/assistant.test.ts` (event parsing and folding, safe
  links, suggestions), `assistant-threads.test.ts` (days, times, search),
  `assistant-steps.test.ts` (which steps fold together), `assistant-facts.test.ts` (the approval card, tool
  names in six languages for panel and app), `assistant-view.test.ts`
  (formats, sorting, searching, choices).
- Integration `TestAssistant` (fake provider): availability reasons, the
  platform setting, tools by role and plan pack, threads per member and
  tenant, read tool answers, approval required and audited via assistant,
  denial and cancellation, critical tools refused, credits on `ai_usage`
  and the usage page, the platform summary, plans without the assistant.
- Files: `extract/document_test.go` (broken, password, scan, too large, wrong
  type), `export_test.go`, `platform/paper/paper_test.go` (figures, formulas,
  text that looks like a formula, six languages),
  `assistant_files_integration_test.go` (a document with instructions in it,
  other members and companies, export without permission, lost and expired
  files), `assistant-files.test.ts`. The E2E spec drops, pastes and sends files
  and downloads an Excel and a PDF file.
- Asking a colleague: `colleagues_test.go` (whose words), integration
  `colleague_question_integration_test.go` (two of one name, reminder and end,
  quiet hours, the switch, taking back, a right lost in between, removal with
  either member), `presence_integration_test.go`; panel
  `colleague-questions.test.ts`, E2E `colleague-questions.spec.ts`; app
  `colleague-questions.test.tsx`.
- E2E `assistant.spec.ts`: the platform admin chooses the model, the side
  panel answers with a read tool, a write tool waits for approval and runs
  after it (audit "via Ora"), a declined one never runs, a chart
  and a table from a tool's answer, the three kinds of question (answered,
  kept after a reload, ignored), a narrow dark screen, mobile layout, the admin usage page (`E2E_SHOTS` for screenshots). The
  fake provider calls a tool for `fake:tool:<name> <json>` and quotes the
  results afterwards.

- Ora's own work: `routines/schedule_test.go` (days, time zones, clock changes),
  `routines/*_test.go` (comments with numbers, suggestions with foreign numbers and
  names), `memory/sensitive_test.go`; integration `routines_integration_test.go` (a moment
  runs once, a missed one is not made up for, lost role, failures, low credits, no change
  without approval), `memory_integration_test.go`; E2E `routines.spec.ts` with the real
  worker.

## Not (yet)

- Voice, reading the text of a scanned PDF, and answers grounded in the help center.
- Approving a whole batch of calls at once; editing a proposed call's
  arguments before approving (decline and ask again instead).
- Cross-replica run locking (one run per chat is enforced per API
  process; the panel runs one at a time anyway).
