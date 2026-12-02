# Google in the admin panel

The platform admin panel shows the public website's Google accounts under
**Google**: Analytics (GA4), Search Console and Tag Manager. One service
account reads all three. Only platform admins reach it
(`/api/v1/platform/google/*`, host `admin.<base domain>`); no company sees
any of it, and **no tracking code is added to the customer or admin
panels**. Code: `apps/backend/internal/modules/google`, the HTTP client in
`apps/backend/internal/platform/googleapi`.

## Connecting

1. In Google Cloud create a service account and a JSON key. Switch on the
   APIs: Google Analytics Data API, Google Analytics Admin API, Google
   Search Console API, Tag Manager API.
2. Give the service account's address access in each product:
   - Analytics → Admin → Property access management: **Viewer**.
   - Search Console → Settings → Users and permissions: **Full** (needed to
     submit sitemaps and to inspect pages).
   - Tag Manager → Admin → User management: container permission
     **Publish**.
3. Enter the values, in one of two places.

**In the panel:** Platform settings → Google. Each service has a connection
test. The key is encrypted with `APP_ENCRYPTION_KEY`, is never returned by
the API and is not written to logs or the audit log (the audit entry names
the service account's address).

**In the server's environment** (API and worker; with the compose files the
stack's `.env`), for an installation without clicking:

| Variable | Value |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT` | the JSON key, as it is or base64-encoded (one line) |
| `GOOGLE_GA4_PROPERTY_ID` | the number of the property |
| `GOOGLE_GA4_MEASUREMENT_ID` | `G-…` of the website's data stream; for the sign-up event, and offered when adding a tag |
| `GOOGLE_GA4_API_SECRET` | optional: the stream's Measurement Protocol API secret; without it no sign-up event is sent ("Conversions") |
| `GOOGLE_GTM_ACCOUNT_ID`, `GOOGLE_GTM_CONTAINER_ID` | the two numbers in Tag Manager's address (not `GTM-…`) |
| `GOOGLE_SEARCH_CONSOLE_SITE` | `sc-domain:example.com` or `https://example.com/` |

A value saved in the panel goes before the environment's, field by field;
removing it there goes back to the environment's. The settings page says
where each value comes from.

## The pages

- **Analytics:** visitors, sessions, page views and key events of a period
  (28 days by default) against the period before, per day, with sources,
  campaigns, pages and events, and who is on the website now (read again
  every 30 seconds while the page is open). Days are the property's.
- **Conversions:** sign-ups and first payments per source and campaign, with
  the Google Ads files (below).
- **Search Console:** clicks, impressions, click rate and position, the top
  250 queries and pages, the sitemaps (with a submit button) and the index
  status of every page in them.
- **Tag Manager:** tags, triggers and variables of a workspace, the changes
  waiting to be published, adding a pixel from a template, publishing.

Answers are kept in the API's memory: reports 10 minutes (Analytics) and 30
minutes (Search Console), sitemaps and the container 5 minutes. "Read again"
asks Google, at most every few seconds. Each call has a timeout, and what
Google refuses is shown with what to do about it (codes `GOOGLE_*`).

## Conversions

Which campaigns bring sign-ups and first payments. The figures are Messora's
own (`tenant_attribution`, migration 00096, and the billing tables); nothing
is read from Google.

- A **sign-up** counts once its e-mail address is confirmed, on the day of
  the sign-up. Companies a platform admin opened do not count.
- A **first payment** is the company's first proforma paid in full with money
  received (transfer or card, also by way of the account credit), on the day
  it was paid, without VAT. Credit that was given, cards in test mode and card
  payments refunded in full do not count.
- **Last visit / first visit** chooses which of the two stored visits gets the
  credit. Edinim (`/acquisition`) shows the first one and includes
  unconfirmed sign-ups, so its numbers differ.
- A visitor who rejected all cookies has no stored visit and counts as
  `(direct)`. Without marketing consent a Google ad is recognised by its
  `utm_*` parameters only: put them in the ads' final URL suffix.

### What consent allows

| Consent on the website | What the sign-up link hands over | Use |
|---|---|---|
| marketing | `mc=1` and the ad click ids | click ids are stored; Google Ads file |
| analytics | `cid`, `sid`: GA's visitor and session id, as the tag tells them | the `sign_up` event |
| none of them | neither | counted here only |

The API drops ad click ids without `marketing_consent`, also those of an ad
that leads straight to `/signup`, where nobody was asked; the network's name
stays. Companies from before migration 00096 have no proof of consent and are
never in the file. A sign-up with GitHub or Google keeps its attribution
through the provider (it travels in the sign-in's state in Redis, at most 40
minutes). The panel itself runs no tracking code and does not read Google's
cookies.

### The sign_up event

The worker's job `google:signups_tick` (every minute) sends one `sign_up` per
completed sign-up through GA4's Measurement Protocol. The sign-up only writes
its row, so Google can neither slow it down nor fail it. The event holds the
two ids, the time of the sign-up and whether marketing was allowed; nothing
about the person or the company. It needs the measurement id of the website's
stream and an API secret (Analytics → Admin → Data streams → the stream →
Measurement Protocol API secrets), saved under Platform settings → Google.

Each row is claimed before it is sent and released only when Google surely did
not take the event (no connection, an error status): an event can get lost
after a timeout but is never counted twice. The ids are deleted once the event
was sent, and 48 hours after the sign-up in any case (later Google no longer
joins an event with the visit). Google answers "received" to a wrong secret
too: check the first event in Analytics → Realtime, then mark `sign_up` as a
key event.

### The Google Ads files

"Download CSV" gives the period's sign-ups or first payments for Google Ads'
offline conversion import: `Google Click ID`, `GBRAID`, `WBRAID` (one of the
three), `Conversion Name`, `Conversion Time` (with the offset), `Conversion
Value` and `Conversion Currency` (first payments only), `Ad User Data` and
`Ad Personalization` (`Granted`: there are no other rows). Only conversions
with a Google click id stored with marketing consent and a click of the last
90 days, which is how long Google keeps one. Every download is audited
(`platform.google_conversions_export`, with the number of rows).

In Google Ads:

1. Create two conversion actions for import from clicks, named exactly
   **Messora Sign-up** and **Messora First Payment**. Count: every (Google
   requires it for GBRAID and WBRAID). Wait about 6 hours before the first
   upload.
2. Upload the file in Data Manager and map the columns by their names. The
   older upload page (Goals → Conversions → Uploads) knows no GBRAID and
   WBRAID columns: delete them, and the rows without a Google Click ID, first.
3. Use one source per goal: when the website's `ADS_SIGNUP_LABEL` or the key
   event `sign_up` imported from Analytics is a primary conversion too, the
   same sign-up counts twice.

Upload at least monthly. The same conversion in two files counts once (Google
compares name, time and click id). A payment refunded after the upload is
retracted in Google Ads by hand.

When somebody withdraws marketing consent or asks for the click id to be
deleted:

```sql
UPDATE tenant_attribution SET marketing_consent = false,
    ft_gclid = NULL, ft_gbraid = NULL, ft_wbraid = NULL, ft_fbclid = NULL,
    lt_gclid = NULL, lt_gbraid = NULL, lt_wbraid = NULL, lt_fbclid = NULL
WHERE tenant_id = '…';
```

## Index status

Google allows 2,000 URL inspections a day for a property, so opening the
page inspects nothing: it shows what the worker stored
(`google_url_inspections`, `google_index_state`; platform tables).

The platform job `google:index_tick` runs every minute and starts a run when
the last one is an hour old or the admin pressed "Check now". A run reads
the submitted sitemaps (or `/sitemap.xml` while none is submitted; indexes
and gzip included, at most 50 sitemaps and 5,000 pages), drops pages that
are no longer listed and inspects those whose last check is older than a
day (an hour on request), the oldest first. A run lasts under a minute (about 50
pages; Google takes 5 to 10 seconds for one) and the next tick goes on
until nothing is due. Hourly runs use at most 1,500
inspections a day and requested ones 1,900; the rest is for checking single
pages. A refused or missing connection stops the run and is shown on the
page.

## Tag Manager

Writing happens in two steps. **Adding a pixel** creates a tag (and, for an
event, its trigger) in the workspace: the website does not load it yet.
**Publishing** makes a version of the workspace and puts it live. It needs
the container's id typed in, and the API refuses (`GOOGLE_CHANGES_OUTDATED`)
when the workspace is not what the admin saw, for instance because somebody
changed it in Tag Manager meanwhile. Going back to an earlier version is
done in Tag Manager (Versions → Publish).

| Template | Tag | Runs |
|---|---|---|
| Google Analytics 4 | Google tag | every page |
| Google Ads conversion | conversion tag with label, optional value | on an event |
| Meta Pixel, LinkedIn Insight, TikTok Pixel | the network's base code as custom HTML | every page, or on an event with the network's event |

- Ids are checked against strict patterns before they go into code.
- The Google tags follow Consent Mode by themselves. The others need
  `ad_storage`, `ad_user_data` and `ad_personalization`: Tag Manager does
  not fire them without consent, and consent given later on the same page
  does not fire them for that page view.
- An event is a `dataLayer` event of the website; it sends `generate_lead`
  and `sign_up_click`.
- **What the Messora website does with the container** (apps/website,
  README "Adding a pixel to the container"): it loads it only with `GTM_ID`
  set on the website's server and after marketing consent; it counts visits
  with its own Google tag and blocks the container's GA4 tags, so the GA4
  template has no effect there; its Content-Security-Policy blocks every
  other network until its hosts are allowed in `server/tags.mjs`; a new
  network also belongs in the cookie policy. Google Ads conversions come
  either from the website's own `ADS_*` settings or from the container, not
  from both.

Every write at Google (sitemap, tag, publication) has two entries in the
platform audit log: one before it, without which nothing is sent, and one
with the outcome. Actions: `platform.google_settings_update`,
`platform.google_sitemap_submit`, `platform.google_tag_create`,
`platform.google_tags_publish`.

## Tests

`internal/modules/google/googlefake` is a fake Google: it checks the signed
key and the scopes and keeps a container in memory. The integration tests
(`TestGoogle*` in `internal/app`) and `apps/web/e2e/google.spec.ts`
(`messora fake-meta`) use it. `GOOGLE_API_BASE_URL` points the client at a
fake and stays empty everywhere else.
