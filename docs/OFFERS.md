# Offers: one guided screen

An offer is what a campaign promotes for a limited time: a title, an end,
usually a coupon and a link, and the WhatsApp **limited-time offer (LTO)
template** that shows the countdown. This page records the review of the
old flow, the redesign and how it works. How offers fill campaigns
(`expiration_time_ms`, the coupon, the image, `{{offer_*}}` placeholders,
pausing at the end) is in [WHATSAPP.md → Offers](WHATSAPP.md#offers).

## Review of the old flow

We walked from "I want to run an offer" to "the offer campaign is sent" in
the panel and the mobile app, as three people who had never seen Messora's
internals.

### What the flow was

An offer lived in three places that did not know about each other:

1. **Templates → New template** (`templates/new/builder.tsx`): choose the
   *Limited-time offer* kind, the WhatsApp account, a lowercase name,
   language, offer text (max. 16), "has expiration", body and its variable
   examples, an *example coupon*, the URL button's text and address; submit.
   The page went back to the template list: no word on what to do next.
2. **Templates → Offers → New offer** (dialog): title (max. 120), discount,
   coupon, start, end, product, description, an image URL *and* a library
   image, an "offer page", a template drop-down listing every marketing
   template, "publish". The coupon, link and title had already been typed in
   step 1.
3. **Campaigns → New campaign**: name, sender, template, the offer (a
   drop-down inside the template step, shown only when offers exist),
   variables, audience, review, start.

Mobile: the offer form had the same fields, but the app could not create a
limited-time offer template at all, and the campaign wizard could not link
an offer (the countdown had to be typed by hand and the campaign did not
pause at the end).

### Persona 1 – first-time small shop owner (one account, Turkish)

Goal: "20% off this weekend, code HAFTASONU".

| | Before | After |
|---|---|---|
| Places / screens | 3 places, 9 screens (builder, template list, offers list + dialog, 5 wizard steps) | 1 screen, then the 5-step wizard opened prefilled |
| Steps (fields typed + choices + clicks) until the campaign starts | **34** | **14** (7 on the offer screen, 7 in the wizard) |
| Values typed twice | 3 (title ↔ offer text, coupon ↔ example coupon, link ↔ URL button) | 0 |
| Jargon met | "Limited-time offer", "has expiration", "positional/named", template name rules, "category", "offer page", "countdown" tag | "Offer title", "Ends", "Coupon code", "Website link"; the template is "Marketing · limited-time offer" in a footnote |

Where they got lost:

- Started in **Offers** (the obvious place), created the offer, then found
  the template drop-down had no countdown template: dead end, back to
  Templates.
- In the builder the offer text (16) and the offer title (120) looked like
  the same thing with two limits; "has expiration" made no sense without
  knowing Meta's API.
- After submitting the template nothing said "Meta reviews this, usually
  30 min–48 h" or what comes next; the template list just showed *Pending*.
- The offer dialog asked for an image twice (URL and library) and for the
  product and description, which nothing sent to customers uses by default.
- In the campaign wizard the offer field sat inside the template step and
  was easy to miss; without it the countdown had to be entered by hand.

### Persona 2 – experienced marketer, weekly promos

Goal: a new promo every Monday, mostly the same message with a new code.

- **Repetition:** a new template each week (a new unique name invented by
  hand, e.g. `promo_w49`), the same body, retyped coupon, link and end.
- **No memory:** previous coupon codes were not offered; the end defaulted
  to "start next hour + 7 days", never "Sunday 23:59".
- **No reuse path:** reusing last week's approved template meant finding it
  in a drop-down of every marketing template; nothing marked which were
  approved.
- **No status:** the offers list showed the offer's own state, not whether
  Meta had approved its template, so campaigns were attempted too early.

Steps per weekly promo (reusing an approved template, campaign included):
**before 22**, **after 11** (offer screen: title, end preset, tap a recent
code, link, "Use an approved template" (picked for you), create; wizard
prefilled).

### Persona 3 – agency, several workspaces and accounts

Goal: the same offer for three clients, each with its own workspace and
WhatsApp accounts.

- The builder asked for the account every time; the offer's template
  drop-down did not show which account a template belonged to, so an offer
  could be linked to another number's template.
- The campaign's sender had to be chosen by hand to match the template's
  account (only the templates page's "use in a campaign" link did it).
- The language had to be set by hand although each workspace has template
  defaults (Settings → Template defaults).
- On the phone, between client meetings, nothing could be finished: the app
  could not create the template.

Steps per workspace: **before 36** (34 + account + sender), **after 14**
(account and language come from the workspace when it has one account; with
several, one choice under *Advanced*; the wizard picks a sender of the
template's account).

### Summary of problems

1. Three disconnected places; no next step after each one (dead ends).
2. The same title, coupon and link typed twice; two image inputs.
3. Meta's vocabulary in the main path; power-user fields (product,
   description, start, name, language, account) in everyone's way.
4. No visible Meta approval status where the offer is.
5. Mobile could not finish the job.

## The redesign

### Panel: **Templates → Offers → New offer** (`/templates/offers/new`)

One page, the form on the left and the live WhatsApp preview on the right
(it updates on every keystroke and counts down to the chosen end):

1. **The offer:** *Offer title* (max. 16, WhatsApp's limit for the text
   above the countdown; it is also the offer's title) and *Ends* (default:
   a week ahead at 23:59; quick choices *Tonight*, *In 3 days*, *In a week*,
   *In 2 weeks*).
2. **Coupon and link:** *Coupon code* (optional, max. 15; the most recent
   codes are one click away; it becomes the *Copy code* button's sample and
   fills it in campaigns), *Website link* and *Button text* (default
   "Visit website").
3. **Message:** *Write a new message* (body prefilled with a ready text;
   optional image from the media library, which is both the offer's image
   and the template's header sample; `{{1}}` asks for an example) or, when
   the workspace has one, *Use an approved template* (the newest approved
   limited-time offer template is picked; no review needed).
4. **Departments** (only in Departments mode, for who may manage
   departments, and only for a new message): which departments may use the
   new template, as in the template builder. Optional; without a choice only
   owners and admins see it. A reused template keeps its own departments.
5. **Advanced options** (closed): WhatsApp account (only with several),
   template name (made from the title, e.g. `offer_kis_indirimi_1208_1530`),
   language (the workspace's template default), start (now), discount,
   product, description, a text header, *save as draft*, and a link to the
   full template builder.

**Submit for review** asks once ("Meta reviews new templates, usually
within 30 minutes and at most 48 hours…") and sends **one request**: the
server builds the template from the offer, submits it and stores the
linked offer. The page then shows the offer, its **Meta approval** (In
review / Approved / Rejected with Meta's reason, *Check the status again*)
and **Start a campaign**, which opens `/campaigns/new?offer=<id>` with the
offer, its template, a sender of the template's account and the name
filled in (enabled once the template is approved).

The offers list shows each linked template's approval and, for approved
ones, a *Start a campaign* action. Editing an existing offer keeps the
previous dialog (all fields). In the template builder, choosing
*Limited-time offer* points to the offer screen.

### Mobile: **More → Offers → New**

The same guided form as a native grouped list: offer title and end, coupon
(recent codes as one-tap rows) and link, message (new or an approved
template), library image, the live preview bubble, and an *Advanced
options* switch. *Submit for approval* confirms with the same text. The
offer's detail shows the Meta approval and **Start a campaign**; the app's
campaign wizard now links the offer (`offer_id`): it no longer asks for the
countdown or the coupon and shows "Promotes the offer …".

### After: step counts

| Persona | Before | After |
|---|---|---|
| First-time shop owner (new template, campaign started) | 34 steps, 9 screens, 3 places | 14 steps, 1 screen + prefilled wizard |
| Weekly marketer (approved template reused) | 22 | 11 |
| Agency, per workspace | 36 | 14 |
| Mobile, start to campaign | not possible (dead end: no LTO template, no offer link) | 14 |

A *step* is one field typed, one choice or one click/tap that moves on,
counting only what is needed (optional fields left at their defaults).

## API

`POST /api/v1/offers` takes an optional `template` (`OfferTemplateInput`)
instead of `template_id`:

```json
{
  "title": "Winter sale",
  "starts_at": "2026-12-08T12:00:00Z",
  "ends_at": "2026-12-15T20:59:00Z",
  "coupon_code": "WINTER25",
  "cta_url": "https://shop.example.com/winter",
  "image_asset_id": "019a…",
  "status": "scheduled",
  "template": {
    "language": "tr",
    "header": "image",
    "body": "Hi {{1}}, 25% off all coats until Sunday.",
    "body_examples": ["Ece"],
    "button_text": "Visit website"
  }
}
```

The server (`internal/modules/offers/template.go`):

- checks the offer first and the LTO limits (title ≤ 16 as the offer text,
  coupon ≤ 15, `cta_url` required, body ≤ 600 with examples for `{{1}}`…,
  button text ≤ 25, header `none`/`image`/`text`), then Meta's component
  rules, **before** anything reaches Meta;
- builds `HEADER` (optional) → `LIMITED_TIME_OFFER {text: title,
  has_expiration: true}` → `BODY` → `BUTTONS [COPY_CODE (example: coupon),
  URL (cta_url)]`, uploads the library image as the header sample, and
  submits it (MARKETING, POSITIONAL; name `offer_<title>_<MMDD>_<HHMM>`
  unless given; account: the given one or the workspace's only one);
- opens the template to `template.department_ids` when given: active
  departments of the workspace, with the rules of `PUT
  /templates/{id}/departments` (docs/DEPARTMENTS.md), checked before Meta;
  a deleted or unknown one answers 422 on `template.department_ids`;
- stores the offer linked to the new template (PENDING). When Meta refuses
  the template nothing is stored; template field errors are reported as
  `template.<field>`.

Everything else is unchanged: `template_id` still links an existing
template, existing offers and campaigns keep working, and no migration is
needed (the offer already had `template_id`; the approval is the linked
template's `status`).

## Tests

- Go: `offers/template_test.go` (name, checks, components, nothing reaches
  Meta for an invalid offer) and `app/offers_integration_test.go`
  (`TestOfferWithItsTemplate`: the exact components Meta receives, the
  linked PENDING template; `TestOfferTemplateDepartments`: the departments
  it is opened to, refused ones, the extension off).
- Web: `templates/offers/new/guide.test.ts` (defaults, presets, recent
  codes, preview, problems, request) and `e2e/templates.spec.ts` (the
  offer screen with a new template; reusing an approved template, the
  approval, "Start a campaign" prefilled, ending it).
- Mobile: `__tests__/offers-guide.test.ts` and the guided screen in
  `__tests__/offers-screen.test.tsx`.
