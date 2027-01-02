# Mobile app 1.0.1: the server side

Release 1.0.1 of the mobile app adds home-screen widgets, in-app review, an
update flow with a forced minimum version, the per-app language in the system
settings and Messora's own crash and error reporting. This page is the
contract between the API and the app; the app's side is built against it.
Everything below is in `packages/openapi/openapi.yaml` (and the app's subset,
`apps/mobile/openapi.yaml`) except the source map upload, which only the build
pipeline calls.

| What | Operation | Auth |
|---|---|---|
| Version rules | `GET /api/v1/mobile/app-config` (`getMobileAppConfig`) | none |
| Crash and error reports | `POST /api/v1/mobile/error-reports` (`createMobileErrorReports`) | none (signed in or not) |
| Widget data | `GET /api/v1/mobile/widget-summary` (`getMobileWidgetSummary`) | mobile session (`msa_…`) |
| Source maps (EAS) | `PUT /api/v1/mobile/source-maps` | upload token (`msm_…`) |
| Admin: versions | `GET/PUT /platform/mobile-app/versions`, `GET /platform/mobile-app/versions/impact` | platform admin |
| Admin: errors | `GET /platform/mobile-app/errors`, `GET/PATCH /platform/mobile-app/errors/{id}` | platform admin |
| Admin: source maps | `GET /platform/mobile-app/source-maps`, `POST /platform/mobile-app/source-map-token` | platform admin |

## Headers the app sends

- **`X-App-Version: 1.0.1`** on every API request (the app's
  `Application.nativeApplicationVersion`, digits, dots and an optional
  pre-release; at most 40 characters). With a mobile session the server keeps
  the device record's `app_version` current from it (checked at most once a
  minute per session), so the admin panel knows which versions are in use
  without a new sign-in. The platform is already on the device record (sign-in
  and `PUT /mobile/device`).
- Nothing else is new. `Authorization` stays as it is; the error reports and
  the app config ignore it.

## Forced update: `GET /mobile/app-config`

Public, any host, `Cache-Control: public, max-age=300`, 60 requests a minute
per client address.

```json
{
  "data": {
    "ios": {
      "latest_version": "1.0.2",
      "minimum_version": "1.0.1",
      "store_url": "https://apps.apple.com/app/id6842808570",
      "message_tr": "",
      "message_en": ""
    },
    "android": {
      "latest_version": "",
      "minimum_version": "",
      "store_url": "https://play.google.com/store/apps/details?id=tech.messora.app",
      "message_tr": "",
      "message_en": ""
    }
  },
  "meta": { "request_id": "…" }
}
```

What the app does (at launch and when it returns to the foreground, at most
every few minutes):

1. Read its platform's rules. Compare versions as semantic versions
   (`1.0.10` is newer than `1.0.9`; a pre-release is older than its release).
2. Own version **older than `minimum_version`**: a blocking update screen with
   the store button (`store_url`) and `message_tr` / `message_en` by the app's
   language (empty: the app's own text). Nothing else is reachable.
3. Own version older than `latest_version` only: a dismissible "update
   available" hint (not more than once per version).
4. Empty values require nothing.
5. **The server is unreachable** (offline, timeout, any error answer, a body
   that does not parse): skip the check and start normally. An unreachable
   server never locks people out; the next launch or foreground checks again.

The admin edits the values in the admin panel: **Mobile app → Versions**.
Every change is audited (`platform.mobile_versions_update`, each field old →
new). Before saving a new minimum the page shows how many active devices
(signed in, seen in the last 30 days) run an older version and warns when the
minimum is above the latest version.

## Error reports: `POST /mobile/error-reports`

Public (no authentication; `Authorization` is ignored), any host. Limits:
at most **20 reports** and **256 KB** per request (`422`, `413` otherwise),
**30 requests a minute per client address** (`429` with `Retry-After`), and
**120 reports an hour per installation** (burst 30; over that they are
dropped quietly and not counted in `accepted`).

```json
{
  "reports": [
    {
      "platform": "ios",
      "app_version": "1.0.1",
      "build_number": "45",
      "update_id": null,
      "runtime_version": "1.0.1",
      "os_version": "26.1",
      "device_model": "iPhone16,2",
      "locale": "tr-TR",
      "kind": "js_fatal",
      "name": "TypeError",
      "message": "Cannot read property 'id' of undefined",
      "stack": "TypeError: …\n    at onPress (address at main.jsbundle:1:123456)\n    …",
      "screen": "/conversations/[id]",
      "breadcrumbs": ["/inbox", "/conversations/[id]"],
      "occurred_at": "2026-12-11T10:15:00Z",
      "install_id": "c3f0e1a2-…",
      "signed_in": true
    }
  ]
}
```

Answer: `202 {"data": {"accepted": 1}}`. Reports that do not validate are
dropped one by one, not the batch.

| Field | Rules |
|---|---|
| `platform` | `ios` or `android` (required) |
| `app_version` | The app's version (required, ≤ 40) |
| `build_number` | iOS build number / Android version code (≤ 40) |
| `update_id` | `Updates.updateId` **only when `Updates.isEmbeddedLaunch` is false**; `null` while the build's embedded bundle runs. Picks the source map. |
| `runtime_version` | `Updates.runtimeVersion` (≤ 64) |
| `os_version`, `device_model`, `locale` | ≤ 40, ≤ 100, ≤ 20 (BCP 47) |
| `kind` | `js_error` (caught or reported), `js_fatal` (uncaught, ended the app), `native_crash` (reported at the next launch), `anr` (Android) |
| `name`, `message` | The error's class and message (≤ 200 / ≤ 1000 kept) |
| `stack` | Raw text as the runtime prints it (≤ 32,000 kept). An iOS native crash: MetricKit's `callStackTree` JSON, see "iOS crashes" |
| `screen` | The route at the time |
| `breadcrumbs` | The last route changes, oldest first, short strings only; the last 30 are kept, each ≤ 100 |
| `occurred_at` | When it happened (future → now, older than 30 days → 30 days ago). An iOS native crash: the end of MetricKit's reporting period; the crash was before it, and `update_id` is the update that sent the report |
| `install_id` | A random ID made at first launch and kept in secure storage (16–128 characters). **Never a user ID.** The server stores only a hash. |
| `signed_in` | Whether a session existed |

**Privacy (the app's duty, and the server's).** The app must not send
message content, contact names, phone numbers, e-mail addresses, tokens or
any other personal data, and only route patterns as `screen` and breadcrumbs
(`/conversations/[id]`, not the ID, never a query string). The server scrubs
every text again: e-mail addresses, phone numbers and long numbers, IP
addresses, bearer and API tokens, JWTs, query strings, long hex and base64
strings; identifiers in routes become `:id`. The installation ID is stored as
a hash only.

**Sending.** Keep reports in a small persistent queue; send at the next
launch or foreground, in batches of up to 20; drop the queue's oldest beyond
50. Native crashes are reported at the next launch from the crash file. A
failed send stays queued; never retry in a loop.

**Grouping.** The server symbolicates JavaScript stacks (Hermes and
JavaScriptCore frames) with the source map of the bundle, then fingerprints
by kind, name and the top five frames of the app's own code (file and
function, without line and column, so a group survives releases; library
frames when no app frame is on the stack; the message when there are no
frames). Android's native stacks are stored as sent; they group by their top
lines without addresses and numbers. iOS crashes: see below. Reports are kept **90 days**; an issue without
reports for 90 days goes too.

**iOS crashes.** MetricKit's call stack tree (`callstacks.go`) is stored twice:
as lines people read (`binary + offset`, the crashed thread first, then the
binaries' UUIDs) and as JSON (the panel's "Show as sent").

- Only each frame's `binaryName`, `binaryUUID` and
  `offsetIntoBinaryTextSegment` are kept, and only when valid: a UUID, a whole
  number of at most nine digits, a name of letters, digits and `._+-` that also
  passes the rules above. They identify the app's build, not a person, and a
  dSYM needs them. Load addresses and every other field go.
- Trees that are not valid JSON are read too: cut short, or from an app up to
  1.0.3 that replaced values (`"address":<number>`).
- A tree over 32,000 characters loses the other threads' outermost frames, then
  the last threads, and stays valid JSON. The crashed thread stays. The app
  itself cuts the text at 32,000 characters first, so a crashed thread behind
  that is not in the report; the panel says so.
- Crashes group by kind, name and the crashed thread's top five frames with
  their offsets. Two crashes in the app's own binary stay apart that way, and
  one crash makes a new group when a new build or iOS version moves it. Without
  frames the reason iOS gave counts (`0x8BADF00D process-exit`), else the
  message; never process numbers, times or other threads.
- `0x8BADF00D` with `process-exit` in the background shows as "Could not close
  in the background (ended by iOS)".
- Reports stored before this are read the same way when they are opened. Their
  groups stay as they were: a crash that comes again makes a new group.

**Admin panel: Mobile app → Errors.** Issues with filters (platform, version,
kind, status, text), count, affected installations, first and last version
and time. The detail shows the symbolicated stack (and the raw one), the
breadcrumbs, device and OS, and the version distribution. **Resolve** records
the newest version that had the issue; a report from a newer version reopens
it (a regression). A new issue and a regression alert the platform admins
through Monitoring → Alerts (rule "New error"), linking to the issue.

## Source maps: `PUT /api/v1/mobile/source-maps`

For the build pipeline only (EAS build and `eas update`), outside the spec.

```bash
curl -X PUT "https://app.messora.tech/api/v1/mobile/source-maps?platform=ios&app_version=1.0.1&build_number=45" \
  -H "Authorization: Bearer $MESSORA_SOURCEMAP_TOKEN" \
  -H "Content-Encoding: gzip" --data-binary @main.jsbundle.map.gz
```

- Query: `platform` (`ios`/`android`), `app_version`, `build_number` for a
  build's embedded bundle; for an over-the-air update add `update_id` (the
  update's ID per platform, from `eas update --json`).
- Body: the composed source map (version 3; Metro + Hermes, as
  `expo export --source-maps` or the EAS build's
  `index.android.bundle.map` / `main.jsbundle.map` produce), up to 64 MB
  (gzip allowed with `Content-Encoding: gzip`). The same bundle uploaded again
  replaces its map.
- Answers `201` with the stored map, `401` without the token, `422` for a
  wrong query or a file that is not a source map, `413` over 64 MB; 30 uploads
  a minute per address.
- The token: admin panel → Mobile app → Errors → Source maps → **New upload
  token** (shown once; the previous one stops working; audited as
  `platform.mobile_sourcemap_token_rotate`). Keep it as an EAS secret.
- Maps are stored in the private object store (`mobile/sourcemaps/…`).
  Hermes frames are line 1 with the bytecode offset as column; the lookup
  treats printed columns as one-based.

## Widgets: `GET /mobile/widget-summary`

Mobile session; one compact read (one round trip to the database) for the
current workspace.

```json
{
  "data": {
    "inbox": {
      "unread": 4,
      "unassigned": 2,
      "assigned_to_me": 1,
      "conversations": [
        {
          "id": "…",
          "contact_name": "Ayşe Yılmaz",
          "preview": "Merhaba, siparişim ne zaman gelir?",
          "last_message_type": "text",
          "outbound": false,
          "last_message_at": "2026-12-11T10:15:00Z",
          "unread": true
        }
      ]
    },
    "campaign": {
      "id": "…",
      "name": "Kış indirimi",
      "status": "running",
      "recipients": 1200,
      "sent": 800,
      "delivered": 760,
      "read": 410,
      "replied": 35,
      "started_at": "2026-12-11T09:00:00Z"
    },
    "generated_at": "2026-12-11T10:16:02Z"
  },
  "meta": { "request_id": "…" }
}
```

- Counts are of **open** conversations the member may read: with
  `conversations.read` those assigned to them or to nobody, with
  `conversations.read_all` all. Numbers in notification mode have no inbox.
- `conversations`: the three latest, newest first; `preview` is the last
  message's text on one line, at most 80 characters (`…` when cut), empty for
  media without a caption (show `last_message_type`).
- `campaign`: the running (or preparing, paused) campaign, else the last one
  that finished; `null` without one or without `campaigns.read`. `inbox` is
  `null` without `conversations.read`.
- The widget shows the preview on the home screen: the app offers a switch
  to hide previews (as the push previews setting does).
- Refresh it from the app when it runs (foreground, a new message through
  realtime) and through the platforms' background refresh; do not poll more
  than every 15 minutes in the background. A `401` means the session ended:
  show the signed-out state.

### Widget refresh push

The device tells the server whether it has widgets, in the device update the
app already sends (`PUT /api/v1/mobile/device`, `MobileDeviceUpdate`):

```json
{ "push_token": "ExponentPushToken[…]", "widgets_enabled": true }
```

- `widgets_enabled` (boolean, optional; omitted keeps the stored value): send
  `true` when at least one home screen widget is installed, `false` when the
  last one is removed. Send it on every start and whenever the widget set
  changes. `MobileDevice` returns it as `widgets_enabled`.
- When a workspace's inbox counts may have changed (a new inbound message, an
  assignment, a conversation read, closed or reopened: every
  `conversation.updated` event), the server sends the workspace's signed-in
  devices with `widgets_enabled` and a push token a silent push, through the
  same Expo sender as the notifications:

  ```json
  { "to": "ExponentPushToken[…]", "_contentAvailable": true, "priority": "normal",
    "ttl": 300, "collapseId": "widget_refresh",
    "data": { "type": "widget_refresh", "tenant_id": "<workspace id>" } }
  ```

  No title, body, sound or badge: on iOS a background push
  (`content-available: 1`), on Android a data message. The app reloads
  `/mobile/widget-summary` for that workspace and reloads the widget timelines
  (`WidgetCenter.reloadAllTimelines`, Android `updateAppWidget`); it shows
  nothing. A push for a workspace the device is not signed in to is dropped.
- Throttle: at most one per device every 5 minutes (`widget_push_at` on the
  device; a change inside the window sends nothing to it, the next change
  after it does). Changes of one workspace are gathered into one send per
  minute, about 5 s after the first. iOS may delay or drop background pushes,
  so the 15-minute background refresh stays.
- Push must be on for the workspace (platform admin, Mobile push) as for
  notifications; a refused token is dropped as for notifications.

## Website and panel: open in app, download

- The website (messora.tech) and the panel's workspace hosts
  (app.messora.tech) carry the Smart App Banner (`apple-itunes-app`, app ID
  6842808570) for Safari on iPhone and iPad. On the panel, `app-argument` is
  the current address where the app has the route (the paths of
  `apps/web/src/lib/app-links.json`, set by the proxy); the website's pages
  have no app route, so it has none. The admin host has no banner.
- The landing page has a "Download the app" section, and the header and
  footer link to it, with the official App Store badge in the page's
  language (Apple's badge service, Apple Marketing Tools). Google Play joins
  when the listing is public: `android.enabled: true` in
  `apps/website/server/app-stores.mjs` (badges, section, footer and the
  site's Content-Security-Policy follow).
- The panel shows a small dismissible "Get the Messora app" card only on
  Apple devices where the Smart App Banner does not show (iPhone and iPad
  outside Safari, Macs: Apple-silicon Macs install the iPad app from the App
  Store), at most once a week, never in the first minutes of a first visit and
  never during sign-up or onboarding (the welcome wizard, phone number setup);
  dismissal is remembered per person in that browser. The user menu has a
  permanent "Mobile app" entry (the App Store page).
