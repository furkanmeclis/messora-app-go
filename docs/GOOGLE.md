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
test. "Set up" and "works" are two things there: a service whose settings are
complete is only set up until Google has answered with them. The last answer
(a test or a page's read), with its time and reason, is stored in
`platform_settings` under `google_check_<service>` and is void once the key
or an id changes. The key is encrypted with `APP_ENCRYPTION_KEY`, is never returned by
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

**No figures yet?** The period ends today, so a property that counts since
yesterday shows its two days: the page says since when Analytics counts, and
the chart leaves out the empty days before. Google fills reports with a delay
of hours, for a new property of a day or two; until then the report is empty
and only "right now" has figures. The page tells the three cases apart: not
connected, connected without data for the period, and refused (with the
reason, also for the live figures alone). With very few visitors Google also
hides rows (data thresholds); the page then says that the lists can be
shorter than the totals.

Answers are kept in the API's memory: reports 10 minutes (Analytics; an empty one
1 minute) and 30 minutes (Search Console), sitemaps and the container 5 minutes. "Read again"
asks Google, at most every few seconds. Each call has a timeout, and what
Google refuses is shown with what to do about it (codes `GOOGLE_*`).

## Stored figures

The worker keeps the website's Search Console and Analytics figures per day
in the database (platform tables, no company reaches them), so the reports
read past periods from there instead of asking Google:

| Table | What |
|---|---|
| `google_search_daily` | Search Console (search type web) per day and grain: date, query, page, country, device, query+page, query+country, query+device, page+country, page+device. Clicks, impressions and `position_sum` (position × impressions, so positions add up weighted). |
| `google_analytics_daily` | GA4 per day from nine fixed reports: totals, channel, source/medium, campaign, landing page, page, country, device, event. Users, new users, sessions, engaged sessions, views, events, key events, session seconds. |
| `google_sync_state` | per service and property: what is stored (oldest/newest day), how far back to go, the last run, its error, the calls of the day. |

**When.** `google:data_tick` runs every minute and does something when the
night has come (00:00 UTC), when an admin asked, or while history is still
being filled. It fetches the last days again, because Google changes them
for a while (Search Console 5 days, its days are Pacific; Analytics 4 days,
in the property's time zone, up to yesterday), then goes back in parts
(Search Console 14 days, Analytics 31) to Search Console's 16 months or the
Analytics property's creation (from the Admin API; GA4 started 2015-08-14).
Each part replaces the days it covers; progress is written after every part,
so a run that stops (a deploy, 40 seconds per tick) goes on at the next
tick, and a run lost for 5 minutes is taken over. History uses at most 2000
Search Console and 500 Analytics calls a day (UTC). A failed run is tried
again after 30 minutes. Not connected: nothing happens. Kept without limit.

**Reading.** A report whose period is stored reads the tables (the page says
"Stored figures, synced …"); until then, and for periods the store does not
cover yet, it asks Google as before (with "Read again"). Analytics' today
(and a day not yet stored) still comes from Google, as does "right now".
From the store, visitors are the visitors of each day added up (the page
says so), and the lists add channels, landing pages, countries and devices.
Search Console's countries are its three-letter codes.

**A query or a page.** In the search report every query and page links to
its history (`/google/search/query?q=…`, `/google/search/url?u=…`): clicks,
impressions, click rate and position per day (position axis upside down),
against the period before, with its pages (or queries), countries and
devices, over any stored period ("All"). Only stored days; before the first
sync the page says so.

**Sync now.** The button next to "Stored figures" (`POST
/api/v1/platform/google/sync`, audited as `platform.google_sync_request`)
fetches the last days again within a minute; `GET
/api/v1/platform/google/sync` shows the state of both services.
## Conversions

Which campaigns bring sign-ups and first payments. The figures are Messora's
own (`tenant_attribution`, migration 00103, and the billing tables); nothing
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

### Switches

Two platform switches on the Conversions page close a part of the measurement
at once, without a deploy, should it be challenged. Both are **on** by
default; they are stored in the `google` platform setting
(`ads_conversions_off`, `signup_events_off`; missing means on), changed with
`PATCH /platform/google/settings` (`ads_conversions_enabled`,
`signup_events_enabled`) and audited as `platform.google_settings_update`.

| Switch | Off means |
|---|---|
| **Google Ads conversions** | New sign-ups store no ad click id (gclid, gbraid, wbraid, fbclid; the network's name, campaign and source stay, so the reports still know the channel). Both CSV downloads are disabled in the page and the API refuses them with `409 GOOGLE_ADS_CONVERSIONS_OFF`; nothing is audited as a download. |
| **Sign-up event in Google Analytics** | New sign-ups store no GA client or session id and the worker sends nothing. Ids stored before are still deleted 48 hours after their sign-up. |

Storing click ids and the files share one switch: the ids are kept only for
the files, so one cannot be closed without the other. Turning a switch off
does not delete what was stored before; the click ids already stored stay
until they are deleted as below (or by hand), but cannot leave while the
switch is off. A sign-up made while a switch was off never gets its ids back
when it is turned on again. The visitor's consent (`marketing_consent`) is
recorded either way. If the setting cannot be read, a sign-up keeps neither
kind of id and goes on.

The cookie banner's consent version and the OAuth fix that keeps the campaign
through the provider are not behind a switch.

### What consent allows

| Consent on the website | What the sign-up link hands over | Use |
|---|---|---|
| marketing | `mc=1` and the ad click ids | click ids are stored; Google Ads file |
| analytics | `cid`, `sid`: GA's visitor and session id, as the tag tells them | the `sign_up` event |
| none of them | neither | counted here only |

The API drops ad click ids without `marketing_consent`, also those of an ad
that leads straight to `/signup`, where nobody was asked; the network's name
stays. Companies from before migration 00103 have no proof of consent and are
never in the file. A sign-up with GitHub, Google or Apple keeps its attribution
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

The page starts with the four steps and their state: the container is
connected, the website loads it (`GTM_ID`, which the panel cannot see), a tag
that can run exists, everything is published. Tags the website blocks are
named there. Before the container is connected the page lists what to do in
Google.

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
