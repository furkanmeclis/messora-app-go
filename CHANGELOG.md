# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Ora's chats have a look, and its cards ask the thing itself** (docs/ASSISTANT.md
  "What the member sees"): Ora gives a chat an icon, a colour and four names to choose
  from, without extra credits; the member's own choice always wins. The approval card
  says who is affected and what happens, a campaign's people, cost and time stand out,
  and a decided card or answered question is one line. Shortcuts for approving,
  declining and answering; what cannot be undone asks twice. Panel only, six languages.
  API `POST /assistant/threads/{threadId}/suggestions`; migration `00503`.
- **Reviews of the team's answers** (docs/ANSWER_REVIEWS.md), off by default: the AI
  says about single answers whether they covered the question, whether the tone fits and
  whether they contradict the approved knowledge base, each with its reason and the
  conversation. No score, rank or comparison of people. Members read their own reviews
  first and can disagree; a person decides, and an accepted objection removes the review.
  Managers see topics without names after a second switch. The platform's switch and the
  company's are both off, and a company in Europe needs a permit besides; while one is
  missing the AI is not called. Reviews go after 90 days. The text for the team is a
  draft: not to be switched on before legal advice. Panel and app, six languages. API
  `/answer-reviews`, `/platform/answer-reviews`; migrations `00500`–`00502`; permission
  `answer_reviews.decide`; notifications `answer_review.on`, `answer_review.objection`
  and `answer_review.decided`.
- **Ora asks a colleague** (docs/ASSISTANT.md "Asking a colleague"): "ask Mehmet when
  it arrives" sends the member's own words, after their approval, and the answer comes
  back to the same chat. The colleague gets a badge and a card that never opens by
  itself, or a notification when they are away; they answer, say that they do not know
  or name somebody else. One reminder, then the asker hears that no answer came. A
  colleague who may not see a customer gets nothing about them. Only the two see a
  question; everybody can switch these questions off. Panel and app, six languages. API
  `/colleagues`, `/colleague-questions`; migration `00491`; notifications
  `assistant.colleague_question` and `assistant.colleague_answer`.
- **Member status for every workspace** (docs/PRESENCE.md): available, busy, on a break
  and offline no longer need the Departmanlar extension. The status follows real use:
  whoever uses the panel or the app is not offline, and is available again when they
  come back; a break or busy they chose stays. In Departments mode the assignment rules
  are the same, and a returning member gets conversations again without setting their
  status. Migration `00490`.
- **Ora's own work** (docs/ASSISTANT.md "Ora's own work"), nothing on by default: a member
  adds a summary of the night, suggestions for the AI profiles or a job in their own words,
  on the page or in the chat, with days, time, time zone and about how many AI credits it
  uses. The summary's figures are counted and open their lists; on a quiet day there is
  none. A job works with the member's role, and a change still waits for approval. It stops
  first when credits run low, has a line of its own in the usage, and stops after three
  failures or a lost role. API `/assistant/routines`, notifications `routine.*`,
  migrations `00480`–`00482`.
- **Suggestions for the AI profiles** (docs/ASSISTANT.md): from questions the AI could not
  answer and the team's own replies, with the conversations behind them. A person applies,
  edits, declines or takes back. API `/ai/profile-suggestions`, migration `00484`.
- **Ora's memory and greeting** (docs/ASSISTANT.md), both off by default: Ora keeps a
  member's preferences across chats after asking, never customers' data, passwords or
  health; only the member reads, corrects and deletes them. After a break of 30 minutes
  it names what is open, each once a day. API `/assistant/personal`,
  `/assistant/memories`, `/assistant/greeting`, migration `00483`.
- **The AI asks the team** (docs/AI.md "Ask the team"), off by default for every AI
  profile: when it does not know an answer, everybody who can answer the customer gets
  a card in the panel and the app, and a notification. One person takes it for five
  minutes; the answer goes to the customer word for word and the AI keeps the
  conversation. After ten minutes without one the usual handoff follows. A suggestion
  shows only with its source in the knowledge base. Afterwards the same answer can go
  to other customers who asked the same, chosen one by one, and into the knowledge
  base. Owners, admins and managers see how it goes. API `/team-questions`, migration
  `00472`, notification `assistant.team_question`.
- **The app no longer answers a customer twice**: like the panel, it says which message the
  writer saw last. When a colleague wrote in the meantime the message waits, and a tap
  sends it anyway.
- **Unanswered questions as a team's list** (docs/KNOWLEDGE.md §11): questions that
  may ask the same are suggested side by side; a person joins them and can undo it.
  Closing as not needed and opening again, filters, and the AI profile that could not
  answer. An answer is shown with a warning for prices, dates and personal data before
  it is added. Agents can answer too (new permission `knowledge.answer`); without
  `knowledge.manage` an answer waits for approval. The new tab "Answers given" says who
  wrote and approved each answer and in how many conversations the AI used it. In the
  panel, the mobile app (list, answer, approval) and as tools of the AI assistant. No
  message goes to a customer. API: `GET /knowledge/questions` filters by `status`, `q`
  and `profile_id` and tells more about each question.
- **Feedback in Ora's chat** (docs/SUPPORT.md): once Ora finished something, the
  feedback invitation may come as a small card under the answer, in the panel and
  the app, by the same rules and without AI credits.
- **The team hears at once when the AI hands a customer over** (docs/NOTIFICATIONS.md
  "Customers who wait"): a lasting notification with the reason, also as push, to
  everybody who can see and answer the conversation; a reminder after an hour, and a
  last warning two hours before the 24-hour window of a waiting customer closes, now
  without an extension. On a busy day they are one notification that rings at most
  every 15 minutes with the number of customers who wait at that moment, also for
  "nobody has taken it" and "waited too long"; it corrects itself when somebody takes
  or answers one. After a person's quiet hours one push sums up who still waits. All
  of it follows the company's "nobody has taken the conversation" switch. New kind
  `conversation.ai_handoff`; migrations `00430` and `00431`.
- **"Waiting for a person" one click away** in the panel's inbox and the app, with its
  number, the longest wait first and what is left of the 24-hour window. API:
  `waiting_human` in `GET /conversations/unread-count`.
- **Feedback engine** (docs/SUPPORT.md "Feedback engine"), off until the platform
  admin turns it on: short forms about a feature, about what a member used and did
  not use lately, and about Messora as a whole, in six languages. A small
  invitation asks first, at most once a day and as often as the person chose
  (every day, week, month or never); the form stands beside the page and keeps
  what was written. Members may allow an answer, and managers the company's name,
  to be published on the website, and take that back. Only Messora sees the
  answers. Admin panel: answers with averages, texts for the website, question
  texts; three read tools for the admin MCP gate. In the panel and the app. API:
  `/feedback*`, `/platform/feedback/*`; `POST /support/feedback` is unchanged.
- **The assistant reads every module** (docs/ASSISTANT.md "Every panel
  operation"): 81 new reading tools. New areas: the knowledge base, stores and
  orders, İYS, and the workspace (settings, members and roles, AI usage, the
  audit log, failed jobs); more in contacts, inbox, templates, campaigns,
  automations, the library, the Market, departments and tickets. Members' e-mail
  addresses and credentials are never in an answer. Connected apps get the new
  tools only when a member approves the app again.
- **The assistant does what the panel does, after your approval**: 69 new
  changing tools, among them consent, cancelling and testing campaigns, handing
  over conversations, the knowledge base, tags, the library, AI profiles and the
  workspace's settings. Deleting, members and roles, security, payment and
  credentials stay with a person. Only the in-panel assistant changes settings,
  never a connected app.
- **The assistant answers questions about many customers at once**
  (docs/ASSISTANT.md "Questions about customers"): which sector, tag or kind of
  customer a period's campaigns did well or badly with (`GET
  /campaigns/breakdown`), and what customers asked for most (`GET
  /conversations/requests`: buttons they tapped, why a person took over, the
  needs noted then), only from conversations the member may read.
- **Approval cards say everything in the member's words** (docs/ASSISTANT.md
  "What cannot be undone"): sending an AI draft shows its whole text, records are
  named instead of shown by id, fixed words ("opted_out") are said in six
  languages, and cancelling a campaign that has not started says how many people
  it would have reached. Starting or scheduling a campaign shows the panel's
  estimate of what Meta charges. The consent screen for connected apps names what the
  packs can change.
- **MCP's privacy declarations name everything a connected app can read**, in six
  languages: orders, members and roles, İYS, the knowledge base, workspace
  settings and what the packs' tools return. The audit log never goes to a
  connected app, only the in-panel assistant reads it. The signing secret of a
  webhook an AI client creates is no longer in its answer: make a new one in the
  panel and copy it.
- **Long answers of the assistant no longer end in the middle** (docs/ASSISTANT.md
  "Long answers"): an answer that reaches the length limit goes on by itself, and
  one that is still not finished says so in your language. An action that was cut
  while it was written never runs and is never put up for approval. Stopping an
  answer keeps what was written.
- **The assistant reads long results to the end** (docs/ASSISTANT.md "Long
  results"): a template or a list that was cut says so, and the assistant reads
  on instead of answering from the first part.
- **The assistant gets the tools that fit the question** (docs/ASSISTANT.md
  "Which tools a question gets") instead of the whole catalogue, which costs
  fewer AI credits; it loads the others itself when it needs them.
- **Ora: files** (docs/ASSISTANT.md): give Ora pictures, PDF, Word,
  Excel, CSV and text files (choose, drag and drop, or paste) and ask about them; it
  names the page or row, and says when a file or a part of it was not read. API:
  `/assistant/files`, `file_ids` of a message, the part type `file`,
  `AssistantInfo.reads_images`.
- **Ora: Excel and PDF files** with your company's logo and name. The rows,
  sums and averages come from your workspace's data, never from the model's text.
  Large files are finished in the background with a notification; each can be
  downloaded for 7 days, only by who asked for it, and needs the usual export
  permission.
- **Ora’s files in the mobile app**: add files from the camera, the photo library
  or the phone's files, and open or save the Excel and PDF files the assistant
  prepared.
- **AI profiles: read customers' files** (docs/AI.md), off by default. Payment
  receipts, identity and health documents always go to a person, and so does a
  file the AI could not read. API: `AIProfile.read_files`.
- **Assistant: charts, tables and questions** (docs/ASSISTANT.md), in the panel
  and the app: the assistant draws line, bar, stacked bar and donut charts and
  tables you sort, search and page, and asks with choices (one, several or
  buttons). The figures come from the tools it ran in the chat, never from the
  model's text; a choice never approves a change. API:
  `AssistantPart.chart`, `table`, `question`,
  `POST /assistant/threads/{threadId}/questions/{questionId}/answer`, the stream
  events `part` and `updated`.
- **Assistant: plain steps.** A step shows its name in your language and how it
  went. What a tool was given and answered is no longer sent to the panel or the
  app (`AssistantPart.args` only while a call waits for approval, `result` never;
  `summary` instead). The approval card names every field and the records it
  touches.
- **ClickFix connection** (docs/CLICKFIX.md): the free ClickFix extension opens the
  WhatsApp numbers you choose to one ClickFix organisation, connected with an
  authorization code and PKCE. Conversations are shared; the connection's key and
  webhooks reach its numbers only, and one number belongs to one organisation at a
  time. New events for connections (`message.sent`, `message.media_stored`,
  `contact.deleted`, `connection.updated`, `connection.revoked`); `message.received`
  also tells the file, the end of the service window and the campaign it answers.
  Who answers automatically (AI, automations) is chosen per number: Messora, ClickFix
  or nobody. An agent of either side who writes pauses both sides' automatic replies
  until they are resumed (`PUT /conversations/{id}/automatic-replies`), or the
  conversation is closed and the customer writes again. The inbox and the app name the
  writer: "ClickFix · Ali". Messages through a connection carry a `sender`.
  The platform admin opens the extension for workspaces. Server settings:
  `CLICKFIX_CLIENT_SECRET`, `CLICKFIX_DEV_CLIENT_SECRET`, `CLICKFIX_DEV_WORKSPACES`.
- **"No reply needed" for many conversations at once** (docs/INBOX.md): for the chosen
  ones or every waiting one that matches the filters, after their number was shown, with
  **Undo** in the notification. Conversations handed over to the team that nobody has
  taken are named and left out unless ticked. API: `POST /conversations/no-reply-needed`
  and `/conversations/no-reply-needed/{batchId}/undo`; migration `00407`.
- **Automatic replies only**, a filter of the waiting list: customers who wrote nothing but
  automatic greetings or away messages since they wait. API: `auto_replies` in
  `GET /conversations`; the filter of the bulk actions also takes `unread`.
- **`messora waiting-cleanup`** (docs/AUTO_REPLIES.md "Older automatic replies") takes
  conversations off the waiting list that only old automatic replies hold there. It counts
  without `--execute`, and `--undo` takes it back.
- **A warning when somebody else answered in the meantime**: a reply can name the
  newest message its writer saw (`if_last_message_id`); it is refused with
  `409 CONVERSATION_ADVANCED` when the customer has been answered since. The inbox
  asks before it sends anyway.
- **AI profiles: natural reply speed** (docs/AI.md), off by default: the AI
  sends its reply after a wait you choose, by the reply's length or at random,
  and can show "typing…" meanwhile. Several messages in a row get one answer; a
  reply that waits is dropped when the customer or your team writes. API:
  `AIProfile.reply_pace` (optional on input).
- **AI profiles: what a handoff adds** (docs/AI.md "Handoff options"), all off
  by default: a message to the customer, a person who becomes responsible, and
  one question back before the AI hands over because it does not know. The AI
  usage page lists why the AI handed over. API: `AIProfile.handoff_options`,
  `AIUsageSummary.escalation_reasons`.
- **Asking to stop in one's own words** (docs/CONSENT.md): "don't write to me any
  more" and its usual forms are recognised in six languages without adding them,
  and pause marketing until a person confirms.
  Requests written before are recorded once, quietly: marketing closes on the
  contact, service templates still go.
- **EasyTrade CRM** (docs/EASYTRADE-CRM.md): an extension for the workspaces the
  platform admin names; nobody else sees it, in the Market or on the website.
  The CRM's customers, appointments, quotations and sales start automations,
  automations and the AI write back, and the customer's record stands beside the
  conversation with note, task and appointment. Its automations come switched off.
- **Extensions that know the customer** (docs/EXTENSIONS.md §13.8), for every
  integration: customer cards in the inbox, choices read live from the other
  system, its people matched to members, field mapping, and a log with "Try
  again" on the extension's page. Connections can use an authorization code with
  PKCE and get a key of the public API that ends with the connection and can
  **never start a campaign**. New permissions `contact_cards.read` and
  `contact_cards.write` (every role with the inbox), AI lookup group `crm`.
- **Campaigns are sent only in the template category you approved**
  (docs/CAMPAIGN_ANALYTICS.md "The template's category"): before a start, a
  planned start, a resume and the later tries the category is read from Meta.
  If it changed, nothing is sent until both categories and estimated costs were
  shown and the new one is confirmed. A running campaign stops by itself when
  Meta moves its template or charges a dearer category, says what it cost so far,
  who is left and what the rest would cost, and notifies the team. Going on as
  marketing applies marketing consent and İYS to everybody left, queued messages
  included. API: `confirmed_category` on start and resume, `Campaign.approved_category`
  and `category_change`, `CampaignResumePreview.cost`; the errors
  `TEMPLATE_CATEGORY_CHANGED` and `TEMPLATE_CATEGORY_UNVERIFIED`. **API and MCP
  clients** must name the new category to go on after such a change.
- **Template buttons start automations** (docs/AUTOMATIONS.md "Template
  buttons"): each quick reply button of a template can have an automation. It
  starts nothing by itself: starting or scheduling a campaign shows which button
  starts which automation and asks whether they run for this campaign. The answer
  and the assignments are kept with the campaign. A tap starts the automation once
  per person and button; the campaign's page counts both. API:
  `/templates/{id}/button-automations`, `/campaigns/{id}/button-automations`,
  `run_button_automations` on start (**left out means no**, for MCP too) and the
  trigger `template_button`.
- **Campaign drafts from another system** (docs/CAMPAIGN_ANALYTICS.md "Drafts
  from another system"): with an API key a CRM adds or updates up to 1,000
  people at once by phone number (`POST /contacts/batch`), creates groups
  (`POST /groups`) and leaves a campaign as a draft with a suggested start
  (`suggested_start_at`), which starts nothing. Members who may start campaigns
  are notified; the panel and the app show which key made the draft and open the
  start screen with the suggested time. The app can now schedule a draft, too.
- **Webhooks `campaign.scheduled`, `campaign.unscheduled` and
  `campaign.started`** (docs/WEBHOOKS.md); every campaign event also carries
  `scheduled_at`.
- **Planning the later tries of a campaign** (docs/CAMPAIGN_ANALYTICS.md
  "Planning the later tries"): the company says when the people Meta put off
  (131049) are tried again: automatically after 24 hours, at a date and time of
  its own, once or twice more, until a last date after which nobody gets a
  message, or not at all. In the panel, the app and the API
  (`PUT /campaigns/{id}/resend-plan`, `Campaign.resend_plan`), once the sending
  is over or already while creating the campaign. Quiet hours, consent, İYS,
  limits, spam protection and pauses apply to the later tries as well.
- **Automatic replies of customers are recognised** (docs/AUTO_REPLIES.md):
  greeting and away messages of the WhatsApp Business app get a label in the
  chat that says why and can be corrected with one click. Settings › Automatic
  replies sets the signals, phrases and sensitivity, per number if needed, with
  a preview of the last 7 days; optionally such messages do not count as unread
  or as campaign replies, notify nobody, start no automation or AI answer, and
  tag the contact. The AI can be asked in unclear cases (off by default, with a
  monthly limit). Also in the API, webhooks (`message.auto_reply`), the MCP
  server and the mobile app.
- **Campaign labels and comparison** (docs/CAMPAIGN_ANALYTICS.md "Labels",
  "Comparison"): label campaigns in any status, filter by labels, and put
  campaigns or labels side by side over the same time after their start. The
  page says what else differs and whether a difference may be chance. The
  comparison and a single campaign's analysis can be exported as PDF, Excel
  and CSV. In the panel, the app, the API, webhooks and MCP.
- **Mark conversations as read in bulk** (docs/INBOX.md): choose several in the
  inbox, or all that match the current filters after seeing how many they are.
  One request (`POST /conversations/read`), the member's own access, live for
  the whole team; customers are sent no read receipts for it.
- **Pictures in the panel load fast** (docs/STORAGE.md "Image previews",
  "Browser caching"): conversations, template previews and forms show a small
  copy (640 px) instead of the original, made the first time it is needed, also
  for older files. The original opens with a click on a customer's photo or in
  the library. The browser keeps a picture for a day, whichever conversation
  shows it, and drops it at sign-out; downloads and exports are never kept.
  Video and audio load when they are scrolled into view and played, library
  videos can be sought, and what a conversation still loads stops when it is
  left. The API's file routes take `preview`.
- **Campaign protection acts on real danger signs** (docs/CAMPAIGN_ANALYTICS.md
  "Spam protection"): Meta's sending limit, account restrictions, a stopped
  template, falling quality and opt-outs after the campaign stop it; messages
  Meta puts off (131049) are a warning unless the company wants them to stop,
  and people who had turned marketing off before (131050) are only counted.
  Stops say the rule, the numbers, the threshold and what to do, compare with
  earlier campaigns, and going on after a danger sign asks for a confirmation.
  New: "Sending health" on the campaign (panel and app) and a preview of the
  settings on the latest campaigns.
- **A campaign's activity in intervals you choose** (docs/CAMPAIGN_ANALYTICS.md
  "Activity over time"): 1, 5, 10 or 30 minutes, hourly, daily or automatic, for
  the first hour, the first 24 hours, everything or a period of your own, per
  interval or cumulative, with failed messages and a table, in the panel and the
  app. Past campaigns have it too. The API's campaign analytics take `interval`,
  `range`, `from` and `to`; `hourly` is unchanged.
- **Template management** (docs/WHATSAPP.md "Keeping templates current"): edit a
  submitted template within Meta's limits, the company's own template tags, a
  page and a side panel per template with its timeline, what uses it and its
  figures, a search through the whole content, and any template as the start of a
  new one, in the panel and the app. Templates are read from Meta every hour, and
  the member who submitted one, owners and admins are told when Meta approves,
  rejects, pauses or disables it, when its quality drops and when its category
  changes. Webhook apps need two more fields: `template_category_update` and
  `message_template_components_update`.
- **Unread conversations in the panel's menu** (docs/INBOX.md): the number next
  to the inbox, a dot when the menu is collapsed, and the number in the browser
  tab's title, live and only for conversations the member may see.
- **Live notifications in the panel's own design** (docs/NOTIFICATIONS.md
  "Toasts"): icon and colour by kind, the customer's initials, several gathered
  in one, and none for the conversation that is open. Success and error
  messages look the same, right under the top bar.
- **Choosing a template** (docs/LIBRARY.md "The file behind a template"): the
  panel's campaigns, inbox, tickets and automations share one picker with
  search, order, category, language and tag filters and a full preview, usable
  from the keyboard. The template's own image, video or document is chosen
  already, also on carousel cards. The API returns `files`, `newest_at` and
  `last_used_at` for templates. The app has the same order, tags, search and
  file in every template list. Files uploaded as template examples now always
  go to the library.
- **Consent to the contracts with every order** (docs/BILLING.md "Contract
  consent"): plans, AI credit packs, paid extensions and card payments show the
  order, the pre-contract information form and the distance sales agreement and
  need a box ticked. The accepted texts are recorded, e-mailed to the buyer as
  PDF and shown to platform admins.
- **Ended workspaces are deleted after 30 days, once an admin approves**
  (docs/PURGE.md "Ended workspaces"): owners are warned by e-mail 14 and 3 days
  before and see the date on the billing page, buying a plan cancels it, and
  the admin panel lists what is due. Each deletion is approved by typing the
  address and is checked again when it runs; invoices, payments and accepted
  contracts stay.
- **Support tickets update live** (docs/SUPPORT.md "Realtime"): replies and
  status changes appear in the workspace's tickets, the help menu's badge and
  the platform's support inbox without a reload; a half-typed reply stays.
- **Departments on the offer screen** (docs/OFFERS.md): in Departments mode the
  new offer's template can be opened to departments right there.
- **A new status page in six languages** (docs/OPERATIONS.md "Durum sayfası"):
  status.messora.tech has a new design, each language has its own address and
  Atom feed, and search engines get canonical, hreflang and a sitemap.
  messora.tech/status now shows the current state of each service, says what
  it covers and how incidents are announced, and can be found in search.
- **Connect a number of our own business** (docs/TECH_PROVIDER.md section 5):
  Meta's popup refuses numbers in the portfolio that owns Messora's Meta app;
  a platform admin now connects one to a company from the company's page, with
  the stored system user token. A number in use elsewhere needs a confirmation.
- **The review of a number's display name** (docs/WHATSAPP.md "Display name"):
  the number's row in the panel and the app shows it, a campaign warns before
  it starts, and Meta's refusal (131037) is explained in six languages. After
  Meta approves the name, Messora registers the number again by itself.
- **Cancel the subscription in the panel** (docs/BILLING.md "Cancelling"): an
  owner sees the end date, the grace period and what happens to the data, then
  confirms; until the end everything works and the cancellation can be taken
  back. E-mails for each step, both audit logs, shown in the admin panel.
- **E-mails about two-factor sign-in** (docs/SECURITY.md): turned on or off, a
  recovery code used, recovery codes renewed, a passkey added or removed, with
  the time and the device.
- **Support can reset two-factor sign-in** of a person who lost their device
  (docs/SECURITY.md): a permission of its own, the admin's own code, a reason
  and a note of the identity check; never for platform admins. The person is
  told, signed out everywhere and chooses a new password by e-mail.
- **Export of one person's data** (docs/OPERATIONS.md "One person's data") in
  Settings → Data and privacy: a readable report and a JSON file, with a link
  that expires.
- **The admin panel says what is not set up** (docs/OPERATIONS.md "Missing
  setup"): AI key, alert recipients, backup check and company details, instead
  of "Everything works".
- **Warnings for notification providers** (docs/PARTNERS.md "Warnings"): low
  credits and failed sends, in the panel and by e-mail, with thresholds of
  their own.
- **The trial has the limits of the plan chosen on the website**
  (docs/BILLING.md). Without one, or with a plan that is not offered to the
  public, it stays Growth.
- **Account e-mails come from Messora** (docs/EMAIL.md "Sender"): password
  resets, address confirmations, sign-in and security notices, also where a
  company has its own sender name. A changed e-mail address is told to the
  former one.
- **Send me a test** for campaigns: before the start, the campaign's real
  message goes to a number of your choice, with the values of a person from
  the audience, header media and buttons. Tests are marked, listed apart and
  never counted (docs/CAMPAIGN_ANALYTICS.md, `POST /campaigns/test-messages`).
- **Try** for automations: the editor goes through a flow, saved or not, with
  a contact or sample data and shows the path, the conditions and the messages.
  Nothing is sent, changed, called or charged, except one step at a time on
  request (docs/AUTOMATIONS.md, `POST /automations/try`).
- **Meta fee before a single template message** in the inbox, on the contact
  page and in tickets, or plainly that it is unknown (`GET /templates/fee`).
- **Whoever replies takes the conversation** (docs/INBOX.md): a member's
  reply in a conversation nobody has assigns it to them. AI, automation and
  API key replies assign nobody. The approved proposals of the December
  reviews for the inbox, the team and contacts start with this one.
- **"No reply needed"**: takes a "thank you" out of the waiting list until
  the customer writes again; in the list, in the conversation and with `W`.
  New endpoint `PUT /conversations/{id}/no-reply-needed`.
- **Hand over in bulk**: all open conversations of a team mate go to a
  person, a department or back to the pool, from the inbox's new "Team
  workload", which shows everyone's open and overdue conversations and
  tickets. New endpoint `POST /conversations/handover`;
  `GET /conversations/assignees` carries the numbers.
- **Alerts about waiting customers** (docs/NOTIFICATIONS.md): when a customer
  has waited too long and when nobody has taken a conversation, once per
  wait. The company sets the minutes (`/settings/waiting-alerts`), everyone
  can switch the notifications off for themselves.
- **Overdue**: a mark and a filter in the inbox and in tickets
  (`overdue=true` on `GET /conversations` and `GET /tickets`).
- **Trash for contacts**: a deleted contact can be restored for 30 days with
  its conversations and notes, and comes back by itself when the person
  writes again. "Delete for good right away" (`erase`) serves erasure
  requests and never passes through the trash. New endpoints
  `/contacts/trash`, `/contacts/trash/restore` and `/contacts/trash/erase`.
- **Managers write first**: the manager role may start a conversation with a
  contact with a single template message; agents still may not.
- **AI knowledge base** (docs/KNOWLEDGE.md), a free Market extension for
  workspaces with AI agents: add websites (one page or a whole site, with a
  preview), PDF, DOCX, TXT and MD files, and questions with answers, typed or
  imported from CSV. The panel shows each source's state, the text that was
  read and what went wrong. Limits come from the plan. The AI profiles you
  choose search this content while they answer; the inbox shows the team which
  sources an answer used, a question can be tried first, and questions the AI
  could not answer are listed and answered in one step.
- **Onboarding revised** (docs/reviews/2026-12-onboarding.md): the first
  sign-in opens a setup of three steps (number, sector, team), the home page
  of a new company shows its first steps, and the WhatsApp step says
  beforehand what happens to a number in use. A contact's page starts the
  first message; imports take national numbers and a consent column. Date
  format and time zone follow the country, opt-out words and answers the
  company's language (docs/CONSENT.md). `POST /messages` takes
  `template.params` for a contact.
- **E-mails and notifications in six languages**: every e-mail that a customer,
  colleague or contact person can get, and every panel notification, is now
  also in German, French, Italian and Spanish (docs/EMAIL.md,
  docs/NOTIFICATIONS.md). The welcome e-mail says where customers' messages
  arrive, and the invitation says what the role may do.
- **Everyday screens, reviewed and repaired** (docs/reviews/2026-12-daily-work.md):
  agents take, hand over and close the conversations they see
  (`conversations.assign`), the inbox shows who waits longest and who wrote
  each message, contacts and tags can be merged, an import is checked before
  it starts and its skipped rows can be downloaded, search ignores capitals
  and accents, a planned campaign shows what goes to whom and keeps a changed
  time, and an automation's history shows whether the message arrived.
- **AI lookups** (docs/AI.md "Lookups"): while the AI answers a customer it can
  call read-only tools that modules register. At most four rounds and eight
  calls a turn; every round has its own usage row and credits; the timeline
  shows each lookup without its data. A failed lookup never becomes a guess:
  the conversation goes to a person.
- **Common store model** (docs/COMMERCE.md): stores, products, orders and
  shipments of any store extension, with the first AI tools on it. An order is
  given only to the phone number it was placed with.
- **Stores stay in sync** (docs/COMMERCE.md "Store adapter"): a store
  extension implements `sdk.StoreAdapter`; the extensions service imports
  products and orders page by page, follows webhooks, catches up every 15
  minutes and reads an order live before the AI answers about it. New manifest
  permission `stores.write` and extension point `store`. WooCommerce 1.1.0 is
  the first adapter; its data declaration is version 2.
- **Stores in the panel** (docs/COMMERCE.md "Panel and API"): a page for each
  connected store with its import's state, counts, errors and "Sync again";
  the customer's orders beside a conversation; the AI profile's switch for
  lookups. New endpoints `/stores`, `/stores/{id}`, `/stores/{id}/sync` and
  `/conversations/{id}/orders`, and the permission `commerce.read`.
- **Departments › Your own system** (before: "External classifier") leads a
  company's developer through connecting its own routing service: examples
  built from the form and the company's department codes, sample services in
  Node.js, PHP, Python and Go, a test that shows the request, the answer and
  what to fix, and a readable call log. `POST /departments/classifier/test`
  also returns `request_body`, `request_signature` and `response_body`.
- **Permanent purge** of a suspended or deleted company, or of an account
  (docs/PURGE.md): a check with counts first, then a typed confirmation in the
  admin panel or `messora purge … --execute`. Companies with invoices or
  payments, the first company and platform admins are refused.
- **Admin panel: revision.**
  - The home and revenue pages have a period, a comparison with the previous
    one, figure cards, a trend and ranked lists.
  - The account page shows sign-in methods, sessions, devices, companies and
    tickets; a company's own addresses can be removed.
  - Platform admins are added and removed in a dialog that asks the reason
    first and the authenticator code last.
  - The e-mail sender, web push and mobile push are on one settings page, and
    so are brand, website and legal links.
  - Feedback pictures open on the page; providers open on the list of
    providers; empty tables say that they are empty.
- **Admin panel: product and prices.**
  - A daily price check reads the official pages of Meta, OpenAI, Anthropic and
    Google Gemini and warns about differences; an admin applies AI prices and
    imports Meta's card. No price changes by itself (docs/AI.md "Price check").
  - A company's own limits are set in a form and saved as reusable templates.
  - An extension has its own page, and plan features have icons.
  - The AI keys page says that AI always runs on the platform key.
  - The feature switches page is gone: every finished feature is on.

- **Mobile app 1.0.1** (`apps/mobile`, a native release through App Review;
  docs/MOBILE.md "App 1.0.1").
  - Home-screen widgets: Inbox (small, medium, large), Campaign (small,
    medium) and a Lock Screen glance (iOS). They follow the active workspace,
    refresh after new messages through a silent push, mark old data after 30
    minutes, and hide names and messages unless "Show names and messages in
    widgets" is on (off under app lock).
  - An animated launch splash that grows out of the native splash's mint dot,
    shorter on warm starts and links, still with Reduce Motion.
  - Pull to refresh: background refreshes no longer hold the list down
    (otherwise unchanged from 1.0).
  - iPad: the sidebar takes the app theme's surface colour (it kept iOS's
    lighter material in the dark theme).
  - Forced and suggested updates from the admin panel's version rules; the
    app sends its version with every request.
  - A store review prompt after good moments (rate-limited) and a "Rate the
    app" row in settings.
  - The app's language follows the system's per-app language and the other
    way round; the Apple sign-in button speaks the app's language.
  - Own crash and error reporting without a third-party service: JavaScript
    errors, native crashes and ANRs, batched and scrubbed; source maps are
    uploaded after every build and OTA update.

- **The server side of mobile app 1.0.1** (contract in `docs/MOBILE-101.md`).
  - Forced updates: platform admin → Mobile app → Versions sets the latest
    and minimum version, store link and an optional Turkish and English
    message per platform. The app reads them from the public, cacheable
    `GET /mobile/app-config`. Every change is audited. Before saving a new
    minimum, the page shows how many active devices are older. The app reports
    its version in an `X-App-Version` header. A minimum above the latest
    version is flagged.
  - Own error reporting: `POST /mobile/error-reports` takes batches of up to
    20 reports, with or without a session, rate- and size-limited and
    scrubbed of personal data. Reports group into issues by kind, name and
    top app frames. Hermes stacks are symbolicated with source maps that CI
    uploads (`PUT /mobile/source-maps`, a dedicated token). Platform admin →
    Mobile app → Errors lists the issues with filters and shows stacks,
    breadcrumbs and versions. Resolved issues reopen on a newer version,
    platform admins are alerted to new ones, and reports are kept for 90 days.
  - `GET /mobile/widget-summary` gives the home screen widgets their unread,
    unassigned and assigned-to-me counts, the last three conversations and the
    current campaign, within the user's permissions.
  - Devices that report widgets (`widgets_enabled`) get a silent
    `widget_refresh` push when the inbox counts change, at most one per device
    every five minutes.
- **The website and the panel point to the iOS app.** Safari's Smart App
  Banner appears on messora.tech and on the panel's workspace hosts; on the
  panel it opens the same page in the app where the app has it. The home page
  has a "Download the app" section, with header and footer links and the
  official App Store badge in six languages; Google Play is one switch in
  `apps/website/server/app-stores.mjs`. The panel shows a dismissible app card
  on Apple devices without the banner (at most weekly, not on a first visit or
  during setup), and the user menu has a "Mobile app" entry.

- **The App Store lists all six languages of the iOS app.** `CFBundleLocalizations`
  names English, Turkish, German, French, Italian and Spanish; before, the
  store showed English only.
- **The website states how AI may use it.** Every `robots.txt` group carries
  `Content-Signal: search=yes, ai-input=yes, ai-train=yes`, and the build writes
  an `/ai.txt` that allows AI use of the site and keeps `/api/` out.
- **The website has an `llms.txt` and names the AI crawlers in `robots.txt`.**
  The build writes `/llms.txt` (what Messora is, in Turkish and English, and
  every Turkish and English page with its own title and description, grouped
  into product, guides, help center and legal) and `/llms-full.txt` (the
  Markdown of the guides and help articles), both from the built pages.
  `robots.txt` keeps the site open to every crawler and now lists GPTBot,
  OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-User, PerplexityBot,
  Google-Extended, Applebot-Extended and others with the same rules (only
  `/api/` closed). The about page is marked up as an `AboutPage`.

- **Platform admins can manage each other in the admin panel.** Platform
  settings → Platform admins lists every admin (name, e-mail, two-factor
  status, last sign-in, admin since) and adds or removes one
  (`GET /platform/admins`, `POST /platform/admins`,
  `POST /platform/admins/{userId}/revoke`). Both steps are confirmed with a
  current authenticator code and recorded in the platform audit log
  (`platform.admin_grant`, `platform.admin_revoke`). Only an existing,
  active account can be added (the admin panel has no invitation e-mail of
  its own: the person signs up first, or `messora admin create` opens the
  account). Nobody removes their own role and the last active admin stays;
  the transaction locks the active admins, so two admins removing each
  other at once leave one. Removal ends the account's admin panel sessions
  at once; its workspaces are unaffected. A new column,
  `users.platform_admin_since`, records when the role was granted
  (existing admins take their bootstrap or `messora admin create` time).
- `GET /ops/overview` gains the `pulse` section: the last 7 days against the
  7 before (incoming messages, median first response, conversations answered
  only by the AI and conversations closed with conversations.read_all; the
  read rate of campaign messages with campaigns.read). A figure is left out
  when the caller may not read it or it has nothing to measure, and the
  section when no figure is left. `sections` takes up to 6 values.
- `PlatformAttention.kind` (`GET /platform/overview`) gains `my_tickets`
  (open tickets assigned to the signed-in admin) and `mobile_errors` (open
  mobile app issues).
- **Automations**: the run history tells where a run's messages stand now and
  marks runs whose message was not delivered (`message` of a run step,
  `undelivered` of a run). New ready automation "Answer outside working hours"
  (`automation-outside-hours`). Finished runs that only checked a condition no
  longer use up the waiting time per contact. `PATCH /automations/{id}` takes
  `base_name` and `base_description`: 409 `AUTOMATION_CHANGED` when they were
  changed meanwhile. The editor saves with Ctrl/Cmd+S.
- **Templates**: `POST /templates` refuses a name that exists in the language
  already (before, that template was replaced in the list).

### Fixed

- **A template edit that Meta refuses** is explained in six languages instead of with
  Meta's sentence alone. What was typed stays, the edit is not counted, the template is
  read from Meta again, and "Submit as a new template" opens the same content under a
  free name. Refused edits, creations and deletions are logged with Meta's code, subcode
  and `fbtrace_id`, without the template's text (docs/WHATSAPP.md "Editing a submitted
  template").
- **The year in the website's footer** follows the calendar without a new build: the
  page carries the year of the build and a script brings it up to date.
- The panel's questions from the AI and from colleagues no longer report a refused
  request while a company starts to require two-factor authentication.
- The panel answers `/favicon.ico`, which some browsers ask for by themselves.

- Two unanswered questions that differ only in a single digit or in a word's ending
  ("3 taksit" and "6 taksit") were counted as one. Only the same question is now.
- The anonymization of a company also deletes the questions the AI could not answer.
- `ai=waiting_human` no longer lists closed conversations, those marked as needing no
  reply, and those another system answered through the API.
- In Departments mode the toast about a handover reached members of other departments.
- A message labelled as an automatic reply afterwards no longer takes a poll or GIF that
  waits for an answer, or a conversation handed over to the team, off the waiting list.
- **Long requests to stop:** a message of more than 200 bytes could be cut inside
  a letter such as "ş" when its reason was stored; the message was then refused
  and never reached the inbox.
- **Campaigns send faster** (docs/PERFORMANCE.md): the task that queues a
  campaign's next messages no longer waits behind the ones it queued, and
  messages over the workspace's share of a worker return as its slots get free
  instead of in waves. The share itself, and what other workspaces get, stay.
- **Home page:** the figure of conversations answered only by the AI no longer
  reads every campaign message.
- **Delivery reports for unknown messages:** the log says which number they are
  about, whether another app or the phone sent them, and how old they are.
- **AI and customers who write several messages** (docs/AI.md "The AI reply
  loop"): a message that came while the AI was answering the one before could
  make the provider refuse the next request, and the conversation went to a
  person with `ai_error`. The request now always ends with the message to answer,
  and messages written while the AI composes get one reply together. Handoff
  summaries are no longer cut off, a reaction after a question no longer leaves
  the question unanswered, and failed AI calls are logged with the provider's
  reason, without conversation text.
- **iPhone app: text fields in native forms** (offers, profile, delete account)
  shrank to a small box as wide as their text; they fill the row again. Leaving
  such a form with the keyboard open could close the app; the keyboard now goes
  first.
- **Mobile app: clock and logo**: on a dark iPhone with the app set to light, the
  clock and battery were white on white. A workspace logo uploaded, changed or
  removed after sign-in now shows without signing in again.
- **People Meta put off right at the end of a campaign**: a campaign waits up
  to two minutes for Meta's word on its last messages before it is completed;
  whoever was put off in that moment was not tried again. A message Meta put
  off in its answer to the request follows the same rules as one put off
  later, the messaging limit included.
- **New messages show at once while a campaign's recipients answer**
  (docs/ARCHITECTURE.md "Outbox"): live events go to Centrifugo up to 100 in
  one request, in order, instead of one request each. While Centrifugo is
  away the later events of a channel wait for the earlier ones; all campaign
  channels count as one.
- **The inbox stays fast while many replies come in** (docs/PERFORMANCE.md
  "Gelen kutusu"): opening a conversation, marking it read and every live event
  read the whole page again, until the member's request limit was used up and
  the panel waited for seconds. Now only the changed row and the open
  conversation are read, a conversation opens without loading the page, and
  the newest click wins. When the limit is reached all the same, what is on
  the screen stays and the panel goes on by itself instead of an error page.
- **A page that is still starting no longer misses a live change**
  (docs/ARCHITECTURE.md §12): on a slow device a support reply that came
  while the ticket list opened showed in the menu but not in the list until the
  next change or a reload.
- **The analysis center follows a campaign while it sends**: with a new counter
  every two seconds it was never read again until the campaign paused.
- **A large campaign no longer delays replies and customers' messages**
  (docs/ARCHITECTURE.md section 10): replies of agents, the API and automations
  and incoming messages now have worker slots of their own
  (`WORKER_INTERACTIVE_CONCURRENCY`), delivery reports wait with the campaign
  that causes them, and a tenant's campaign no longer uses up the share of its
  replies. System health counts worker processes and fails when none serves the
  `critical` or `campaigns` queue; `messora_send_wait_seconds` shows how long
  messages wait before Meta is called.
- **A campaign's progress no longer stops at 99% when its sending is over**
  (docs/CAMPAIGN_ANALYTICS.md "Progress and people tried again later"): people
  Meta put off until the next day are shown on their own, with the time of the
  next try and the reason, and the campaign reads "Sent, resends waiting"
  instead of "Running". In the panel (list, detail, analysis, home), the app and,
  as the new field `progress`, in the API, MCP and the realtime events.
- **Large campaigns no longer run into database deadlocks** (docs/CAMPAIGN_ANALYTICS.md
  "Recipient outcome and counters"): the dispatcher, the sends and Meta's status
  webhooks waited for each other on the campaign's counters. Changes are now
  appended (`campaign_counter_deltas`) and added up when read, so nobody waits and
  the numbers stay exact. Answers and opt-outs from the people of a campaign no
  longer wait in a circle with the reports about the same people either. Should a
  deadlock happen all the same, only the database transaction is repeated, at once
  instead of after the queue's growing wait; no message is sent twice.
- **Setup**: the message with the addresses you invited stays on the home page instead of
  disappearing with the setup.
- **Deleted messages in the inbox** (docs/WHATSAPP.md "Messages WhatsApp does
  not pass on"): a message the customer deleted is a small line in the
  conversation and no longer makes it unread, waiting or overdue. Polls, GIFs
  and other content WhatsApp keeps to itself say what they are.
- **Erased contacts leave the campaigns too** (docs/CONSENT.md "Erased
  contacts"): the recipient lists no longer keep the number, the totals stay,
  and an opt-out holds when the number is added again.
- **An access token that cannot be read any more** no longer ends in a server
  error (docs/WHATSAPP.md): the account says that it has to be connected again
  and offers it.
- **Pages survive the browser's page translation**: the setup and other pages
  showed an error as soon as a button's text was translated and the page
  changed. Translation stays allowed; the pages now cope with it.
- **The cursor stays where one types** after adding a variable in the template
  builder, an automation, a quick reply or a colleague's name in a note.
- **A reply is no longer lost when the connection drops while sending**
  (docs/INBOX.md): it is shown as not sent, also after a reload, and trying
  again never sends it twice. The same for templates, files and notes.
- **Test messages of campaigns are marked in the conversation**
  (docs/INBOX.md, `campaign_test` in the API).
- Keyboard shortcuts no longer fail when a browser's autofill sends a key press
  without a key.
- **Account links and connections** (docs/SECURITY.md): links about a person's
  own account always lead to Messora's address, an invitation's address is
  confirmed by e-mail, a new password also disconnects connected apps (the
  notice says so), and the DNS record of a custom domain is checked daily.
- A request of the panel no longer answers 502 now and then: Node keeps idle
  connections longer than the proxy does. A tab of a deleted workspace is
  signed out instead of showing an error page.
- **Departments and Tickets were missing from the menu** after installing
  them from the Market: `/me` listed only the extensions that replaced a
  plan feature. It now lists every built-in extension. The Market page of
  Departments also links to its setup.
- **Role cards** (Settings → Team and roles) name every permission area again:
  approvals, departments, quick replies and tickets showed their internal key.
- **An app approved again with fewer permissions loses the rest at once.** The
  access and refresh tokens a connected app (MCP) already held kept the packs
  they were issued with, and every refresh carried them on. A connection now
  does only what its current approval still allows (docs/MCP.md).
- iPad (mobile app): lists and split views no longer slide under the docked
  sidebar on iPadOS 26; the earlier fix measured the same insets twice and
  padded nothing.
- Go 1.27.5 and golang.org/x/net 0.64.0 (GO-2026-7052: CPU use with many
  trailers in HTTP/2).

- **iPad and Mac: screens no longer slide under the sidebar.** With the tab bar
  shown as a sidebar, the inbox, contacts, notifications and search lists sat
  under it; every tab screen now keeps clear of it.
- **A number reconnected through another account of the workspace moves
  to it.** When the owner connected a number again through a new WABA, app
  or connection method while an older account of the same workspace still
  stored it, connecting or syncing failed with `NUMBER_OWNED_ELSEWHERE`.
  The number now moves to the new account with its id, so its
  conversations, messages, campaigns and default flag stay; the move is
  audited (`channel.number_move`) and the old account is kept. A number of
  an active account counts once against the plan. A number held by another
  workspace is still refused with `NUMBER_OWNED_ELSEWHERE` (it answered a
  500 before).
- An extension's logo in the automation editor and on the installed list is the market's current one. A workspace that installed an older version (WooCommerce 1.0.0) still showed that version's logo there, while the market already showed the new one.
- The panel and docs images use the latest distroless Node 26 base (glibc 2.41-12+deb13u6), which fixes CVE-2026-136270 (HIGH) in libc6 found by the image scan.

- Template example files (an image, video or PDF header) upload to Meta again. Meta's upload session id carries a signature query (`upload:…?sig=…`) that was sent as part of the path, so every upload failed with "Meta could not be reached".

- **The app starts in the inbox again, and More always shows its list.** A
  plain start from TestFlight or the home screen hands the app a bare
  `messora://`; the link handler read it as a link to the root and opened
  the overview as the first screen of the More tab, with no module list
  under it, so tapping More stayed on the overview. A bare scheme is a
  normal start now, and every screen opened from a link, a notification or
  search gets the More list underneath (`withAnchor`).
- **A store's webhooks are processed one at a time.** WooCommerce sends an
  order's `order.created` and `order.updated` within milliseconds; processed
  side by side, both read the order's last status before either saved it, so
  an unpaid order got two payment checks (the reminder still went once) and
  a status change could be missed. Each connection's deliveries now take a
  database lock while they are processed.
- **A slow first read of a workspace's plan no longer changes or breaks
  what it guards.** The plan was read with a fixed 2 s limit even when no
  earlier plan was at hand; past it, invitation and e-mail links quietly
  fell back to the shared app address and plan checks failed with a 500. A
  first read now waits as long as the request does (up to 15 s), the 2 s
  limit stays for re-reads, which fall back to the last known plan, and a
  plan that cannot be read at all answers 503 `PLAN_UNAVAILABLE` to retry.
- **extensions.messora.tech reaches messora-extensions.** Caddy ran the
  host's `respond "Not found" 404` before its `reverse_proxy` (directive
  order), so `/oauth/callback` and `/hooks/*` answered 404 and connecting a
  WooCommerce store failed with "unable to send the consumer data". The
  handler is now a `route`, which keeps the written order.
- **Tag colours in the app match the panel.** The app used a tag's colour
  word (`amber`, `teal`, …) as a raw colour, so an "amber" tag (the
  E-commerce starter pack's "Abandoned cart") had no dot and the other
  colours looked different from the panel. The app now maps the word to the
  panel's shades in both themes, and an unknown word shows the muted colour,
  in the tag picker, contact tags, the inbox's label sheet and marketplace
  previews.

- **A file picked for a template header uploads at once.** The media picker
  (panel) waited for a second click on "Upload" after a file was chosen, so
  a customer who picked an image for a template header and submitted got
  "Upload an example file for the header." Picking or dropping a file now
  starts the upload straight away, with progress, Cancel and "Try again";
  "Save to library" and "Share with the team" are chosen before the file.
  The same picker serves template headers and carousel cards, campaign and
  automation media, the inbox and offers; the app's picker gains the same
  share choice, progress, Cancel, "Try again", the "already in the library"
  notice and WhatsApp's limits. Uploads from those places go through the
  library's own upload (checks, duplicate notice, limits, preview).

- **15 more tools for connected apps (MCP) and the AI assistant.** Contacts:
  create and change groups, read, try and create segments, list contacts that
  may be the same person. Inbox: list, create and change quick replies.
  Templates: read and change a template draft (submitting it to Meta stays a
  member's own step). Search and analytics: a group's insights, the member's
  notifications, quiet hours and Meta's message prices. Apps that were
  already granted a pack get its new tools without a new approval, within the
  member's role; the consent screen's texts name them. In the assistant every
  one that changes something, and trying a segment's rules, waits for
  approval, and trying a segment's rules or checking a campaign is not called
  a change. A connected app reads only notifications about the packs it was
  granted; payments, the plan, sign-ins and support tickets never reach it.
  The insights of a tag, a segment or a group name campaigns and contacts:
  a connected app gets them only with the Contacts and Campaigns packs as
  well, and the consent screen counts them only then.
- **Market, AI profiles and support for connected apps (MCP) and the AI
  assistant.** Three new tool packs (docs/MCP.md): Market (read extensions,
  the installed ones and their connections; the assistant alone installs free
  extensions, showing the privacy declaration on its card, never paid ones,
  which get the Market's link; connected apps never install), AI profiles (read and change
  profiles, hand a conversation to the AI or take it back; needs AI agents in
  the plan) and Support (the workspace's own tickets: read, open, reply).
  Plans with the AI assistant get Market and Support, plans with AI agents get
  AI profiles (migration 00125). Existing connections get nothing new until
  the app connects again and the member allows the packs. Search finds
  extensions, AI profiles and support tickets with the matching pack, and
  support ticket notifications reach apps granted Support. The assistant
  shows an extension's privacy declaration on the approval card and suggests
  questions for the new packs. The mobile app before 1.0.2 cannot approve an
  install (`UPDATE_REQUIRED` with the Market link; the version its device
  last reported counts when the request carries none), and an approval runs
  only the declaration the card showed. AI clients read no member's e-mail
  in support tickets, the support team's replies are signed "Messora", and
  system events in a ticket name nobody.
- **Partners, referrals and data requests in search and for connected apps
  (MCP) and the AI assistant.** Insights reads the referral programme, the
  status of the company's data requests and, for providers only, the usage
  report of their customers with each one's credit balance (docs/MCP.md).
  Requesting, cancelling and downloading a data request, its ZIP password,
  and granting, adjusting or buying credits stay with people in the panel.
  The privacy module now lets a member's AI client read the requests; it
  still refuses everything else. The command palette offers a provider
  "Open my customers" and "See the usage report" (other workspaces never
  see them) and finds Data and privacy and Referrals by words like "kvkk" or
  "referans". Apps granted Insights get the new reads without a new
  approval. The four operations are now part of the mobile subset
  (`x-mobile`), so the assistant can use them in the app.
- `AssistantPart.extension`, the `market`, `ai_profiles` and `support`
  `MCPCategory` values and the `mcp_market`, `mcp_ai_profiles` and
  `mcp_support` plan features.
- `GET /settings/meta-rates` takes optional `country`, `market`, `category`,
  `currency` and `current` filters; without them the answer is unchanged.
- `PATCH /template-drafts/{draftId}` changes a saved template draft.

### Changed

- **Ora's chat looks new in the panel** (docs/ASSISTANT.md "Where it is"): the page goes
  edge to edge, with the chats by day and a red dot where one waits for the member. A
  new chat starts with what waits for them, the last night's summary and example
  questions that fold (`GET /assistant/start`). Ora's steps fold into one line when
  done, answers can be copied, pictures show at once and open large, and the menu
  says what Ora is doing. Panel only; the mobile app is unchanged.
- CI is faster: every app test built the API's routes, tools and documents from the
  OpenAPI spec again, which took most of its time; they are now built once per process.
  The Go tests need six machines instead of ten, and the build cache keeps only what
  the last build used. No test was removed.
- **The assistant is called Ora** (docs/ASSISTANT.md), in the panel, the Market
  ("Ora – Messora's AI assistant"), the plans, the audit log, the search and the help
  articles, in six languages. It has its own icon; the one in the top bar shows what
  Ora is doing: ready, working, waiting for your approval, done, a problem, off.
  Nothing has to be installed again: the extension `ai-assistant` (1.1.0), the feature
  `ai_assistant`, the API and `/assistant` stay as they were, and so does the privacy
  declaration. The MCP packs' texts name Ora too (1.0.1). The AI profiles that answer
  customers keep their names.
- **Mobile app: Ora has a place in the tab bar** (docs/MOBILE.md), where the
  notifications were; those open with a bell at the top of the inbox that shows how
  many are unread. Without Ora in the plan the notifications keep their tab. Links to
  notifications, their settings and the assistant work as before.
- **The browser tab icon of the panel is always Messora's**, also when the
  company uploaded a logo; the logo stays in the sidebar and on the sign-in
  page.
- **Website and help texts brought up to date**: connecting WhatsApp is
  described with Connect with Meta only, the settings tour and the paths in
  the help articles follow today's settings menu, the offers article follows
  the guided offer page, and the WooCommerce extension, marketing consent and
  the newer webhook events are described as they work now.
- **Marketing goes only to people with recorded consent by default**
  (docs/CONSENT.md), in campaigns, automations and the API. Contacts whose
  consent is unknown are included only on purpose
  (`include_unknown_consent`), and a campaign names their number before it
  starts. An API request without it answers 422 `CONSENT_UNKNOWN` for them.
  People who refused are never written to, as before.
- **Modules became built-in extensions** (docs/EXTENSIONS.md §15). Public
  API, Webhook, AI agents, the MCP server, the AI assistant and the nine MCP
  tool packs are extensions in the Market, published by `messora migrate`.
  A plan includes them, sells them or hides them (the plan matrix); a
  company uses them once it installs them. Nothing is installed for existing
  companies: until the owner installs from the Market, API keys answer 403
  `EXTENSION_NOT_ACTIVE`, webhooks deliver nothing, AI replies hand over,
  MCP connections are refused and the assistant is locked. HTTP request and
  AI steps of automations fail with `extension_not_active` (the flow stays
  on). `messora admin extensions-report` lists, read-only, what each
  workspace would have to install to keep what it uses; with `--install`
  it shows the installs the plans allow, and with `--install --yes` it
  makes them (audited, no consent recorded for anyone).
- **The assistant installs only ready content packs.** It never installs a
  built-in or a non-content extension (`MARKET_ONLY`), refuses a content
  pack while an extension it requires is not active (`REQUIRES_INACTIVE`)
  and does not list such a pack. It no longer has the ready-made
  automation tools; connected apps keep them.
- **The assistant recommends extensions and edits their settings.** The
  Market pack (with `mcp` alone) adds list_extension_states (each
  extension's state, offer, trial and Market link), suggest_extension (a
  recommendation with `/market/<key>`, no write), get_extension_settings and
  update_extension_settings (`GET`/`PATCH /extensions/{key}/settings`):
  sensitive settings are never shown or changed (403
  `EXTENSION_SETTING_SENSITIVE`), only the settings change (never the state,
  price, trial or rights), audited as `extension.settings_updated`. The
  assistant recommends and never installs, buys, tries, cancels or removes,
  except a ready content pack after the member's approval.
- **The workspace home ranks what waits** (web and mobile). "What waits"
  lists what needs the member's attention, most urgent first, and says so
  when nothing does. Figures are weekly and compare with the week before;
  figures that are zero in both weeks are hidden. On mobile the home lines up
  with the web's blocks and the inbox shows a strip of what waits at the top.
- **The platform admin panel has seven sections with tabs.** Today, Customers,
  Support, Revenue, Growth, Product and Health replace the long list; related
  pages (for example card payments, PayTR records and transfers under
  Collections) are tabs of one item, and breadcrumbs read section, item, tab.
  Platform settings are a gear in the sidebar footer and "My account" is in
  the user menu. Old addresses (`/support`, `/exchange-rate`,
  `/billing-settings`, `/email`, `/alerts`, `/paytr`, `/tech-provider`,
  `/sign-in`, `/ai-keys`) redirect permanently to the new ones, with the
  query kept. The support-access page is `/support-access`; the central bank
  rate is `/settings/exchange-rate`.
- **Admin lists and detail pages share one shell** (header, filters, table,
  empty state; tabs and actions on detail pages), so every page behaves and
  looks alike.
- **The admin home is "Today".** It ranks what waits for the platform team
  and keeps recent events and system health on the page.
- **Send capacity per number moved to the WhatsApp numbers page**
  (`/settings/phone-numbers`), in its own "Send capacity per number" card,
  shown with campaigns.read as on the home.
- **The platform's daily activity moved to the revenue page** (`/billing`,
  Revenue → Summary, "Daily activity" card). It switches between money
  received, messages and new companies, with the undelivered messages
  beside them.

- **Search through connected apps (MCP) follows the granted tool packs.** A
  connection finds a type of record only with the pack whose tools show it
  (docs/MCP.md); members are never found (AI profiles, support tickets and
  extensions follow their new packs). Existing connections find less than before: connect the app
  again and allow the missing packs. API keys no longer find AI profiles,
  members and library files, whose lists they cannot read either.
- **Plans are priced in TL for buyers in Türkiye and in US dollars abroad.**
  The country in a company's invoice details decides: Türkiye pays in TL with
  KDV (prices, proformas, card charges, transfers and invoices all in TL,
  never with a dollar amount), every other country in US dollars without
  Turkish VAT, invoiced as a service export (KDV 0 %, exemption code 302,
  KDV Kanunu 11/1-a). The dollar list is the master list; TL prices are the
  dollar list at the **TL price rate**, a rate the platform admin sets for a
  period (Billing settings → TL price rate: type it, or prefill it from TCMB's
  forex buying rate plus an optional margin; schedule the next one; see when
  each was set), rounded to the kuruş, the lira (default) or ten lira. A
  rate never changes between a proforma and its payment. Tax rates gain an
  exemption code and note, copied to documents. The panel shows prices in the
  workspace's currency with "+KDV"; the website shows TL + KDV on its Turkish
  pages and dollars in every other language. Terms of Service clause 8.1
  (version 1.3) says so in all six languages. Migration 00104; see
  docs/BILLING.md "Currency", "Taxes", "The changeover".
- **Choosing what starts an automation is its own picker** (panel:
  Automations → trigger). The long "When" list is replaced by a searchable
  dialog: Messora's triggers first, then one group per installed extension
  with its events, each with its icon (the extension's Market logo). An
  extension's event is picked directly ("WooCommerce → Order created")
  instead of choosing "Extension event" and then the event; its store and
  options (the status of "Order status changed" …) follow in an "Event
  options" box. Names read "WooCommerce: Order created" everywhere (trigger
  node, list, summaries, action select) instead of repeating the extension's
  name. The palette (and the small-screen "Add step" menu) offers each
  installed extension's actions by name and logo, already set to that
  action. An extension event's values (`{{event:order_number}}` …) are now
  offered in every text that takes placeholders, first in the Insert menu
  with their names, in HTTP header values, and as a choice for every
  template variable next to the contact's fields.

- **Creating an offer is one guided screen** (panel: Templates → Offers →
  New offer; app: More → Offers → New). Offer title and end (a week ahead by
  default, quick choices), coupon (recently used codes offered) and link,
  the message with a live WhatsApp preview, then *Submit for approval* with
  a short confirmation of Meta's review time. Messora creates the offer and
  its limited-time offer template in one request (`POST /offers` takes an
  optional `template`; the coupon becomes the copy code button, the end the
  countdown, the link the website button, the library image the header), or
  reuses an approved one. The offer then shows the template's Meta approval
  and **Start a campaign**, which opens the campaign wizard with the offer,
  its template, a matching sender and the name filled in
  (`/campaigns/new?offer=`). Template name, language, account, start,
  labels and draft are under *Advanced*. The offers list shows each
  template's approval; the app's campaign wizard now links the offer. The
  persona review with before/after step counts is in `docs/OFFERS.md`.

- **Images are prepared for WhatsApp without cropping.** A new image engine
  (`internal/platform/imageprep`) sends a copy of any image WhatsApp would
  refuse as it is — over 5 MB or 4096 px, a WebP, CMYK, grayscale or 16-bit,
  or rotated by its EXIF orientation: upright, transparent areas white,
  scaled to fit (never cropped), a lossless PNG when that fits or a JPEG
  stepping its quality down before it is made smaller. The original is kept.
  It serves library files and direct template-example and inbox uploads
  (images up to 50 MB). Animated GIFs and WebPs are refused with a message
  that says to send an MP4 video or a JPEG/PNG; decoding is bounded by the
  pixel count read from the header and two decodes at a time.
  `docs/LIBRARY.md` "WhatsApp limits".
- **Every company pays Meta for its WhatsApp messages itself** (owner
  decision, 2026-12-08). Meta bills conversation and message fees to the
  company's own WhatsApp Business Account through the payment method added
  in WhatsApp Manager, also on Messora's Tech Provider connection; Messora
  never pays, collects, reserves or deducts Meta's fees. The **Connect with
  Meta** page and its success card tell the company to add its payment
  method at Meta; the billing page shows a "WhatsApp message fees" card
  saying so. Sends and campaigns are gated only by the subscription. Help
  articles, the refund terms (version 1.2, six languages; the Enterprise
  pass-through sentence is gone), the partner guides and docs follow.
- **The website's film and posters come from Amazon CloudFront**
  (`cdn.messora.tech/site`) instead of bunny.net; the cookie policy, privacy
  policy, KVKK notice and sub-processor list name Amazon CloudFront (AWS)
  instead of BunnyWay in all six languages.

### Removed

- **The message balance.** No debit of Meta's fees, no balance check
  (`402 MESSAGE_BALANCE_EXHAUSTED` and the `message_balance` campaign pause
  are gone), no low balance e-mail, no `GET /billing/message-balance`, no
  top-up proformas, no `adjust_message_balance` platform action, no message
  balance pricing settings (markups, top-ups, minimum, threshold), no
  `message_balance` promo codes or referral rewards (creating one answers
  422; an existing code answers `409 CODE_INACTIVE`). The wallet tables keep
  their history; a top-up proforma issued earlier and paid later becomes
  account credit; campaigns paused for the balance keep a legacy reason and
  can be resumed.


### Added

- **Test connection points at webhooks Meta sends elsewhere and at
  Conversation routing.** Two new lines in Settings → WhatsApp / Meta →
  Test connection: *Webhook address* reads the WABA's alternate callback
  URL for the app (`subscribed_apps`) and each number's
  `webhook_configuration`, and warns when the number, the WABA or the app
  sends message webhooks to an address that is not Messora's. *Customer
  messages* warns when a number's messages keep being delivered but no
  customer message arrived for 7 days, with the path to Meta Business
  Settings → Accounts → WhatsApp accounts → the account → the number →
  Conversation routing (TR: Konuşma yönlendirme), which can send
  customers' messages to another business while statuses still come here.
  Both only warn or are `skipped` (a new check status: Meta refused the
  read or there is too little traffic); they never fail the test.

- **The app's Market shows the truth about installed items too.** An
  installed extension's detail screen in the app lists each item with its
  real state, as the panel does: in the workspace, edited, on, submitted to
  Meta (with its Meta templates and their review status) or deleted; a
  submitted draft no longer reads "Removed". A deleted or edited automation
  or template draft restores on a tap, and "Restore all" brings back every
  one, after a confirmation that names the installation's language and
  lists the edited items whose changes are overwritten. Installing a
  content pack asks for the content language (the workspace language
  first), the installation shows it, and removing an extension whose drafts
  were submitted offers to delete those templates at Meta after a second
  confirmation that lists them and warns it cannot be undone. API:
  `POST /extensions/{key}/installation/restore` joins the app's API subset.
- **The Market reads like a catalogue, and an installation shows the truth
  about its items.** The home page opens with a search and filter chips
  (all, installed, free, each kind and category with counts); cards show the
  icon large, the summary, free or paid and whether it is installed, and
  open the extension with one click, in light and dark themes and on phones.
  Installing asks for the content language (Turkish, English, German,
  French, Italian or Spanish; the workspace language first). The detail
  page shows each item's real state: in the workspace, edited, switched on,
  submitted to Meta (a draft the panel deleted when it was submitted, with
  its Meta templates and their review status) or deleted; before, a
  submitted draft read "Removed". Automations and template drafts can be
  restored one by one or all at once, after a confirmation that lists the
  edited ones whose changes are overwritten (same id, automation switched
  off; a deleted one is created again). Removing an extension can also
  delete its templates at Meta, approved ones too: a checkbox that appears
  only when there are any, lists them and warns that it cannot be undone.
  Reinstalling links the pack's leftover drafts and automations instead of
  doubling them. WooCommerce 1.0.1 has a new icon, the purple "Woo" speech
  bubble. API: `content_language` on install, `delete_meta_templates` on
  uninstall, `POST /extensions/{key}/installation/restore`, `state`,
  `modified`, `active` and `meta_templates` on installed items,
  `workspace_language` on the detail.

- **Self-service account deletion.** People delete their own account on
  the web panel's profile page or in the app (Settings → Delete account):
  the password (and a two-factor or recovery code), a confirmation and a
  decision for each workspace they own alone (hand it to another member or
  delete it with the account; shared workspaces are left). Every session
  ends at once; signing in again during the grace period
  (`ACCOUNT_DELETION_GRACE_DAYS`, default 30) cancels it. Afterwards the
  privacy tick deletes the person and everything tied to them (sessions,
  devices and push tokens, passkeys, sign-in links, API keys they created);
  invoices stay without contact details and audit logs keep only an
  anonymous ID. Deleted workspaces go through the existing company erasure.
  E-mails at each step (TR/EN), audit entries, the admin panel's **Account
  deletions** page and a card on the user page. The website explains it at
  `/delete-account` in six languages (the store listing URL), linked from
  the footer, the legal index and the privacy policy (version 1.5).
  Migration 00099. `docs/ACCOUNT_DELETION.md`.
- **Links open the mobile app.** E-mail buttons, push taps and copied panel
  links on `app.messora.tech` open the exact screen in the iOS and Android
  app when it is installed, and the panel page otherwise. A conversation, a
  campaign report or a support ticket opens directly. An invitation, a
  password reset or a verification link opens the page in the app, then the
  sign-in for that workspace. The app picks the link's workspace, and a link
  that needs a sign-in waits for it. Billing, developer settings and the
  sign-in pages stay in the browser. The panel serves
  `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association`
  from `MOBILE_ANDROID_CERT_SHA256`, `MOBILE_ANDROID_PACKAGE` and
  `MOBILE_APPLE_APP_IDS` (404 while they are unset). The app declares the
  associated domain and verified intent filters. docs/DEEP_LINKS.md
  describes the design and recommends keeping Resend's click tracking off.

- **Market previews.** An extension's detail page (panel and app) can show
  what a content pack creates in full before installing: its automations on
  a read-only flow canvas, its WhatsApp template drafts in the WhatsApp
  preview with Meta's examples, its tags with their colours and its
  segments with their rules. Only what the manifest opts into with the new
  `previews` field of `extension.yaml` (default none) is shown; the registry
  checks it and `GET /extensions/{key}` returns it as `previews`. Looking
  installs nothing and calls no one, Meta included. The E-commerce starter
  pack opts into all four (1.1.0). `docs/EXTENSIONS.md` §12.
- **Market and the first extension.** Workspaces get a Market (panel, and
  the app under More): a catalogue of the extensions the platform put live,
  a detail page with the guide, what the extension adds and its privacy
  declaration, a one-step install that records the acceptance (version, text
  hash, member, time, address) and an Installed tab with uninstall, which
  removes only what is unchanged and unused and lists what stayed. The first
  extension, **E-commerce starter pack** (`extensions/ecommerce-starter`),
  adds tags, a test group, segments, six WhatsApp template drafts (never
  submitted to Meta) and three disabled automations in the workspace
  language; nothing is sent to anyone. New permission `extensions.manage`
  (owner, admin). The admin panel's **Extensions** page switches versions
  between draft, live and disabled, features them and limits them to chosen
  workspaces, with install counts. The new optional `messora-extensions`
  service (own image, Compose profile `extensions`) validates the registry
  and publishes it into the database (migration 00098); CI validates every
  registry folder. `docs/EXTENSIONS.md`.
- **Google figures stored every night.** The worker keeps the website's
  Search Console and Analytics figures per day in the database (migration
  00097): at 00:00 UTC it fetches the last days again and fills the history
  back to Search Console's 16 months and the Analytics property's creation.
  The search and visitors reports read stored periods from there (with
  "synced …" and a "sync now" button), add countries, devices, channels and
  landing pages, and offer every stored day. Each search query and page has
  its own history page with the period before. `docs/GOOGLE.md` "Stored
  figures".
- **Sign in with Apple** on the web and in the iOS app, next to GitHub and
  Google: an Apple card under Platform settings → Sign-in methods with a key
  test, linking under Account → Security, hidden (relay) addresses, Apple's
  notifications and revocation when a link or account is removed
  (`docs/MOBILE.md` "Apple", migration 00096). The app needs new builds.
- **Google sign-in in the app** works with newly created Google clients: the
  Credential Manager on Android, the reversed client ID on iOS, where it is
  offered only together with Apple. Linking an account in the app now sends
  the security notice on the shared address too.
- **Mobile: contacts, overview, search, settings and more redone.** Contacts
  are added and edited in sheets, "select all" covers the whole list and the
  actions float above it; the overview says in words what needs attention;
  search opens with the latest conversations; settings have a time zone picker
  and languages with flags and link the privacy policy; automations read as
  steps; the AI assistant's tools, arguments and answers read in the user's
  language; AI apps (MCP) have a screen that explains connecting step by step.
- **Meta's problems explained in six languages**, in the panel and the app,
  from one set of texts (`packages/meta-texts`). An unknown one shows Meta's
  code and own words.
- **Conversions in the admin panel.** "Google → Conversions" shows which
  campaigns bring completed sign-ups and first payments, from Messora's own
  records, and gives the CSV files Google Ads takes for offline conversions
  (only ad clicks stored with marketing consent; audited). With a
  Measurement Protocol API secret (Platform settings → Google or
  `GOOGLE_GA4_API_SECRET`) the worker sends GA4 one `sign_up` event per
  completed sign-up of visitors who allowed analytics cookies on the website,
  without personal data (`google:signups_tick`, migration 00103,
  docs/GOOGLE.md "Conversions").
- **Switches for the conversion measurement.** On the Conversions page a
  platform admin turns off, at once and without a deploy, the Google Ads
  conversions (no new ad click id is stored, the CSV files are refused with
  `GOOGLE_ADS_CONVERSIONS_OFF`) and the GA4 `sign_up` event (no new
  Analytics id is stored, nothing is sent; stored ids are still deleted after
  48 hours). Both are on by default, stored in the Google platform setting and
  audited (`platform.google_settings_update`).
- **Google in the admin panel.** Platform admins see the public website's
  Google accounts under "Google" (docs/GOOGLE.md): Analytics (visitors,
  sources, campaigns, pages, key events and who is there now), Search
  Console (clicks, impressions, position, queries, pages, sitemaps with a
  submit button and the index status of every page) and Tag Manager (tags,
  triggers, variables, adding a GA4, Google Ads, Meta, LinkedIn or TikTok
  pixel to the draft, publishing with a typed confirmation). Every write is
  audited. The connection is one service account, saved encrypted and
  write-only under Platform settings → Google or given by the server's
  environment (`GOOGLE_SERVICE_ACCOUNT`, `GOOGLE_GA4_PROPERTY_ID`, …). The
  index status is read in the background (`google:index_tick`, migration
  00092) within Google's daily quota. The panels themselves stay free of
  tracking code.
- **Default account for templates.** `POST /templates` and
  `POST /templates/samples` may leave `account_id` out when the workspace
  has exactly one connected WhatsApp account, and `GET /partner/numbers`
  returns each number's `account_id`.
- **Mobile: save files, tag many contacts, export CSV.** Photos and videos
  in a conversation are saved to the phone's gallery from the message's
  menu or the full-screen view, documents through the share sheet. Several
  tags, also a new one, are added to or removed from the selected contacts
  in one go. Roles with `contacts.export` export the filtered contact list
  as CSV to the share sheet, with the panel's audit entry. The app asks only
  to add to the gallery, never to read it. Needs a new native build.
- **Unlimited credits for sub-customers.** A provider can exempt a
  sub-customer from credits with `unlimited_credits` (Partner API create and
  update, or the switch on the customer's page). Its sends are not refused
  for lack of credits and take nothing from its balance; they keep their
  cost, settle as usual and are added up in the usage report
  (`credits.unlimited`). The daily limit still applies (docs/PARTNERS.md
  "Unlimited credits", migration 00091).
- **Templates through the API.** An API key with `templates.manage` can
  submit a template for Meta's review (`POST /templates`), upload a media
  header's example file (`POST /templates/samples`) and delete a template
  (`DELETE /templates/{templateId}`); `templates.read` keys already list
  and read them. A `templates.read` or `templates.manage` key may also list
  the phone numbers (`GET /channels/phone-numbers`) to find the
  `account_id` a template is created on. Notification providers use the
  same operations with `templates.manage` next to their `partner.*`
  scopes (docs/PARTNERS.md "Creating templates").
- **`template.status` webhook event.** Sent when a template's review status
  changes (Meta approved, rejected, paused or disabled it), with the
  template's id, name, language, category, account and WABA, the new and
  the previous status and Meta's reason. Meta's status webhook and a
  template sync that finds a changed status both send it. Provider
  endpoints subscribe to it as a standard event. The panel's webhook form
  shows it in a new "Templates" group.

- **Website: optional Google Tag Manager container** (`GTM_ID`) for pixels of
  other companies. It loads only after marketing consent, with a data layer of
  its own, and its GA4 tags are blocked: GA4 stays with the site's own tag.
- **Website: search checks in the build.** The link check fails when the
  sitemaps and the indexable pages differ, when no link leads to a page and
  when two pages share a title or a description.

### Fixed

- **Sync right after connecting an account no longer fails now and then.**
  The template import that follows connecting an account runs in the
  background; a Sync pressed meanwhile inserted the same new templates at
  the same moment and could fail with a 500 (a duplicate on the template's
  Meta ID, which the upsert does not cover). Template syncs of one account
  now run one after the other.
- **The panel allows the public files' CDN.** `PUBLIC_ASSET_BASE_URL` now
  goes to `messora-web` too (docker-compose.yml): every page's CSP adds its
  origin (scheme and host only; https unless the panel runs on plain http;
  an unusable value is left out with an error in the log) to `img-src` and
  a new `media-src`, nothing else. `media-src` also allows `blob:`, so a
  picked video or audio file is measured before upload again (the default
  `'self'` blocked the object URL). Set the variable for both the API and
  the panel; the CDN needs no CORS, as the panel never reads the files'
  bytes from it.
- **Contact tags sent by id became tags named like an id.** The app sends
  names now, and the API resolves the id of an existing tag.
- **Audit logs say what happened.** The panel and the platform admin show
  each action in the user's language, with its code below it; search in the
  panel finds both.
- **Panel and admin screens checked in Turkish and English.** Messaging
  limits, throughput, delivery errors, template rejections, PayTR and
  subscription states are texts instead of raw codes; numbers, prices and
  dates follow the panel's language everywhere; a missing page explains
  itself and leads back. Forms say which field is wrong instead of
  "Invalid request", a broken e-mail link says what to do, and the sign-in
  page no longer opens with a passkey error. On phones, lists keep the
  name column readable, empty lists stay in view, the current tab is
  scrolled into view, and pages no longer scroll sideways.
- **Turkish and English everywhere.** API errors, validation messages and
  stored problems (WhatsApp account, token, campaign) that reached the
  Turkish panel and app in English are translated; raw values (pause
  reasons, price categories, template quality, permissions, workspace
  status) have labels. Numbers, percentages, amounts, file sizes and
  durations follow the chosen language. Search and upper case handle the
  Turkish i/İ/ı/I. The campaign report (XLSX, PDF) and the WhatsApp account
  warning e-mail come in the workspace's and the reader's language. One
  Turkish term per concept: "konuşma" for a customer conversation, "şifre",
  "token", "hızlı yanıt", "firma".

### Changed

- **CI runs only what a pull request needs.** A first `changes` job maps the
  pull request's files to areas (backend, OpenAPI, web, website, API
  reference, mobile, extensions, deployment, CI) and skips the jobs none of
  them needs: a website-only change no longer runs the Go suite, the images
  or the browser journeys. Pushes to `main`, manual runs and changes to CI
  itself run everything. The new `CI · every needed job passed` (`ci-ok`)
  check fails only when a job failed or was cancelled. CodeQL analyses only
  the changed languages on pull requests. `docs/TESTING.md`, "Changes gate".
- **Mobile: API keys and webhooks are only in the web panel.** Their
  operations left the mobile API subset, so older app versions answer "not
  available in the app" on those screens.
- **Messora AI is counted in AI credits.** Companies no longer read the
  tokens and the USD cost of calls with Messora's keys, from which the model
  could be worked out: the AI usage page, the campaign analysis and its
  report, the test console and the assistant show AI credits instead. Calls
  with an own key keep tokens and cost. In the API the fields stay and are
  `null` for Messora AI, next to a new `credits` field.
- **DeepSeek only with an own key.** The platform admin panel no longer
  accepts a DeepSeek key (nor an endpoint on deepseek.com) as Messora's key,
  default or assistant key, and one stored earlier is never used. **Before
  upgrading**, choose another default key if the default is a DeepSeek key;
  Messora AI is unavailable otherwise.
- **Legal texts on AI providers** in all six languages: with Messora AI
  Messora picks the provider from the published sub-processor list, with an
  own key the customer picks it and has its own contract with it.
- **AI models are chosen only with an own key.** A company without an own
  AI key (or with a plan that has none) uses Messora AI: the platform's
  default provider and model, paid with AI credits. Platform keys and models
  can no longer be chosen in the AI settings or a profile, and older choices
  are ignored. Nothing a company reads names the platform's provider or
  model any more (docs/AI.md). `GET /ai/platform-providers` is gone;
  `AISettings.system_ai_available`, `AIProfile.system_ai` and
  `AITestResult.key_source` are new. An own key that is switched off now
  falls back to the platform's default model, not to a platform key of the
  same provider. **Before this version runs, set the default AI key and model
  in the platform admin panel**; without them companies without an own key
  get `AI_NOT_CONFIGURED`.
- **Ad click ids need proof of consent.** The website hands over that the
  visitor allowed marketing cookies, and the API stores ad click ids of a
  sign-up only with it; an ad that leads straight to the sign-up page keeps
  the network's name. Deploy the website together with the app: until then
  click ids of new sign-ups are not stored.
- **Sign-ups with GitHub, Google or Apple keep where they came from.** The
  provider's round trip used to lose the campaign.
- **Website: the cookie question is asked again** (`CONSENT_VERSION` 2) of
  visitors who had accepted, because both categories now cover completed
  sign-ups and first payments; a full refusal stands. The cookie policy
  (1.4), the KVKK notice (1.5), the privacy policy (1.6) and the
  sub-processor list (1.5) say what is passed on, in all six languages.
- **Website measurement.** Google Ads and GA4 each run only with the consent
  of their own category, events before consent are dropped, and withdrawing
  consent deletes the Google cookies. The Content-Security-Policy allows Google
  only for the tags that are configured. A data protection request no longer
  counts as a lead. The cookie, privacy, KVKK and sub-processor pages (1.1)
  describe what loads, including Tag Manager and the media CDN.
- **Website sitemaps** give a `lastmod` only for pages that state a date;
  every page used to carry the build's date.
- **Partner API reference at its own address.** The notification
  providers' documentation moved out of the main API reference to
  `/docs/partner`, with its own navigation, search, introduction and
  machine-readable document (`/api/v1/partner/openapi.json`); the main
  reference (`/docs/api`, `/api/v1/openapi.json`) no longer lists the
  Partner API and links to it instead. Old `/docs/api/partner-api/…`
  addresses redirect to the new pages.
  - The single `partner` tag is split into Sub-customers, Credits,
    Messages, Templates & tariff, Opt-outs, Webhooks, Usage reports,
    Numbers and Settings, grouped as Customers & credits, Sending, Events,
    Reporting and Setup after the guides (onboarding, credits, sending,
    webhook events, usage, error codes).
  - Operation names read like the rest of the reference ("Create a
    sub-customer", "Grant credits", "Send a template"); query parameters
    and idempotency keys are described, with examples.
  - The introduction covers the address, authentication, scopes
    (`partner.read`, `partner.manage`, `partner.send`, `webhooks.manage`),
    rate and daily limits, idempotency, errors, pagination and webhooks.
- **API references: realistic samples.** Request and response samples are
  built from the schemas' examples (a response inside its `data`/`meta`
  envelope) instead of placeholder values, in both references.

### Fixed

- **Partner API.** A send Meta took but has not reported on is `accepted`
  without `sent_at` (it was shown as `sent` while its credits were still
  reserved), also in the status filter. Removing a stop word's global
  opt-out restores the marketing consent the word ended, so marketing
  templates reach the recipient again. The guides cover the message
  balance of numbers connected through Messora's Meta app, the consent
  errors and the `unlimited` figures, and their samples work as written.
- **API errors name the parameter.** A `422` for a header, query or path
  parameter that breaks its schema gives its name in `field`.
- **Provider panel.** Changing the cost of a template row with a
  language's own cost changes that language, not all the others. A refused
  new customer keeps the form, an existing external id says so, and
  customers open with the keyboard. Suspending a customer keeps the open
  tab, long names no longer push the figures out of the tables, the list
  warns by the customer's own low-credit threshold, and removing an opt-out
  that covers every customer says so.
- **WhatsApp connection.** Workspaces connected through Messora's Meta app
  no longer see the "signature check is off" warning.
- **Invitations.** The page shows the role in the visitor's language and
  the expiry in their time zone.
- **Admin panel: no second render with a chosen colour scheme.** With light
  or dark stored, the header's theme icon differed between server and
  browser, so React rendered every admin page again in the browser.
- **Mobile: Expo SDK 58 patches** (expo 58.1.1, @expo/ui 58.1.0,
  expo-router 58.0.34, expo-file-system 58.0.16, expo-notifications
  58.1.11). On Android, sheets sized to their content open in full instead
  of halfway. The native fingerprint changes, so the next release is a new
  build.
- **Website:** the cookie banner showed "Manage preferences" and "Save my
  choice" together and its top was out of reach on small phones; the plans'
  structured data had no image.
- **Media library: large phone photos work as WhatsApp images.** Library
  images over 4096 px, over 5 MB or in WebP were greyed out in the picker
  and refused as template headers, inbox images, offer images and template
  examples. A JPEG, PNG or WebP that decoded at upload (up to 40 M pixels)
  is now sent as a prepared copy: scaled to fit 4096×4096 and encoded as a
  JPEG of at most 5 MB. The stored original is unchanged; GIFs and
  undecodable images are refused as before.
  - Web picker: such images can be chosen (the tooltip says they are
    resized for WhatsApp), and a photo saved to the library from disk is
    checked after the library measured it.
  - Mobile: a template started from a new conversation names the library
    file instead of sending a public link to the original, so its header
    goes through the same preparation.
- **Mobile app (Android): rows, colours and overflow from device
  screenshots.** iOS is unchanged.
  - Form rows no longer wrap their title letter by letter: a short value
    keeps a capped share of the row and ellipsizes, a long or multi-line
    one (emails, hashes, numbers with labels) goes under the title.
  - A form section is one card with flat rows and dividers instead of
    separate filled boxes inside a card.
  - Native controls use Messora's indigo in light and dark: no wallpaper
    green on segmented buttons, no pink in dropdown menus.
  - Long-press menus keep a list row at full width (the pressed highlight
    covered half of it and a notification's time ran off the edge) and
    open on a solid surface with elevation.
  - Segmented labels stay on one line; four or more choices become a
    scrolling chip row (automation tabs).
  - Settings: the role sits under the email, which ellipsizes.
  - JavaScript only: the native fingerprint is unchanged, so it ships as
    an over-the-air update.
- **Website:** section headings that reveal on scroll stayed hidden in Chrome. A fully clipped element is never reported as visible there, so the page now watches the heading's container instead.

### Added

- **Notification providers: the foundation (Partner API).** A software
  company can send WhatsApp notifications to its own customers through
  Messora, from its own number (docs/PARTNERS.md, docs/PHASE-20.md P1).
  - **Admission by application only:** a new "Provider programme" page on
    the website (TR/EN) whose form posts to the public, rate-limited
    `POST /api/v1/partner-applications`; the platform admin's new
    **Providers** queue (filters, detail, timeline) approves an application
    by opening the provider workspace and inviting the applicant as its
    owner, or enabling a workspace the applicant already owns, and
    assigning a plan with the new `partner` feature and the public API; or
    rejects it with a reason. The applicant is e-mailed (TR/EN) when the
    application is received, approved or rejected; the platform admins are
    not e-mailed.
  - **`partner` plan feature:** edited in the plan editor; off in every
    existing plan and in the built-in default plan, never granted by
    rewards or codes. Without it every `/partner/*` operation answers
    `403 PARTNER_NOT_ENABLED`. New permissions and API key scopes
    `partner.read` and `partner.manage` (owners and admins).
  - **Sub-customers** (`/partner/customers`): records inside the provider's
    workspace keyed by the provider's `external_id` (creating is
    idempotent on it), with a display name, contact details, status and
    metadata.
  - **Credit ledger** (`/partner/customers/{id}/credits`): grants with a
    required expiry (`422 CREDIT_EXPIRY_REQUIRED`) and a required
    `Idempotency-Key` that holds for good, signed adjustments that never go
    below zero (`402 INSUFFICIENT_CREDITS`), the balance with the next
    expiry and the append-only ledger. Credits are spent soonest expiry
    first; reservations lock the customer and its lots, so concurrent sends
    never overspend; a five-minute platform job (`partners:expire`) writes
    expired remainders off. Reserve, consume and release are ready for the
    sending path (P2).
  - **Template credit tariff** (`/partner/templates`): the approved
    templates of the provider's numbers with their variables and what a
    send costs (per template, optionally per language; 1 by default).
  - The panel's plan page shows when the provider programme is active.
    Migrations 00080–00083.

- **Notification providers: sending and events (Partner API, P2).**
  Credit-checked notifications for sub-customers, their settlement, webhook
  events with the sub-customer, reply attribution and opt-outs
  (docs/PARTNERS.md, docs/PHASE-20.md P2).
  - **Notification mode** of a WhatsApp number (`PUT
    /partner/numbers/{id}/notification-mode`, and a "Notification mode"
    column for providers in Settings → WhatsApp numbers): its conversations
    leave the inbox and the operations center, the AI, automations and
    auto-replies stop answering on it; replies and statuses are stored and
    reach the webhooks; a stop word (İPTAL, DUR, STOP, …) records a global
    opt-out.
  - **`POST /partner/messages`**: an approved template for a sub-customer
    (`customer_id` or `external_id`) with a required `Idempotency-Key`
    that holds for good. Checks in order: active customer (`409
    PARTNER_CUSTOMER_SUSPENDED`), not opted out (`422
    RECIPIENT_OPTED_OUT`), approved template, the daily limit (`429
    PARTNER_DAILY_LIMIT`), then the template's cost is reserved (`402
    INSUFFICIENT_CREDITS`) and the message queued through the existing
    sender, in one transaction. `GET /partner/messages/{id}`: status,
    timestamps and credits.
  - **Settlement:** Meta's `sent`, `delivered` or `read` consumes the
    reservation, a failure releases it, exactly once even with retried
    webhooks.
  - **Company name:** the sub-customer's display name fills the template
    variable the provider chose (`PUT
    /partner/templates/{name}/company-name`) or one named `company_name`;
    a value in the request wins.
  - **Daily limit** per sub-customer (`daily_limit`, refused with 429
    until the workspace's next day) and **low-credit threshold** per
    sub-customer or provider default (`/partner/settings`).
  - **Webhook events** through the signed webhook system, subscribed with
    `/partner/webhook-endpoints` or the panel's new "Partner API" event
    group: `message.sent`, `.delivered`, `.read`, `.failed`, `credit.low`
    (once per crossing), `credit.expired`, `recipient.opted_out`,
    `reply.received`; every payload carries `customer {id, external_id,
    display_name}`.
  - **Reply attribution:** a quoted (or reacted) notification's customer,
    else the customer that messaged the recipient last, else none;
    `other_customers` of the last 30 days.
  - **Opt-out list** (`GET`/`POST`/`DELETE /partner/opt-outs`), global or
    per sub-customer.
  - Migrations 00085–00088.

- **Notification providers: usage reports, panel and docs (Partner API,
  P3).** (docs/PARTNERS.md "Usage", docs/PHASE-20.md P3.)
  - **`GET /partner/usage`**: per sub-customer and per day, week or month
    in the workspace's time zone, for a customer (`customer_id` or
    `external_id`) or a filter (`q`, `status`): sends by current status
    (they add up to the total), the ledger's credits by kind (granted,
    reserved, consumed, released, expired, adjusted), the balance now with
    the credits expiring in the next 30 days, the last send, and Meta's
    cost as an estimate per currency (`estimated: true`, rate card ×
    Meta's pricing category, with priced and unpriced counts). Totals, every
    period of the range (also empty ones) and paged customers.
  - **CSV export** of the same report (`format=csv` or `Accept: text/csv`):
    one row per customer (up to 10,000) and a totals row, formula-safe.
  - **`GET /partner/messages`**: the sends, newest first, by customer,
    status and days.
  - **Platform admin reports** (`GET /platform/partners/report`, `GET
    /platform/partners/{tenantId}/report`): every provider's
    sub-customers, sends by status, credits and Meta cost estimate in a
    range with a series, and per provider its top customers and failure
    reasons.
  - **`partner.send` scope:** only `POST /partner/messages`, `GET
    /partner/messages/{id}` and `GET /partner/templates`; `partner.manage`
    now allows every Partner API operation (also the reads). Owners and
    admins have it.
  - **Unsettled sends are released after 7 days:** a send Meta never
    reports on gets its credits back in the `partners:expire` job and the
    provider receives the new **`message.unknown`** event; a late report
    from Meta charges nothing.
  - **`reply.received` only for numbers in notification mode**; replies to
    other numbers keep the workspace's `message.received`. Stop words stay
    global for the whole provider number.
  - **Provider panel:** "My customers" (list, customer detail with
    credits, grants, adjustments, recent sends, opt-outs and suspension),
    a usage page with charts and CSV, and Partner API settings; only for
    workspaces with the partner feature. The platform admin's Providers
    area gets the provider report.
  - **API reference:** a "Partner API" section with guides (overview and
    onboarding, credits, sending, webhooks with example payloads, usage
    reports, error codes) before the partner operations.
  - Migration 00090.
- **Mobile app: reactions on the bubble, contact selection and a new
  media detail.**
  - **Reactions** sit in a WhatsApp-style badge under the message they
    react to (both sides, the customer first, a count when both reacted);
    a tap shows who reacted and when. The long-press menu's six reactions
    send through `POST /conversations/{id}/messages` (`type: reaction`
    with the message's id), change the bubble at once, toggle off on the
    same emoji and can be removed; `message.updated` (changed: reactions)
    refreshes the thread. Only reactions whose message is older than the
    history stay as a compact line.
  - **Contacts:** "Select" in the header or a row's long-press menu,
    checks on rows, select all (the whole search or tag filter, minus
    unticked rows), the count in the header and a native menu of bulk
    actions through `POST /contacts/bulk`: add or remove a tag, delete
    (with a confirmation), a conversation for a single contact and a
    vCard of the loaded rows through the share sheet. Each action shows
    only with the member's permission.
  - **Library:** the file screen is rebuilt like the contact screen: a
    large preview (pinch-zoom photos, an inline video player, audio in
    place, a document card), then native sections for share or save, copy
    link, rename, folder and tags, details (type, size, dimensions,
    duration, uploader, dates, last use), sharing, where it is used and
    delete. Grid tiles show a video's length or a document's type.
  - No new native module and no API change (every operation was already
    in the mobile subset).

- **Mobile app: native UI (Expo UI) and a WhatsApp-grade chat** (stage A
  of two). The app now runs on Expo UI (`@expo/ui`: SwiftUI on iOS,
  Jetpack Compose on Android) and expo-router's native tabs (Liquid Glass
  on iOS 26, Material 3 bottom navigation on Android) with native stack
  headers, large titles and search bars.
  - **UI kit** (`apps/mobile/src/ui/kit`): native forms and rows, context
    and action menus, sheets, buttons, segmented controls, list cells
    with swipe actions, empty, loading and error states, and the stack
    options every module uses. The other modules move to it in stage B.
  - **Inbox:** WhatsApp-style rows (avatar with the AI or assignee badge,
    last message with ticks and a kind icon, unread count), chips (all,
    unread, mine, unassigned), label and status menus, the native search
    bar, swipe actions and a long-press menu.
  - **Chat:** bubbles with tails and groups over Messora's own wallpaper,
    sticky day pills, the "unread messages" line, ticks (clock, sent,
    delivered, read in blue, failed with retry), swipe right to reply with
    the quote in the bubble (tap to jump), a native long-press menu
    (reply, react, copy, message info), photos with pinch zoom, video
    thumbnails, voice messages with a waveform bar, file cards, location
    and contact cards, reactions, jump to the latest with a count, the
    window countdown in the header and the contact panel. The composer
    sits on the keyboard (interactive dismissal, edge-to-edge insets) with
    "+" attachments, quick replies, internal notes and hold-to-record voice
    messages (AAC); with the window closed it becomes the template sender.
  - **Template sender:** a native sheet with search and categories, a live
    preview bubble, Meta's rules for every value and the category note.
  - New native modules (a new native build is needed; OTA cannot deliver
    them): `@expo/ui`, `@shopify/flash-list`,
    `react-native-keyboard-controller`, `expo-symbols`; `expo-audio` now
    asks for the microphone.

- **Mobile app: every module on the native UI kit** (stage B). Contacts,
  notifications, search, overview, campaigns, templates, automations, AI
  agents, the assistant, analytics, offers, the library, support, team,
  channels, audit, developer tools, settings and the welcome, sign-in and
  add-workspace screens now use native stack headers (large titles,
  search bars, header buttons), native lists with swipe actions, context
  menus and pull to refresh, native forms with inline validation and
  Save/Cancel in the header, native sheets and segmented controls.
  - Modules under More share the More tab's stack, so the system back
    button works everywhere; assistant and support chats cover the tab bar
    like a conversation, with the inbox's keyboard-aware composer.
  - The media-library picker is a native sheet that also opens from inside
    the composer's and the template sender's sheets.
  - The template builder keeps its live preview, now the chat's template
    bubble, beside the form on tablets.
  - New kit pieces: header text buttons, native text fields, a list
    wrapper with every state, scroll and grouped boxes, filter chips,
    sheet rows, fields and buttons, status pills and notices. The old
    screen primitives are removed.
  - UI only: no API or OpenAPI change, and no new native module.
- **Reactions on the message they react to:** like WhatsApp, a reaction
  shows as an emoji badge under the bubble it reacts to (with a count when
  both sides reacted) instead of a separate line. Each side has one
  reaction per message: a new emoji replaces it, an empty one removes it.
  - API: messages carry `reactions` (`emoji`, `direction`, `by`, `at`) and
    reaction messages `reaction` (`target_message_id`, `target_wamid`,
    `emoji`), also in the mobile subset. The conversation history leaves
    out reactions whose target is stored; reactions to messages older than
    the history stay as rows. `POST /conversations/{id}/messages` accepts
    `type: reaction` with the target's Messora id. A reaction change
    publishes `message.updated` (`changed: reactions`) for the target.
  - Panel inbox: react from a message's hover menu (six quick emojis, the
    same emoji again or "remove" takes it back), shown at once and kept
    live through realtime; a compact line for reactions to older messages
    (TR/EN).
  - Migration 00071 adds a partial index for the reaction lookup; existing
    reactions already name their target in the stored payload.
- **Panel inbox: reply to a message (quoted replies):** like WhatsApp, a
  message's hover menu and right-click menu have "Reply". The quote
  (sender, a line of the text or the media kind) sits above the composer
  until the message is sent or the quote is closed (× or Escape), and the
  message goes out as a WhatsApp reply to it (Meta `context.message_id`).
  Quoted replies show the quote in their bubble, for the customer's
  replies and ours; clicking it scrolls to the original and marks it for a
  moment, loading older pages when needed (up to 1,000 messages), or says
  the message is not available. Text and media can quote, templates
  cannot; "Reply" is only offered while the 24-hour window is open, to
  members who may reply, for messages that reached WhatsApp (TR/EN).
  - No API change: `POST /conversations/{id}/messages` already takes
    `reply_to` (the quoted message's WhatsApp id) and messages return it as
    `reply_to_wamid`.
- **Full emoji picker for reactions and the composer:** "+" after the six
  quick reactions opens a full picker (frimousse, MIT, lazy loaded with
  Emojibase's data bundled; nothing is fetched from a CDN): categories with
  tabs, search with English and Turkish words, the recently used row, skin
  tones, keyboard navigation (arrows and Enter from the search field), the
  panel's light and dark themes. The composer gets an emoji button with the
  same picker that types at the caret. The quick six stay fixed, as in
  WhatsApp, so they are always where the hand expects them; an emoji chosen
  from the picker shows after them while it is our reaction, and recent
  emojis lead the picker. Recent emojis and the skin tone are kept per
  browser. Emojis newer than Emoji 15.0 are left out, as many systems do
  not draw them yet.

- **Company data requests (export, anonymization, deletion):** a workspace
  owner (new permission `privacy.manage`, owner role only) asks for them in
  Settings → Data and privacy after entering the account password (and a
  two-factor code when they use one) and accepting the declarations of the
  kind; the text, version, time, address and person are recorded.
  - **Export:** a ZIP with a JSON and a CSV file per entity (contacts,
    conversations, messages, campaigns and recipients, templates,
    automations, offers, library and media metadata, tags, segments,
    members, audit log, invoices, proformas, payments, settings …) and the
    company's stored files, encrypted with AES-256 (WinZip AES,
    `go.foxforensics.eu/go-zip` v1.0.0, BSD-3-Clause). Its random password
    is sealed with the encryption key and shown only in the panel after the
    account password is entered again; it is never e-mailed. The link
    lasts 7 days (platform setting), every download and password view is
    audited, and a job removes expired files. Exports start at once when
    the platform turns on automatic approval (off by default), otherwise
    they wait for a platform admin.
  - **Anonymization and deletion** always need a platform admin's approval
    and then wait for a cooling-off period (30 days, platform setting)
    during which the company can cancel. Anonymization masks contacts,
    message contents, notes and accounts and removes media, keeping the
    rows statistics come from; deletion removes the company's rows and
    files. Both close the workspace and end Messora-managed WhatsApp
    connections; invoices, proformas and payments are kept with personal
    contact details masked (tax retention), as is the request's record.
  - Platform admin: a Data requests page (queue, declarations, timeline,
    approve, reject with a reason) and the settings; the KVKK 30-day
    deadline raises the support deadline alert five days before.
  - E-mails (TR/EN): request received, approved, rejected, export ready,
    cooling-off started, cancelled, completed or failed; platform admins
    are told about a request waiting for approval.
  - Help center article "Company data requests".
- **Discount and bonus codes:** percentage and fixed-amount discounts on
  plan periods (one period, N periods or every period; plans, billing
  cycle, validity window, total and per-company limits, first purchase
  only, minimum price; one discount at a time) and bonus codes that grant
  AI credits, message balance, trial days or a plan feature for some days.
  A workspace enters a discount code with its plan choice (each plan is
  quoted before payment) or redeems a code under Billing → Redeem a code.
  The discount is a line of its own before VAT on the proforma and the
  invoice, so card (PayTR) and transfer payments are for the discounted
  total; renewals, automatic card renewals included, carry it until its
  periods are used. The platform admin panel gets Codes: codes and
  batches of unique codes with CSV download, redemptions (with release)
  and what the codes gave away. Errors: `CODE_NOT_FOUND`, `CODE_INACTIVE`,
  `CODE_NOT_STARTED`, `CODE_EXPIRED`, `CODE_LIMIT_REACHED`,
  `CODE_ALREADY_USED`, `CODE_NOT_APPLICABLE`, `CODE_NOT_STACKABLE`.
  Proformas and invoices gain a `discount` amount and lines a `kind`.
  Rights are granted by a reusable rewards service (also for the referral
  programme); a feature granted for some days is switched on by the
  entitlements provider and ends by itself. Migrations 00065–00066.
- **Referral programme:** every workspace gets an invitation code and a
  sign-up link (`/signup?invite=CODE`; the website keeps `?invite=` for the
  visit and adds it to its sign-up links, and GitHub/Google sign-ups keep
  it). A company that signs up with it gets extra trial days and an
  automatic first-purchase discount (a discount code the platform admin
  chooses); the inviting company is rewarded only after the invited
  company's first payment and a hold period (14 days; a refund within it
  cancels the referral). Rewards are tiers granted once through the
  rewards service (e.g. 1 paying referral → AI credits, 10 → one month
  free); a reward the company cannot get yet waits and is retried.
  Anti-abuse: the same owner (aliases folded), company e-mail domain
  (public providers excepted), the inviting company's own address or the
  same stored card block a referral; a repeated address, a burst of
  sign-ups or the monthly limit (10) send it to a review queue. Settings →
  Referrals shows the code, link, terms, progress to the next tier, the
  invited companies (masked) with their status and the rewards. The
  platform admin panel gets Referrals: review queue (approve, reject,
  revoke), every referral with filters, rewards (revoke), companies' codes
  (switch off), statistics and the programme's settings (off by default).
  E-mails (TR/EN) to the inviting owners: a company joined, a reward was
  granted. Help center article "Referral programme". Migration 00070.
- **Period extension reward:** the rewards service can move a company's
  running paid period (and its next renewal) by days or months for free;
  an unpaid renewal is issued again for the new end and automatic card
  renewal charges that one; a trial is extended instead.

### Changed

- **Reading a conversation reads its notifications:** when a person marks a
  conversation read (`POST /conversations/{id}/read`, panel and mobile app),
  their unread notifications about it (new messages, assignment, handover,
  note mentions) are marked read too, with one `notification.read` event
  each on their realtime channel, so the bell and the mobile badge drop at
  once. Other people's notifications are unchanged.
- **API reference on Fumadocs:** `/docs/api` is a separate small Next.js app
  (`apps/docs`, image `messora-docs`, Compose service `messora-docs`; Caddy
  routes `/docs/api` and below to it on every app host) instead of Scalar
  inside the panel. It reads the public OpenAPI document from the API at
  run time for the host it is opened at (a Kurumsal workspace's own address
  shows its own API address), keeps it for five minutes and keeps serving
  the last one while the API is down. The introduction is the document's
  own; the navigation follows its tag groups; search, curl and other code
  samples with a `msk_live_YOUR_KEY` placeholder, a request playground, light
  and dark themes, an "API v1" badge and a system health popover (the
  public `/api/v1/status`). Fonts and highlighting are bundled; nothing
  loads from other origins and nothing links out of the reference. Only
  its home page is indexed (canonical URL, Open Graph and Twitter card);
  every page below it is `noindex, follow`, and the panel's robots.txt now
  allows `/docs/api`.
  `@scalar/api-reference-react` is removed from the panel.
- **Plan catalogue left out of the reference:** `GET /plans` is marked
  `x-messora-unlisted` and no longer appears in the public document, the
  reference or docs/API.md (the "Plans" group goes with it). The endpoint
  itself is unchanged: anonymous, any host, CORS `*`, read by the
  marketing site's pricing.

### Fixed

- **Mobile app on Android: chat time, swipe to reply and layout.**
  - Every bubble showed a stray "00:00" over its time on Android: the room
    the last line keeps for the time and ticks was a transparent copy of
    the time, which Android drew. It is now figure spaces only (U+2007, no
    glyph), sized to the real time (12-hour times too), the ticks and the
    offline mark; short last lines still widen the bubble and long ones
    still wrap before the time.
  - Swipe to reply grabbed vertical scrolls, so the thread hardly
    scrolled up on Android. It is now a pan that starts only after 24 pt
    to the right and gives up after 10 pt up or down; swipeable list cells
    need 20 pt sideways on Android.
  - The Android type scale drops the font's extra padding (text sits
    centred in pills, badges and rows); filter chips and unread badges
    grow with large text instead of clipping; the chat title leaves room
    for the back arrow and the menu; React Native rows inside forms and
    auto-sized sheets take the row's width, so their text wraps instead
    of running past the edge.
  - JavaScript only: the build fingerprint is unchanged and it ships as an
    update.

## [0.16.1] - 2026-11-30

The repository becomes a monorepo: apps/backend (Go), apps/web (panel and
admin), apps/website, apps/mobile and packages/openapi. Build contexts, CI
path filters and generators follow; images and behaviour are unchanged.

## [0.16.0] - 2026-11-30

Workspace quiet hours that hold campaign and automation sends until the
window ends; billing (payment due, payment failed) and plan-limit
notifications for contacts, storage, AI credits and API calls; and MCP
Client ID Metadata Documents with brand recognition limited to the brand's
own redirect domains.

## [0.15.0] - 2026-11-30

The Messora mobile app (Expo, Android and iOS, phone and tablet) with its
backend: native sign-in with device-bound tokens, devices and sessions,
Expo push notifications and the generated mobile API subset. Phase 18
screens polished for phones, dark mode and both languages. CI runs in about
ten minutes: a migrated template database per test process, sharded Go and
Playwright jobs, images built once and cached.

### Added (mobile app backend)

- **Native sign-in for the mobile app** (`/mobile/auth/…`, docs/MOBILE.md):
  e-mail/password and TOTP with the panel's limits, lockout and
  new-device `login_alert`; Google ID tokens (signature, issuer, Android/iOS
  audiences, server nonce; P7 linking); one-hour access tokens (`msa_`) and
  rotating refresh tokens (`msf_`) bound to a device, with reuse detection
  that ends the session and a 10-second grace window that hands the same
  pair back to the installation that just refreshed (lost responses, racing
  refreshes); workspace switching; devices listed and revocable from the web
  (`/me/devices`, sessions show their device). Migration 00057.
- **Panel**: Account → Security → "Devices and sessions" (the app's devices,
  sign out a device); Account → Notifications and Settings → Notifications
  gain the "Mobile app" column and "Show message previews"; admin panel →
  Platform settings → Mobile push (sealed Expo access token); Android and
  iOS client IDs on the Google card of Sign-in methods.
- **`mobile_push` notification channel** through Expo (receipts, dead tokens
  pruned, quiet hours, coalescing, IDs only unless previews are on), the
  device's push token (`PUT /mobile/device`), the Expo access token sealed
  in platform settings (`/platform/mobile-push`).
- **Mobile OpenAPI subset**: `x-mobile: true` on the member operations,
  `make mobile-api` writes `mobile/openapi.yaml`, CI fails when it is stale;
  the lint refuses billing, platform and panel- or API-key-only operations.

### Added (Phase 18 follow-ups)

- **MCP Client ID Metadata Documents:** a client may use an https URL as
  its `client_id` instead of registering (docs/MCP.md). The document is
  fetched through the SSRF-safe client (public https addresses only, no
  redirects, 5 s, 16 KiB), cached as its cache headers say (30 s to 24 h),
  and must name its own URL; redirect addresses match exactly. Advertised
  in the authorization server metadata; the consent screen shows the
  document's name, logo and host; it counts as a brand only when every
  redirect address is the brand's own (never on multi-tenant hosting
  domains such as n8n.cloud or vercel.app), otherwise a brand name gets the
  impersonation warning. Migration 00060.
- **Plan-limit notifications** for contacts (panel, API and automation
  sends to a new number, imports), storage (library, import files, logo),
  AI credits and API calls: `plan.limit_approaching` at 80 % and
  `plan.limit_reached` on the first refusal (AI credits: when none are
  left), once per limit and period (`plan_limit_notices`, migration 00059),
  to owners and admins. A refusal whose transaction rolls back is reported
  after it, in its own transaction. There is no per-period message limit.
- **Payment notifications:** `billing.payment_due` three days before an
  open renewal is due (naming the card automatic renewal charges, last
  four digits only) and `billing.payment_failed` for every failed card
  attempt, with a TR/EN summary, to owners and admins.
- **Workspace quiet hours** (Settings → Messaging → Quiet hours,
  `GET/PUT /settings/quiet-hours`, also in the mobile subset): a daily
  window on chosen days in the workspace time zone. A running campaign
  pauses with reason `quiet_hours` and resumes by itself at the window's
  end (a resume asked meanwhile is scheduled for the end); a campaign
  message whose send comes inside the window waits for the end; an
  automation's send step is rescheduled to the end. Inbox replies, the AI's
  conversation replies, consent confirmations and API sends are not
  affected.

## [0.14.0] - 2026-11-30

Phase 18: card payments with PayTR and auto-renewal, TCMB exchange rates and
contact-tier quotas; a rebuilt platform admin panel; grouped settings and a
sector-aware setup wizard; Meilisearch search with a command palette; live
inbox fixes and a notification center (in-app, web push, e-mail); passkeys
and GitHub/Google sign-in; support tickets and feedback, with inbound e-mail
to merhaba@/kvkk@ landing in the support inbox; a shared media library; an
OAuth 2.1 MCP server and an in-panel AI assistant using the same tools;
status.messora.tech with monitoring and alerts; English public URLs with UTM
attribution; a help center with Meta App Review screencasts; and the Plate
rich-text editor.

### Added (Phase 18 P14: content)

- **Help center** at messora.tech/help and /en/help: 22 illustrated
  articles in Turkish and English, categories, in-browser search with
  Turkish folding, breadcrumbs, previous/next, "was this helpful",
  HowTo/FAQPage/TechArticle data and a help sitemap. Screenshots are real
  panel captures regenerated with `make help-screenshots`.
- The panel's help menu opens the help center and the main empty states
  link their article; the platform's default help address is `/help`
  (migration 00052) and e-mail footers link it in the e-mail's language.
- Meta App Review screencasts (TR/EN) generated with
  `make meta-review-videos`; use-case texts in docs/META-APP-REVIEW.md.

### Fixed (Phase 18 P14)

- Role cards name the AI, library, search and support areas; G then O
  opens notifications (B is the library).
- The website's status page links status.messora.tech.

### Added (Phase 18 P11: AI assistant)

- **AI assistant in the panel** (docs/ASSISTANT.md), built with
  assistant-ui: a side panel from the top bar, ⌘J and the command palette
  ("Ask the assistant", a typed query is asked right away), and the
  `/assistant` page with the member's chats (new, rename, delete).
  Streamed answers with sanitised markdown, tool cards with arguments and
  results, suggested first questions, TR/EN, dark mode, phones.
- **Same tools as the MCP server**, run in-process as the member with the
  member's role and the plan's tool packs; read tools run at once, every
  write tool waits for an **approve / decline card**. Changes are audited
  "via the AI assistant" (`audit_logs.via = 'assistant'`,
  `assistant.tool_call`, `assistant.tool_denied`).
- Server-side tool-calling loop with step, token and time budgets and
  cancellation; the provider layer now gives tool turns back to
  Anthropic, OpenAI, Gemini and DeepSeek and streams text where it can.
- Runs on **Messora's AI keys** (the platform admin chooses the assistant's
  model) and is paid with **AI credits** (usage purpose `assistant`, in
  the AI usage page and the monthly budget). Plan feature `ai_assistant`
  (Growth, Pro, Enterprise); a locked module elsewhere. Platform admin:
  **Assistant usage** per workspace. Migration 00051
  (`assistant_threads`, `assistant_messages`).
### Added (Phase 18 P15: inbound e-mail, signature, rich-text editor)

- **Inbound e-mail into the support inbox** (docs/SUPPORT.md "Inbound
  e-mail"): mail to `merhaba@`, `kvkk@` … of the base domain reaches
  Messora through Resend's `email.received` webhook
  (`POST /webhooks/resend/inbound`, Svix signature, idempotent per e-mail)
  and becomes a ticket of the platform inbox without a company, or a reply
  on the ticket whose thread (In-Reply-To/References, or `MSR-T-000123`
  from the requester) it answers. No mailboxes. Addresses map to
  categories in the admin panel (`merhaba@` → General, `kvkk@` → the new
  **KVKK request** category: 30-day resolution target, `support_sla_due`
  alert five days before). Auto-replies, bounces, lists, spam, oversized
  mail and more than N mails an hour per sender are dropped; quoted
  history is stripped, the original HTML kept sanitized for a sandboxed
  view; attachments follow the support attachment rules.
- **Replies by e-mail** from the address the mail came to, in the
  sender's thread, with attachments; a "we received your request"
  confirmation to the sender (`support_email_reply`,
  `support_email_received`).
- **E-mail signature** (TR/EN, rich text with name, title, links and a
  logo) under every support reply e-mail, with a preview in the admin
  panel.
- **Plate rich-text editor** (`platejs` 53): one lazy-loaded editor with a
  slash menu, floating toolbar, Markdown shortcuts, checklists, tables and
  file paste; Markdown in and out. Used for support tickets and replies,
  the admin composer, canned responses and the signature. The safe
  Markdown renderer reads task lists, tables, rules and strikethrough.
- Migration 00050: e-mail tickets (nullable company, requester, inbound
  address, linked user and workspace), e-mail ids, sanitized HTML,
  `support_inbound_emails`. Platform job `support:inbox_tick`.
### Added (Phase 18: panel follow-ups)

- **Template defaults** (Settings → Messaging): a default language,
  category and optional footer that the template builder fills in for every
  new template; existing templates do not change. Stored in the workspace
  settings, `GET/PUT /settings/template-defaults` (changes need
  `settings.update`).

### Changed (Phase 18: panel follow-ups)

- **Search results open the record**: template, offer, webhook and member
  hits link to their list page with `?id=<uuid>`, which opens the record
  (template details, the offer editor, the webhook's deliveries) or marks
  and scrolls to its row. A record the page does not hold (a capped or
  filtered list) is loaded by id, with the new `GET /templates/{templateId}`
  for templates; only a 404 shows the list and a "not found" toast.

### Fixed (Phase 18: panel follow-ups)

- `scripts/e2e.sh` always removes its Compose project and volumes on
  success, failure and Ctrl-C (unless `KEEP_STACK=1`): the cleanup trap ran
  from `frontend/`, where the relative Compose file paths did not resolve.
  It also removes the images it built (`messora/*:<project>`), but only
  under its own per-project tag: a `MESSORA_VERSION` set by the caller
  (`dev`, a release) keeps its images.

### Added (Phase 18 P10: MCP server)

- **MCP server** at `/mcp` of every workspace address (streamable HTTP,
  stateless, official Go SDK; docs/MCP.md): Claude, ChatGPT, Cursor, VS Code
  and other AI clients work in the workspace as the member who connected
  them, with exactly that member's role. 61 tools in nine packs (contacts,
  inbox, messages, templates and offers, campaigns, automations, webhooks,
  media library, search and analytics); critical operations (deleting,
  members and roles, API keys, billing, security, exports) are never tools.
- **OAuth 2.1 authorization server**: RFC 8414 and RFC 9728 metadata,
  dynamic client registration (RFC 7591), PKCE S256 only, refresh token
  rotation with reuse detection, revocation (RFC 7009); tokens bound to the
  workspace and the MCP address, stored hashed. Migration 00049
  (`oauth_clients`, `oauth_grants`, `oauth_codes`, `oauth_tokens`,
  `audit_logs.via`, `via_client`).
- **Consent screen** `/oauth/authorize` (TR/EN): the client's logo when
  recognised, an "unverified" warning otherwise, the workspace (switchable),
  the tool packs with the member's tool counts.
- **Connected apps** in Settings → Developer (disconnect; admins see every
  member's) and **MCP connections** in the platform admin panel.
- Plan features `mcp_server` (no longer "planned") and `mcp_contacts` …
  `mcp_insights`; each connection has an API key's request budget and
  counts toward the monthly API quota; `idempotency_key` on tools whose
  operation takes one. Audit entries made through an app say "via <app>
  (MCP)", plus `mcp.tool_call`.

### Added (Phase 18 P9: media library)

- **Company media library** (`/library`, docs/LIBRARY.md): upload once
  (drag and drop, several at once), reuse everywhere. Grid and list views,
  search, filters by kind, tag, folder, owner and visibility; rename, tag,
  move, share (private ↔ team), delete with an in-use warning, a detail
  drawer with preview, metadata, where used and a signed link. Usage
  against the plan's storage limit.
- Files are stored once per workspace (SHA-256 dedupe), images get a
  preview; private files are their uploader's only. Uploads count toward
  `storage_bytes` (409 `PLAN_LIMIT_REACHED`). Migration 00048
  (`media_assets`, `media_asset_meta`, `media_asset_uses`,
  `offers.image_asset_id`, permissions `library.read`, `library.upload`,
  `library.manage`).
- **Shared picker** with "Upload" and "Library" tabs in campaign and inbox
  template headers, automation template steps, the template builder's
  header example, inbox attachments and offer images. A new upload offers
  "Save to library" (on for images and videos) and "Share with team" (the
  workspace setting); WhatsApp's limits are checked when a file is chosen.
- API: `/library`, `/library/settings`, `/library/assets` (list, upload,
  get with uses, update, delete, content, signed link),
  `/templates/samples/library`; `asset_id` on `MediaRef` and
  `TemplateHeaderMedia`, `image_asset_id` on offers.
- **Meta media ids are reused:** a library file is uploaded to Meta once per
  sending number and its id reused until a day before Meta's 30-day
  expiry (a campaign uploads its header image once).
### Added (Phase 18 P8: support tickets and feedback)

- **Support tickets in the panel** (`/support`, `/support/new`,
  `/support/<id>`, TR/EN): category, priority, subject, a Markdown
  description, screenshots (screen capture with `getDisplayMedia`, else an
  image) and files, and the context sent with it (page, browser, operating
  system, app version, workspace, user) shown before sending; the
  conversation with the support team, close / reopen and a satisfaction
  rating. Ticket numbers like `MSR-T-000123`.
- **Help & support** in the sidebar (tickets, a new ticket about the current
  page, feedback) with a badge for unread replies and a toast when support
  answers; **quick feedback** with an emoji scale, text and a screenshot.
- **Support inbox in the platform admin panel** (`/tickets`): filters by
  status, category, priority, company and assignee, SLA timers (first
  response, resolution); the ticket page with internal notes, canned
  responses, files, status/priority/category/assignee, merging duplicates,
  a link to the company and one-click support access; the feedback board
  (`/feedback`: ratings, tags, turn into a ticket); support settings
  (`/settings/support`: categories, SLA targets, automatic closing,
  attachment limits, notification recipients, canned responses).
- E-mails `support_ticket_received`, `support_reply` and
  `support_new_ticket` (TR/EN, the unified design system), sent through the
  platform sender.
- Migration 00047: tenant-scoped tickets, messages, attachments and
  feedback with platform access, internal notes hidden from the application
  role by a restrictive policy, the `support.manage` permission (owner,
  admin) and the hourly `support:tick` job (automatic closing, unsent
  uploads). docs/SUPPORT.md.
### Changed (Phase 18 P3: the company panel)

- **Settings have their own navigation**, grouped: Workspace (general,
  language and time, team and roles, plan and usage, billing), Channels
  (WhatsApp connection, numbers, Meta prices), Messaging (consent and
  opt-out, campaign protection), AI (settings, agents, providers, models,
  usage), Developer (API keys, webhooks, API reference), E-mail, Security
  (two-factor and sessions, audit log) and Notifications. A rail on wide
  screens, a select on phones; every page has its own title and
  description, save bars stick to the screen while there are changes, and
  leaving a page with unsaved changes asks first.
- **Moved under /settings:** `/users` → `/settings/team`, `/api-keys` →
  `/settings/api-keys`, `/audit` → `/settings/audit-log`, `/channels` →
  `/settings/phone-numbers` (old addresses answer 308 on workspace hosts,
  query kept; the admin host keeps its own `/users` and `/audit`). The
  language and time defaults moved from General to `/settings/regional`.
- **Webhook endpoints are created in a stepped sheet:** address (HTTPS and
  private-network hints), events grouped by category with select-all,
  search, Turkish/English descriptions and an example payload per event,
  a summary, then the signing secret and a test delivery whose status
  code, latency and response excerpt are shown. The same sheet edits.
- **Modules outside the plan are locked:** one feature → module mapping
  (API keys, webhooks, AI agents; MCP and the AI assistant prepared). The
  sidebar shows a lock and opens a feature intro (what it does, three
  points, the plans that include it from the plan catalogue, "Upgrade
  plan", "Learn more" on messora.tech); the module's address shows the
  same intro full page, or a notice above what is left after a downgrade.

### Added (Phase 18 P4: setup wizard)

- **Sector step** after the organisation (e-commerce, retail, healthcare
  and clinics, education, travel and hotels, real estate, service
  businesses, other), stored on the company (`tenants.industry`, migration
  00046). A **sector guide** copied from the website's solution pages:
  example templates (saved as **template drafts**, `/template-drafts`,
  opened in the template builder with `?draft=`), presets with the
  sector's welcome text (`POST /automations/presets/{key}/install` takes an
  optional `name` and `values`) and tips. "Create these" waits for a
  WhatsApp connection; until then the selection is saved
  (`setup.suggestions`). The guide stays at `/recommendations`, linked
  from the dashboard.
- The e-mail step appears only on plans with `custom_smtp`; with Tech
  Provider on, the WhatsApp step offers "Connect with Meta (recommended)"
  first and the own Meta app second, and shows a running onboarding.
- Flags (SVG) next to language names in every language picker.
### Added (Phase 18 P5: global search)

- **⌘K finds the workspace's data, not only pages.** A bundled Meilisearch
  (new `meilisearch` service, internal network only, master key from
  `messora init`, `meili-data` volume, 1 GB limit) indexes contacts (name,
  phone in the forms people type, e-mail, tags, custom fields),
  conversations, messages of the last six months (template messages by
  their sent text), campaigns, templates (name and text), automations,
  offers, AI agents, webhooks and members. Typos are tolerated and Turkish
  letters match their plain forms ("oguz" finds "Oğuz", "isik" "Işık").
- `GET /api/v1/search?q=&types=&limit=` (public API; `search.read`, granted
  to every role, plus each type's own read permission; 240 searches a
  minute per session or key): hits grouped by type with highlight ranges,
  the record's panel URL and, for a session, quick actions filtered by
  permission and marked `locked` when the plan lacks the feature.
- Tenant isolation: the API proxies every search and always adds
  `tenant_id = <the session's or key's tenant>`; the browser never talks to
  the engine and no engine key leaves the server. Conversations and
  messages follow the inbox visibility rule (assigned to the caller or to
  nobody without `conversations.read_all`).
- Indexing within about a second: triggers queue changed records in
  `search_outbox` (migration 00045, coalesced per record), the worker's
  relay turns them into tenant-tagged `search:sync` tasks (fair share
  applies). `messora search reindex [--tenant]`, an hourly per-tenant
  reconcile job and a platform maintenance job (index settings, purge of
  deleted workspaces).
- When the engine is down the app keeps working: readiness reports
  `search: degraded`, contacts are searched in PostgreSQL
  (`engine: database`) and indexing catches up later.
- The palette: instant grouped results with highlighted matches, keyboard
  navigation (↑↓, Enter, Tab between groups, ⌘/Ctrl+Enter in a new tab, →
  for a hit's actions such as "send message", "open conversation", "add to
  a campaign"), recent searches, quick actions (new campaign, add or import
  contacts, create template/automation/offer/AI agent/webhook, invite,
  settings, theme, language, sign out) with locks, TR/EN, dark mode and a
  full-screen sheet on phones. `?new=1` / `?invite=1` open the create
  dialogs; `/campaigns/new?contacts=` starts a campaign for given contacts.

### Fixed (Phase 18 P6: inbox realtime)

- **Live updates follow a workspace switch.** At the shared app host a
  switch replaces the session but keeps the panel mounted with the same
  channel names, so the realtime connection kept the previous workspace's
  channels (and the top bar its counters) until its tokens expired. The
  connection is keyed by workspace and user, and a refreshed token of
  another workspace starts it over.
- **No event is lost between the page render and the subscription:** the
  first subscription of every channel re-syncs what changed since the page
  was rendered (`/realtime/sync`).
- **Tokens and re-syncs no longer use Server Actions** (run one at a time
  and bound to the build that rendered the page: refreshes stalled behind
  other actions and failed for good after a deploy) but a BFF route
  (`/bff/realtime`). The panel reconnects at once when the tab becomes
  visible or the network returns.

### Added (Phase 18 P6: notifications)

- **Notification center:** a bell with an unread badge in the top bar
  (notifications grouped by day, mark read / all, links to the object,
  live over the user channel `user:<id>`, toasts; the live activity feed
  moved to its second tab) and a full list at `/notifications`.
- **Events:** assignment, customer messages of my conversation (one
  notification per conversation while unread), `@mentions` in internal
  notes, handoffs to me, campaign finished/failed, contact import
  finished, automation failures, new sign-ins; plan limits, payments and
  support replies are in the catalogue for P1/P8 (`notify.Send`).
- **Channels and preferences:** in-app, web push (VAPID key in the admin
  panel, push-only service worker, devices per person) and e-mail
  (`notification` and `notification_digest` templates; at once, hourly or
  daily), event × channel matrix with workspace defaults, quiet hours.
  Delivery through the outbox and queue, tenant-scoped and idempotent,
  with coalescing and retention (migration 00044). See
  docs/NOTIFICATIONS.md.
### Changed (Phase 18 P2: the platform admin panel)

- **A new admin shell** (docs/PHASE-18.md §P2): the Messora logo with
  “Platform admin”, one navigation config for the sidebar, breadcrumbs,
  `G` + key shortcuts (`?` lists them) and the Platform settings
  sub-navigation; Turkish/English and light/dark/system switches in the
  top bar.
- **Every admin list is a data table**: companies, accounts, support
  sessions, audit log, failed jobs (new page), plan requests, payments
  inbox, subscriptions, proformas, invoices, AI keys and a company's
  domains, with quick filters, search, date ranges, sorting, CSV export,
  row menus and detail drawers. The platform list APIs gained filters,
  sorting and numbered pages with a total (`page`, `sort`, `q`, `from`,
  `to` and per-list filters; platform scope only).
- **Plan editor**: plan cards with price, companies and key limits, and a
  tabbed editor (general, pricing, limits grouped with units and
  “unlimited”, features from the new entitlement catalogue — MCP and the
  AI assistant shown as coming —, a contact tiers slot, a pricing-page
  preview and the plan's history) with validation and an unsaved-changes
  guard. Plan features accept every catalogue feature
  (`GET /platform/entitlements/catalogue`); others are refused.
- **Tech Provider onboarding tracking**: every company's Embedded Signup
  with its step timeline, error and attempts; the platform can retry a
  failed onboarding (past the code exchange) or mark it abandoned, as the
  company (migration 00043: the platform role reads `meta_onboardings`).
- **Runtime settings in the admin panel** (`/platform/runtime-settings`):
  sign-up trial length, fair use (worker share, campaign rate), media
  limits (import, logo, stored customer files; they only tighten the
  built-in ceilings), brand and support links of every e-mail, legal page
  addresses of the sign-in screens (English defaults) and feature flags.
  Each change is audited. The old admin addresses (`/email`,
  `/tech-provider`, `/ai-keys`, `/billing-settings`) redirect into
  Platform settings.
### Added (Phase 18 P1: card payments, exchange rate, contact tiers)

- **Card payments through PayTR** (docs/BILLING.md "Card payments"): "Pay
  by card" on every open proforma opens PayTR's secure page (3-D Secure)
  in a dialog; PayTR's callback (`/webhooks/paytr`, hash and sender
  checked, recorded, applied once per order) pays the proforma through the
  same path as a confirmed bank transfer. Return pages at
  `/settings/billing/payment-success` and `/payment-failed`.
- **Saved cards and automatic renewal**: only PayTR's tokens are kept,
  sealed (never a card number or CVV); the default card pays the renewal
  three days before the period ends, retried after 1, 3 and 5 days with a
  new `card_payment_failed` e-mail; then the usual grace and read-only
  timeline.
- **Platform panel**: PayTR settings (merchant id, sealed key and salt,
  test mode, callback URL, address allowlist, renewal and retry days), the
  callback log with payloads and re-processing, card payments with refunds
  and PayTR's status inquiry, and the **exchange rate** page.
- **TCMB daily rate**: an hourly platform job applies each new TCMB
  bulletin's USD forex selling rate to the message balance (history kept,
  last rate on failure, weekends and holidays change nothing); the admin
  can set a rate by hand.
- **Contact tiers**: a plan may be sold in contact ranges priced on top of
  it (plans editor, `contact_tiers` in `GET /api/v1/plans`); upgrades are
  prorated, a lower tier waits for the renewal.

### Changed

- **The contact limit counts the billing period's unique contacts**
  (docs/ENTITLEMENTS.md "Contact tiers and quota"): deleting contacts no
  longer frees room within the period. Creating, importing and sending to a
  new number stop at the limit with `409 PLAN_LIMIT_REACHED`; inbound
  customers are always stored; a campaign cannot start over the quota.
### Added (Phase 18 P12: status page, monitoring, alerts, error tracking)

- **status.<base domain>**: a small public status page (`status/`, the
  `messora status-page` command, compose service `messora-status`) in Turkish
  and English: overall state, the six user-facing components with 90-day
  uptime bars, open incidents and maintenance, incident history and an Atom
  feed. It reads only the public status API and keeps working (with the last
  known state) when the API is down.
- **Public status API**: `GET /api/v1/status` and `GET /api/v1/status/history`,
  anonymous on any host with CORS, ETag and a per-address limit; coarse
  states only, never a host name, version, address, queue or error. The
  sign-in page shows a banner while a service is not operational.
- **Uptime monitor** (worker, every minute): database, Redis, storage,
  worker, scheduler, Centrifugo, the platform SMTP sender, queue backlog,
  failed-job spikes, the public addresses from the outside, TLS certificates,
  backup freshness and disk space; states with hysteresis, draft incidents
  opened and resolved automatically, scheduled maintenance started and
  completed on time.
- **Alerts by e-mail**, managed in the admin panel (Alerts): recipients,
  per-event rules and severity, quiet hours, cooldown per subject, a test
  alert and the alert history; branded `ops_alert` / `ops_recovered`
  templates; `alerts.Raise` for other modules (e.g. payment callbacks).
- **Error tracking** without a third-party service: API panics and 500s,
  task panics and the panel's browser errors grouped by fingerprint,
  scrubbed of secrets and personal data, with an Errors page in the admin
  panel and an alert for every new group.
- **System health** page in the admin panel: component checks with detail,
  queues, failed jobs of every company, versions and the monitor's probes.

### Removed (Phase 18 P12)

- The company panel's System tab and `GET /api/v1/system/status`: companies no
  longer see the installation's internals (the platform admin's System
  health page replaces it).
### Added (Phase 18 P7: passkeys and GitHub/Google sign-in groundwork)

- **Passkeys (WebAuthn)** for workspace users and platform admins:
  Account → Security lists passkeys (name, synced, added, last used) and
  adds, renames and removes them (fresh re-authentication; the admin panel
  confirms with a TOTP code on its new "My security" page). The sign-in
  pages offer them in the e-mail field's autofill
  (`autocomplete="username webauthn"`) and with a "Sign in with a passkey"
  button; usernameless, user verification required, so no TOTP step.
  RP ID is the base domain: one passkey works at `app.`, `admin.` and
  Kurumsal sub-domains; custom domains keep password + TOTP.
  Challenges live in Redis for 5 minutes and are single use. Adding one
  sends the `login_alert` notice ("a new sign-in method was added").
  Migration 00040 (`webauthn_credentials`, `user_identities`).
- **GitHub and Google sign-in groundwork**, off by default: the admin
  panel's "Sign-in methods" page stores each client (secret sealed) and
  whether sign-up may start with a provider. PKCE + state (+ nonce for
  Google's OpenID Connect); the callback is the shared app host, and a
  Kurumsal address gets the session back through the hand-over token.
  Accounts link by the provider's subject; a first sign-in links by
  e-mail only when both addresses are verified. Linking and unlinking
  from Account → Security need re-authentication. Buttons appear only
  for enabled providers.
- API: `/auth/passkey/*`, `/me/passkeys*`, `/platform/auth/passkey/*`,
  `/platform/me/passkeys*`, `/auth/oauth/{provider}/start|callback`,
  `/me/identities*`, `/platform/settings/sign-in`; `AuthCapabilities`
  gains `passkeys`, `oauth_providers`, `oauth_signup`; `SignupRequest`
  gains `oauth_ticket`.

### Added (Phase 18 P0: sent templates in the inbox)

- **A sent template looks like what the customer received.** Every template
  message stores a snapshot at send time (migration 00038,
  `messages.template_snapshot`) from the inbox composer, the API,
  campaigns, automations and AI steps: template id, name, language and
  category; the resolved header (text, media with id/link/file name/MIME
  type, location); the body with its values substituted, its raw text and
  the values; the footer; buttons with their final values (URL with its
  dynamic end, phone, copy code, one-time code, quick reply payload, Flow);
  carousel cards; the limited-time offer's end and the one-time code.
- `GET /conversations/{id}/messages` returns it as `InboxMessage.template`
  (OpenAPI and generated types). Older messages are rebuilt from the
  template's current definition (`source: reconstructed`, unknown values as
  `{{n}}` chips); a deleted template shows a "template content not found"
  card.
- The inbox bubble uses the template builder's renderer: header text or
  media preview through the media proxy, WhatsApp formatting (bold, italic,
  strike, monospace, links, line breaks), muted footer, full-width buttons
  with icons (links open in a new tab, copy code and one-time code copy),
  a scrollable carousel, the offer countdown and a
  "Template · name · language" line, in light and dark, Turkish and
  English.

### Changed

- A template message's body is a readable summary (text header or the
  body's first line) instead of `[template] name`; the conversation list and
  the operations centre show older rows as "Template: name".
### Changed (Phase 18 P13: English URLs, links, attribution)

- **Every public address of messora.tech is English.** Turkish pages share
  the English slug at the root, English pages live under `/en`
  (`/legal/privacy-policy` ↔ `/en/legal/privacy-policy`, `/pricing`,
  `/data-request`, `/blog/<english-slug>`…). Every old Turkish address,
  the changed English legal slugs and the `/gizlilik`, `/kosullar`,
  `/destek` links the app used answer **301** to the new one (query kept,
  trailing slash or not). Meta's data deletion URL is
  `https://messora.tech/data-request#data-deletion`; the old
  `#veri-silme` anchor still works. Google Ads final URLs follow.
- The sign-in screens link to the website's privacy policy and terms in
  the screen's language (they pointed at pages that never existed); the
  e-mail footer's help link goes to `/contact`.

### Added

- **Link checks** (`make links-check`, CI job *Website*): the website build
  fails on a broken internal link or `#anchor`, a one-sided hreflang pair,
  a page at a retired path, a redirect to nowhere or a Turkish path; a
  crawl behind the site's server requires 200 for every page and 301 for
  every retired path (external links are checked as warnings). The app's
  check matches every internal link against the App Router routes and
  every messora.tech link (frontend, Go, docs) against the built site; an
  E2E spec follows every link on the sign-in screens.
- **Sign-up attribution.** The website keeps the first (90 days) and last
  marketing touch in a first-party cookie (`msr_attr`: utm_*, landing
  page, referring host; ad click IDs only with marketing consent; nothing
  after "reject all") and adds both to every sign-up link. The sign-up
  stores them on the new workspace (`tenant_attribution`, platform role
  only), e-mail verification marks the funnel.
- **Admin panel → Edinim / Acquisition:** sign-ups by first-touch source,
  medium and campaign with e-mail confirmation and conversion to paying,
  a date range, a searchable table and CSV export
  (`GET /platform/acquisition`, `/platform/acquisition/export`; not in the
  public API document).

## [0.13.0] - 2026-11-28

Phase 17: Messora becomes a multi-tenant hosted service: tenants with
row-level security, global accounts and a platform admin panel, per-company
API and Meta connections, Messora as Meta Tech Provider (off by default),
plans and entitlements, subscriptions with bank-transfer billing, and the
shared app host with own addresses for Kurumsal. Licensing, the theme engine,
the installable web app and desktop mode are removed.

### Changed (Phase 17 WP10: the shared app host)

- **Every company works at `app.<base domain>`** (docs/PHASE-17.md §5.14).
  There the company comes from the session or the API key, not from the
  host; sign-in opens the company a link names or the one used last, and
  switching companies issues a new session on the same host.
- **Own addresses are Kurumsal only.** A company's `<slug>.<base>`
  sub-domain and custom domains answer only on a plan with
  `custom_domain`. Otherwise they are kept but not served: pages and media
  links redirect (308) to the shared host, the API answers
  `404 TENANT_HOST_NOT_IN_PLAN`, the TLS check and the Traefik provider
  leave them out. Meta's host webhook paths keep working. The platform
  admin turns a Kurumsal company's sub-domain on (and can rename its slug)
  on the company page (`PUT /platform/tenants/{id}/subdomain`), which also
  shows where the company is served.
- **Sign-up asks for no address**: the slug is generated from the company
  name; `workspace_slug` and `GET /auth/signup/slug-availability` are
  deprecated. `custom` is a reserved slug (migration 00037).
- **Links** in e-mails and `/me` (`tenant.url`, `tenant.api_base_url`)
  point at the shared host with `?workspace=<id>` for companies without own
  addresses; signed-in visitors of such a link are moved to that company.
- The public API document's server is `https://app.<base>/api/v1`; a
  Kurumsal company's own address keeps its own document.

### Added (Phase 17 WP9: subscriptions and billing)

- **Subscriptions** (docs/BILLING.md): plan, monthly or yearly cycle
  (yearly = 10 months), period and next renewal per company; the states
  `trial`, `active`, `past_due` (7 days of grace) and the new `read_only`,
  and `canceled`; a per-tenant billing job (every 15 minutes) ends trials,
  issues renewal proformas 10 days before the period ends, sends reminders
  7 and 3 days before and on the due day (each once), moves unpaid
  companies to past due and then read-only. Payment brings a company back
  at once.
- **Read-only mode:** reading and exports keep working; sending, campaigns,
  AI replies, automations and creating answer `402 SUBSCRIPTION_READ_ONLY`
  (spec extension `x-messora-read-only: allow` marks the operations that
  stay open); inbound webhooks are still stored.
- **Bank transfer payments:** proformas (plan periods, prorated upgrades, AI
  credit packs, message balance top-ups) with Messora's IBANs, the
  KDV-inclusive amount, a due date and a unique, check-digited payment
  reference (`MSR-4F8K-002C-7`); branded proforma PDF; the platform admin's
  payments inbox (record a transfer or import a bank statement CSV,
  automatic suggestion by reference and amount, confirm, ignore), partial
  payments and account credit for overpayments; invoice records with the
  official e-Fatura/e-Arşiv number and PDF recorded by the admin
  (`invoicing.Issuer`, manual for now); a `payments.Provider` interface with
  bank transfer and a disabled card stub.
- **Message balance** for companies on Messora's Tech Provider connection:
  a TL wallet debited once per message Meta charges (Meta's USD price × the
  day's rate; marketing × 1.20, other categories + $0.0006), `402
  MESSAGE_BALANCE_EXHAUSTED` for templates and a `message_balance` campaign
  pause when it runs out, a `credit_low` e-mail below the threshold.
  Companies on their own Meta app are billed by Meta and never debited.
- **Platform admin panel:** billing overview (MRR, collections),
  subscriptions, payments inbox, proformas, invoices, seller identity and
  bank accounts, prices (VAT, FX rate, margins, AI credit packs, top-ups),
  and per company: extend, comp months, change the cycle or status, set a
  company price, adjust balances (every action with a reason, both audit
  logs).
- **Workspaces:** Settings → Billing (plan and cycle, status and period,
  balances, plan change, AI credit packs, message balance top-ups,
  proformas with bank details and the reference to copy, invoices, invoice
  details), read-only, past-due, trial and message balance banners.
- `/me` → `tenant.plan` carries the subscription status, read-only flag,
  trial and grace ends and whether the message balance is used up.

### Added (Phase 17 WP8: plans and entitlements)

- **Plans:** the plan catalogue (Başlangıç, Büyüme, Pro, Kurumsal) with
  limits, features and list prices (display only), per-company overrides,
  and the plan-backed entitlements provider (docs/ENTITLEMENTS.md). New
  companies get the growth plan during their trial; companies from before
  plans the enterprise plan.
- **Every plan hook enforced:** seats, contacts (fair use), WhatsApp
  numbers, AI agents, active automation flows, storage, campaign rate,
  custom domain, own SMTP server, own AI keys and AI; `403
  FEATURE_NOT_IN_PLAN`, `409 PLAN_LIMIT_REACHED` with the limit and the
  current count. A lower plan never deletes or stops anything.
- **AI credits** for Messora's own AI keys: monthly allowance per plan,
  grants (`credits.Grant`), metering from real usage at the platform price
  table, a pause with a handoff (`ai_credits`) when they run out.
- **Platform admin panel:** Plans, a company's plan, usage and credits,
  Messora's AI keys and the credit conversion, the e-mail sender (Resend),
  plan change requests.
- **Workspaces:** Settings → Plan and usage, plan change requests, the
  e-mail reply-to address, Messora's AI keys, plan-gated settings.
- `GET /api/v1/meta-rates`: the platform's Meta rate card as public JSON.
- E-mail template `plan_change_request`.

### Changed (Phase 17 WP8)

- E-mail goes through the platform sender with the company's name and
  reply-to; only enterprise companies may use their own SMTP server, with a
  fallback to the platform sender. `SMTP_HOST` no longer locks a company's
  own server (`managed_by_env` is always false).
- AI calls use a company's own keys only on plans with `byo_ai_keys`; the
  monthly USD budget counts only those calls.
- Every API key call is counted per month (also without a quota).

Phase 17 WP0: Messora becomes a hosted, multi-tenant SaaS only
(docs/PHASE-17.md). Features of the self-hosted product are removed.

### Added

- **Object storage** (`internal/platform/storage`, docs/STORAGE.md): media,
  contact imports and error reports, campaign exports and the logo go
  through one store with a `local` driver (the media volume, HMAC-signed
  `/media/s/` links) and an `s3` driver (AWS S3, Cloudflare R2, MinIO;
  SSE-S3, multipart uploads, presigned URLs, EC2 instance role). Private and
  public buckets; public assets via `PUBLIC_ASSET_BASE_URL` (CDN) or
  `/media/p/`. Tenant-scoped keys `t/<tenant>/<kind>/<yyyy>/<mm>/<uuid>`.
  New settings `STORAGE_DRIVER`, `STORAGE_LOCAL_DIR` (was `MEDIA_DIR`, still
  read), `MEDIA_SIGNING_KEY`, `S3_*`, `PUBLIC_ASSET_BASE_URL`; `/readyz`
  checks storage.

### Removed

- **Licensing:** licence verification, restricted mode, the
  `license:check_in` job, `GET/PUT /license`, Settings → License and the
  licence banner, the `licence` field of the appearance and the operations
  center alerts, the `messora-license` CLI, the Cloudflare licence gate
  (`deployments/license-gate`), the customer install file, the licensed R2
  release job and `LICENSE_GATE_URL`. Campaigns paused by the former check
  keep `license_restricted` as their pause reason.
- **Theme engine:** presets, colour editor, typefaces, density and
  wallpapers, the `theme` settings field, the wizard's theme step and
  Settings → Appearance. Every workspace uses Messora's single look (static
  CSS); the company name and logo stay (the logo moved to
  Settings → General) and people still choose light or dark.
- **PWA:** manifest, offline page, install prompt, Settings → PWA and the
  `pwa` settings field. For one release `sw.js` is a worker that removes
  itself and every page unregisters an old service worker.
- **Desktop mode:** the windowed mode with its embedded page rendering.
  Nothing frames the panel any more: `frame-ancestors 'none'` and
  `X-Frame-Options: DENY`.
- Migration 00023 deletes the stored licence, theme and PWA settings.
- Self-hosting documentation (docs/LICENSING.md; docs/INSTALL.md now
  describes running the hosted service).

### Added (WP2 — identity and the platform admin panel)

- **Global accounts:** one account per person (e-mail unique across the
  platform) with a membership and role in each company
  (`tenant_memberships`); existing users become members of tenant #1
  (migration 00031). Sessions and API keys stay bound to one workspace; a
  password change or reset ends the sessions in every workspace.
- **Self sign-up** (`POST /auth/signup`, slug availability, e-mail
  verification, resend with a one-per-minute limit): creates the company at
  `<slug>.<TENANT_BASE_DOMAIN>`, its owner and a 14-day trial
  (`subscription_status`, `trial_ends_at`). Platform setting
  `signup_enabled`.
- **Workspace switcher:** `GET /me/memberships`, `POST /auth/switch-workspace`
  and `POST /auth/handoff` (one-time, 60-second token valid only at the
  target workspace).
- **Invitations of existing accounts:** the preview says whether the address
  has an account, who invited and to which workspace; accepting asks for the
  existing password instead of creating an account.
- **E-mail address change** (`POST /me/email`, `POST /auth/email-change/confirm`).
- **Platform admin panel API** on `admin.<TENANT_BASE_DOMAIN>`
  (`/api/v1/platform/*`, never in the public API): its own sessions and
  cookie, mandatory TOTP, companies (create with owner invitation, rename,
  trial end, suspend/unsuspend with reason), custom domains with TXT
  verification, accounts (search, memberships, disable, forced password
  reset), time-boxed **support access** (read-only by default, recorded in
  the company's audit log, visible to the company at `GET /support-access`,
  banner in its panel), every company's failed jobs, platform settings and
  the platform audit log.
- **Platform bootstrap:** `messora migrate` prints a one-time admin link while
  no platform admin exists; `messora admin create --email …` creates or
  promotes one.
- Branded identity e-mails for verification, welcome, password reset and
  change, invitations, new sign-in alerts and address changes.
- Database role `messora_platform` (no login, no BYPASSRLS) that the API
  switches to for platform work only.

### Changed (WP2)

- The Meta rate card and the AI price table are managed in the platform
  panel (`/platform/meta-rates/import`, `/platform/ai-prices*`); workspaces
  read them only.
- Disabling a user in a workspace disables the membership, not the account.
- `GET /auth/capabilities` reports `signup_enabled` instead of
  `setup_required`; `GET /me` includes the workspace and, during support
  access, `support`.
- `APP_*` workspace variables apply to tenant #1 only.
- Reserved workspace addresses are the sign-up form's list; new slugs are
  3–30 characters.
- Rate-limit budgets of sessions and API keys are kept per workspace; MFA
  sign-in challenges are bound to the workspace (or the admin panel) they
  started on.

### Removed (WP2)

- The first-run setup flow: `GET /setup/status`, `POST /setup` and
  `messora setup token`.
- `POST /settings/meta-rates/import` and the write operations of
  `/ai/prices` in the workspace API (moved to the platform panel).

### Added (WP1 — tenant foundation)

- **Tenants:** `tenants`, `tenant_domains` and `platform_settings`. Every
  company's data carries `tenant_id` (57 tables); existing data moves to
  tenant #1, whose slug comes from the organisation name (migrations
  00024–00028).
- **Row-level security:** forced on every tenant table. The services
  connect as `messora_app` (no BYPASSRLS, owns nothing) and every
  connection carries the tenant of its request or job; without one the
  pool refuses the connection. The outbox relay connects as
  `messora_system`. New secrets `POSTGRES_APP_PASSWORD` and
  `POSTGRES_SYSTEM_PASSWORD` (generated by `messora init`, applied by
  `messora migrate`).
- **Tenant from the host:** the API serves the tenant of the request's
  host (the panel forwards it in `X-Messora-Tenant-Host`). Unknown hosts
  get `404 TENANT_NOT_FOUND`, suspended tenants `403 TENANT_SUSPENDED`;
  a session or API key works only at its own tenant's address.
  `TENANT_BASE_DOMAIN` gives tenant #1 its `<slug>.<domain>` address.
- Names, phone numbers, Meta message IDs, webhook deduplication and
  idempotency keys are unique per tenant; child rows reference parents by
  `(tenant_id, id)`.
- Queue tasks made from the outbox carry their tenant and run as it.
- `messora migrate` seeds the platform AI price table (the API no longer
  does at start-up); its marker moves to `platform_settings` (migration
  00029).

### Changed (WP3 — background jobs, realtime, Redis and caches per tenant)

- **Periodic jobs run once per active tenant** (Phase 17 WP3): the
  scheduler enqueues one `platform:tenant_fanout` task per slot and the
  worker enqueues the job for every active tenant with the tenant header.
  Suspended and deleted tenants are skipped. A task without a tenant header
  is refused into the dead letter, except the two platform tasks
  (`platform:tenant_fanout`, `maintenance:outbox_cleanup`).
- **Realtime channels carry their tenant:** `tenant:<tenant_id>:inbox:all`
  and so on, in one Centrifugo namespace `tenant` (no user-limited
  channels). Tokens are issued only for the session tenant's channels; the
  connection token returns `channel_prefix`, and the Centrifugo user is
  `<tenant_id>:<user_id>`. `messora init` rewrites the Centrifugo
  configuration: restart Centrifugo after upgrading.
- **Redis keys of tenant work** live under `messora:t:{<tenant_id>}:`
  (API rate limits per session and API key, the send scheduler, AIMD
  rates). Person-wide keys (login lockout, 2FA, TOTP replay) and the
  anonymous per-IP limit stay global.
- **Failed jobs** (`/system/failed-jobs`, `/system/status`, the operations
  center) show, retry and delete only the current tenant's tasks.
- **Signed `/media/s/` links** are bound to their object's tenant: they
  open only at that tenant's addresses and point at the address of the
  request that created them. `/media/p/` is unchanged.
- The portfolio limit's advisory lock names the tenant.

### Added (WP3)

- **Fair share between tenants** (Phase 17 WP3): one tenant's tasks hold
  at most half of a worker's handler slots (`queue.TenantLimiter`; tasks
  over the share are deferred, not failed) and a tenant's campaigns send at
  most 200 messages per second together (a tenant bucket in the send
  scheduler). Both are platform settings (`platform_settings.fairness`).
- **Import retention:** contact imports that finished more than 30 days
  ago are removed with their uploaded file and error report
  (`contacts:import_retention`, every 6 hours, per tenant).

### Added (WP5 — each company's own Meta app)

- **Per-company webhook address:** `https://hooks.<TENANT_BASE_DOMAIN>/meta/<key>`
  (also `/webhooks/meta/<key>`), an unguessable key per workspace, stored
  encrypted and routed by its SHA-256 (`meta_webhook_keys`, migration
  00030). Rotation keeps the previous address working for 0–168 hours.
  `HOOKS_PUBLIC_URL` overrides the base. The workspace's own
  `/webhooks/whatsapp` (and `/webhooks/meta`) keeps working.
- **Per-company verify token** (generated, rotatable) and signatures checked
  only with that company's app secrets; events for WhatsApp Business
  Accounts the company has not connected are dropped and counted.
- **Settings → WhatsApp / Meta:** connection method (own app; Messora Tech
  Provider shown as coming soon), a guided set-up, copyable callback URL and
  verify token, **Test connection** per account (`debug_token`, phone
  numbers, `subscribed_apps` with automatic subscription, webhooks
  received) and connection health (last webhook, rejected signatures,
  unconnected accounts, token expiry). TR/EN. Guide: docs/META_SETUP.md.
- API: `GET /channels/meta-connection`,
  `POST /channels/meta-connection/webhook-key`,
  `POST /channels/meta-connection/verify-token`,
  `POST /channels/accounts/{id}/test`.
- Platform setting `tech_provider` (`enabled: false`) for WP6.

### Changed (WP5)

- Connecting an account requires the App ID and the App secret.
- `GET /channels/webhook` is replaced by `GET /channels/meta-connection`;
  the Channels page links to the new settings page.

### Removed (WP5)

- Platform-wide Meta credentials: `META_APP_ID`, `META_APP_SECRET`,
  `META_VERIFY_TOKEN`, `META_ACCESS_TOKEN`, `META_WABA_ID` (ignored, with a
  start-up warning) and the account connected from them at start-up.
  `messora init` no longer generates a verify token.

### Added (WP4 — each company's own API, webhooks and plan hooks)

- **Each workspace's own API address:** the public API, its API keys and
  the reference answer at `https://<workspace>.<base>/api/v1` (and verified
  custom domains); there is no shared API host. `GET /me` returns
  `tenant.url` and `tenant.api_base_url`; the API keys page shows the base
  URL with a copy button and a `curl` sample.
- **Per-workspace API reference:** `/api/v1/openapi.json` (and so
  `/docs/api`) names the workspace's own address as the server, so every
  code sample uses it; the introduction explains the workspace's keys, the
  per-workspace address, plan limits and the replay window. Platform
  addresses serve a generic document with a `{workspace}` server variable.
- **Plan hooks** (`internal/platform/entitlements`, docs/ENTITLEMENTS.md):
  `Provider.Limits(ctx, tenant)` with request budgets, a monthly API quota,
  counts and feature flags (`custom_smtp`, `byo_ai_keys`, `custom_domain`,
  `public_api`, `webhooks`, `ai_agents`). The default provider gives generous
  defaults, overridable with the platform setting `default_plan`. Enforced
  now: per-plan session/key budgets, `429 QUOTA_EXCEEDED` with `Retry-After`
  and `X-Messora-Quota-*`, `403 FEATURE_NOT_IN_PLAN` (feature in
  `error.details`, OpenAPI `x-messora-feature`), `409 PLAN_LIMIT_REACHED`
  for webhook endpoints, webhook deliveries per minute.
- **Webhook health:** `failure_streak`, `failing_since`, `last_success_at`,
  `last_failure_at`, `disabled_at`. 20 failed attempts in a row over at least
  24 hours switch an endpoint off and e-mail the owners and admins (new
  branded `webhook_disabled` template, TR/EN); the panel has a re-enable
  button that starts the count over.
- **Secret rotation with overlap:** `rotate-secret` takes `grace_hours`
  (0–168, default 24); during the overlap deliveries carry a signature with
  both secrets (`previous_secret_expires_at`). The panel asks for the
  overlap.
- **Per-endpoint delivery budget:** at most 4 deliveries in flight per
  endpoint and worker (1 while it is failing); deferrals cost no attempt.
- `WEBHOOK_ALLOWED_CIDRS`: explicit allowlist of internal webhook receivers
  (metadata services, loopback and very wide networks are refused).

### Changed (WP4)

- `rotate-secret` keeps the previous secret for 24 hours by default (was:
  it stopped at once); send `{"grace_hours": 0}` for the old behaviour.
- The 50-endpoint limit is the default plan's (`409 PLAN_LIMIT_REACHED`
  instead of `409 WEBHOOK_LIMIT`).
- The SSRF guard also refuses Teredo (`2001::/32`) addresses.
- The panel caches `/me` for 5 seconds per session and prefetches sidebar
  routes only on hover or focus (fewer API calls per page, no more 429s
  from prefetch renders).

### Fixed (WP4)

- The flaky "right-click opens the panel menu" E2E (React error #441: a
  prefetch render failing on a 429 from `/me`).

### Added (WP6 — Messora as Meta Tech Provider, off by default)

- **Embedded Signup** ("Connect with Meta" in Settings → WhatsApp / Meta,
  shown only while the platform switch is on): Meta's popup
  (`FB.login` with the configuration ID, `response_type: code`) and its
  `WA_EMBEDDED_SIGNUP` message (FINISH / CANCEL / ERROR); permissions
  explained, own or generated 6-digit PIN (a generated one is shown once),
  progress, success and failure states, retry and abandon. TR/EN. Meta's
  SDK is allowed by the CSP only on that page.
- **Server-side onboarding** as a persisted, resumable state machine per
  WABA (`meta_onboardings`, migration 00032): the code is traded for the
  business token (no `redirect_uri`), which must grant the WABA the browser
  names and whose number must belong to it; the WABA is routed to the
  workspace and its account stored; Messora's app subscribes to the WABA
  (`POST /<waba>/subscribed_apps`); the number is registered
  (`POST /<phone>/register`, skipped when already connected); numbers and
  token health are read and the account becomes active with
  `connection_method = tech_provider`. A failed step keeps its place and
  error code; retries start there (a new code or a new PIN when needed).
  Every step is audited.
- **One platform webhook** `https://hooks.<base>/meta/tp` (also
  `/webhooks/meta/tp`): platform verify token, signatures with Messora's
  app secret only, every `entry[].id` routed through `meta_routes`
  (WABA → workspace, written only by the SECURITY DEFINER functions
  `meta_route_claim` / `meta_route_release` for the caller's workspace).
  Mixed batches are split per workspace; unknown WABAs are dropped and
  counted. 404 while the method is off.
- **One WABA, one workspace, one method:** a WABA routed to or connected in
  another workspace is refused (`waba_in_use`); a WABA connected with the
  company's own app must be disabled first (`waba_connected_own_app`); a
  Tech Provider WABA is refused by the own-app connect form
  (`WABA_CONNECTED_TECH_PROVIDER`) and its events are not accepted at the
  workspace's own-app address.
- **Disconnect** (`POST /channels/accounts/{id}/tech-provider/disconnect`):
  Messora's app leaves the WABA, the route is removed, the account is
  disabled with its history. A disconnected account can switch to the
  company's own app (same account, same history) and back.
- **Platform configuration** (`platform_settings.tech_provider`): switch,
  App ID, sealed App secret, Embedded Signup configuration ID, sealed
  system user token, Graph API version, sealed platform verify token;
  test against Meta (`debug_token` with the app token, the app's webhook
  subscription). Admin panel page Catalogue → Meta Tech Provider (audited in the platform
  audit log), API `GET/PATCH /platform/meta/tech-provider`,
  `POST /platform/meta/tech-provider/test` (admin host, platform session;
  never in the public API document) and the
  `messora tech-provider show|set|test` command. Ops guide:
  docs/TECH_PROVIDER.md.
- Company API: `GET /channels/tech-provider`,
  `POST /channels/tech-provider/onboardings`,
  `POST /channels/tech-provider/onboardings/{id}/retry`,
  `DELETE /channels/tech-provider/onboardings/{id}`; `connection_method` on
  WhatsApp accounts.
- **Fake Meta** for tests and the E2E stack: code exchange, `debug_token`
  with app tokens, `subscribed_apps` (also DELETE), `register`, app
  subscriptions, scripted one-off failures; `messora fake-meta` (refused in
  production) runs it in `docker-compose.e2e.yml`.

### Added (WP7 — deployment)

- **Edge modes** (`EDGE_MODE`, docs/INSTALL.md §2): `proxy` (default; plain
  HTTP, TLS at Traefik/Dokploy or a load balancer) and `caddy` (Caddy owns
  80/443: one wildcard certificate for `TENANT_BASE_DOMAIN` and its
  sub-domains by DNS-01 through name.com, on-demand certificates for
  verified custom domains). The Caddyfile is split into
  `Caddyfile` → `modes/<mode>.caddy` → `routes.caddy`.
- **Edge image** `messora-caddy` (`deployments/caddy/Dockerfile`): Caddy
  2.11.9 with `caddy-dns/namedotcom`, non-root; published by the release
  workflow with the new `messora-backup` image.
- **Internal edge endpoints** on the API's internal listener: the on-demand
  TLS ask endpoint `GET /internal/tls/allow?domain=` (platform hosts and
  verified domains of active companies only, rate limited) and
  `GET /internal/edge/traefik`, a Traefik HTTP-provider document with one
  HTTP-01 router per verified custom domain.
- **Dokploy:** `docker-compose.dokploy.yml` (includes the base and proxy
  files) and the environment template
  `deployments/dokploy/messora.env.example`; staging runbook
  docs/STAGING_AWS.md.
- **Nightly database backup to S3:** the `backup` service (Compose profile
  `backup`): `pg_dump`, archive check, SSE upload, healthcheck after 26 h
  without success (`BACKUP_*`).
- PostgreSQL memory settings from the environment (`PG_SHARED_BUFFERS`,
  `PG_EFFECTIVE_CACHE_SIZE`, `PG_WORK_MEM`, `PG_MAX_CONNECTIONS`) and a
  sizing table for an 8 GB / 2 vCPU host (docs/OPERATIONS.md).
- End-to-end tests on sub-domains (`*.e2e.localhost`):
  `tenant-hosts.spec.ts` checks that a session and credentials stay on
  their company's host, unknown hosts reach no company, the edge's
  forwarded host cannot be forged and cross-origin realtime is refused.

### Changed (WP7)

- `docker-compose.proxy.yml` routes the base domain and every sub-domain
  (wildcard certificate from a DNS-01 resolver, `PROXY_DNS_CERTRESOLVER`)
  instead of one `PUBLIC_HOST`; Caddy joins the proxy network as
  `<PROXY_ROUTER>-edge`. `PUBLIC_HOST` and `PROXY_CERTRESOLVER` are no
  longer used.
- Caddy always sets `X-Forwarded-Host` from the `Host` it received and strips
  `X-Messora-Tenant-Host`; the panel uses the forwarded host. Caddy refuses
  realtime WebSockets whose `Origin` is not the page's own host.
- Centrifugo's `allowed_origins` also lists `https://<base>` and
  `https://*.<base>` (written by `messora init` from `TENANT_BASE_DOMAIN`).
- Caddy runs as UID 1000. Existing installations where Caddy terminates
  TLS (`SITE_ADDRESS` set to a domain) must give the `caddy-data` and
  `caddy-config` volumes to it once before upgrading
  (`docker run --rm -v <project>_caddy-data:/d alpine chown -R 1000:1000 /d`,
  the same for `caddy-config`); new volumes get the right owner by
  themselves.

### Fixed

- The panel's right-click menu no longer closes at once when the browser
  scrolls the clicked row into view (tables wider than the window).

## [0.12.0] - 2026-11-26

Phase 16C: advanced campaign management, AI automation and conversation
intelligence. Plan, verified Meta and AI-provider facts and decisions:
docs/PHASE-16C.md.

### Added — Phase 16C P0: real-time, queues, Meta cost and signals

- Inbox events follow conversation visibility (`inbox:all` for read_all,
  `inbox:unassigned`, the assignee's personal channel); versioned event
  envelope with IDs, de-duplication on the client and a targeted
  `GET /realtime/sync` after a missed reconnect; 10-minute history.
- Campaign sends run on their own queue; an `ai` queue; per-task retry
  budgets; System → Failed jobs (list, retry, delete, audited).
- Message pricing from Meta status webhooks (category, type, country) with
  cost from an importable rate card (Settings → Meta rate card) and a daily
  reconciliation against Meta's `pricing_analytics`.
- Number throughput, quality and portfolio messaging limit read from Meta;
  the send ceiling follows the number's real throughput. `user_preferences`,
  quality, account and template-quality webhooks are handled.

### Added — Phase 16C P2: send scheduler and targeting

- One send scheduler per number: campaigns share capacity by priority
  (high/normal/low), 20% stays reserved for inbox, API and automations.
- The portfolio messaging limit (unique users per 24 h) is counted; a
  campaign pauses as `paused_limit` and resumes by itself.
- New audience: customers a previous campaign did not reach, by failure
  class; hard consent blocks are never selectable.
- Pause history with snapshots, a pre-resume summary, edit on resume;
  131049 from the status webhook is resent after at least 24 h.

### Added — Phase 16C P3: campaign analytics, forecast and protection

- Analysis centre: Meta vs system-computed metrics, hourly chart, cost,
  quality and spam section, breakdowns by group, segment, tag, contact type
  and attribute; recipients table with server-side filters, bulk actions,
  CSV/XLSX export; XLSX/PDF report.
- Pre-launch forecast (duration with real capacity, Meta cost from the rate
  card with the 2026-10-01 rules, rates only with enough history) and
  forecast vs actual.
- Positive/negative replies from quick-reply mapping, AI or manual labels.
- Campaign protection: thresholds on 131048/131049/131050, opt-outs,
  quality and template pausing stop a campaign automatically.

### Added — Phase 16C P4: template builder and time-limited offers

- Full-page template builder with Meta's limits enforced server-side:
  location headers, copy code, voice call, OTP, Flow buttons, carousels and
  limited-time offer templates; richer WhatsApp preview.
- Offers with start/end, coupon and image; LTO campaigns send the offer's
  expiry; expired offers block or pause campaigns.

### Added — Phase 16C P5–P7: AI

- AI providers per installation (OpenAI, Anthropic, Gemini, DeepSeek):
  sealed keys, validation, model catalogue sync, a price table with
  effective dates, usage recording; AI profiles per number with a test
  console. Human handoff cannot be disabled (Meta policy).
- Conversation ownership (human / AI), AI modes (off, suggest, auto reply,
  awaiting approval), internal notes for the AI, escalation with summary,
  live activity timeline and automation runs in the inbox.
- Lead capture for unknown numbers with field provenance ("collected by
  the AI, not verified"), AI cost attributed to one campaign, usage page,
  monthly AI budget.

### Added — Phase 16C P8: automations

- Triggers: customer service window closing, no reply, campaign reply,
  reaction, AI escalation; AI steps (generate, analyse, intent, extract
  fields, segment, auto reply, route to agent, build profile), handoff and
  note steps; per-step retries with idempotent sends; 11 one-click presets.

### Added — Phase 16C P9 and P10

- Operations centre on the overview: live campaigns with capacity, ETA and
  cost, escalations, waiting customers, recent messages, automations,
  alerts and quick actions; system health on its own tab.
- Public API reference at `/docs/api` (Scalar, served locally) generated
  from the OpenAPI document; every public operation documented and linted
  in CI; `RateLimit-*` headers; `docs/API.md` inventory.

### Fixed

- Tables page through long lists with their own pager only (no separate
  "load more" button): campaigns, campaign recipients, audit log, webhook
  deliveries and automation runs. A campaign has one recipients table, with
  one status and one reason column.
- The sidebar meets the top bar without a light edge.

### Added — Phase 16C P1: subscription, consent and send blocking

- Consent per category for every contact: marketing and service (utility,
  authentication, replies), each `opted_in`, `unknown`, `opt_out_requested`,
  `opted_out` or `resubscribed` with when, where from and why, plus the
  Meta-sourced flags "stopped marketing in WhatsApp" and "undeliverable".
  Existing opt-outs became opt-outs of both categories; `opted_out` and the
  `opt_in` / `opt_out` API keep working. The full history is kept and
  shown on the contact; panel and API changes are audited.
- One set of rules for campaigns, the API, the inbox and automations, checked
  when a message is queued and again right before it is sent. Opt-outs,
  WhatsApp's Stop and undeliverable numbers are hard blocks no setting can
  override; marketing to contacts with unknown consent is allowed with a
  warning or blocked, as the company chooses.
- Campaign preflight (`POST /campaigns/preflight`) and a review step in the
  campaign wizard showing how many recipients are eligible, warned and
  blocked, and why.
- Keyword opt-out on inbound messages (Turkish-aware matching): stop words
  opt out at once with an optional confirmation, opt-out phrases become a
  request for an agent and notify them, resubscribe words opt back in. Lists
  and texts are editable under Settings → Subscription & consent. New
  automation trigger `subscription_request`.
- WhatsApp's Stop/Resume (`user_preferences`) and errors `131050` / `131026`
  update the contact; `131049` is retried no earlier than 24 hours later and
  no longer occupies a campaign's send window. Messages record why they
  failed (`failure_class`).

### Changed

- A full opt-out (both categories) now also blocks replies in a conversation
  the customer had open when opting out; a customer who writes again may be
  answered.

## [0.11.0] - 2026-11-25

### Added — Phase 16b: Meta connection and messaging screens

- WhatsApp access tokens are checked with Meta when connected, replaced and
  every six hours: validity, permissions, access to the account, type and
  expiry. Channels shows the token's lifetime with **Check connection**, and
  a step-by-step guide to System User tokens (also in the setup wizard).
  Owners and admins are e-mailed before a token expires and when Meta
  refuses it. Short-lived user tokens become long-lived ones when the app
  secret is known.
- Templates with image, video and document headers work in campaigns, inbox
  replies and automations; every variable is mapped to a contact field or
  fixed text, with a value for contacts that lack it, and a WhatsApp-style
  preview shows what a real contact receives. Values are checked against the
  template before anything is sent.
- The inbox is redesigned: a full-height three-pane layout, search as you
  type, an unread filter, day separators, and template replies with
  variables and media, limited to the conversation's account.
- The templates page: search and filters, real sync from Meta, details,
  "use in a campaign", and creating media-header templates (the example file
  is uploaded to Meta).
- Groups, tags and segments have insight pages: reach and activity, the
  message funnel, a 30-day activity chart and every campaign that reached
  their contacts — aimed at them or at an overlapping audience — with
  delivery, read, reply and opt-out figures for those contacts only.
- Every list in the panel uses the same table: search, sortable columns,
  pages, column visibility, density and a row menu; invitations and API keys
  can be revoked in bulk.

### Fixed

- Replacing the token of an account Meta had refused now reactivates it at
  once (it stayed in error until a manual sync), and a token changed in
  `.env` is applied on restart.
- Editing a campaign kept its header media; URL buttons other than the first
  can carry variables.

## [0.10.0] - 2026-11-23

First licensed release. Images are also served from the licence registry
(log in with the licence key; see docs/LICENSING.md).

### Added — Phase 16: licensing and distribution

- Ed25519-signed licence keys with optional expiry, update window, user and
  number limits, and online or offline verification. Without a key Messora
  runs a 14-day trial. Expired or revoked licences get a grace period, then
  **restricted mode** pauses sending, campaigns and automations; data stays
  readable and a valid key lifts it at once.
- Settings → License (owner enters the key; status, limits, installation ID,
  newest release and whether it is included) and a banner when the licence
  needs attention.
- Check-in with the licence gate every 6 hours; signed answers carry
  revocations and the newest release. `LICENSE_GATE_URL` overrides the gate.
- `messora-license`, the issuer's CLI: Keychain-held signing keys, a ledger,
  revocation, encrypted iCloud Drive backup and restore, publishing to the
  registry. The Cloudflare Worker gate lives in `deployments/license-gate`.
- Releases are copied into the private R2 registry by the release workflow.
- Deploying with Dokploy (docs/OPERATIONS.md).

### Fixed

- Every Messora process allocated 64 MiB at start-up for the login
  timing-equalizer hash; it is now computed on first use. The scheduler
  idles at about 13 MiB instead of 78 MiB, and no longer gets OOM-killed
  under its 128 MiB limit.

## [0.9.0] - 2026-11-23

First published images (ghcr.io/furkanmeclis/messora, ghcr.io/furkanmeclis/messora-web). Feature-complete for v1; not yet validated against the live WhatsApp Cloud API.

### Added — Phase 9 and 10: panel screens and production readiness

- Panel screens for contacts (list, detail, import wizard, groups, tags,
  segment builder), channels, templates, campaigns (wizard and live
  dashboard), automations (visual editor and run log) and outgoing
  webhooks; a Playwright smoke test opens every route.
- File attachments in the inbox and `POST /api/v1/media` (streamed to Meta,
  type and size checked).
- Backups, restore and a CI-tested restore rehearsal; pinned image digests,
  resource limits and an operations guide.

### Fixed

- Dates and numbers render the same on the server and in the browser, in
  the user's time zone and language (hydration failed outside UTC).
- Idempotency keys are released when a request is rejected.

### Added — Phase 8: automations

- Automations react to new messages (with keyword matching), new contacts,
  added tags, delivery statuses and closed conversations with replies,
  templates, tags, groups, field updates, conditions, HTTP requests, e-mail,
  delays, assignment, closing and muting. See docs/AUTOMATIONS.md.
- A run is unique per triggering event, effects of automations never trigger
  automations, delays are durable across restarts, and every executed step
  is logged.

### Added — Phase 8: outgoing webhooks

- Webhook endpoints (`/api/v1/webhook-endpoints`, panel page under
  settings, permission `webhooks.manage`): HTTPS URL, description, event
  subscriptions, active flag, a server-generated signing secret shown once
  and rotatable, test events.
- Events: `message.received` (with the message text), `message.status`,
  `conversation.assigned` / `.closed` / `.reopened`, `campaign.completed` /
  `.failed` / `.cancelled`, `contact.created` / `.updated` / `.opted_out` /
  `.opted_in`, recorded in the same transaction as the change through the
  outbox. Versioned envelope `{"id", "type", "version", "created_at",
  "data"}`; see `docs/WEBHOOKS.md`.
- Delivery in the worker: one delivery per event and endpoint (unique, so
  repeated relays never duplicate), `Messora-Signature: t=…,v1=…`
  (HMAC-SHA256 over `timestamp.body`) and a stable `Messora-Event-Id` for
  receiver-side dedupe. 2xx succeeds, 410 disables the endpoint, timeouts,
  408, 429 (with `Retry-After`) and 5xx retry 10 times over about 24 hours,
  other answers fail at once. Delivery log with status, attempts, last
  response code, duration and response excerpt; manual redelivery; 30-day
  retention.
- `internal/platform/safehttp`: an SSRF-safe HTTP client for user-supplied
  URLs (also for the automation HTTP action). It resolves names itself,
  refuses loopback, private, link-local/metadata, CGNAT, multicast and
  reserved addresses (also IPv4-mapped, NAT64 and numeric shortcuts),
  re-checks the socket address at connect time against DNS rebinding,
  ignores proxy variables, does not follow redirects by default, bounds
  response bodies and keeps credentials out of errors.

### Added — Phase 5: campaigns

- Campaigns send an approved template to a segment, group, tag or every
  contact, now or at a scheduled time, with per-contact variables
  (`{{name}}`, `{{var1}}`, `{{attr:…}}` …) and fallbacks; recipients
  without a value, opted out or deleted are skipped with a reason.
- Resumable materialisation and a windowed dispatcher keep the queue small
  (at most the window in flight per campaign); pause holds unsent messages,
  resume re-queues them, cancel drops them.
- Per-number GCRA pacing with AIMD: Meta's 130429 halves the rate, success
  grows it back; deferrals do not count as failed attempts.
- A reaper repairs work left by a crashed worker: messages stuck in
  `sending` become `unknown` (never re-sent), lost tasks are re-created and
  stalled dispatchers restarted. Live counts, an event log and realtime
  progress on `campaign:<id>`.

### Added — Phase 4: contacts

- Contacts API with E.164 normalisation, personalisation fields (`var1`–`var5`
  and free attributes), tags, groups, internal notes and an append-only
  opt-in/opt-out history; templates are refused for opted-out contacts.
- Dynamic segments: a JSON rule tree compiled to parameterised SQL from fixed
  field and operator tables, with live previews and counts.
- CSV and Excel (.xlsx) import: streamed upload (50 MB), delimiter and BOM detection, column
  mapping, skip or update for duplicates, per-row error report, progress,
  cancellation and resume after restarts. Streamed CSV and XLSX export with spreadsheet
  formula neutralisation.

### Added — Phase 7: inbox

- Conversations: one per customer and business number, derived from
  messages and updated in the transaction of every message write (backfilled
  on upgrade). Status open/closed (a customer message reopens), assignee,
  team-wide unread count, last activity and the 24-hour window
  (`window_open`, `window_expires_at`).
- `/api/v1/conversations` API: list with status, assignee (`me`,
  `unassigned`, user), unread, number and search filters (keyset paging,
  10k conversations well under 200 ms), detail with contact summary,
  message history (newest first, cursor), replies (text, media, template
  through `messaging.Queue`, same window and opt-out rules), assignment,
  close/reopen, mark read, assignment and status history, and an
  authenticated media download (safe Content-Type/Disposition, nosniff,
  sandbox CSP).
- Visibility: `conversations.read` alone sees conversations assigned to the
  user or to nobody, on every endpoint including history and media;
  invisible conversations answer 404. Agents may subscribe to
  `conversation:<id>` for conversations visible to them.
- Realtime `conversation.updated` events on `inbox:all` and
  `conversation:<id>`; message events also go to the conversation channel
  and carry `conversation_id`.
- Panel: Inbox page with filters, conversation list, thread with delivery
  ticks and media, reply box with the "outside the 24-hour window — send a
  template" state, assignment, close/reopen, customer panel (consent, tags,
  notes, history), live updates without polling.

### Changed — Phase 7

- The 24-hour window is checked per conversation (customer and sending
  number) instead of per contact, also for `POST /api/v1/messages`.

### Added — Phase 6: real-time

- `POST /api/v1/realtime/connection-token` and
  `POST /api/v1/realtime/subscription-token` for signed-in panel users:
  short-lived HS256 tokens for Centrifugo, issued only for channels the
  user's role may read (`inbox:all`, `conversation:<id>`, `campaign:all`,
  `campaign:<id>`); anything else answers `403 CHANNEL_FORBIDDEN`. The
  user's personal channel and system notices are subscribed server-side.
- Realtime events through the transactional outbox (`rt:<channel>` topics,
  relayed by the worker with the outbox ID as Centrifugo idempotency key):
  `message.created` for inbound and queued outbound messages and
  `message.status` for send outcomes and delivery updates. Events carry IDs
  and states, never message content.
- One Centrifuge connection in the panel with automatic reconnects and
  history recovery; when missed events cannot be recovered (for example
  after a Centrifugo restart) the page is re-fetched. The overview shows
  live message activity. The CSP allows only the same-origin WebSocket.
- The API now requires `CENTRIFUGO_HMAC_SECRET` and the worker
  `CENTRIFUGO_API_KEY` (both generated by `messora init`).

### Added — Phase 3: WhatsApp Cloud API

- Graph API client (configurable version, default v26.0) with send-outcome
  classification: messages are retried only when Meta certainly did not
  accept them; ambiguous outcomes become `unknown` and are reconciled from the
  status webhook via `biz_opaque_callback_data`.
- Connect WhatsApp Business Accounts with encrypted tokens and app secrets;
  phone number and template sync; template creation and deletion.
- `POST /api/v1/messages` for text, template, media, location, reaction and
  interactive messages, with the 24-hour customer service window enforced.
- Signed webhook ingestion that stores events before acknowledging them,
  deduplicates Meta's retries and applies delivery statuses monotonically;
  template review and number limit updates; inbound media download to a
  dedicated volume.
- A programmable Meta mock (`whatsapptest`) and `META_DRY_RUN`, forced on in
  tests. See docs/WHATSAPP.md.

### Added — Phase 2: panel

- Sign-in flows (setup, sign-in, two-factor verification, invitation
  acceptance, password reset) and administration pages (overview, profile,
  security with TOTP enrolment and sessions, users and invitations, API keys,
  audit log, settings) on a Next.js BFF with HttpOnly session cookies and a
  nonce-based Content Security Policy.
- Playwright end-to-end journeys on a throw-away stack (`scripts/e2e.sh`),
  run in CI.

### Added — Phase 2: identity and administration (API)

- Spec-first REST API (`api/openapi.yaml`, OpenAPI 3.1) with generated Go
  types and router; authorization, request validation, per-principal rate
  limits and `Idempotency-Key` replays enforced from the spec.
- First-owner setup with a one-time token (logged on first start,
  `messora setup token` CLI), sign-in with Argon2id, account lockout,
  TOTP two-factor authentication with replay protection and recovery codes,
  mandatory 2FA per role, re-authentication for sensitive actions, session
  management, password change and e-mailed password reset.
- Users, e-mail invitations, roles (Owner, Admin, Manager, Agent) and 30
  module permissions with privilege-escalation and last-owner safeguards.
- Scoped API keys, workspace settings and an append-only audit log with
  cursor pagination.
- SMTP mailer; hourly cleanup of expired sessions and idempotency records.

### Changed

- Panel UI rebuilt on shadcn/ui (radix-nova) with Messora's own design tokens.
- Web image runs on distroless Node 26 (no shell or npm; UID 65532).

### Added — CI hardening

- All GitHub Actions pinned to commit SHAs; least-privilege permissions.
- Coverage gate, `go mod tidy` check, license checks (Go and npm), squawk
  migration lint, hadolint, actionlint, Trivy image and config scans,
  gitleaks over the full history, CodeQL (Go, TypeScript, Actions),
  OpenSSF Scorecard, dependency review and Conventional-Commit PR titles.
- Compose end-to-end job: smoke test, restart idempotency, worker crash
  recovery.
- Dependabot for Go, npm, Docker, Compose and Actions.
- Tag-triggered release of multi-arch images to GHCR with SBOM, provenance
  and keyless cosign signatures.

### Added — Phase 1: foundation

- Single `messora` binary with `api`, `worker`, `scheduler`, `migrate`,
  `init`, `healthcheck` and `version` commands.
- Configuration from environment plus an auto-generated secrets file, with
  per-role validation and a `Secret` type that never prints its value.
- Structured JSON logging with redaction of credentials, message content and
  phone numbers; request IDs propagated from the panel to the API and jobs.
- PostgreSQL 18 (pgx 5.13) with goose migrations (advisory-locked, up/down
  tested) and sqlc-generated queries.
- Redis 8 with AOF persistence and `noeviction`; Asynq worker with priority
  queues, exponential backoff with jitter and task metrics.
- Transactional outbox with a LISTEN/NOTIFY relay and idempotent task
  publication.
- Leader-elected scheduler (Redis lease lock + slot-based task IDs).
- Health (`/healthz`, `/readyz`) and Prometheus metrics on an internal port
  for every service; panel-only `GET /api/v1/system/status`.
- Next.js 16 panel/BFF built on shadcn/ui with the Messora theme and an
  installation status page.
- Docker Compose stack (Caddy, panel, API, worker, scheduler, init, migrate,
  PostgreSQL, Redis, Centrifugo) that starts with one command and generates
  its own secrets.
- CI: unit + integration tests, golangci-lint, govulncheck, sqlc drift check,
  frontend lint/type/build, secret scan and a Compose smoke test.
- Design documents in `docs/`.
