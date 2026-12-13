# WhatsApp coexistence, identity, reconnection and inbox quick wins — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One plan that ships typing/read receipts, team quick replies, plain Meta errors, ad-click data, the window filter, BSUID/username identity, reconnection and full WhatsApp Business app coexistence.

**Architecture:** Extend the existing modules — `whatsapp` (Graph client + webhook structs + mock), `messaging` (webhook apply, send, throttle), `channels` (onboarding, accounts, token health), `contacts`, `conversations`, `campaigns`, `consent`. Spec-first: every API change starts in `packages/openapi/openapi.yaml`, then `make api`, `make mobile-api`, web `npm run api:types`, mobile `npm run api:generate`. Every schema change is a new goose migration plus sqlc queries (`make sqlc`).

**Tech Stack:** Go (pgx, sqlc, asynq outbox, goose), PostgreSQL with RLS, Next.js panel (`apps/web`), Expo app (`apps/mobile`), `whatsapp/whatsapptest` fake Meta.

**Spec:** `docs/superpowers/specs/2026-12-13-whatsapp-coexistence-identity-design.md`

## Global Constraints

- Official Cloud API only; no WhatsApp Web/QR paths.
- Coexistence numbers: throughput cap **20 mps**; skip `/register`; `smb_app_data` sync types `smb_app_state_sync` then `history`, each **once**, within **24 h** of onboarding.
- History declined error code **2593109**; BSUID not allowed error **131062**; **131060** arrives as an *inbound* `unsupported` message (companion-device sync / ad-click first message) and is stored as a placeholder ("WhatsApp uygulamasında görüntüleyin"), never as a send error.
- A BSUID must go in `recipient` (with `recipient_type: individual`), never in `to`: Meta answers 200 with a wamid and silently drops it. BSUID format `[A-Z]{2}\.(?:ENT\.)?[A-Za-z0-9]{1,128}`.
- Inbound webhooks are always accepted and stored, whatever the account state (disconnected included).
- Webhook subscription fields are WABA-wide: always subscribe the union of fields needed by every number on that WABA.
- Typing indicator auto-dismisses after **25 s**; client sends at most once per **20 s** per conversation. Mark-read only for messages younger than **30 days**.
- "Window closing" = window open and expires within **4 h**.
- Imported (phone/history) contacts: marketing and service consent explicitly **off**, tag `imported_from_phone`.
- Disconnected channel: API/partner sends fail immediately + credit refund; inbox/automation sends wait; campaigns pause with reason `channel_disconnected` and auto-resume per the spec's exceptions.
- Echo/history messages: `source` `phone` / `history`, `sent_by` `phone`; excluded from usage, cost, campaign and partner statistics; never trigger automations, notifications, consent keywords or unread counts (except the explicit "replied from phone" condition).
- API keeps `phone_e164` in every shape; empty string for phone-less contacts; new fields `wa_user_id`, `wa_username`. App 1.0.1 must keep working.
- Copy in TR and EN at least; other locales through the existing i18n files.
- Repo rules: no AI attribution anywhere; commits as `Furkan Meclis <71632315+furkanmeclis@users.noreply.github.com>`; one PR per task off `main`, squash, `gh pr merge <n> --auto --squash`; no force-push; nothing installed on the Mac; heavy commands with `nice -n 15`, one at a time; full suites run in CI.
- Migrations are numbered from `00108`; if `main` gained migrations meanwhile, renumber to the next free number at implementation time.

## Review Focus

1. The same message arriving twice (webhook retry, echo of a message we sent from the panel, history overlapping live messages) → exactly one row. Test in Task 15.
2. A username-only customer who later shows a phone, or a phone customer who later arrives by BSUID → one contact, consent never loosened. Tests in Tasks 8–9.
3. History chunks out of order, a missing phase, or the business declining → ordered import, progress reaches done, declined shows a note. Test in Task 15.
4. Disconnect in the middle of a running campaign, then reconnect → remaining recipients only, nobody twice. Test in Task 12.
5. An agent typing continuously → at most one Meta typing call per 20 s per conversation, enforced on the server too. Test in Task 2.

---

### Task 1: Graph client and fake Meta for everything below

**Files:**
- Modify: `apps/backend/internal/modules/whatsapp/client.go`, `types.go`, `webhook.go`
- Modify: `apps/backend/internal/modules/whatsapp/whatsapptest/mock.go`
- Test: `apps/backend/internal/modules/whatsapp/client_test.go`, `webhook_test.go`

**Interfaces:**
- Produces:
  - `func (c *Client) MarkRead(ctx context.Context, phoneNumberID, token, wamid string, typing bool) error`
  - `func (c *Client) RequestSMBSync(ctx context.Context, phoneNumberID, token string, kind SMBSyncKind) (requestID string, err error)` with `type SMBSyncKind string` constants `SMBSyncContacts = "smb_app_state_sync"`, `SMBSyncHistory = "history"`
  - `PhoneNumber` gains `IsOnBizApp bool` and `PlatformType string`
  - `Message` gains `Recipient string` (BSUID; when set, `To` is omitted in JSON)
  - Webhook structs: `Value.MessageEchoes []EchoMessage`, `Value.StateSync []StateSyncItem`, `Value.History []HistoryChunk` (with `Metadata{Phase, ChunkOrder, Progress int}`, `Threads []HistoryThread{ID, Context{WaID, UserID, Username}, Messages []InboundMessage}`), `Value.Errors []Error` usable for 2593109; `Contact.Profile.Username` (leading `@` stripped), `Contact.ParentUserID`; `Status.RecipientUserID`, `Status.RecipientParentUserID`; echo `ToUserID`, `ToParentUserID` (`to` may be empty); system messages `user_changed_user_id` (`System{PreviousUserID, UserID, PreviousParentUserID, ParentUserID}`) and `user_changed_number` (`System.WaID`); `AccountUpdate.DisconnectionInfo{Reason, InitiatedBy}`; `InboundMessage.Referral` typed as `Referral{SourceURL, SourceID, SourceType, Headline, Body, MediaType, ImageURL, VideoURL, ThumbnailURL, CtwaClid string; WelcomeMessage struct{Text string}}`
  - Mock: `Server.MarkReads() []MarkReadCall`, `Server.SMBSyncs() []SMBSyncCall`, `Server.SetSMBSyncError(kind, code int)`, payload builders `EchoMessage(...)`, `HistoryChunk(...)`, `StateSync(...)`, `InboundFromUserID(...)` (no `from`), `AccountUpdate(event, reason string)`.

- [ ] **Step 1:** Write failing tests: `TestMarkReadSendsStatusRead` (body has `status:"read"`, `message_id`, no `typing_indicator`), `TestMarkReadWithTyping` (body has `typing_indicator.type == "text"`), `TestRequestSMBSync` (POST `/{pnid}/smb_app_data`, `sync_type` per kind, returns `request_id`), `TestSendToRecipient` (JSON has `recipient` and `recipient_type:"individual"`, and the `to` key is absent), `TestParseEchoHistoryStateSync` (decode sample payloads from the spec into the new structs), `TestParseUsernameOnlySender` (`from` empty, `FromUserID` set).
- [ ] **Step 2:** Run `nice -n 15 go test ./internal/modules/whatsapp/...` — expect FAIL.
- [ ] **Step 3:** Implement the methods, struct fields and mock handlers/builders above.
- [ ] **Step 4:** Run the same command — expect PASS.
- [ ] **Step 5:** Commit `feat(whatsapp): read receipts, typing, SMB sync and coexistence/BSUID payloads in the Graph client` and open the PR.

### Task 2: Read receipts and typing indicator (B1)

**Files:**
- Create: `apps/backend/migrations/00108_read_receipts.sql` (`tenant_settings.send_read_receipts boolean not null default true`, or the existing settings table's equivalent)
- Create: `apps/backend/internal/modules/messaging/receipts.go`
- Modify: `apps/backend/internal/modules/conversations/conversations.go` (`MarkRead`), `handler.go`
- Modify: `packages/openapi/openapi.yaml` (`POST /conversations/{id}/typing` 204, `x-mobile`; setting field)
- Modify: `apps/web/src/app/(panel)/inbox/inbox-client.tsx` (`ReplyBox`), mobile `apps/mobile/src/features/inbox/chat/composer.tsx`, `features/inbox/api.ts`
- Test: `apps/backend/internal/modules/messaging/receipts_integration_test.go`

**Interfaces:**
- Consumes: `Client.MarkRead` (Task 1).
- Produces: `TypeMarkRead = "whatsapp:mark_read"` outbox job with payload `{"conversation_id"}`; `func (s *Service) Typing(ctx, p *principal.Principal, conversationID uuid.UUID) error`.

- [ ] **Step 1:** Failing integration tests: `TestMarkReadSendsLatestInbound` (opening a conversation with 3 inbound messages → one Meta call with the newest wamid), `TestMarkReadSkipsOlderThan30Days`, `TestMarkReadRespectsTenantSetting` (setting off → no call), `TestTypingThrottled` (two `Typing` calls 5 s apart → one Meta call; after 21 s → second call).
- [ ] **Step 2:** `nice -n 15 go test -tags integration ./internal/modules/messaging -run 'MarkRead|Typing'` — FAIL.
- [ ] **Step 3:** Implement: `MarkRead` writes the outbox job in its transaction; worker resolves newest inbound wamid + token and calls `Client.MarkRead(..., false)`; `Typing` uses a Redis `SET NX EX 20` key per conversation, then calls `Client.MarkRead(..., true)` on the newest inbound; failures are logged only. Spec + `make api`; web and mobile composers call `/typing` on input, throttled client-side to 20 s; settings toggle in web settings.
- [ ] **Step 4:** Tests PASS; `npm run typecheck` in web and mobile pass.
- [ ] **Step 5:** Commit `feat(inbox): read receipts and typing indicator sent to WhatsApp`; PR.

### Task 3: Team quick replies (B2)

**Files:**
- Create: `apps/backend/migrations/00109_quick_replies.sql`, `apps/backend/queries/app/quick_replies.sql`, `apps/backend/internal/modules/quickreplies/{service.go,handler.go}`
- Modify: `packages/openapi/openapi.yaml` (`/quick-replies` list/create, `/quick-replies/{id}` get/update/delete; `x-mobile` on list), `apps/backend/internal/app/server.go` (wire)
- Modify: web `inbox-client.tsx` ("/" picker in `ReplyBox`), new `apps/web/src/app/(panel)/settings/quick-replies/page.tsx`; mobile `features/inbox/quick-replies.ts` (API instead of AsyncStorage, one-time upload offer)
- Test: `internal/modules/quickreplies/quickreplies_integration_test.go`, `apps/mobile/src/features/inbox/quick-replies.test.ts`

**Interfaces:**
- Produces: table `quick_replies(id uuid pk, tenant_id, shortcut text, title text, body text, media_asset_id uuid null, created_by uuid, created_at, updated_at)`, unique `(tenant_id, lower(shortcut))`, RLS like other tenant tables; `func Render(body string, contactName, agentName string) string` for `{{contact.name}}`, `{{agent.name}}`.

- [ ] **Step 1:** Failing tests: `TestQuickReplyCRUD`, `TestQuickReplyShortcutUniqueCaseInsensitive`, `TestAgentCannotWrite` (agent role → 403 on create), `TestRenderVariables` (`"Merhaba {{contact.name}}"` + `"Ayşe"` → `"Merhaba Ayşe"`, missing name → `"Merhaba "` trimmed to `"Merhaba"`), mobile test that the store reads from the API and the migration offer runs once.
- [ ] **Step 2:** Run backend + `npm test` in mobile — FAIL.
- [ ] **Step 3:** Implement migration, queries, service, handler, spec, `make api sqlc mobile-api`, web picker/settings, mobile store.
- [ ] **Step 4:** Tests PASS.
- [ ] **Step 5:** Commit `feat(inbox): team quick replies shared by web and mobile`; PR.

### Task 4: Plain-language Meta errors (B3)

**Files:**
- Create: `packages/meta-texts/errors.json` (code/subcode/step → TR/EN title, what, fix, field), `apps/backend/internal/modules/whatsapp/explain.go`
- Modify: `apps/backend/internal/modules/channels/onboarding.go` (`metaStepError`), `test_connection.go`, `token.go` (`attention` text), `Makefile` `meta-texts` target (copy the new file), web `settings/meta/tech-provider.tsx` + manual connect form
- Test: `apps/backend/internal/modules/whatsapp/explain_test.go`

**Interfaces:**
- Produces: `type Explanation struct{ Code, Subcode int; Title, What, Fix, Field map[string]string; Raw, TraceID string }`; `func Explain(err error, step string) Explanation` (unknown codes keep `Raw` and `TraceID`). API error bodies for connect/onboarding gain `explanation` with `title`, `what`, `fix`, `field` (localised by `Accept-Language`) plus `details`.

- [ ] **Step 1:** Failing tests: `TestExplainKnownCodes` covering at least 190, 190/463, 0, 10, 100, 200, 368, 131031, 131045, 133010 (not registered), 2655093 (already shared with a partner), 2593109, 131060, 131062; `TestExplainUnknownKeepsRawAndTrace`.
- [ ] **Step 2:** `nice -n 15 go test ./internal/modules/whatsapp -run Explain` — FAIL.
- [ ] **Step 3:** Implement the table and `Explain`; use it in onboarding step errors, test-connection checks and attention notices; web shows title/what/fix, highlights `field`, puts raw text + `fbtrace_id` under "Ayrıntılar".
- [ ] **Step 4:** Tests PASS; web typecheck passes.
- [ ] **Step 5:** Commit `feat(channels): explain Meta errors in plain language at connect time`; PR.

### Task 5: Click-to-WhatsApp ad data (B4)

**Files:**
- Create: `apps/backend/migrations/00110_contact_referrals.sql`, `apps/backend/queries/app/referrals.sql`
- Modify: `apps/backend/internal/modules/messaging/webhook.go` (`inbound`), contacts handler + spec (`GET /contacts/{id}` gains `referrals[]`, `x-mobile`), segment field + automation condition `came_from_ad` (`internal/modules/automation/trigger`, segments module)
- Modify: web `contacts/[contactId]/contact-detail.tsx`, inbox `ContactPanel`; mobile `features/inbox/contact-panel.tsx`
- Test: `messaging/referrals_integration_test.go`

**Interfaces:**
- Produces: table `contact_referrals(id, tenant_id, contact_id, message_id, source_type, source_id, source_url, headline, body, media_type, image_url, video_url, thumbnail_url, ctwa_clid, welcome_text, created_at)`; segment/condition key `came_from_ad` (bool) and `ad_source_id` (string).

- [ ] **Step 1:** Failing tests: `TestReferralStoredOnInbound` (all fields from the spec saved), `TestReferralKeptForEveryAdMessage` (two ad messages → two rows), `TestSegmentCameFromAd`.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement insert in the inbound transaction, API, segment/condition, UI card "Reklamdan geldi: <headline>" with thumbnail and link.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(contacts): click-to-WhatsApp ad data on contacts`; PR.

### Task 6: "Window closing" inbox filter (B5)

**Files:**
- Modify: `packages/openapi/openapi.yaml` (`listConversations` param `window` enum `open|closing|closed`), `apps/backend/queries/app/conversations.sql`, conversations handler; web `inbox/page.tsx`; mobile `features/inbox/list-logic.ts` (chip "Pencere kapanıyor")
- Test: `conversations/window_filter_integration_test.go`, `apps/mobile/src/features/inbox/list-logic.test.ts`

**Interfaces:**
- Consumes: `messaging.ServiceWindow` and `contacts.last_inbound_at`.

- [ ] **Step 1:** Failing tests: last inbound 21 h ago → `closing`; 10 h ago → `open` not `closing`; 25 h ago → `closed`.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement SQL predicate with the 4 h threshold shared with the `window_closing` trigger constant; UI filter and chip.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(inbox): window closing filter`; PR.

### Task 7: Contact identities schema (A1, storage)

**Files:**
- Create: `apps/backend/migrations/00111_contact_identities.sql`, `apps/backend/queries/app/contact_identities.sql`
- Modify: `apps/backend/queries/app/ai_intel.sql` (`UpsertInboundContact`), `contacts.sql`
- Test: `apps/backend/internal/modules/contacts/identities_integration_test.go`

**Interfaces:**
- Produces: table `contact_identities(id, tenant_id, contact_id, kind text check (kind in ('phone','bsuid','parent_bsuid','username')), value text, business_portfolio_id text null, created_at)`, unique `(tenant_id, kind, value, coalesce(business_portfolio_id,''))`; `contacts.phone_e164` nullable with check "phone_e164 or an identity exists" enforced in queries; partial unique index on `(tenant_id, phone_e164) where phone_e164 is not null`; backfill: one `phone` identity per existing contact. Query `FindContactByIdentity(tenant, kind, value, portfolio) -> contact_id`.

- [ ] **Step 1:** Failing tests: backfill creates phone identities; inserting a contact with only a BSUID identity works; duplicate BSUID in the same portfolio rejected; same BSUID value in another portfolio allowed.
- [ ] **Step 2:** Run — FAIL. Also `make migrations-lint`.
- [ ] **Step 3:** Implement migration (squawk-safe: add nullable columns/indexes concurrently where required), queries, `make sqlc`.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(contacts): identities table for phone, BSUID and username`; PR.

### Task 8: Receive and match by BSUID (A1, inbound)

**Files:**
- Modify: `apps/backend/internal/modules/messaging/webhook.go` (`inbound`, status apply), `signals.go`
- Modify: `apps/backend/internal/modules/channels` (store `business_portfolio_id` = owner business id on accounts if not already)
- Test: `messaging/bsuid_integration_test.go`

**Interfaces:**
- Consumes: Task 7 queries; Task 1 payload builders.
- Produces: `func resolveContact(ctx, q, tenant, portfolio string, phone, bsuid, parentBSUID, username, profileName string) (contactID uuid.UUID, err error)`.

- [ ] **Step 1:** Failing tests: `TestBSUIDFormatValidated` (regex in Global Constraints; invalid value ignored with a log), `TestStatusAddsAliases` (`recipient_user_id`/`recipient_parent_user_id` become identities), `TestUserChangedUserID` (system message: new ids added, old kept, old ids still resolve), `TestUserChangedNumber`, `TestPerContactLockSerialises` (two webhooks for the same contact processed concurrently → one contact; advisory lock key parent BSUID > BSUID > phone), `TestUsernameOnlySenderNotDropped` (message with no `from`, `from_user_id` set → stored on a phone-less contact with `@username`), `TestStatusMatchedByRecipientUserID`, `TestBSUIDThenPhoneSameContact` (first BSUID-only, later message with phone + same BSUID → same contact, phone filled in), `TestPhoneThenBSUIDSameContact`.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement `resolveContact`: look up by BSUID (portfolio-scoped), then phone; create or attach identities; always record username/parent; remove the "without a usable sender" drop.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `fix(messaging): never drop username-only senders; match contacts by BSUID`; PR.

### Task 9: Contact merge and number change (A1)

**Files:**
- Create: `apps/backend/internal/modules/contacts/merge.go`
- Modify: `messaging/webhook.go` (`resolveContact` calls merge when BSUID and phone point to two contacts)
- Test: `contacts/merge_integration_test.go`

**Rule (from Chatwoot's experience):** merge automatically **only** when one Meta payload names both identities (e.g. a message with `from` = phone P and `from_user_id` = B, where P and B belong to two of our contacts). Any other conflict — a `user_changed_number` onto a phone another contact already has, or several contacts matching — does **not** merge: clear the stale phone, keep both contacts and create a review item (`contact_identity_conflicts` row shown in the contacts page, "Aynı kişi olabilir") that a team member merges or dismisses.

**Interfaces:**
- Produces: `func (s *Service) Merge(ctx, tx pgx.Tx, tenant, keep, drop uuid.UUID, reason string) error` writing audit action `contact.merged` with the dropped values; `func (s *Service) ChangePhone(ctx, tx, tenant, contact uuid.UUID, newPhone string) error` (old phone kept as identity).

- [ ] **Step 1:** Failing tests: consent — opted-out + unknown → opted-out (`TestMergeKeepsMostRestrictiveConsent`); team-set name wins over profile name; two conversations on the same number fold into one with messages re-pointed, status open if either open, assignee of the most recently active; tags/groups/notes union; custom-field conflict keeps the phone contact's value and the other in the audit entry; `TestBSUIDWithDifferentPhoneIsNumberChange` (no merge, phone updated, old phone identity kept); `TestNumberChangeOntoExistingContactCreatesReviewItem` (no merge, stale phone cleared, conflict row created); `TestManualMergeFromReviewItem`.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement in one transaction.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(contacts): merge contacts that turn out to be the same person`; PR.

### Task 10: Sending to BSUID and phone-less contacts everywhere (A1, outbound + API + UI)

**Files:**
- Modify: `messaging/messaging.go` (build `Message.Recipient` when no phone; pass `messaging_account_id` when the webhook told us one), `whatsapp/errors.go` (`131062` permanent), campaigns preflight, template composer checks
- Modify: `packages/openapi/openapi.yaml` (contact shapes: `wa_user_id`, `wa_username`; `phone_e164` documented as possibly empty), outgoing webhook payloads, exports
- Modify: web and mobile contact/inbox display (`@username` or "WhatsApp kullanıcısı"), search by username
- Test: `messaging/bsuid_send_integration_test.go`, `campaigns/preflight_test.go`

**Interfaces:**
- Consumes: Tasks 7–9.

- [ ] **Step 1:** Failing tests: phone-less contact → Meta request has `recipient`, no `to`; `131062` → message failed with B3 explanation, no account flag; authentication template (one-tap/zero-tap/copy-code) to a phone-less contact rejected in preflight and composer; API returns `phone_e164: ""` plus `wa_user_id` and `wa_username`; search `@ayse` finds the contact.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS; `make api-check mobile-api-check api-docs-check` pass.
- [ ] **Step 5:** Commit `feat(messaging): send to and show WhatsApp users without a phone number`; PR.

### Task 11: Disconnected state (A2)

**Files:**
- Create: `apps/backend/migrations/00112_account_disconnected.sql` (status `disconnected`, `disconnect_reason text`, `disconnected_at timestamptz`; campaign pause reason `channel_disconnected`)
- Modify: `messaging/signals.go` (`PARTNER_REMOVED`, `PARTNER_APP_UNINSTALLED`, `ACCOUNT_OFFBOARDED`, `ACCOUNT_RECONNECTED`), `messaging/messaging.go` send path (`Classify` → `AccountProblem` for token-gone codes 190, 0, 10, 200-299 sets disconnected), outbox send worker (hold jobs while disconnected), public API/partner send handlers (fail fast + credit refund), `campaigns` (pause with reason), inbox banner (web + mobile), owner notification
- Test: `channels/disconnect_integration_test.go`, `partners/refund_integration_test.go`

**Interfaces:**
- Produces: `func (s *Service) MarkDisconnected(ctx, tx, accountID uuid.UUID, reason string) error`, `func (s *Service) MarkReconnected(ctx, tx, accountID uuid.UUID) error`; API error code `channel_disconnected` (HTTP 409) for API/partner sends.

- [ ] **Step 1:** Failing tests: each `account_update` event above sets the right state/reason; a single send error 190 only counts, the **second** within 24 h → disconnected (`TestTwo190sDisconnect`); inbound webhooks for a disconnected account are still stored and shown (`TestInboundAcceptedWhileDisconnected`); inbox reply while disconnected → stays queued; API send → 409 `channel_disconnected` and partner credit balance unchanged; running campaign → paused with `channel_disconnected`; one owner notification per disconnect.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(channels): disconnected state that pauses sending safely`; PR.

### Task 12: Reconnect and campaign auto-resume (A2)

**Files:**
- Modify: web channel page (Reconnect button → Embedded Signup with the account's WABA; manual accounts → token form), `channels/onboarding.go` (claim path for an existing TP account calls `MarkReconnected` after `SetTechProviderAccountToken`), `campaigns` resume logic, notifications
- Test: `campaigns/resume_integration_test.go`, `channels/reconnect_integration_test.go`

**Interfaces:**
- Consumes: Task 11 `MarkReconnected`.
- Produces: `func (s *campaigns.Service) ResumeAfterReconnect(ctx, accountID uuid.UUID) error`.

- [ ] **Step 1:** Failing tests: re-running onboarding for the same WABA stores the new token and returns the account to `active`; reconnect that returns a different phone number is refused with a B3 explanation; reconnect onto a different WABA clears cached template/business tokens; no health check runs in the first 10 minutes after reconnect; queued inbox replies go out; `TestCampaignResumesRemainingRecipientsOnly` (campaign of 10, 4 sent, disconnect, reconnect → exactly 6 more sends, none duplicated); manually paused campaign stays paused; campaign whose end time passed → `ended_while_disconnected` with the not-sent list; during quiet hours → resumes when they end; owner notified on resume.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(channels): reconnect without deleting and resume paused campaigns`; PR.

### Task 13: Coexistence onboarding, sync steps and 20 mps cap (A3)

**Files:**
- Create: `apps/backend/migrations/00113_coexistence.sql` (`phone_numbers.coexistence bool`, `is_on_biz_app bool`, `throughput_cap_mps int null`; `meta_onboardings` sync request ids/timestamps; platform flag `coexistence_enabled`)
- Modify: `apps/web/src/lib/embedded-signup.ts` + `settings/meta/tech-provider.tsx` (accept `finish_app` when the flag is on, send `coexistence: true`), `channels/onboarding.go` (steps for coexistence: exchange → claim → subscribe → sync_contacts → sync_history → finish; no register), new watchdog job `TypeSMBSyncWatchdog`, `messaging/throttle.go` `CeilingFor` (min of Meta value and `throughput_cap_mps`; Meta syncs do not touch the cap), `channels/techprovider.go` setup test (webhook fields `account_update`, `history`, `smb_app_state_sync`, `smb_message_echoes` subscribed), campaign preflight/forecast (20 mps + warning)
- Test: `channels/coexistence_onboarding_integration_test.go`, `messaging/throttle_integration_test.go`

**Interfaces:**
- Consumes: `Client.RequestSMBSync` (Task 1), B3 `Explain`.
- Produces: onboarding step names `sync_contacts`, `sync_history`; `phone_numbers.coexistence` read by Tasks 15–16.

- [ ] **Step 1:** Failing tests: FINISH without `phone_number_id` → list WABA numbers: one → use it, several → error with explanation, reconnect → match stored phone (`TestFinishWithoutPhoneNumberID`); register is skipped when the stored coexistence flag is true, or when it is unknown and `is_on_biz_app` is true; subscribing a coexistence number keeps the fields of the WABA's other numbers (union); coexistence onboarding never calls `/register`, calls both syncs once in order and stores request ids; a failed sync retries until 24 h and then raises an attention notice; a second onboarding run never re-requests a done sync; `CeilingFor` returns 20 for a coexistence number even after a Meta sync reports 80; flag off → `finish_app` still rejected.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(channels): connect WhatsApp Business app numbers (coexistence onboarding)`; PR, merge, deploy staging.

### Task 14: Live gate on staging (manual checkpoint)

- [ ] **Step 1:** In the Meta app (developers.facebook.com, app 2577634136080272) confirm the four webhook fields are subscribed; the Task 13 setup test shows them green.
- [ ] **Step 2:** Turn on `coexistence_enabled` for the staging platform only.
- [ ] **Step 3:** The owner connects the test number (Otopoly test number or the one they provide) through Embedded Signup on staging, choosing "connect WhatsApp Business app"; owner does the Meta login themself.
- [ ] **Step 4:** Expected: onboarding reaches `done`, both sync request ids stored, `GET /{pnid}?fields=is_on_biz_app,platform_type` returns `true` / `CLOUD_API` (Meta may answer `NOT_APPLICABLE` for several minutes after signup: poll every minute up to 15 minutes, never mark the account disconnected from this), webhook events for `smb_app_state_sync` and `history` arrive (raw rows in `webhook_events`). If Meta refuses for Turkey: stop, record the error, report to the owner; Tasks 15–16 wait.

### Task 15: Echoes, contacts and history import (A3)

**Files:**
- Create: `apps/backend/migrations/00114_history_import.sql` (`history_chunks` staging table keyed `(tenant_id, phone_number_id, phase, chunk_order)`; `messages.source` and `sent_by` checks extended with `phone`, `history`; `contacts.address_book_name`; tag seed `imported_from_phone`)
- Create: `apps/backend/internal/modules/messaging/coexistence.go`
- Modify: `messaging/webhook.go` `applyChange` (cases `smb_message_echoes`, `smb_app_state_sync`, `history`), stats queries in `queries/app/insight.sql`, `ops.sql`, `whatsapp.sql`, partner usage (exclude `source in ('phone','history')`), automation trigger guard + condition `replied_from_phone`
- Test: `messaging/coexistence_integration_test.go`

**Interfaces:**
- Consumes: Tasks 1, 8, 13.
- Produces: `func (s *Service) applyEchoes(...)`, `applyStateSync(...)`, `stageHistory(...)`, job `TypeHistoryImport` importing staged chunks in `(phase, chunk_order)` order.

- [ ] **Step 1:** Failing tests:
  - `TestEchoWithoutTo` (echo has only `to_user_id`/`to_parent_user_id` → resolved through `resolveContact` to the same contact as that person's inbound messages, no second thread).
  - `TestUnsupported131060Placeholder` (inbound `unsupported` with error 131060 → placeholder message, conversation not empty).
  - `TestEchoStoredOnceAsPhoneMessage` (echo → outbound `source=phone`, status `sent`; same wamid again or a panel-sent wamid echoed → still one row); echo does not change `last_inbound_at`, unread, or trigger automations; `replied_from_phone` condition true afterwards.
  - `TestStateSyncCreatesContactsWithConsentOff` (new address-book entry → contact with marketing and service consent off, tag `imported_from_phone`, `address_book_name` set; existing contact keeps its team-set name; `remove` clears `address_book_name`).
  - `TestHistoryImportOrderedAndClosed` (chunks delivered phase 1 before phase 0 and out of `chunk_order` → imported in order; conversations created closed with real last-message time; no notifications, no unread, no automations, no consent keyword handling; overlapping wamids not duplicated; progress 100 → import marked done).
  - `TestHistoryMediaAttachesLater` (a history message without media id, then a later media webhook for the same message id → media row created and the download job queued).
  - `TestHistoryDeclined` (error 2593109 → import marked `declined`, nothing else breaks).
  - `TestStatsExcludePhoneAndHistory` (usage, cost, campaign and partner counters unchanged by echo/history rows).
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(messaging): messages sent from the phone, address book and chat history for coexistence numbers`; PR.

### Task 16: Coexistence UI, help and docs (A3)

**Files:**
- Modify: coexistence connect screen: notice that the business is the data controller and Messora the processor (link to the DPA), and a required checkbox "Müşterilerimi aydınlattım ve rehberimi ile son 6 ay sohbet geçmişimi aktarmak için hukuki dayanağım var" stored with timestamp and user in the onboarding row; onboarding refuses to start the sync steps without it. Test: `TestCoexistenceRequiresKVKKConfirmation` in `channels/coexistence_onboarding_integration_test.go`.
- Modify: web inbox (message marker "Telefondan gönderildi", channel page import progress from `history` progress and declined note, coexistence badge + 20 mps note, help text: re-link companion devices, disconnect from the phone app under Settings › Account › Business Platform); mobile message bubble marker
- Modify: `packages/openapi/openapi.yaml` (message `source` enum adds `phone`, `history`; phone number `coexistence`, `history_import{status, progress}`)
- Modify: `docs/WHATSAPP.md`, `docs/TECH_PROVIDER.md`, `docs/FEATURE_MATRIX.md` (Embedded Signup present; coexistence, BSUID, reconnect, quick replies, ad data added), `docs/META_SETUP.md` (webhook fields)
- Test: web unit test for the marker/progress components (`node --test`), mobile `jest` for the bubble marker

- [ ] **Step 1:** Failing UI unit tests for marker and progress states (`running 40%`, `done`, `declined`).
- [ ] **Step 2:** Run `npm run test:unit` (web) and `npm test` (mobile) — FAIL.
- [ ] **Step 3:** Implement UI, spec, regenerate types, docs.
- [ ] **Step 4:** PASS; typecheck and lint pass.
- [ ] **Step 5:** Commit `feat(panel): coexistence in the inbox and channel pages; docs`; PR; after merge, staging deploy and turn the flag on for production only with the owner's go-ahead.
