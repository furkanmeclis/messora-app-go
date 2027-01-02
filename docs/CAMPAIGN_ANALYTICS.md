# Campaign analytics, forecasts, reports and spam protection

> Phase 16C P3. Code: `apps/backend/internal/modules/campaigns` (`analytics.go`,
> `forecast.go`, `protection.go`, `recipients.go`, `exports.go`,
> `report.go`, `analysis.go`), `apps/backend/internal/modules/metacost/rules.go`
> (charging rules), migration `00019_campaign_analytics.sql`. UI: campaign
> detail → **Analysis center**, wizard review step → **Pre-launch analysis**,
> **Settings → Campaign protection**.

## Where the numbers come from

Every figure is tagged with its source:

| Source | Figures |
|---|---|
| `meta` | what Meta reported: sent (accepted), delivered, read, failed and the error codes (131048, 131049, 131050 …), each message's pricing category and type, number quality, template status and quality, Meta's own daily cost (`pricing_analytics`) |
| `system` ("Sistem hesaplaması") | what Messora calculated: audience, consent blocks, pending, replies, positive/negative/neutral reactions, opt-outs, rates, forecasts, costs priced from the imported rate card |

Meta does **not** report which customer blocked or reported the business
(docs/PHASE-16C.md §1.3). The spam and quality section therefore shows only
aggregate signals.

## Drafts from another system

A CRM or shop leaves campaigns as drafts with an API key, and a person starts
them. The key gets `campaigns.create` (and `campaigns.read` to follow them) but
not `campaigns.start`: it creates, edits and reads drafts and cannot start,
schedule, unschedule or resume anything (403).

- **People first:** `POST /contacts/batch` adds or updates up to 1,000 people by
  phone number, optionally into a group (`contacts.create`, plus
  `contacts.update` for changes and groups); `POST /groups` makes the group. The
  consent of nobody changes: a new person's stays unknown, a refusal stays.
- **Suggested start:** `suggested_start_at` (create and update, in the future;
  `clear_suggested_start_at` removes it) starts and schedules nothing. The start
  screens of the panel and the app open with it chosen, and it can be changed
  there. Once it is over they say so and choose nothing.
- **Who made it:** `created_by_api_key` (the key's id and name, also after it was
  revoked); the panel and the app show it. `campaigns.created_by` stays empty
  then, so what goes to a campaign's creator goes to those who may start
  campaigns.
- **Approval:** members with `campaigns.start` get the notification
  `campaign.awaiting_approval`, once per draft. What they check is what goes
  out: once somebody has scheduled or started the campaign, a key without
  `campaigns.start` can no longer change it (409 `CAMPAIGN_APPROVED`), and the
  panel and the app start only the state that was on the screen
  (`unchanged_since`).
- **Back to the CRM:** the webhooks `campaign.scheduled`,
  `campaign.unscheduled`, `campaign.started` and the ones of its end
  ([WEBHOOKS.md](WEBHOOKS.md)).

## Recipient outcome and counters (R9)

Each `campaign_recipients` row mirrors its current message — `msg_status`,
`attempted_at` (first time the message reached Meta: sent, delivered, read,
failed, deferred or unknown), `sent_at`, `delivered_at`, `read_at`,
`failed_at`, `error_code`, `failure_class`, `cost_amount` — through a
trigger on `messages`, in the same transaction as the status change (status
webhooks, send outcomes, pauses, cancels, resends). On top of that:

- `replied_at`, `reply_message_id`: the first inbound message attributed to
  the recipient (see below);
- `reply_payload`, `reaction`, `reaction_source`, `reaction_at`: the tapped
  quick reply and the label (`positive | negative | neutral`, source
  `quick_reply | ai | manual`);
- `opted_out_at`: the contact stopped marketing within the attribution
  window.

`campaign_counter_totals` holds a campaign's numbers; nothing is counted per
webhook. It is the campaign's row in `campaign_counters` plus the changes in
`campaign_counter_deltas` that are not in the row yet: the triggers on
`campaign_recipients` and `messages` append the difference each row change
makes and never touch the row, so the dispatcher, the sends and the status
webhooks of a campaign do not wait for each other. The sum is exact at any
moment. Read the view, never `campaign_counters` alone.

- `campaign_counters_fold(campaign)` moves the changes into the row, only so
  that the sum stays short: after every dispatcher tick, and every minute by
  the campaign reaper.
- `campaign_counters_recompute(campaign)` counts the recipients and messages
  themselves and drops the changes in the same statement (what is committed
  later stays and is added). The job `campaign:analytics_reconcile` (every 5
  minutes) runs it for active campaigns and campaigns finished within the
  attribution window + 1 day, and logs any drift it repairs.

Lock order for whoever writes in these transactions:

1. the people (advisory locks on their identities): a webhook takes those of
   everybody its messages and statuses are about first, sorted;
2. messages and recipients (a webhook sorts its statuses by message id);
3. the campaign's row last. In a webhook, what may lock it (progress, spam
   protection after an answer or an opt-out) goes through
   `messaging.TellCampaign`, which runs it at the end of the transaction.

Campaigns and contacts are locked `FOR NO KEY UPDATE`, so writing a message
that refers to them does not wait. The dispatcher's tick, claiming a message,
recording its outcome and a webhook are repeated in place, up to five times
with a short random wait, should PostgreSQL still end one as a deadlock
(`database.RetryDeadlock`): only the transaction, never a request to Meta.
`campaign_counter_deltas` has no foreign key to the campaign, since that would
lock the campaign's row with every change.

The API's `counts` keep their former keys (recipients by state, messages by
status) and add the analytics counters (`a_*`), so the realtime events
`campaign.progress`/`campaign.updated` carry them: the detail page updates
without polling.

`a_auto_replied` is the number of recipients whose automatic greeting or away
message was not counted as a reply (docs/AUTO_REPLIES.md). It is read from the
decisions, not kept in `campaign_counters`.

### Progress and people tried again later

A person Meta puts off because of its limit on marketing messages per person
(131049) is written to again as the campaign's plan says, by default about a
day later ([below](#planning-the-later-tries)). Until then the campaign stays
`running` (or paused), but its sending is over. `Campaign.progress`, the same
object on the operations center's campaigns, the analysis and the realtime
events, says how far the **current round** is:

- `done`, `pending` and `retry_waiting` add up to `total`; nobody is in two of
  them. `retry_waiting` is `recipients_retry` plus the `deferred` messages,
  `pending` the rest of `a_pending`.
- `percent` leaves `retry_waiting` out and is 100 only when nobody is pending.
- `resends_only`: only those later tries are left. The panel and the app then
  say that sending is over and how many people are tried again, and
  `eta_seconds` is null.
- `next_retry_at`: when the first of them is due, the plan's chosen time
  included.
- `retry_ready_at`: when Meta's 24 hours are over for all of them, the
  earliest time a plan can choose once `resends_only` is true.

`status` and `counts` keep their meaning: such a person is still in `a_pending`,
and the withheld message in `failed` and `a_rejected`. The panel and the app
subtract them there and work the state out from `counts`
(`campaign-counts.ts`, the app's `round.ts`), so the app also shows it with a
server that has no `progress`. `progress.go`, `campaign-counts.ts` and
`round.ts` are tested with the same cases: change them together.

### Planning the later tries

Code: `resendplan.go`; columns `campaigns.resend_*` (migration 00380); API
`Campaign.resend_plan`, `PUT /campaigns/{id}/resend-plan` (`campaigns.start`),
and `resend_plan` when creating or editing a campaign.

| Field | Meaning |
|---|---|
| `mode: auto` (default) | 24 hours after Meta put the person off |
| `mode: at`, `at` | not before the chosen time; the first 24 hours cannot be chosen, at most 30 days ahead |
| `mode: off` | nobody is tried again; the campaign ends when its sending is over, at once if it is over already |
| `attempts` | 1 or 2 more messages per person (default 2); a second try follows a day after the first one was put off |
| `until` | the last date: from then on **nobody** gets a message of the campaign, people waiting for their first one included |

It is the one mechanism for 131049, whether Meta says so in its answer to the
request or in a status webhook after accepting it: the message is `failed` /
`ecosystem_limit` and its recipient waits in the state `retry`, if the plan
still allows a try. `next_attempt_at` is always Meta's 24 hours, per person;
the chosen time is the campaign's and is compared when the dispatcher takes
the due recipients, so changing the plan rewrites no recipients. (Campaign
messages deferred themselves, status `deferred`, before this; those still
waiting go on by themselves and join the plan when somebody saves one.
Messages outside campaigns are still deferred.)

- **The same rules as the first message:** a later try is a new message the
  dispatcher queues, so quiet hours, pauses, spam protection, an ended offer,
  the subscription, the portfolio's limit, the contact limit and consent
  apply. İYS is asked again before the try, since its first answer is a day
  old or more; when it cannot be asked the campaign pauses with
  `iys_unavailable`.
- **Nobody twice:** a recipient has one current message, `messages.retry_of`
  is unique, and only a message Meta withheld is ever replaced.
- **Changing it** is possible until the campaign ends, also while it is
  paused. Who has no try left under the new plan is given up: the recipient
  shows the withheld message, and a later campaign can target them
  (`ecosystem_limit`). Written to the event log and the audit log
  (`campaign.resend_plan`).
- **The last date:** the dispatcher ends the campaign as `completed`;
  messages queued before are not sent either (`HoldIfCampaignStopped`).
  `end_reason` is `last_date_passed` when people had not got their first
  message; they are the recipients with class `never_sent`. A paused campaign
  is left alone, but going on is refused (409 `LAST_DATE_PASSED`) until the
  plan is changed.
- **Before it ends** a campaign that wrote to everybody waits up to two
  minutes for Meta's word on the marketing messages it accepted last
  (`settleWait`): a withheld message usually comes back within seconds, and a
  finished campaign tries nobody again.
- **Protection and sending health** count each person Meta put off once, with
  the first time (`deferred_at`), and go on counting them after a later try
  succeeded. After a resume that followed a protection stop, later tries of
  people written to before it do not stop the campaign again.
- **Replies do not matter to the plan:** it looks at who got the message. A
  person whose WhatsApp only answered automatically ([AUTO_REPLIES.md](AUTO_REPLIES.md))
  is tried again like anybody else.
- **Locks:** scheduling a try reads the plan with the campaign's row locked,
  through `messaging.TellCampaign` like everything in a webhook that does.

### Definitions

| Metric | Definition |
|---|---|
| audience (`total`) | recipient rows of the campaign |
| blocked | recipients skipped by consent or rendering (`state = skipped`) or whose message was skipped at send time |
| eligible | audience − blocked |
| pending | not attempted yet or in flight (pending, retry, queued with a pending/sending/held/deferred message) |
| sent | recipients whose message Meta accepted (`sent_at` set; also counts if it later failed) |
| delivered / read | recipients with `delivered_at` / `read_at` |
| failed | recipients whose current message failed |
| rejected by Meta | failed with a Meta error code |
| replied | recipients with an attributed inbound message |
| positive / negative / neutral | recipients with that reaction label |
| opted out | recipients who stopped marketing within the window |
| cost | sum of the campaign messages' `cost_amount` (rate card price of Meta's pricing category, resends included) |
| sent rate | sent / eligible |
| delivery rate | delivered / sent |
| read rate | read / delivered |
| reply, positive, negative, opt-out rate | replied, positive, negative, opted out / delivered |
| duration | `finished_at − started_at` (live: now − started_at) |

The forecast, forecast vs actual, the campaigns list and the Progress card
use exactly these definitions: sent ≥ delivered ≥ read, with failed apart (a
message can be sent and fail later).

## Attribution

A reply or an opt-out is credited to **the campaign that reached the
contact last** (the recipient with the latest `sent_at` not after the
event), and only while

- it is at most **attribution window** days after that send (setting,
  default 7, 1–30), and
- for replies, the message came in on the number the campaign sent from.

A newer campaign reaching the contact ends the earlier one's window by
construction (it becomes the latest). Meta's timestamps have whole seconds;
send times are compared at that precision. Only the first inbound message
sets `replied_at`. Opt-outs are the marketing consent becoming `opted_out`
(keywords, the API, manual changes) and the customer's **Stop** in WhatsApp
(`user_preferences`); a 131050 error only reveals an earlier Stop and is
counted separately (`err_131050`). AI usage is attributed with the same
window (`ai_usage.campaign_id`, docs/AI.md "Campaign attribution"); the
analysis center's `ai_cost` (requests, conversations and AI credits; its
token and money fields are always null) sums those rows, the same ones the AI
usage page groups by campaign, and the campaign's operating cost is Meta's.

## Positive / negative reactions

A campaign has a `reaction_map`: quick reply payload or button text →
`positive | negative | neutral` (set in the wizard's review step or on the
detail page; the template's quick reply buttons are offered). When an
attributed inbound message is a quick reply, its payload (else its text) is
looked up and the recipient is labelled with source `quick_reply`.
Changing the mapping relabels earlier taps. Operators can label a recipient
by hand (`manual`), which the system never overrides. Free-text first
replies are handed to the `ReplyClassifier`: with **Settings → Company Ora settings →
Classify replies to campaigns** on, the AI classifier enqueues work inside
the inbound transaction and stores the result with source `ai`
(docs/AI.md "Campaign reply classification"). An AI label never replaces
a tapped quick reply; a quick reply replaces an AI label. All system labels are shown as "Sistem hesaplaması".

Automations: a label set or changed to positive or negative (quick reply,
AI or manual) raises the automation `reaction` trigger in the same
transaction (source `quick_reply`, `ai` or `manual`), once per recipient
and polarity; relabelling through a changed mapping does not. A
recipient's first attributed reply raises `campaign_reply`. Both use this
attribution, so automations and the analysis center always agree on the
campaign (docs/AUTOMATIONS.md "Reactions" and "Campaign replies").

## Pre-launch analysis (forecast)

`POST /campaigns/forecast` (wizard review step) and, unchangeable, stored
in `campaign_forecasts` when the campaign starts materialising:

- **who**: total, eligible, blocked by reason (the consent preflight);
- **duration and finish**: the campaign's weighted fair share of the
  number's campaign lane with the campaigns running on it now (P2 scheduler:
  Meta throughput, reserved share, priority, rate cap). With a limited
  portfolio messaging tier, the eligible customers that would count against
  it (service window closed and not already counted in the last 24 hours)
  are compared with what is left of the limit: over it, sending needs
  several 24-hour windows (`limit.windows`) and the finish moves out
  accordingly. While Meta has not reported the limit, 250 people a day
  apply (`limit.assumed`);
- **Meta cost**: per recipient country × the template's category × the
  rate card valid at the start, by `metacost.Charged` (2026-10-01 rules:
  marketing and authentication always charged; utility inside an open
  service window free until 2026-09-30 and charged since 2026-10-01; service
  messages charged after the number's 1,000 free per month). Tiered rates
  use the month's first tier (an upper bound). A country without a rate is
  counted in `not_in_rate_card` and never guessed: the panel then says
  "at least X" or "unknown", never 0;
- **performance**: only from **completed** campaigns whose template has the
  same category, pooled (Σ numerator / Σ denominator), when there are at
  least **3 campaigns and 500 recipients**; otherwise `rates.status =
  insufficient_history` with what was found and what is needed. Nothing is
  invented.

`GET /campaigns/{id}/forecast` returns the stored forecast next to the
actual figures (live while running, `final` once ended) with differences
(`delta = actual − forecast`, `delta_pct` relative to the forecast).

## The template's category

Meta charges by the template's category, and moves templates between
categories without asking. A campaign is therefore sent only in the category a
person approved (`campaigns/category.go`).

**What is kept.** Starting or scheduling stores `approved_category`,
`approved_cost` with `approved_currency` (the forecast at that moment) and the
time. Before that the campaign remembers the category its template had when it
was created or its template was chosen: what the person was shown.

**Before sending** the template is read from Meta: on a start, a planned start,
a resume by a person, by the clock or after a reconnect, and before the later
tries (an answer counts for 10 minutes).

| Meta says | A person starts or resumes | By itself |
| --- | --- | --- |
| the approved category | it goes on | it goes on |
| another one, dearer or cheaper | `409 TEMPLATE_CATEGORY_CHANGED`; the details name both categories and what sending costs in each. Sent again with `confirmed_category` it goes on | pauses with `template_category_changed` |
| nothing (unreachable) | `503 TEMPLATE_CATEGORY_UNVERIFIED`, nothing changes | asked again every minute; after 15 minutes it pauses with `template_category_unverified` |

A campaign never goes on with an old category because Meta was silent.

**While it sends** two signals stop it, whichever comes first:

- the template's category changes here (webhook, hourly sync or any read), in
  either direction;
- a status webhook charges a message in a **dearer** category than the approved
  one (utility < authentication < marketing). This works when Meta never
  announced the change. A cheaper price does not stop anything, and neither do
  late reports about messages sent before the last approval. The category charged
  is kept on the campaign and wins over what the template says.

The check costs one read without a lock per priced campaign message; the
campaign's row is locked only by the webhook that finds the difference, after
its own work, so many at once pause it once.

**The pause** keeps `category_change`: both categories, how it was found, the
cost so far, the people left, how many of them the rules of the new category
let through and the estimated cost of the rest in both. A task works the counts
out right after the pause (`ready`) and sends `campaign.category_changed`.

- **Resume** approves the new category. In the panel and the app a person
  resuming such a pause has seen it; API keys and MCP must name it in
  `confirmed_category`. Nothing resumes this pause by itself: not the later
  tries, a reconnect or a planned resume.
- **Cancel** ends the campaign; nobody else gets a message.

**Rules for marketing.** A campaign approved as marketing applies marketing
consent and the İYS rule to everybody left, also when its template was utility
at the start: messages already queued, held or put off are checked with the new
category before they are sent.

A campaign from before this was kept has no approved category: the first check
takes the category its template is shown with.

## Test messages

`POST /campaigns/test-messages` (`campaigns.start`) sends the message of a
stored campaign, or of the wizard's unsaved input, to one number. The
variables come from a sample person of the audience, the header media and
buttons are the campaign's. The message is an ordinary single message under
the usual rules (consent, İYS, limits); its row in `campaign_tests`
is the only link to the campaign, so recipients, counters, attribution,
costs and reports never see it. In the conversation it is labelled as a
campaign test ([INBOX.md](INBOX.md)). At most 20 an hour per member (429
`CAMPAIGN_TEST_LIMIT`). `GET /campaigns/test-messages` lists them with their
delivery state and the number the member used last.

## Fee of one template message

`GET /templates/fee` answers what Meta would likely charge for one template
to one contact or number, by the forecast's calculation above. `status` is
`charged`, `free` or `unknown` with a `reason` (`no_country`,
`no_currency`, `no_rate`); an unknown fee is never shown as 0. The panel
shows it wherever a template goes to one person and for campaign tests.

## Recipients table, bulk actions, exports

`POST /campaigns/{id}/recipients/search`: server-side pages with total,
search (name, phone), sort (created, name, phone, sent/delivered/read/
replied time, cost) and filters — statuses ORed (sent, delivered, read,
failed, pending, unknown, blocked, cancelled, rejected, replied, positive,
negative, neutral, opted_out, and every unreached class of P2), tag, group,
segment, contact type, custom attribute = value, explicit ids.

`POST /campaigns/{id}/recipients/bulk`: add a tag, add to a group, or
**follow up** — a draft campaign with the same number, template, parameters
and reaction mapping whose audience is the selected contacts (audience type
`contact_ids`, at most 50,000). Audited (`campaign.recipients_bulk`).

Exports honour the filters. Up to 20,000 rows stream directly
(`GET …/recipients/export?format=csv|xlsx`, CSV with formula injection
neutralised, XLSX through excelize's stream writer); larger ones, page
selections and reports run as a background job (`campaign:export`, bulk
queue) whose file is kept for 7 days and downloaded from the Reports tab.
Requests and downloads are audited (`campaign.export`,
`campaign.export_requested`, `campaign.export_download`).

## Breakdowns

`GET /campaigns/{id}/breakdown?dimension=group|segment|tag|contact_type|attribute&attr_key=`
computes recipients, sent, delivered, read, replied, positive, negative,
opted out and cost per bucket in one query over the recipient rows (a
contact in two tags counts in both; segments are evaluated as `FILTER`
clauses of one query, at most 30). Contacts have an optional free-text
`contact_type` (contact detail page).

`GET /campaigns/breakdown?from=&to=&dimension=&attr_key=` is the same over
every campaign that started in the period, with `total` (each message once),
the blocked and failed messages, and the rates of the comparison below. It
answers questions like "which sector was hardest this week": the assistant's
`get_campaigns_breakdown` reads it. At most 500 campaigns
(`COMPARE_TOO_LARGE`) and 20 seconds (`COMPARE_TOO_SLOW`); at most 100 buckets,
and `bucket_count` says how many there are.

## Activity over time

`GET /campaigns/{id}/analytics` takes four optional parameters; with any of
them the answer also has `series`, the campaign's activity in intervals:

| Parameter | Values |
| --- | --- |
| `interval` | `auto` (default), `1m`, `5m`, `10m`, `30m`, `1h`, `1d` |
| `range` | `all` (default), `first_hour`, `first_day`, `custom` |
| `from`, `to` | the bounds of `custom`, at most 366 days apart |

Without them the answer is what it always was. `hourly` (UTC hours, the quiet
ones left out) stays in both cases: the mobile app 1.0.2 and API clients use it.

- **Source.** The times on `campaign_recipients` (`sent_at`, `delivered_at`,
  `read_at`, `replied_at`, and `failed_at` of recipients whose outcome is
  failed), so past campaigns have it too and the whole range adds up to
  `a_sent`, `a_delivered`, `a_read`, `a_replied` and `a_failed`.
- **Clock.** The intervals start at round times in the workspace's time zone,
  half-hour and quarter-hour zones included. Go builds their bounds and
  PostgreSQL sorts the events into them (`width_bucket`). When the clocks
  change, a day has 23 or 25 hours and an hour that is repeated appears twice.
- **Empty intervals are zeros**, never left out. `before` has what happened
  before the first one (a cumulative view starts there), `total` the whole
  campaign.
- **Limits.** `auto` makes at most 100 points, any answer at most 400: an
  interval that would make more is replaced by the next coarser one, and
  `interval` says which one was used. `intervals` and `ranges` list the choices
  that make sense for the campaign; the panel and the app offer only those.
- **While it sends**, the series goes on to the present moment. The panel reads
  it again as the live counters change, at most every 2.5 seconds and never for
  more than a tenth of the time; the app every 15 seconds.
- **Cost.** One read of the campaign's recipients through an existing index,
  without row locks: about 30 ms for 15,000 recipients and 150 ms for 100,000.
  There is no extra index or table, since each would add a write to every
  status update of a campaign that is sending.

A campaign that was sent within an hour opens with its first hour, any other
with its first day.

To use it elsewhere (reports, a comparison of campaigns):
`campaigns.Service.TimeSeries(ctx, id, SeriesRequest{…})` in Go, whose zero
request is the whole campaign at the automatic interval, and `<ActivityChart
series label cumulative />` (`apps/web/src/components/activity-chart.tsx`) with
the helpers in `apps/web/src/lib/activity-series.ts` in the panel.

## Report

The report export, in the workspace's language: XLSX with the sheets
**Summary, Cost, Delivery, Recipients, Segment, Tag, Forecast vs actual**
(Turkish: Özet, Maliyet, Teslimat, Alıcılar, Segment, Etiket, Tahmin vs
Gerçek), or a one-page PDF summary
(go-pdf/fpdf, MIT; Go fonts, BSD, embedded for Turkish characters).

## Labels

Workspace-wide labels on campaigns (`campaign_labels`, `campaign_label_links`,
migration 00340, `labels.go`), apart from contact tags and template tags. They
are for the team: they never touch what is sent, so they can change in every
status. Every tenant table is under row-level security.

- A label has a name (unique per workspace whatever the case and accents,
  `fold_text`), one of the twelve tag colours and an optional **group**, which
  is a short text on the label ("Price": with price, without price) and not an
  entity: there is nothing to create first, and a group is gone with its last
  label.
- Limits: 20 labels per campaign, 500 per workspace.
- Creating a label that exists returns it. Merging moves the campaigns and
  deletes the source; deleting removes the label only. The list says how many
  campaigns carry each label.
- `PUT /campaigns/{id}/labels` replaces one campaign's labels,
  `POST /campaign-labels/assign` adds and removes them on many. A follow-up
  campaign takes over the labels of its source.
- `GET /campaigns` filters with `label_ids` and `label_match` (`any`, `all`,
  `none`); `q` also finds label names, as does the workspace search.
- Seeing them needs `campaigns.read`, changing them `campaigns.create`. Every
  change is in the audit log.

## Comparison

`GET /campaigns/compare` (`compare.go`) puts 2–8 campaigns (`campaign_ids`) or
labels (`label_ids`) side by side; one campaign is allowed too, for the export
of a single analysis. With labels, `within` keeps the campaigns that also have
these labels, `from` and `to` the ones started then.

- **The same time for all.** `window_hours` is 1, 24 or 72 hours after each
  campaign's own start, or 0 for everything until now. A campaign that has not
  been running for that long is in `waiting_ids`: it is shown, but not in its
  label's total.
- **Rates come from the summed counts**, never from averaged rates, and always
  carry `count` and `of`. The definitions are the ones above: delivery of sent;
  read, reply, reactions, taps and opt-outs of delivered; failed of audience
  less blocked.
- The numbers are counted from the recipients' timestamps in one query over the
  campaigns and kept in `campaign_result_stats`. A campaign is counted again
  only when somebody looks and its counters have other numbers than the ones
  counted with (`source_key`, a hash of the numbers without their times), so
  nothing is computed while messages are being sent. While replies can still
  come a kept result is at most an hour old. Messages without a stored time cannot be placed;
  `untimed` says how many.
- The queries of one comparison may take 20 seconds (`COMPARE_TOO_SLOW`). What
  was counted until then stays kept, so trying again goes on from there.
  Measured on a 4-core test machine: 8 campaigns with 100,000 recipients each
  2–3 s the first time and 0.5–0.7 s after; two labels with 500 campaigns and
  1,000,000 recipients 3–4 s and 0.6–0.7 s.
- Messages to be retried are `retrying`, not failed. Recipients, pending and
  retrying are always the current state.
- `people` and `in_several`: how many people got a message, and how many from
  more than one column. `shared_ids`: campaigns in more than one column.
- `differences` lists what else is not the same: audience, number, category,
  language, header, buttons, weekday, start time, period, sending time, and
  the age when everything is counted.
- Costs stay apart by currency.
- Orders are not linked to campaigns and WhatsApp does not report taps on link
  buttons. Neither is estimated; the notes say so.

Campaigns are not restricted by department: whoever has `campaigns.read` sees
all of them, in the list and in the comparison. The Agent role has no
`campaigns.read` and therefore neither labels nor the comparison.

### Real or chance

`chance.go`, for the delivery, read, reply, positive and opt-out rates:

- One campaign on each side: Pearson's chi-square test of the k × 2 table.
- Several campaigns on a side: they also differ among themselves, so the test
  is the F test of a quasi-binomial model. A difference has to stand out from
  that spread, not only from the luck of single people.
- The metrics tested together, and the search for the side that stands out,
  are corrected with Holm's method.
- Nothing is said below 100 people on a side or 10 expected yes or no answers,
  nor when a campaign is on both sides.

| Verdict | When |
| --- | --- |
| `likely` | corrected p below 0.01 |
| `maybe` | below 0.05 |
| `few_campaigns` | people alone would make it clear, but there are too few campaigns to know their spread |
| `chance` | otherwise |
| `too_few`, `shared` | not tested |

Clients treat a verdict they do not know as `chance`.

### Comparison files

`POST /campaigns/compare/exports` takes the same selection with `format`
(`pdf`, `xlsx`, `csv`), `locale` and `timezone`; the worker makes the file and
`GET /campaigns/compare/exports` lists the member's own files until they
expire. The files hold the screen's numbers and sentences (`compare_texts.json`)
and totals only, no recipient's data.

- XLSX: typed cells, frozen headers, filters; a user's text is always written
  as text, never as a formula. CSV neutralises such texts.
- PDF: A4, light, with the name and logo of the workspace's branding, page
  numbers and rows that do not break.

## Spam protection

Real danger signs stop a campaign; messages Meta only puts off are a warning.
Every signal is judged on its own: there is no combined "spam score". Meta
never tells which customer blocked or reported the business, so neither the
API nor the screens speak of blocks or complaints.

| Signal | Source | Rule (`detail.rule`) | By default |
|---|---|---|---|
| Meta limits the number's sending | error 131048 | `error_131048` | stops |
| Account restriction | `account_update`: ACCOUNT_RESTRICTION, ACCOUNT_VIOLATION, DISABLED_UPDATE (not REINSTATE), ACCOUNT_DELETED; errors 368 and 131031. ACCOUNT_OFFBOARDED disconnects the account instead, see [WHATSAPP.md](WHATSAPP.md#disconnected-accounts) | `account_restriction` | stops |
| Template paused or disabled | `message_template_status_update`, the hourly sync, errors 132015 and 132016 | `template_paused` | stops |
| Number quality, template quality | the hourly sync, `message_template_quality_update` (a FLAGGED `phone_number_quality_update` carries no rating and only starts a sync) | `number_quality`, `template_quality` | stops at red, or when it fell since the campaign started |
| Opt-outs after the campaign | the panel, stop words, `user_preferences` "stop" | `opt_out_rate` | stops above 2 % |
| Put off by Meta | error 131049 | `deferred_rate` | warns above 10 % |
| Marketing turned off before | error 131050 | none | only counted |

A 131050 reveals a Stop from before the campaign: the person is marked and
skipped by later marketing as always, and never counts towards a rate that
stops. Pauses from before this split keep the rule `ecosystem_rate`
(131049 + 131050 together) and are still explained.

Settings → **Campaign protection** (`/settings/campaign-protection`,
key `campaign_protection`):

| Setting | Default |
|---|---|
| `enabled` | on |
| `stop_on_131048`, `stop_on_account_restriction`, `stop_on_template_paused` | on |
| `quality_stop` (number and template) | red (yellow: yellow or red; off) |
| `stop_on_quality_drop` | on; without effect while `quality_stop` is off |
| `opt_out_rate_pct` | 2 |
| `ecosystem_rate_pct` (131049 alone) | 10 |
| `stop_on_deferred` (stop instead of only warn) | off |
| `window` / `min_attempts` | 200 / 50 |
| `attribution_days` | 7 |

`stop_on_deferred` and `stop_on_quality_drop` are optional in a PUT: left out,
the stored value stays (older clients). Settings stored before they existed
keep their values: a hand-set `ecosystem_rate_pct` (not 10) goes on stopping,
the former default of 10 becomes a warning.

A rate trips when it is above its threshold over the last `window` people
**or** over everybody since the campaign started or was resumed, once
`min_attempts` were tried. `detail` holds the numbers: `rate_pct`,
`threshold_pct`, `count`, `attempts`, `window`, `scope`
(`window` or `campaign`); the quality rules `quality`, `threshold`, `from`; and always
`severity` (`danger` or `warning`) and `totals` of every signal.

Evaluation is incremental: on campaign messages failing or deferred with one
of the codes above (send path and status webhooks), on opt-outs, on account
and template webhooks, after the hourly signal sync, and every 5 minutes by
the reconciler. It reads timestamps on the recipients (`deferred_at`,
`marketing_off_at`, `spam_limited_at`, set by a trigger with the status
change itself) and updates no shared row while sending. A tripped rule pauses
the campaign with reason `spam_protection`. After an operator resumes it,
counting starts again: only attempts after the resume count, late errors for
earlier messages are ignored, and an unchanged quality or template state does
not stop it a second time. The panel and the app ask for a confirmation
before going on after a danger sign; the API itself does not (older apps).

### Sending health

`GET /campaigns/{campaignId}/health` is the campaign's **Sending health**
(analysis center, and the app's campaign page): each signal with its level
(`ok`, `warning`, `danger`, `unknown`), whether it stops, its rate over the
whole campaign and the one the rule judged, the values over time (by hour, by
day for long campaigns) and every stop. `GET /campaigns/signal-totals?ids=`
gives the same totals for up to 20 campaigns, for comparisons and exports.

`history` compares with the last 10 ended campaigns of the same template
category that tried at least 50 people. Rates come from the added counts, not
from averaged percentages. With fewer than 2 such campaigns `enough` is false
and no number is given.

### Preview

`POST /settings/campaign-protection/preview` replays the latest marketing
campaigns against the settings in the body, from stored records: where each
would have stopped or only warned, its highest rates, and thresholds suggested
from the earlier campaigns. It writes nothing, and thresholds never change on
their own. At most the first 200,000 people of a campaign are read
(`partial`).

Number quality and template status/quality changes are also recorded as
account events (`quality_rating_change`, `template_change`), the campaign's
quality timeline.
