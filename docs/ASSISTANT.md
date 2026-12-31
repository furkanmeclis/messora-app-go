# AI assistant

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

- **Side panel** from the top bar's ✨ button, **⌘J**, or the command
  palette (**⌘K → Ask the assistant**; with a query typed, the query is
  asked right away). Full width on phones.
- **Page** `/assistant` (sidebar: AI assistant, `G` then `J`): the member's
  chats beside the conversation.
- Chats are the member's own (nobody else sees them, not even the
  workspace's admins): new chat, rename, delete; at most 200 per member
  (the oldest are removed). The first message names a chat.
- Suggested first questions follow the member's tools (waiting
  conversations, new contacts, approved templates, campaign results).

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
"Every panel operation" below.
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
| `getAISettings` | planned | `get_ai_settings` |
| `updateAISettings` | planned | `update_ai_settings` |
| `listAISettingsEditors` | planned | `list_ai_settings_editors` |
| `createAIProfile` | planned | `create_ai_profile` |
| `getAIUsageSummary` | planned | `get_ai_usage` |
| `testAIProfile` | planned | `test_ai_profile` |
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
| `cancelApprovalRequest` | planned | `cancel_approval_request` |
| `listApprovalPolicies` | planned | `list_approval_policies` |
| `decideApprovalRequest` | outside | the approval is a second person's own decision |
| `createApprovalPolicy`, `deleteApprovalPolicy` | outside | who may do what is changed by a person; a tool only reads it |

#### assistant

| Operation | State | Tool, or why not |
|---|---|---|
| `getAssistantInfo`, `listAssistantThreads`, `createAssistantThread`, `getAssistantThread`, `renameAssistantThread`, `deleteAssistantThread`, `sendAssistantMessage`, `answerAssistantQuestion`, `uploadAssistantFile`, `getAssistantFile`, `deleteAssistantFile`, `downloadAssistantFile`, `decideAssistantToolCall` | outside | the assistant's own chats, its questions to the member and its approval cards |

#### audit

| Operation | State | Tool, or why not |
|---|---|---|
| `listAuditLogs` | planned | `list_audit_log` |
| `listSupportAccess` | planned | `list_support_access` |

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
| `tryAutomation` | planned | `try_automation` |
| `getAutomationRun` | planned | `get_automation_run` |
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
| `updateCampaignLabel` | planned | `update_campaign_label` |
| `getCampaignQueue` | planned | `get_campaign_queue` |
| `listCampaignSignalTotals` | planned | `compare_campaign_signals` |
| `forecastCampaign` | planned | `forecast_campaign` |
| `listCampaignTests` | planned | `list_campaign_tests` |
| `sendCampaignTest` | planned | `send_campaign_test` |
| `cancelCampaign` | planned | `cancel_campaign` |
| `unscheduleCampaign` | planned | `unschedule_campaign` |
| `listCampaignFailures` | planned | `list_campaign_failures` |
| `updateCampaignSettings` | planned | `update_campaign_settings` |
| `setCampaignResendPlan` | planned | `set_campaign_resend_plan` |
| `listCampaignPauses` | planned | `list_campaign_pauses` |
| `previewCampaignResume` | planned | `preview_campaign_resume` |
| `listCampaignEvents` | planned | `list_campaign_events` |
| `searchCampaignRecipients` | planned | `search_campaign_recipients` |
| `bulkCampaignRecipients` | planned | `follow_up_campaign_recipients` |
| `setCampaignRecipientReaction` | planned | `set_campaign_recipient_reaction` |
| `setCampaignReactionMap` | planned | `set_campaign_reaction_map` |
| `getCampaignHealth` | planned | `get_campaign_health` |
| `getCampaignBreakdown` | planned | `get_campaign_breakdown` |
| `getCampaignForecast` | planned | `get_campaign_forecast` |
| `deleteCampaignLabel`, `deleteCampaign` | outside | deleting stays with a person in the panel |
| `mergeCampaignLabel` | outside | joins two records and removes one, which cannot be undone: a person decides |
| `listCampaignComparisonExports`, `createCampaignComparisonExport`, `downloadCampaignComparisonExport`, `exportCampaignRecipients`, `listCampaignExports`, `createCampaignExport`, `downloadCampaignExport` | outside | export files leave Messora: a person makes and downloads them |
| `setCampaignLabels` | outside | `assign_campaign_labels` does it |
| `listCampaignRecipients` | outside | the same recipients as `search_campaign_recipients` |

#### channels

| Operation | State | Tool, or why not |
|---|---|---|
| `listPhoneNumbers` | has a tool | `list_phone_numbers` |
| `listWhatsAppAccounts` | planned | `list_whatsapp_accounts` |
| `checkWhatsAppAccount` | planned | `check_whatsapp_account` |
| `syncWhatsAppAccount` | planned | `sync_whatsapp_account` |
| `setDefaultPhoneNumber` | planned | `set_default_phone_number` |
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
| `listContactAttributeKeys` | planned | `list_contact_attribute_keys` |
| `listTrashedContacts` | planned | `list_deleted_contacts` |
| `restoreContacts` | planned | `restore_contacts` |
| `setContactAI` | planned | `set_contact_ai` |
| `verifyContactFields` | planned | `verify_contact_fields` |
| `recordConsent` | planned | `record_contact_consent` |
| `listConsentEvents` | planned | `list_contact_consent_history` |
| `listContactImports` | planned | `list_contact_imports` |
| `getContactImport` | planned | `get_contact_import` |
| `updateTag` | planned | `update_tag` |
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
| `getQuickReply` | planned | `get_quick_reply` |
| `countUnreadConversations` | planned | `count_unread_conversations` |
| `listConversationAssignees` | planned | `list_conversation_assignees` |
| `handOverConversations` | planned | `hand_over_conversations` |
| `setNoReplyNeeded` | planned | `set_no_reply_needed` |
| `setAutomaticReplies` | planned | `set_automatic_replies` |
| `handOffConversation` | planned | `hand_off_conversation` |
| `takeOverConversation` | planned | `take_over_conversation` |
| `listConversationHandoffs` | planned | `list_conversation_handoffs` |
| `listConversationActivity` | planned | `list_conversation_activity` |
| `listConversationAISources` | planned | `list_conversation_ai_sources` |
| `listConversationAIDrafts` | planned | `list_conversation_ai_drafts` |
| `acceptConversationAIDraft` | planned | `accept_ai_draft` |
| `rejectConversationAIDraft` | planned | `reject_ai_draft` |
| `listConversationAutomationRuns` | planned | `list_conversation_automation_runs` |
| `deleteQuickReply` | outside | deleting stays with a person in the panel |
| `markConversationsNoReplyNeeded`, `undoConversationsNoReplyNeeded` | outside | takes many customers off the waiting list at once: a person sees the number and decides; `set_no_reply_needed` is planned for one conversation |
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
| `getDepartmentSettings` | planned | `get_department_settings` |
| `listSLAPolicies` | planned | `list_sla_policies` |
| `setSLAPolicies` | planned | `set_sla_policies` |
| `getSLAReport` | planned | `get_sla_report` |
| `getPresenceReport` | planned | `get_presence_report` |
| `listDepartmentMemberCandidates` | planned | `list_department_member_candidates` |
| `setTemplateDepartments` | planned | `set_template_departments` |
| `getConversationSLA` | planned | `get_conversation_sla` |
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
| `listContactCards` | planned | `list_contact_cards` |
| `runContactCardAction` | planned | `run_contact_card_action` |
| `listExtensionPeople` | planned | `list_extension_people` |
| `listExtensionLog` | planned | `list_extension_log` |
| `retryExtensionLogEntry` | planned | `retry_extension_log_entry` |
| `listExtensionAutomationPoints` | planned | `list_extension_automation_points` |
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
| `getIysStatus` | planned | `get_iys_status` |
| `listIysTemplateChecks` | planned | `list_iys_template_checks` |
| `listIysReports` | planned | `list_iys_reports` |
| `getIysSettings` | planned | `get_iys_settings` |
| `exportIysEvidence` | outside | export files leave Messora: a person makes and downloads them |
| `recordIysGateChoice`, `approveIysReport`, `cancelIysReport`, `updateIysSettings`, `testIysConnection` | outside | a legal statement to İYS, or its credentials: a person decides |

#### knowledge

| Operation | State | Tool, or why not |
|---|---|---|
| `getKnowledgeUsage` | planned | `get_knowledge_usage` |
| `listKnowledgeProfiles` | planned | `list_knowledge_profiles` |
| `updateKnowledgeProfile` | planned | `update_knowledge_profile` |
| `askKnowledge` | planned | `ask_knowledge` |
| `listKnowledgeSources` | planned | `list_knowledge_sources` |
| `createKnowledgeSource` | planned | `create_knowledge_source` |
| `previewKnowledgeWebsite` | planned | `preview_knowledge_website` |
| `getKnowledgeSource` | planned | `get_knowledge_source` |
| `updateKnowledgeSource` | planned | `update_knowledge_source` |
| `refreshKnowledgeSource` | planned | `refresh_knowledge_source` |
| `listKnowledgeDocuments` | planned | `list_knowledge_documents` |
| `getKnowledgeDocument` | planned | `get_knowledge_document` |
| `createKnowledgeEntry` | planned | `create_knowledge_entry` |
| `updateKnowledgeEntry` | planned | `update_knowledge_entry` |
| `listUnansweredQuestions` | planned | added with the unanswered questions work (#278) |
| `answerUnansweredQuestion` | planned | added with the unanswered questions work (#278) |
| `uploadKnowledgeFile`, `importKnowledgeEntries` | outside | works on a file: a person uploads or downloads it in the panel |
| `dismissUnansweredQuestion`, `deleteKnowledgeSource`, `deleteKnowledgeEntry` | outside | deleting stays with a person in the panel |

#### library

| Operation | State | Tool, or why not |
|---|---|---|
| `listMediaAssets` | has a tool | `list_media_assets` |
| `getMediaAsset` | has a tool | `get_media_asset` |
| `getMediaLibrary` | planned | `get_media_library` |
| `updateLibrarySettings` | planned | `update_library_settings` |
| `listMediaFolders` | planned | `list_media_folders` |
| `createMediaFolder` | planned | `create_media_folder` |
| `renameMediaFolder` | planned | `rename_media_folder` |
| `updateMediaAsset` | planned | `update_media_asset` |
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
| `getNotificationPreferences` | planned | `get_notification_preferences` |
| `updateNotificationPreferences` | planned | `update_notification_preferences` |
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
| `listRoles` | planned | `list_roles` |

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
| `updateSegment` | planned | `update_segment` |
| `deleteSegment` | outside | deleting stays with a person in the panel |

#### settings

| Operation | State | Tool, or why not |
|---|---|---|
| `listMetaRates` | has a tool | `list_meta_rates` |
| `getQuietHours` | has a tool | `get_quiet_hours` |
| `getAutoReplySettings` | has a tool | `get_auto_reply_settings` |
| `getSettings` | planned | `get_workspace_settings` |
| `updateSettings` | planned | `update_workspace_settings` |
| `getConsentSettings` | planned | `get_consent_settings` |
| `updateConsentSettings` | planned | `update_consent_settings` |
| `getWorkspaceRegion` | planned | `get_workspace_region` |
| `updateQuietHours` | planned | `update_quiet_hours` |
| `updateAutoReplySettings` | planned | `update_auto_reply_settings` |
| `previewAutoReplies` | planned | `preview_auto_reply_settings` |
| `getTemplateDefaults` | planned | `get_template_defaults` |
| `updateTemplateDefaults` | planned | `update_template_defaults` |
| `getWaitingAlerts` | planned | `get_waiting_alerts` |
| `updateWaitingAlerts` | planned | `update_waiting_alerts` |
| `getCampaignProtectionSettings` | planned | `get_campaign_protection` |
| `updateCampaignProtectionSettings` | planned | `update_campaign_protection` |
| `previewCampaignProtection` | planned | `preview_campaign_protection` |
| `getEmailSettings` | planned | `get_email_settings` |
| `updateEmailSettings` | planned | `update_email_settings` |
| `getNotificationDefaults` | planned | `get_notification_defaults` |
| `updateNotificationDefaults` | planned | `update_notification_defaults` |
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
| `listConversationOrders` | planned | `list_conversation_orders` |
| `listStores` | planned | `list_stores` |
| `getStore` | planned | `get_store` |
| `syncStore` | planned | `sync_store` |

#### support

| Operation | State | Tool, or why not |
|---|---|---|
| `getSupportOptions` | has a tool | `get_support_options` |
| `listSupportTickets` | has a tool | `list_support_tickets` |
| `createSupportTicket` | has a tool | `create_support_ticket` |
| `getSupportTicket` | has a tool | `get_support_ticket` |
| `replySupportTicket` | has a tool | `reply_to_support_ticket` |
| `closeSupportTicket` | planned | `close_support_ticket` |
| `reopenSupportTicket` | planned | `reopen_support_ticket` |
| `getSupportSummary` | outside | the count on the panel's menu; `list_support_tickets` has the tickets |
| `rateSupportTicket`, `createFeedback` | outside | the person's own opinion of Messora |
| `uploadSupportAttachment`, `downloadSupportAttachment` | outside | works on a file: a person uploads or downloads it in the panel |

#### system

| Operation | State | Tool, or why not |
|---|---|---|
| `getOpsOverview` | has a tool | `get_overview` |
| `listFailedJobs` | planned | `list_failed_jobs` |
| `retryFailedJob` | planned | `retry_failed_job` |
| `getOpsDashboard` | planned | `get_dashboard` |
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
| `getTemplateTimeline` | planned | `get_template_timeline` |
| `getTemplateUsage` | planned | `get_template_usage` |
| `getTemplateStats` | planned | `get_template_stats` |
| `setTemplateTags` | planned | `set_template_tags` |
| `getTemplateButtonAutomations` | planned | `get_template_button_automations` |
| `setTemplateButtonAutomations` | planned | `set_template_button_automations` |
| `listTemplateTags` | planned | `list_template_tags` |
| `createTemplateTag` | planned | `create_template_tag` |
| `updateTemplateTag` | planned | `update_template_tag` |
| `getTemplate` | planned | `get_template` |
| `estimateTemplateFee` | planned | `estimate_template_fee` |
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
| `linkTicketMessages` | planned | `link_ticket_messages` |
| `listTicketNotes` | planned | `list_ticket_notes` |
| `listTicketEvents` | planned | `list_ticket_events` |
| `getTicketSLA` | planned | `get_ticket_sla` |
| `listConversationTickets` | planned | `list_conversation_tickets` |

#### users

| Operation | State | Tool, or why not |
|---|---|---|
| `listUsers` | planned | `list_members` |
| `listInvitations` | planned | `list_invitations` |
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
| `redeliverWebhook` | planned | `redeliver_webhook` |
| `deleteWebhookEndpoint` | outside | deleting stays with a person in the panel |
| `rotateWebhookSecret` | outside | credentials: Meta tokens, webhook keys, connection and mail passwords, signing secrets |

## Model, credits and plans

- The assistant answers with **Messora's AI keys**: the platform admin
  chooses its key and model in **Platform settings → AI keys → AI
  assistant model** (`PATCH /platform/ai-settings`, `assistant:
  {provider_id, model}`); unset, the platform's default model is used.
- Every model call is one `ai_usage` row of purpose **`assistant`**
  (`key_source = platform`), charged with the workspace's **AI credits**
  like every call with Messora's keys; it appears in Settings → AI → Usage
  ("AI assistant"). The assistant message keeps the turn's tokens, credits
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
  "via the AI assistant").
- Each approved write tool is also `assistant.tool_call` (tool, operation,
  status, target id) and each declined one `assistant.tool_denied`, on the
  chat (`assistant_thread`).

## Data

- `assistant_threads` (member, title, timestamps) and `assistant_messages`
  (role, `parts` JSON: text and tool calls with state and result — results
  cut to 24,000 characters —, and what the display tools show, status, error code, model, steps, tool
  calls, tokens, millicredits, cost), both with tenant row-level security;
  every query also names the member. Deleting a chat deletes its messages.
- `assistant_files` (migration 00470): uploads (what was read of them as JSON) and
  prepared files, tenant row-level security, every query names the member; the
  objects are private (kind `assistant`, docs/STORAGE.md). `assistant:files_tick`
  (15 minutes) removes the objects and rows of deleted chats, uploads never sent
  (a day) and the objects of expired files. They go with the chat, the person and
  the company (docs/PURGE.md).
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
| `POST /assistant/files?filename=` | give a file (raw body) |
| `GET /assistant/files/{id}` | how it stands |
| `DELETE /assistant/files/{id}` | take back one that was not sent |
| `GET /assistant/files/{id}/content` | download |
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
  links, suggestions), `assistant-facts.test.ts` (the approval card, tool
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
- E2E `assistant.spec.ts`: the platform admin chooses the model, the side
  panel answers with a read tool, a write tool waits for approval and runs
  after it (audit "via the AI assistant"), a declined one never runs, a chart
  and a table from a tool's answer, the three kinds of question (answered,
  kept after a reload, ignored), a narrow dark screen, mobile layout, the admin usage page (`E2E_SHOTS` for screenshots). The
  fake provider calls a tool for `fake:tool:<name> <json>` and quotes the
  results afterwards.

## Not (yet)

- Voice, reading the text of a scanned PDF, and answers grounded in the help center.
- Approving a whole batch of calls at once; editing a proposed call's
  arguments before approving (decline and ask again instead).
- Cross-replica run locking (one run per chat is enforced per API
  process; the panel runs one at a time anyway).
