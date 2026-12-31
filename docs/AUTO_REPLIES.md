# Automatic replies of customers

Many customers are businesses themselves. Their WhatsApp Business app answers
our message at once with a greeting or away message. Such a message used to
count like any other: unread, a campaign reply, a start for the AI and the
automations. This part recognises them, as far as that is possible, and lets
each workspace choose what follows.

Code: `apps/backend/internal/modules/autoreply`; tables `auto_reply_checks`,
`auto_reply_corrections`, `auto_reply_tags`, `auto_reply_ai_months`.

## It is a guess

Meta documents no field on an inbound message that says it was sent
automatically (webhook reference for `messages`, `messages/text`,
`smb_message_echoes` and the changelog, read in December 2026). So Messora
goes by signals, says so on the settings page and in the chat, and when in
doubt takes a message for a real one.

## Settings

**Settings → Automatic replies** (`/settings/auto-replies`, `settings.read` /
`settings.update`), for the workspace and, with `phone_number_id`, for a number
that has settings of its own. Stored in `settings` under `auto_replies` and
`auto_replies.<number id without dashes>`; changes are audited as
`settings.auto_replies_update`.

| Mode | What it does |
|---|---|
| `off` | nothing is recognised |
| `label` (default) | the message gets the label and makes nobody wait; nothing else changes |
| `apply` | the label and the effects that are switched on |

In both modes a labelled message makes the customer wait for no answer: it sets
no waiting time and starts no reply clock. It still counts as unread and still
tells people, so a wrong guess stays visible, and a correction brings the wait
back. When the AI answers such a message and would hand over only because it has
no answer (`no_answer`, `low_confidence`), it leaves it: no handoff, no reply. A
request for a person or a critical intent is handed over all the same.

### Signals

| Signal | True when | Default |
|---|---|---|
| `timing` | the reply came 0–5 s after our message was delivered (0–60 s can be set) | on |
| `phrase` | the text has a phrase of the list: ready ones in six languages, plus the workspace's own, minus those it removed | on |
| `repeated` | the same person sent the same text (≥ 20 characters) after an earlier message | on |
| `not_read` | our message was not read when the reply came, within two minutes | on |

`min_signals` (default 2) must agree. Phrases are plain text, compared without
case, accents and punctuation; there are no regular expressions. Someone who
wrote within ten minutes before our message is in a conversation with us:
`timing` and `not_read` then say nothing.

Everything is decided by the times WhatsApp gives, not by when a webhook
arrived. A status that comes after the reply looks at the reply again.

### Never automatic

Answers to buttons and lists, reactions, media, quoted replies and opt-outs.
Opt-outs are always processed, whatever the settings say.

### Effects (`apply`)

| Effect | An automatic message |
|---|---|
| `unread` | does not count as unread and does not make the customer wait |
| `notifications` | notifies nobody |
| `campaign` | is no campaign reply; `counts.a_auto_replied` counts it apart |
| `automation` | starts no automation and no answer of the AI |
| `tag_id` | gives the contact this tag; tags stop no send |

It always opens Meta's 24-hour window, reopens a closed conversation like any
message, and is sent to webhooks as `message.received`. The person's next real
message counts normally: it can be the campaign's first reply and starts
whatever it would have started.

## While it is not decided

The message is stored and shown at once, and counts as unread. If an effect
could apply, notifications, the campaign reply, automations and the AI wait
(`held`, `due_at`):

- for a delivery report that is missing: at most 5 seconds;
- for the AI's opinion, when it is on: at most 25 seconds.

Then the message goes on as a real one. Tasks on the queue do this
(`autoreply:settle`, `autoreply:recheck`, `autoreply:ai`); should one be lost, the scheduler's
minute task (`autoreply:sweep`) decides the message, also one that only waits
for its label. A report or an answer
that comes later still corrects the label and the counts, but takes back no
notification or automation that has gone out.

A delivery report queues a look on the ordinary queue (`autoreply:settle`), so
that a campaign's replies do not take the slots customer messages need. A
message still kept back when its time is over goes on from the first queue
(`autoreply:recheck`).

Most of these second looks change nothing, and then nothing is announced: live
events go out only when the label, the unread count, the waiting time, the tag
or the campaign's counts change.

## The AI's opinion

Off by default, one setting for the workspace. Only messages with some signals
but too few are asked about. The AI gets the last few messages as data and says
automatic, real or unsure. Unsure, an error, a timeout (10 s), no credit, AI
switched off or the monthly limit reached all mean real. Calls go through the
AI module (docs/AI.md): the workspace's provider, credits, privacy settings
and usage page, purpose `auto_reply`. `auto_reply_ai_months` keeps the limit.

## Corrections

`PUT /conversations/{id}/messages/{messageId}/auto-reply` with
`{"automatic": true|false}` (`conversations.reply`; panel, app and the MCP tool
`set_message_auto_reply`). The same text of the same contact is taken that way
from then on. Counts follow in both directions; nobody is notified
and no automation starts afterwards. A tag the automatic reply gave goes when
no other automatic reply gives a reason for it and nobody set it themselves.
Audited as `message.auto_reply_correct`.

## Labelled afterwards

A message that is taken as automatic later, by a member, by a delivery report,
by the AI or by the recount, ends the wait by one rule: when nothing else the
customer wrote since our last answer waits. A real message, one that has no
decision, and a poll or GIF go on waiting, since they were written. A
conversation that was handed over to the team and that nobody has taken stays in
the waiting list in any case.

## Older automatic replies

Messages that were labelled before labelled ones stopped to make anybody wait
may still hold their conversation in the waiting list. The operator takes these
off once, with a command. Installing a release does not do it by itself.

```bash
docker compose exec messora-worker messora waiting-cleanup             # counts, changes nothing
docker compose exec messora-worker messora waiting-cleanup --execute
docker compose exec messora-worker messora waiting-cleanup --undo            # counts
docker compose exec messora-worker messora waiting-cleanup --undo --execute
```

`--tenant <id or slug>` limits it to one workspace. The count has a line per
workspace: how many leave the list and why the others stay. One leaves only when
**all** the customer wrote since they wait is labelled automatic. It stays when

- one message is real, undecided or was never looked at (also a picture, a poll
  or a reaction), or an answer of ours failed;
- somebody is responsible for it, or it was handed over or transferred to the
  team, or its department is still being decided;
- a member said that it does need an answer.

Each one is marked **No reply needed** with an entry in its timeline by the
system: the customer's next message brings it back, and so does **Real message**
on the label. No message is deleted, no conversation is closed, nothing is sent.
It works in batches of 200 and skips conversations in use until the end; an
interrupted run can be started again, and a second run changes nothing. The
result is in `no_reply_batches` (`kind = 'cleanup'`: `marked`, `restored`) and
in the workspace's audit log (`conversation.no_reply_cleanup`). `--undo` lets
those wait again, since when they had, that nothing changed since.

## Preview and past campaigns

`POST /settings/auto-replies/preview` says which messages of the last 7 days
(at most 2,000) the given, unsaved settings would mark. It changes nothing.
Names and texts are only shown with `conversations.read_all`.

`POST /settings/auto-replies/recount` takes automatic replies out of the
campaign replies of the last 30 days, at most 1,000 per call, where the
`campaign` effect is on. A campaign is left as it is, and named, when fewer than
95% of its replies have a known delivery time. Nothing is notified or started.

## Erased people

A deleted contact's decisions, corrections and tags go with it;
`campaign_recipients.erased_auto_reply` keeps the campaigns' `a_auto_replied`.
An anonymized workspace keeps which messages were automatic, without the phrase
and the text's digest. The export of one person's data says `auto_reply` on
such messages.

## API and webhooks

`auto_reply` on a message (`GET /messages/{id}`, conversation messages):
`automatic`, `pending`, `decided_by` (`signals`, `ai`, `agent`, `same_text`),
`signals`, `phrase`, `delay_seconds`. `auto_reply_recognition` on a
conversation says whether a correction is possible. Webhooks: docs/WEBHOOKS.md
`message.auto_reply`.
