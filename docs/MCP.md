# MCP server

Messora has one [Model Context Protocol](https://modelcontextprotocol.io)
endpoint per workspace address. AI clients such as Claude, ChatGPT, Cursor
or VS Code connect to it, a member allows them on a consent screen, and the
client then works in the workspace **as that member, with exactly the
member's role**. Phase 18 P10; decisions in docs/PHASE-18.md §13.

Code: `apps/backend/internal/modules/mcp` (server, OAuth, tool catalogue),
`apps/backend/internal/platform/apiguard` (`WithDelegate`), migration 00049, panel pages
`apps/web/src/app/oauth/authorize` (consent),
`apps/web/src/app/(panel)/settings/connected-apps`,
`apps/web/src/app/platform-admin/(console)/mcp-connections`; the admin gate
(below): `admin_*.go` in the same module, migration 00108,
`apps/web/src/app/platform-admin/(auth)/oauth/authorize` and
`apps/web/src/app/platform-admin/(console)/admin-mcp`.

## Connecting a client

The address is shown in **Settings → Developer → Connected apps**:

- Workspaces at the shared app host: `https://app.messora.tech/mcp` (the
  token names the workspace, chosen on the consent screen).
- Kurumsal workspaces at their own address: `https://<slug>.messora.tech/mcp`
  or their custom domain.
- Self-hosted: `<PUBLIC_APP_URL>/mcp`.

| Client | Where |
|---|---|
| Claude (claude.ai, Desktop) | Settings → Connectors → Add custom connector → paste the address |
| ChatGPT | Settings → Apps & Connectors → Create (developer mode) → the address, authentication OAuth |
| Cursor | Settings → Tools & MCP → New MCP server, or `.cursor/mcp.json`: `{"mcpServers": {"messora": {"url": "https://app.messora.tech/mcp"}}}` |
| VS Code | Command Palette → "MCP: Add Server" → HTTP → the address |
| Claude Code | `claude mcp add --transport http messora https://app.messora.tech/mcp` |

The client discovers everything else itself: it gets `401` with
`WWW-Authenticate: Bearer resource_metadata="…/.well-known/oauth-protected-resource/mcp"`,
reads the authorization server, registers itself and opens the consent
page in the browser.

## Transport

Streamable HTTP (current protocol versions, official Go SDK
`github.com/modelcontextprotocol/go-sdk` v1.8.0), **stateless** with JSON
responses: every POST is self-contained, so any API replica answers any
request and nothing is kept between requests; GET/DELETE answer 405. Server
→ client requests (sampling, elicitation) are not used.

## OAuth 2.1

| Endpoint | Standard |
|---|---|
| `GET /.well-known/oauth-protected-resource[/mcp]` | RFC 9728 (resource, authorization server, scopes) |
| `GET /.well-known/oauth-authorization-server` | RFC 8414 |
| `POST /oauth/register` | RFC 7591 dynamic client registration (open; 30 per hour per address) |
| `GET /oauth/authorize` | the panel's consent page (sign-in first) |
| `POST /oauth/token` | `authorization_code` (PKCE **S256 only**) and `refresh_token` |
| `POST /oauth/revoke` | RFC 7009 |

- Issuer = the request's origin; the endpoints are served only at workspace
  addresses (the admin host and the marketing domain answer 404). Caddy
  routes these paths to the API (`deployments/caddy/routes.caddy`).
- Clients: `none` (public, the usual for MCP clients), `client_secret_post`
  or `client_secret_basic` (secret returned once, stored as SHA-256).
  Redirect addresses: https anywhere, http only to loopback (any port,
  RFC 8252), or a private app scheme (`cursor://`, `vscode://`); never a
  fragment, `javascript:` or `data:`.
- Codes live 10 minutes and work once; a second use revokes what the first
  one issued. Access tokens live 1 hour, refresh tokens 30 days and rotate
  on every use; a used refresh token presented again revokes every token
  of the connection (audit `mcp.refresh_reuse`).
- Tokens are bound to the workspace and to the MCP address (RFC 8707
  `resource`): a token of `app.` does not work at a Kurumsal address and
  the other way round. Codes and tokens are opaque, stored as SHA-256; the
  value carries its workspace (`mca_<tenant>_<secret>`), so the shared host
  finds it under that workspace's row-level security without a
  cross-tenant lookup.
- The redirect carries `iss` (RFC 9207) and `state`.

### Client ID metadata documents

A client may skip registration and use an https URL as its `client_id`
(Client ID Metadata Documents, as in the MCP authorization spec); the
authorization server metadata says `client_id_metadata_document_supported:
true`. The URL serves the client's metadata as JSON:

- **URL rules:** https, a host and a path; no user info, query, fragment or
  dot segments; at most 500 characters. Registered clients keep their
  generated `mcp_` IDs, so the two never collide.
- **Fetching** (`apps/backend/internal/modules/mcp/metadata.go`): through the SSRF-safe
  client (`safehttp`: https only, public addresses only, checked again on
  the dialled address after DNS resolution), 5 s timeout, 16 KiB cap,
  `application/json` only, **no redirects** (a 3xx is an error).
- **Caching:** per replica (1,000 documents), as `Cache-Control: max-age`
  (minus `Age`) or `Expires` say, between 30 s and 24 h; 5 minutes
  without either; `no-store`/`no-cache` fetch every time. The document is
  read when the consent screen opens and at the decision; the token and
  revocation endpoints use the client row the last fetch stored (the code
  is bound to the redirect address checked at consent).
- **Validation:** the document's `client_id` must equal the URL exactly;
  1–10 `redirect_uris` under the registration rules, and the request's
  `redirect_uri` must be one of them exactly; public clients only
  (`token_endpoint_auth_method` `none` or absent; a `client_secret` is
  refused); the same grant types as registration.
- Grants need a client row, so the client gets one in `oauth_clients`
  with the URL as its `client_id` (migration 00060), refreshed from each
  fetch (`metadata_fetched_at`).
- **Recognition:** a document client is a brand only when **every**
  `redirect_uri` is the brand's own (an https address on its domain or its
  app scheme), so the codes can only go to the brand. Where the document is
  published does not count on its own, and neither does a brand name (not
  even with loopback redirects): a document whose `client_name` claims a
  brand while any redirect goes elsewhere gets the impersonation warning.
  Multi-tenant hosting domains (`n8n.cloud`, `vercel.app`, `netlify.app`,
  `github.io`, `pages.dev`, `herokuapp.com`, … — `MultiTenantSuffixes` in
  `clients.go`) never count as a brand's, since anyone can get a
  sub-domain there and serve a document from a webhook. The consent screen
  shows the
  document's `client_name` and `logo_uri` and the host it came from.

## Consent screen

`/oauth/authorize` shows the client and the workspace side by side:

- **Recognised clients** (Claude, ChatGPT, Cursor, VS Code, Windsurf,
  Gemini, Le Chat, Perplexity, Zed, n8n) get their logo: recognised by a
  redirect address on their own domain or app scheme, or by their name when
  the codes go to the member's own computer (loopback). A client whose name
  claims a brand while its codes go elsewhere is shown generically with a
  warning ("calls itself Claude, but its codes go to …"). Everything else
  is **unverified** with a warning.
- The workspace (switchable to another of the member's workspaces), the
  member, and the requested tool packs: tools per pack for the member's
  role, "read only", "not in your plan", "nothing for your role". Packs can
  be left out; the decision is stored per member and client (approving
  again updates it).
- **Approving again with fewer packs** takes the others away at once, from
  the codes and tokens the app already holds as well: a connection may do
  what is in both its token and its current approval, decided at every
  `/mcp` request and every code exchange and refresh (the answer's `scope`
  says what was given). With nothing left, `/mcp` answers 401
  `invalid_token` and the token endpoint `invalid_grant`, as after a
  disconnect, so the app asks to connect again. Approving with **more**
  packs does not widen a token issued with fewer: the app gets them through
  its new authorization.
  A removed pack that is allowed again later also works again for an old
  token that was not refreshed in between. Two installations with the same
  client id share one approval per member: narrowing one narrows the other.
- Where the browser goes afterwards. Support sessions cannot connect apps;
  without `mcp_server` in the plan the screen says so.

## Tools

Every tool is an API operation (`apps/backend/internal/modules/mcp/tools.go`). The tool
calls it in-process **through the API guard as the member**
(`apiguard.WithDelegate`): the operation's session permissions, plan
features (`x-messora-feature`), schema validation, read-only subscriptions,
and handlers' own rules and audit entries apply exactly as in the panel.
Input schemas are derived from the OpenAPI spec at start-up (a spec change
that breaks a tool fails `NewCatalogue` and the tests). The in-panel AI
assistant (docs/ASSISTANT.md) uses the same catalogue and the same
in-process call (`Service.Invoke`), with the plan's packs and the member's
role but without `mcp_server` or OAuth scopes; its write tools wait for the
member's approval.

A tool is **listed only when**: the plan has `mcp_server` and the tool's
pack, the connection was granted the pack, and the member's role satisfies
the operation's session permissions. The role and the connection's packs are
read at every request, so a change applies immediately.

| Pack (scope) | Feature | Tools |
|---|---|---|
| `contacts` | `mcp_contacts` | search_contacts, get_contact, create_contact, update_contact, tag_contacts, group_contacts, list_tags, create_tag, list_groups, create_group, update_group, list_segments, get_segment, preview_segment, create_segment, list_contact_identity_conflicts, list_contact_notes, add_contact_note; since level 2: list_contact_attribute_keys, list_deleted_contacts, list_contact_consent_history, list_contact_imports, get_contact_import, restore_contacts, set_contact_ai, verify_contact_fields, record_contact_consent, update_tag, update_segment |
| `inbox` | `mcp_inbox` | list_conversations, get_conversation, read_conversation, reply_to_conversation, assign_conversation, close_conversation, reopen_conversation, set_message_auto_reply, list_conversation_notes, add_conversation_note, list_quick_replies, create_quick_reply, update_quick_reply; since level 2: get_quick_reply, count_unread_conversations, list_conversation_assignees, list_conversation_activity, list_conversation_handoffs, list_conversation_ai_sources, list_conversation_ai_drafts, list_contact_cards, get_customer_requests, hand_over_conversations, set_no_reply_needed, set_automatic_replies, hand_off_conversation, take_over_conversation, accept_ai_draft, reject_ai_draft, run_contact_card_action |
| `messaging` | `mcp_messaging` | list_phone_numbers, send_message, get_message; since level 2: list_whatsapp_accounts, check_whatsapp_account, sync_whatsapp_account, set_default_phone_number |
| `templates` | `mcp_templates` | list_templates, list_template_drafts, get_template_draft, create_template_draft, update_template_draft, list_approval_requests, get_approval_request, list_offers, get_offer, create_offer, update_offer; since level 2: get_template, get_template_timeline, get_template_usage, get_template_stats, list_template_tags, get_template_defaults, estimate_template_fee, list_approval_policies, set_template_tags, create_template_tag, update_template_tag, update_template_defaults (assistant only), cancel_approval_request |
| `campaigns` | `mcp_campaigns` | list_campaigns, get_campaign, create_campaign_draft, update_campaign_draft, preflight_campaign, schedule_campaign, pause_campaign, resume_campaign, get_campaign_button_automations, get_campaign_stats, list_campaign_labels, create_campaign_label, assign_campaign_labels, compare_campaigns; since level 2: list_campaign_recipients, get_campaign_queue, compare_campaign_signals, list_campaign_tests, list_campaign_failures, list_campaign_pauses, list_campaign_events, get_campaign_health, get_campaign_breakdown, get_campaigns_breakdown, get_campaign_forecast, get_campaign_protection, forecast_campaign, send_campaign_test, cancel_campaign, unschedule_campaign, update_campaign_settings, set_campaign_resend_plan, preview_campaign_resume, set_campaign_recipient_reaction, set_campaign_reaction_map, update_campaign_label, update_campaign_protection (assistant only), preview_campaign_protection (assistant only) |
| `automations` | `mcp_automations` | list_automations, get_automation, create_automation, update_automation, set_automation_active, list_automation_runs; since level 2: get_automation_run, list_conversation_automation_runs (also needs `inbox`), get_template_button_automations (also needs `templates`), list_extension_automation_points, try_automation, set_template_button_automations |
| `webhooks` | `mcp_webhooks` | list_webhook_event_types, list_webhook_endpoints, get_webhook_endpoint, create_webhook_endpoint, update_webhook_endpoint, test_webhook_endpoint, list_webhook_deliveries; since level 2: redeliver_webhook |
| `library` | `mcp_library` | list_media_assets, get_media_asset; since level 2: get_media_library, list_media_folders, update_library_settings (assistant only), create_media_folder, rename_media_folder, update_media_asset |
| `insights` | `mcp_insights` | search (P5 `/search`), get_overview, get_tag_insights, get_segment_insights, get_group_insights, list_notifications, get_quiet_hours, get_auto_reply_settings, list_meta_rates, get_referrals, list_data_requests, get_data_request; get_partner_usage for providers; since level 2: get_dashboard |
| `market` | `mcp_market` (comes with `mcp`) | list_extensions, get_extension, list_installed_extensions, list_extension_connections, list_extension_states, suggest_extension, get_extension_settings, update_extension_settings; install_extension (ready free content packs only) in the in-panel assistant alone; since level 2: list_extension_people, list_extension_log, retry_extension_log_entry |
| `ai_profiles` | `mcp_ai_profiles` (and `ai_agents`) | list_ai_profiles, get_ai_profile, update_ai_profile, set_conversation_ai_mode (also needs `inbox`); since level 2: create_ai_profile, test_ai_profile |
| `support` | `mcp_support` | get_support_options, list_support_tickets, get_support_ticket, create_support_ticket, reply_to_support_ticket; since level 2: close_support_ticket, reopen_support_ticket |
| `departments` | extension `mcp-departments` (needs `mcp` and `departments`) | list_departments, get_department, create_department, update_department (name, description, assignment_mode, member_cap, business_hours, reopen_rule, reopen_days), set_department_members, get_department_routing, transfer_conversation, take_conversation, list_conversation_transfers (these three also need `inbox`), get_my_status, set_my_status, list_department_presence; since level 2: get_department_settings, list_department_member_candidates, list_sla_policies, get_conversation_sla, get_sla_report, get_presence_report, set_sla_policies, set_template_departments |
| `tickets` | extension `mcp-tickets` (needs `mcp` and `departments-tickets`) | list_tickets, get_ticket, create_ticket, update_ticket, send_ticket_message (also needs `inbox`), add_ticket_note (needs `departments-notes`); since level 2: list_ticket_notes, list_ticket_events, get_ticket_sla, list_conversation_tickets, link_ticket_messages |
| `knowledge` | extension `ai-knowledge` (needs `mcp`) | since level 2: get_knowledge_usage, list_knowledge_profiles, list_knowledge_sources, get_knowledge_source, list_knowledge_documents, get_knowledge_document, update_knowledge_profile, ask_knowledge, create_knowledge_source, preview_knowledge_website, update_knowledge_source, refresh_knowledge_source, create_knowledge_entry, update_knowledge_entry; in the in-panel assistant alone: list_unanswered_questions, suggest_question_groups, merge_unanswered_questions, split_unanswered_question, answer_unanswered_question, list_question_answers (they also need `ai_agents`) |
| `iys` | extension `iys` (needs `mcp`) | since level 2: get_iys_status, list_iys_template_checks, list_iys_reports, get_iys_settings |
| `stores` | `mcp_market` (comes with `mcp`) | since level 2: list_stores, get_store, list_conversation_orders, sync_store |
| `workspace` | `mcp_market` (comes with `mcp`) | since level 2: get_workspace_settings, get_workspace_region, get_consent_settings, get_waiting_alerts, get_email_settings, get_notification_defaults, get_notification_preferences, get_ai_settings, list_ai_settings_editors, get_ai_usage, list_members, list_invitations, list_roles, find_colleagues, ask_colleague, list_colleague_questions and withdraw_colleague_question (assistant only), list_audit_log (assistant only), list_support_access (assistant only), list_failed_jobs, update_workspace_settings (assistant only), update_consent_settings (assistant only), update_quiet_hours (assistant only), update_auto_reply_settings (assistant only), preview_auto_reply_settings (assistant only), update_waiting_alerts (assistant only), update_email_settings (assistant only), update_notification_defaults (assistant only), update_notification_preferences (assistant only), update_ai_settings (assistant only), retry_failed_job (assistant only) |

281 tools in all, 257 for connected apps (install_extension, the six for unanswered questions, the two that read the audit log and Messora support's access, and the 15 that change the workspace's settings are the assistant's only).

**New tools and earlier connections.** A pack may gain tools later. A connected
app does not get them by itself, even when it was granted the pack: a
connection keeps the tools of the level its member approved
(`oauth_grants.tools_level`, migration 00460), and gets the newer ones when the
member approves the app again (connecting it once more). A tool added to the
catalogue carries the level that brought it (`toolDef.Level`,
`ToolsLevel`; `TestNewToolsNeedANewApproval`). The in-panel assistant has no
level: it asks the member before every change. Each addition is in
CHANGELOG.md, and the pack's text on the consent screen (`mcp.categories` in
the panel, `aiApps.packs` in the mobile app) names what is new.

**Market.** The extensions are read as the Market shows them to the member
(extensions.manage). Installing accepts the extension's privacy declaration,
which a connected app's client cannot be made to show, so install_extension
is never listed or callable for a connected app (`toolDef.AssistantOnly`,
checked by `Tool.Allowed`; `TestNewPacksFollowThePlanAndRole`,
`TestMCPNewPacks`): the member installs from the Market, or asks the in-panel
assistant. There it installs **free** extensions only: the operation itself
does not check the price, so the tool does (`toolDef.FreeOnly`,
`Service.Prepare`). It reads the extension as the member before the approval
card; a paid one is refused with `PAID_EXTENSION` and the Market's link
(`details.market_url`), so it never reaches the member as a card and the
installation never runs. A free one's card shows its privacy declaration
(`AssistantPart.extension`, with `market_url` to the full text), and
approving accepts it, as the Market's install button does. A mobile app older
than 1.0.2 cannot show it, so its approval is refused (`UPDATE_REQUIRED`,
docs/ASSISTANT.md). Removing an extension, restoring its items and
connecting a store (credentials) stay in the panel; the extensions' "status"
is list_extension_connections (each connection's health). There is no
enable or disable operation for an extension, so there is no tool for it.
list_extension_states shows each extension's state in the workspace,
suggest_extension gives the Market link to recommend one (it writes
nothing), and get_extension_settings / update_extension_settings read and
change an installed extension's settings except the sensitive ones
(`EXTENSION_SETTING_SENSITIVE`; docs/EXTENSIONS.md §15.2.1).

**Error codes of the tools.** Besides the API's own codes, a tool call can
answer: `PAID_EXTENSION` (install_extension for a paid extension; details
`market_url`), `EXTENSION_UNREADABLE` (the extension could not be read before
installing), `UNKNOWN_TOOL` (a tool the member or the connection does not
have) and, on the assistant's approval request, `UPDATE_REQUIRED` (a mobile
app too old to show a privacy declaration, or a mobile session whose version
is unknown; details `market_url`) and `PRIVACY_DECLARATION_CHANGED` (the
call accepts another declaration than the card showed; the call does not
run).

**AI profiles.** The tools need the plan's `ai_agents` too (`toolDef.Needs`):
the operations do not carry the feature, because the panel lists a
downgraded workspace's profiles so they can be removed. update_ai_profile
replaces the whole configuration (`PUT`): its description tells the model to
read the profile first and send every field. set_conversation_ai_mode hands a
conversation to the AI or takes it back; it answers with the conversation, so
a connected app also needs `inbox`. Deleting a profile stays in the panel.

**Departments.** The Departmanlar package's pack comes with its own
extension (`mcp-departments`), not a plan feature: it is in the plan while
that extension is active. The external classifier (its URL, secret, test
call and call log), the routing rules, the setup, archiving, the default
department and the company-wide settings are never tools
(`TestSensitiveDepartmentOpsNeverTools`). The tickets pack comes with
`mcp-tickets` the same way (`TestTicketPackTools`).

**Support.** The workspace's own tickets with Messora's support team, as
every member sees them in the panel (no permission; replying needs the
ticket's creator or support.manage, as in the panel). Internal notes of the
support team are never part of a ticket, and the support team's side
(`/platform/support/*`) is never a tool. Rating and files
stay in the panel; tickets get no attachments through a tool. An AI client
(a connected app or the assistant) reads no member's e-mail in a ticket (the
creator's, and the one stored with the ticket's context), and the support
team's replies are signed "Messora", without the agent's name or id, and
system events (a status, priority or category change, a merge) name nobody;
the panel keeps the full view (`TestTicketsForAIClients`, `TestMCPNewPacks`).
Reading a ticket through a tool marks its replies read for its creator, as in
the panel.

The consent screen marks a pack "not in your plan" when the plan opens none
of its tools: AI profiles on a plan without AI agents
(`TestConsentPackNotInPlanWithoutItsTools`). The assistant checks a tool's
own pack in the plan but not the packs of `AlsoNeeds`: those protect what a
third-party app sees, and the member reads the same data in the panel.

**Partners, referrals and privacy requests.** Four reads in `insights`.
get_partner_usage is the provider programme's usage report
(`getPartnerUsage`, partner.read): what the sub-customers sent and spent,
and each one's credit balance now. Its operation carries the `partner`
feature, which only a provider's workspace has (admitted by application), so
every other workspace neither lists nor calls it, in connected apps and in
the assistant alike. It answers in JSON only (no `format`: the CSV is an
export). Granting, adjusting or buying credits and the rest of the Partner
API are never tools (`TestPartnerReferralAndPrivacyReads`,
`TestCatalogueExcludesCriticalOperations`). get_referrals is the referral
programme as Settings shows it (settings.read): the code and link, the
invited companies (names masked), their status and the rewards. Its first
read creates the workspace's referral code, as the panel's first view does
(no approval: it changes nothing else).
list_data_requests and get_data_request read the company's export,
anonymization and deletion requests with their status and timeline
(privacy.manage, the owner). The privacy module lets a member's AI client
read them (`privacy.reader`); requesting, cancelling, the export's download
and its ZIP password stay with the person in the panel (`privacy.member`
refuses connected apps and the assistant there). The answer holds no member's e-mail: the requester is named only (the
e-mail is empty), and an actor whose name is an e-mail (a member without a
name) has none. A platform admin who decided the request reads as
"Messora" (`privacy.forAIClient`). It never holds the file key, a link, the
ZIP password or the requester's address
(`TestMCPPartnerReferralAndPrivacyReads`). The panel and the platform keep
the full view.

**Settings, team and audit log.** A connected app only reads the `workspace` pack:
the tools that change settings are the in-panel assistant's, whose card shows
each value before it is saved; two-factor and session rules are no tool's
(update_workspace_settings). A tool's
answer leaves out what an AI client must not hold (`toolDef.Hide`): members'
e-mail addresses (list_members, list_invitations, list_ai_settings_editors,
list_support_access, list_extension_people), network addresses in the audit
log, a new webhook's signing secret, and İYS credentials with their hint and the webhook address.
`TestAnswersHoldNoSecrets` walks every added answer's schema for such fields.
Roles, members and invitations are changed by a person in the panel.

**The declaration covers what leaves.** What a connected app can receive is in
the privacy declaration of the pack's extension, and in MCP's own for the packs
that come with it (`extensions/mcp*/privacy.yaml`, in six languages; an existing
connection gets the new tools only after a new approval).
`TestConnectedAppsGetOnlyDeclaredData` reads the response schema of every tool a
connected app may call: `testdata/schema_data.txt` says what data each schema
holds, and data the declaration does not name fails the test, as does a schema
nobody classified. Then declare it (a new version of the extension), hide the
field, or make the tool `AssistantOnly`. The audit log is never declared and
never leaves (`TestAuditLogNeverLeavesForConnectedApps`).

**Tools that need more than their pack.** The insights of a tag, a segment
and a group (get_tag_insights, get_segment_insights, get_group_insights) name
the campaigns that reached the audience, with their results, and the most
active contacts, with names, phone numbers and usernames. They stay in
`insights`, and a connected app gets them only when it was also granted
`contacts` and `campaigns` and the plan includes both (`toolDef.AlsoNeeds`,
checked by `Tool.Allowed` when tools are listed and called;
`TestAudienceInsightsNeedTheirPacks`). The in-panel assistant and the
member's own pages have no packs and are not affected. The consent screen
counts such a tool under its own pack only while the other packs are
ticked: `MCPCategoryInfo.together` names how many of `tools` need which
other packs.

Other tools hold another pack's data in a smaller way and are left as they
are for now: a campaign's draft, check and results name its template and
audience; a conversation names its contact; get_overview names the
campaigns sending and conversations waiting; list_automation_runs shows the
contact's phone and username; preflight_campaign and preview_segment sample
contacts or count them.

Most tools that do not read are POST, PUT or PATCH and change something. Two
only check without saving: preview_segment and preflight_campaign
(`toolDef.Dry`, whose operation must allow read-only workspaces). They are
announced with `readOnlyHint: true`, the assistant does not call them a
change, and the consent screen counts them as reading; in the assistant they
still wait for the member's approval like every other non-GET tool. The
operation mark `x-messora-read-only: allow` alone does not decide it: it
also lets an expired workspace close a conversation or pause a campaign.

**Meta's prices.** `GET /settings/meta-rates` takes optional `country`,
`market`, `category`, `currency` and `current` filters; without them it
answers the whole card as before. list_meta_rates sends `current=true`
unless told otherwise and needs `country` (a call without it is refused):
the whole card is longer than one answer. One country's prices are about 15
rows per currency (volume tiers), so with five or more imported currencies and
no `currency` the answer can still pass the assistant's 24,000-character cut
and arrive shortened; the description asks for the currency when known.

A submitted template (`createTemplate`), merging two contacts that may be the
same person and keeping them apart stay a member's own decision in the panel.
The assistant also answers in the mobile app, whose sessions may call only
`x-mobile` operations, so a new tool's operation needs that mark
(`TestToolsWorkInTheMobileApp`; webhooks are not part of the app).

`search` answers from several packs at once, so it follows them: a connection
finds a type of record only when it was granted the pack whose tools show the
same records. Help articles have no tool of their own and go with `insights`.
Members are in no pack: no connection finds them, and `not_granted` never
names them.

| Pack | Types `search` may return |
|---|---|
| `contacts` | contacts, groups, segments, tags |
| `inbox` | conversations, messages, quick replies |
| `messaging` | phone numbers |
| `templates` | templates, offers |
| `campaigns` | campaigns |
| `automations` | automations |
| `webhooks` | webhook endpoints |
| `library` | media library files |
| `insights` | help articles |
| `market` | extensions of the Market |
| `ai_profiles` | AI profiles |
| `support` | support tickets |
| none | members: never found |

The answer names the types left out in `not_granted`: nothing found does not
mean that nothing exists. Until December 2026 `insights` alone searched
everything the member could read. Existing connections find less since then;
connecting the app again and allowing the missing packs brings the types
back. A new type of search result needs a pack, or `noPack`, in
`internal/modules/search/service.go`
(`TestKindsFollowTheConnectionsPacks`).

`list_notifications` follows the packs in the same way, because a
notification quotes what it is about (the text of a message, a contact's
name): inbox, contacts, campaigns and automations notifications need the pack
of that name, WhatsApp account notifications `messaging`, support ticket
notifications `support`. Notifications about payments, the plan and sign-ins
never reach a connected app;
the in-panel assistant reads an allow list that leaves out payments, the plan
and sign-ins, so a new category stays hidden until it is placed.
`unread_count` counts only what is listed. A new notification category needs
a place in `categoryPack` (`internal/modules/notify/api.go`,
`TestNotificationsAnAIHelperReads`).

**Never tools** (critical operations, docs/PHASE-18.md §2): deleting
anything (the workspace, contacts, campaigns …), ownership, members, roles
and invitations, API keys and sessions, billing, payments and the plan,
security and two-factor settings, workspace settings (reading them by
exact path aside; mail server credentials are not read either), data exports and imports, rotating
secrets, buying, granting or adjusting credits (partners', the platform's),
installing a paid extension. `TestCatalogueExcludesCriticalOperations` keeps
the catalogue that way; bulk tools accept ids (≤ 1000), never a filter.

Results are the operation's `data` (plus `next_cursor`/`total`) as JSON
text and structured content; errors are tool errors with the API's code and
message, so the model can correct itself. Results are cut at 200 KB, with a
note to ask for fewer items; answers over 800 KB are refused
(`RESULT_TOO_LARGE`). The in-panel assistant cuts a result at 24,000
characters and reads on in it (docs/ASSISTANT.md, "Long results").

## Limits and idempotency

- Each connection has an API key's budget of its own
  (`api_key_requests_per_minute` of the plan, key `rl:api:mcp:<connection>`)
  and its tool calls count toward the monthly API quota
  (`api_calls_per_month`). `/mcp` itself is additionally limited to twice
  that per minute.
- Tools whose operation takes `Idempotency-Key` have an optional
  `idempotency_key` argument: the same key within 24 hours returns the first
  result (stored per connection).

## Audit

- Every change a tool makes is recorded as the member, with
  `audit_logs.via = 'mcp'` and `via_client` = the app's name (the audit log
  page shows "via Claude (MCP)"), and each changing tool call additionally
  as `mcp.tool_call` (tool, operation, status, target).
- `mcp.connection_create`, `mcp.connection_revoke`, `mcp.refresh_reuse`;
  the platform panel's revocation also as `platform.mcp_connection_revoke`.

## Connected apps

- **Settings → Developer → Connected apps** (every member): the address,
  how to connect each client, the plan's packs with the member's tool
  counts, and the member's connections (access, last use, calls) with
  **Disconnect**. Members with `api_keys.manage` also see and disconnect
  every member's ("All members"). A new password, a changed e-mail address
  and a disabled account disconnect every app of the person.
- **Platform admin → MCP connections** (`/mcp-connections`; `/mcp` itself is the MCP endpoint on every host): every workspace's connections
  (filters, search, CSV), live connections, companies, tool calls; disconnect.
- API: `GET /mcp/info`, `GET /mcp/connections?scope=mine|workspace`,
  `DELETE /mcp/connections/{id}`, `GET /platform/mcp/connections`,
  `DELETE /platform/mcp/connections/{id}`; the consent page uses
  `POST /oauth/consent/preview` and `POST /oauth/consent`. Panel only (not
  in the public API reference).

## Plans

`mcp_server` (Integrations) and the twelve packs (group "MCP tool packs") are
plan features like any other, edited in the platform panel's plan editor.
Migration 00049 gives Growth `mcp_server` with contacts, inbox, messaging,
templates, library and insights; Pro and Enterprise every pack; Starter
none. Migration 00125 adds `mcp_market` and `mcp_support` to every plan with
`ai_assistant`, and `mcp_ai_profiles` to every plan with `ai_agents`. The
built-in default plan (self-hosted without plans) has everything.

## Admin gate

A second MCP endpoint for **platform admins**, at the admin host
(`https://admin.<base>/mcp`), with its own authorization server at the same
host (`/.well-known/oauth-protected-resource/mcp`,
`/.well-known/oauth-authorization-server`, `/oauth/register`,
`/oauth/token`, `/oauth/revoke`; consent at `/oauth/authorize`, the admin
panel's page). Design: docs/superpowers/specs/2026-12-13-admin-mcp-gate-design.md.

- **Who:** every active platform admin with two-factor authentication. Role,
  status and 2FA are checked on every request. Losing the role, the active
  account, the password (changed, reset or a reset forced) or the confirmed
  authenticator ends every admin gate connection of that admin for good (a
  trigger on `users`): getting them back never revives one. Allowing an app
  again ends what it held before (tokens, unused codes) and keeps the one
  "connected" entry.
- **Tokens:** `mpa_` access (1 h), `mpr_` refresh (7 days, rotated, a reused
  one ends the connection), `mpc_` codes; one scope, `admin`; the resource
  must be the admin host's `/mcp`. Workspace tokens are refused at the admin
  gate and admin tokens at workspaces and on the API. Tables
  `platform_oauth_grants|codes|tokens` (migration 00108); clients are shared
  with the workspace gate (`oauth_clients`).
- **Tools (40),** each an existing `/platform/...` operation called
  in-process as the admin (`apiguard.WithDelegate`: a platform delegate only
  reaches platform operations):

  | Group | Read | Write |
  | --- | --- | --- |
  | Errors | list_errors, get_error | update_error |
  | Mobile app | list_mobile_errors, get_mobile_error, get_mobile_versions, get_mobile_version_impact, list_mobile_source_maps | update_mobile_error |
  | Support | list_tickets, get_ticket, list_canned_responses, list_support_admins, list_feedback, list_feedback_answers, get_feedback_stats, list_feedback_publications | update_ticket, reply_to_ticket, update_feedback, convert_feedback_to_ticket |
  | Companies | list_companies, get_company, get_company_insight, list_users, get_user | — |
  | System | get_system_health, list_failed_jobs, list_status_incidents | — |
  | Google | get_analytics, get_analytics_realtime, get_search_console, get_search_query, get_search_page, get_conversions, get_index_status, list_sitemaps, get_tags, get_google_sync_status, get_acquisition | — |

  `reply_to_ticket` sends the reply to the customer at once (no draft step);
  attachments are not offered. Billing, payments, revenue (the overview), plans, admin accounts,
  settings and Google's quota-spending `refresh` are never tools.
- **Limits:** 120 calls a minute per access token, counted before the token
  is looked up, and 120 per connection.
- **Step-up:** operations that ask for a fresh TOTP code carry
  `x-messora-step-up: true` in the spec; a catalogue refuses to build a tool
  on one.
- **Audit:** every call, reads and failures included, as
  `platform.admin_mcp_tool_call` (tool, operation, status, target) in the
  platform audit log with `via = 'mcp'` and `via_client`; platform actions
  the tools cause carry the same marker. Copies written to a company's own
  audit log stay plain. Also `platform.admin_mcp_connection_create`,
  `platform.admin_mcp_connection_revoke`, `platform.admin_mcp_refresh_reuse`.
- **Panel:** Platform admin → **Admin MCP** (`/admin-mcp`): the address, the
  tools, every admin's connections with **Disconnect**. API (admin host):
  `GET /platform/admin-mcp/info`, `GET /platform/admin-mcp/connections`,
  `DELETE /platform/admin-mcp/connections/{id}`,
  `POST /platform/oauth/consent/preview`, `POST /platform/oauth/consent`.

## Adding a module

A new module (a page, an API tag) must reach the palette, the search and the
assistant, or say why not. Go through this list:

1. **Palette page:** add the page to `NAV` (`apps/web/src/lib/navigation.ts`)
   or `SETTINGS_ITEMS` (`settings-nav.ts`). A page that should not be listed
   goes into `PALETTE_EXCLUDED` in `apps/web/src/lib/palette-guard.test.ts`, with
   the reason.
2. **Search kind:** records people look for by name get a kind in the search
   module (rules, loader, hit URL, a section label in all locales).
3. **Quick action:** the one or two things people start from the palette
   (create, open) go to the quick actions in
   `apps/backend/internal/modules/search/service.go`, with the permission and
   plan feature of the operation, and a `quick.*` label in every locale
   (`apps/web/src/i18n/messages/*/search.ts`).
4. **MCP pack:** add tools to a pack in `tools.go` for the operations the
   assistant may use. Never tools: deletes, members and roles, API keys and
   sessions, billing and payments, security, workspace settings writes,
   exports. Every new operation a member can call, with a tool or without,
   gets a row in docs/ASSISTANT.md, "Every panel operation": its tool, the
   tool that is planned, or the reason it stays with a person.
5. **Docs:** this page's tool list, the help article about search, and
   `docs/FEATURE_MATRIX.md`.

Two tests keep the list honest: `TestEveryPanelOperationIsInTheInventory`
(Go) and `palette-guard.test.ts` (web). They fail when an operation or a page
is neither covered nor excluded with a reason.

## Not (yet)

- The client credentials grant; MCP resources, prompts and server → client requests.
