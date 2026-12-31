# Answer reviews

The AI looks at single answers a member wrote to a customer and says, with a
reason for each word, whether the answer covered the question, whether its
tone fits and whether it contradicts the company's approved knowledge base.
The aim is better answers. Nobody gets a score.

Code: `internal/modules/answerreview`, the prompt and its checks in
`internal/modules/ai/answerreview.go`; migrations `00500`–`00502`; panel
`/answer-reviews`; app `(app)/answer-reviews`.

> **Not to be switched on in production before legal advice.** Reviewing the
> work of employees can carry duties of its own under KVKK, the GDPR, national
> labour law and the EU AI Act (information, works councils, an impact
> assessment, human oversight). Nobody has checked this feature or its texts.
> The text the team reads (`answerReviews.about` in the six languages) is a
> **draft**. The platform's switch stays off until counsel has answered, and
> no document, text or line of code may say that it was approved.

## 1. The switches

All are off by default. `answerreview.gate` is the only place that decides,
it reads the rows fresh, and it is asked again before every call of the AI.

| Switch | Who | Where |
|---|---|---|
| The platform's | platform admin, with a reason | admin panel → Settings → Answer reviews; `platform_settings` key `answer_reviews` |
| The permit of a company in Europe | platform admin, with a reason, in both audit logs | the company's page → Settings; `answer_review_permits` |
| The company's | `settings.update` (owner, admin) | `/answer-reviews` → Settings; `answer_review_settings.enabled_at` |
| Topics for managers | the same, a second step | the same page; `managers_at` |

- While any of the first three is missing nothing is reviewed and the AI is
  not called. Switching off does not delete: members still read their own
  reviews until these are too old.
- **Europe** is the EU, the EEA, Switzerland and the United Kingdom
  (`region.Europe`). A company without a known region counts as one. A company
  that moves to Europe without a permit stops at once.
- Only answers written after **all** switches were on count, and only after
  the member was told (`answer_review_notices`). The AI reads no message from
  before that either. Switching off and on again starts anew.
- The company's AI has to be on and paid for (docs/AI.md). A contact the AI is
  switched off for is left out.

## 2. What is reviewed

Every hour (`answerreview:sweep`), for a company whose switches are on:

- text answers members typed themselves in the panel or the app
  (`sent_by = user`, `source = panel`). Not campaigns, templates, automations,
  the API, the AI's own messages or its proposals sent unchanged;
- after 30 minutes, so that several messages in a row are one answer, and not
  later than two days;
- at most 10 answers per member and 200 per company in 24 hours. Each costs AI
  credits (purpose `answer_review` in the usage). What a limit leaves out is
  not made up for.

The AI gets up to 12 messages, without the member's name, and the passages of
the knowledge base that fit. It answers in the member's language.

| Word | Values |
|---|---|
| `helped`: was the question answered | `yes`, `partly`, `no`, `unknown` |
| `tone` | `fits`, `adjust`, `unknown` |
| `facts`: against the knowledge base | `agrees`, `contradicts`, `unknown` |

`DecodeAnswerReview` holds the answer to the rules whatever the model says:
a word without a reason becomes `unknown`; **facts without a passage that was
given become `unknown`** (without passages the model is not even asked, and
the table has a check for it); a review with a rating in its text (4/5, stars,
"8 out of 10") is thrown away.

## 3. What there is not

No score, star, rank, percentage or comparison of people; no conclusion about
mood, character, competence or health; no automatic warning, sanction or
notification about a review. The API has no field for any of it
(`TestAPIHasNoRating`), and the panel shows good and bad words alike, without
colours. Ora, connected apps and API keys have no access: only a person in the
panel or the app (`principal.InPerson`).

## 4. The member's rights

- They read a review before anybody else. A manager's topics count a review
  only once its member has opened it (`seen_at`). There is no time limit after
  which that changes.
- **I disagree**, with a reason. This opens that one review to those with
  `answer_reviews.decide` (owner, admin, manager), also while topics are off.
- **A person decides**, never the member themselves and never the AI. Agreeing
  removes the review with everything it said; what is left is that this answer
  is not looked at again. Refusing needs a reason, which the member reads.
  In a workspace with one decider nobody can decide that person's own
  objection; it goes after 90 days.
- They download everything kept about them (`GET /answer-reviews/export`).

## 5. Topics

"Price: a part of the question stays open. Look at these conversations." Made
without another AI call from the last 30 days: reviews that were read, without
an objection that waits, of answers written after the second switch. A topic
needs three conversations, and the viewer sees only conversations they may
open. The answer never says whose answers these are. A conversation itself
shows who wrote in it, as it always did; the page therefore says that topics
are about topics.

## 6. Keeping, deleting, handing out

| When | What happens |
|---|---|
| 90 days after the review | deleted by the hourly task, whatever the switches say |
| The customer, conversation or message is deleted | deleted with it (foreign keys) |
| The member leaves, is disabled or deletes their account | deleted within the hour or at once |
| The company is deleted or anonymized | deleted (`privacy/erase.go`) |
| Two contacts are merged | the reviews move to the conversation that stays (`contacts/merge.go`) |
| The company's export | lists that there are reviews and when, never whose or what they say |
| A customer's data export | lists which of the answers to them the AI looked at, and when |

The audit log records switches, objections and decisions without the words and
without naming whose review it was.

## 7. Notifications

`answer_review.on` (to everybody, when a switch goes on and to members who
join later), `answer_review.objection` (to those who decide) and
`answer_review.decided` (to the member). None says what a review says.

## 8. Tests

`internal/app/answer_review_integration_test.go`: nothing is made and the AI is
not called while a switch is off; Europe; who sees what; objections; topics;
sources; deletion and merge; limits. `internal/modules/ai/answerreview_test.go`:
no verdict on facts without a source, no ratings. `apps/web/e2e/answer-reviews.spec.ts`:
the pages in a browser.
