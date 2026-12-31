# Deep links: e-mail, push and panel links that open the app

A Messora link opens the **exact screen** in the mobile app (`apps/mobile`,
iOS and Android) when the app is installed, and the matching panel page in
the browser otherwise. A conversation link opens that conversation, a
campaign report opens that campaign, a support reply opens that ticket.
The app also opens an invitation, a password reset or a verification link
and leads to sign-in in the right workspace. A billing notice always opens
the browser. Universal links (iOS) and App Links (Android) do this.

This document is the design and describes what is implemented. The values
the owner has to supply are listed under
[What the owner provides](#what-the-owner-provides).

## Summary of the decisions

| Question | Decision |
| --- | --- |
| Link format | The panel's own URLs, unchanged: `https://app.messora.tech/<panel path>?workspace=<tenant id>`. There is no separate `/l/…` or `go.` domain, so the browser fallback is the page itself. |
| Associated hosts | **`app.messora.tech` only.** Tenant sub-domains, custom domains, `admin.`, the apex and `www.` are not associated (see [Hosts](#which-hosts-are-associated)). |
| Which paths open the app | An allow-list of path prefixes, one file shared by the panel and the app (`app-links.json`). Billing, developer settings, sign-in pages and everything technical stay in the browser. |
| Android | `intentFilters` with `autoVerify` for the allow-listed prefixes. The panel serves `/.well-known/assetlinks.json` from its environment. It lists the Play app-signing SHA-256 and the upload-key SHA-256. |
| iOS | `associatedDomains: ["applinks:app.messora.tech", "webcredentials:messora.tech"]` (the second is for passkeys, see [SIGN_IN.md](SIGN_IN.md)). The panel serves `/.well-known/apple-app-site-association` from its environment (`<TEAM_ID>.tech.messora.app`, components generated from the same allow-list). |
| In the app | Expo Router `+native-intent` rewrites every incoming URL (universal link, app link, `messora://`) to one route, `/open`. `/open` resolves the workspace and the session, then navigates using the existing `routeForPath` map. Push taps use the same resolver. |
| Token links (verify, reset, invitation, e-mail change) | The app opens the panel page **inside the app** (an in-app browser tab), because those operations are panel-only and consume the token. When the tab closes, the app shows sign-in for that workspace. Native screens are deferred. |
| Resend click tracking | **Keep click tracking off** on the domain transactional mail is sent from. Never configure a tracking subdomain for it. If tracked marketing mail is ever wanted, send it from a separate sending subdomain. See [Resend](#resend-click-tracking). |

## Which hosts are associated

`tenant.Hosts.LinkOrigin` decides where e-mail and push links point:

- **Every workspace without addresses of its own** (all plans except Kurumsal with `custom_domain`): `https://app.<base>` with `?workspace=<tenant id>`. A tenant sub-domain of such a workspace answers `308` to the same page on `app.<base>` (`apps/web/src/proxy.ts`, `hostStatus().shared`), so links never stay on `<slug>.<base>`.
- **Kurumsal workspaces**: their primary host, which is a sub-domain `<slug>.<base>` or a verified custom domain (`panel.acme.com`).

The decision is to associate **`app.messora.tech` only**:

- It covers every link of every non-Kurumsal workspace, which is nearly all traffic.
- The associated domains are compiled into the binary, both the iOS entitlement and the Android intent filters. They are part of the native fingerprint (`runtimeVersion: fingerprint`), so the list must be static. Custom domains are added at runtime, so they cannot be listed at all.
- Wildcards (`*.messora.tech`) are possible, but each platform verifies them differently. iOS reads the association file of each matched sub-domain. Android 12+ verifies a wildcard against the **apex** `messora.tech`, which is the marketing site (`apps/website`). A wildcard also matches `admin.` and every made-up sub-domain. The cost is not worth it for the few Kurumsal workspaces that use a sub-domain.
- `admin.<base>` (the platform admin panel) has no app.

Kurumsal links therefore open the browser, as they do today. Their push
messages still open the app, because push carries the path, not the host.
[Deferred](#deferred) describes how they can join later.

The production build associates `app.messora.tech`. The value lives in
`app.config.ts` as a constant, not an environment variable, so the
fingerprint stays stable. A staging build that needs app links on another
host gets its own build profile. Without one it tests with `messora://` or
`adb`/`xcrun` (see [Testing](#testing)).

## The URL scheme

There is no new scheme. A link is the panel URL a browser would open:

```
https://app.messora.tech/campaigns/2f6c…?workspace=8a1d…
https://app.messora.tech/inbox?status=all&c=91b0…&workspace=8a1d…
https://app.messora.tech/reset-password?token=msr_…&workspace=8a1d…
```

- **`workspace`** names the tenant on the shared host. The panel already uses it to switch workspaces (`/auth/switch`), and the app uses it to choose the signed-in workspace.
- **The custom scheme `messora://<path>`** (already declared in `app.config.ts`) maps the same way. It is for development, QR codes shown by the app itself, and the fallback banner ([Fallback in the browser](#fallback-in-the-browser)). E-mails never use it: many mail clients drop or refuse non-https links.
- **Push** keeps its payload (`path`, `url`, `tenant_id`, `notification_id`, `kind`, `category`). The app reads `path` and `tenant_id`, and `url` is for the web.

### The allow-list (`app-links.json`)

One JSON file lists the path prefixes the app handles. The panel builds the
AASA `components` from it, and the app builds its Android `intentFilters`
from its own copy. A test fails when the two differ.

**Opens the app:**

| Prefix | Notes |
| --- | --- |
| `/` (exact) | The dashboard (welcome e-mail). |
| `/inbox` | `/inbox?c=<id>` and `/inbox/<id>` open the conversation. |
| `/contacts` | `/contacts/<id>`. `/contacts/import/<id>` opens the contact list, because the app has no import screen. |
| `/campaigns` | `/campaigns/<id>` (the report), `/campaigns/new`. |
| `/automations` | `/automations/<id>`. |
| `/templates` | `/templates/<id>`, `/templates/offers/<id>`, `/templates/new`. |
| `/offers` | `/offers/<id>`. |
| `/library` | |
| `/assistant` | `?thread=<id>`. Ora's tab; for a member without Ora the page that says so (`/ora`). |
| `/ai-profiles` | `/ai-profiles/<id>`, which is "agents" in the app. |
| `/support` | `/support/<id>`. |
| `/notifications` | Over the tabs, for everyone. |
| `/search` | |
| `/account/notifications`, `/account/security` | |
| `/settings/team`, `/settings/phone-numbers`, `/settings/meta`, `/settings/connected-apps`, `/settings/audit-log`, `/settings/library` | |
| `/verify-email`, `/reset-password`, `/invite`, `/confirm-email` | Token links ([Auth](#auth-signed-in-signed-out-wrong-workspace)). |

**Stays in the browser** (not associated):

- `/settings/billing` and `/settings/plan`. The app never shows billing (`docs/MOBILE.md`).
- `/settings/api-keys`, `/settings/webhooks`, `/settings/email`, `/settings/privacy` and `/settings/referrals`. These are for developers and the owner, and the app has no screen for them.
- `/login`, `/signup`, `/forgot-password`, `/select-workspace`, `/logout`, `/auth/*`, `/oauth/*`, `/payment/*`, `/bff/*`, `/api/*`, `/.well-known/*`, `/welcome`, `/market`, `/partner`, `/system`.

An allow-list is safer than "everything except": a new panel page stays in
the browser until the app has a screen for it.

## Route map

### Notifications (in-app, web push, mobile push, notification e-mails)

All channels carry the same `Link` (`notify.Event.Link`). Notification
e-mails (`notification`, `notification_digest`) turn it into an absolute URL
with `WorkspaceLink`. Their "settings" link is `/account/notifications`.

| Kind | Panel path | App screen |
| --- | --- | --- |
| `conversation.assigned`, `conversation.handoff`, `note.mention` | `/inbox?status=all&c=<id>` | `/inbox/<id>` |
| `conversation.message` | `/inbox?status=all&c=<id>` | `/inbox/<id>` |
| `conversation.waiting`, `conversation.unassigned` | `/inbox?assignee=me\|unassigned&waiting=1`, with `&c=<id>` for one | `/inbox/<id>`, else `/inbox?filter=mine\|unassigned` |
| `conversation.ai_handoff` | `/inbox?assignee=unassigned&ai=waiting_human`, with `&c=<id>` for one | `/inbox/<id>`, else `/inbox?filter=waitingHuman` |
| `conversation.window_closing` | `/inbox?waiting=1&window=closing`, with `&c=<id>` for one; from departments-sla `/inbox?status=all&c=<id>` | `/inbox/<id>`, else `/inbox?filter=closing` |
| `conversation.bulk_handover` | `/inbox?assignee=me\|unassigned` | `/inbox?filter=mine\|unassigned` |
| `campaign.awaiting_approval`, `campaign.finished`, `campaign.failed`, `campaign.resumed`, `campaign.not_resumed`, `campaign.category_changed` | `/campaigns/<id>` | `/campaigns/<id>` (report) |
| `assistant.file_ready`, `assistant.file_failed` | `/assistant?chat=<id>` | `/assistant` |
| `import.finished` | `/contacts/import/<id>` | `/contacts` |
| `automation.failed` | `/automations/<id>` | `/automations/<id>` |
| `channel.disconnected` | `/settings/phone-numbers` | `/channels` |
| `support.reply` | `/support/<id>` | `/support/<id>` |
| `conversation.transferred_in`, `note.department_mention`, `sla.warning`, `sla.breached` (conversation) | `/inbox?status=all&c=<id>` | `/inbox/<id>` |
| `ticket.assigned`, `ticket.customer_replied`, `sla.warning`, `sla.breached` (ticket) | `/tickets/<id>` | `/tickets/<id>` (Departmanlar tickets; push only, `/tickets` is not in the app-link allow-list) |
| `approval.requested`, `approval.decided` | `/settings/approvals?request=<id>` | `/templates` (my requests; deciding stays on the web) |
| `template.*` | `/templates/<id>`; several at once `/templates` | the same |
| `security.new_login` | `/account/security` | `/settings/security` |
| `iys.opt_out`, `iys.report_due`, `iys.report_failed`, `iys.connection_failed` | `/settings/iys`, `/settings/iys#reports` | browser (İYS is managed in the panel). Push opens the notification center. |
| `plan.limit_approaching`, `plan.limit_reached` | `/settings/plan` | browser from e-mail. Push opens the notification center. |
| `billing.payment_due`, `billing.payment_failed` | `/settings/billing` | browser from e-mail. Push opens the notification center. |
| `partner.credit_low` | `/partner/customers/<id>` | browser from e-mail. Push opens the notification center. |
| `partner.sends_failed` | `/partner/usage` | browser from e-mail. Push opens the notification center. |
| (no link) | `/notifications` | `/notifications` |

### Transactional e-mails (`apps/backend/internal/platform/mailer/templates`)

| Template | Button (path on the workspace origin) | Opens |
| --- | --- | --- |
| `verify_email` | `/verify-email?token=msv_…` | app: in-app tab, then sign-in |
| `password_reset` | `/reset-password?token=msr_…` | app: in-app tab, then sign-in |
| `invitation` | `/invite?token=msi_…` | app: in-app tab, then sign-in |
| `email_change_confirm` | `/confirm-email?token=mse_…` | app: in-app tab |
| `welcome` | `/`, `/settings/phone-numbers`, `/contacts`, `/campaigns/new` | app: overview, channels, contacts, new campaign |
| `password_changed`, `login_alert` | `/forgot-password` ("wasn't you?") | browser: a security action that must work without the app's session |
| `support_ticket_received`, `support_reply` | `/support/<id>` | app: the ticket |
| `channel_attention` | `/settings/meta` | app: channels |
| `notification`, `notification_digest` | the notification's path; `/notifications`; `/account/notifications` | as in the table above |
| `invoice_issued`, `payment_reminder`, `payment_received`, `card_payment_failed`, `subscription_suspended`, `credit_low` | `/settings/billing` | browser |
| `webhook_disabled` | `/settings/webhooks` | browser |
| `smtp_test` | `/settings/email`, or admin `/email` | browser |
| `data_request_update`, `data_request_review` | `/settings/privacy` | browser |
| `referral_update` | `/settings/referrals` | browser |
| `plan_change_request`, `support_new_ticket`, `ops_alert`, `ops_recovered`, `partner_application_update` | `admin.<base>/…` or the partner panel | browser (not associated) |
| `support_email_reply`, `support_email_received`, `two_factor_code` | none | none |

### Panel share links and QR codes

The panel's "Copy link" (`components/context-menu.tsx`) copies the page URL.
On `app.messora.tech` that URL is associated, so a teammate who opens it on
a phone lands in the app. A copied URL has no `?workspace=`, so the app
opens it in the **active** workspace. Adding `workspace` to copied links is
[deferred](#deferred).

A QR code that should open the app encodes the same https URL. Today the
panel's QR codes are TOTP enrolment and WhatsApp links, and neither is an
app link.

## Auth: signed in, signed out, wrong workspace

Every incoming URL becomes `/open?url=<the original URL>`. The rewrite is
done by `src/app/+native-intent.tsx` (`redirectSystemPath`), which also
handles cold starts. The `/open` screen lives outside the signed-in group
and does the following:

1. **Parse.** Take the host, path, `workspace` and `token`. A host that is not associated, or a path not on the allow-list, opens in the browser (`Linking.openURL`). This cannot loop, because the browser does not hand a link to an app it was not verified for.
2. **Token links** (`/verify-email`, `/reset-password`, `/invite`, `/confirm-email`): open the URL in an in-app browser tab (`WebBrowser.openBrowserAsync`, which is SFSafariViewController or a Custom Tab). The panel consumes the token there, exactly as on the web. A page opened that way does not trigger the universal or app link again. When the tab closes, the app shows sign-in for the workspace of the link, with `origin` set to the link's host. If the person is already signed in to that workspace (for example after an e-mail change), the app shows its inbox. The panel's verification, reset and invitation pages already link to sign-in. This replaces "continue in the browser" for app users.
3. **Pick the workspace.** In order:
   - a signed-in workspace whose `tenantId` equals `workspace`;
   - else a signed-in workspace on the link's host, if the link names no workspace;
   - else the active workspace, if the link names no workspace.
   If the pick is not the active workspace, the app switches to it, as push taps do today.
4. **Signed out or unknown workspace.** The app keeps the link as the **pending link**, in memory and in SecureStore with a 10-minute lifetime, so a cold start during sign-in keeps it. It then opens sign-in with `origin` set to the link's host. After a successful sign-in, `/open` runs again with the pending link.
5. **Wrong workspace.** After sign-in the session's tenant may differ from `workspace`, because the person belongs to several workspaces and the shared-host sign-in picked another. The app then shows "This link is for another workspace" with two buttons: "Add that workspace" (sign-in with `origin` and `workspace`) and "Open in browser". It never shows another workspace's data under the wrong name. The API would refuse that anyway (RLS).
6. **Navigate** with `routeForPath(path)` (`src/navigation/deep-links.ts`, extended with `/settings/meta` and `/campaigns/new`). A path without an app screen opens the notification center. A role without access sees the existing `ModuleGate` "no access" state.

Push taps keep their own handler (`src/notifications/routing.ts`). It follows the same rules, with `tenant_id` in the role of `workspace`.

## Android App Links

**Manifest**, written by Expo from `app.config.ts`:

```ts
android: {
  intentFilters: [{
    action: 'VIEW',
    autoVerify: true,
    category: ['BROWSABLE', 'DEFAULT'],
    data: [
      { scheme: 'https', host: 'app.messora.tech', path: '/' },
      ...APP_LINK_PREFIXES.map((p) => ({ scheme: 'https', host: 'app.messora.tech', pathPrefix: p })),
    ],
  }],
}
```

`autoVerify` makes Android fetch `https://app.messora.tech/.well-known/assetlinks.json`
at install. It verifies each host once and does not look at paths.

**`/.well-known/assetlinks.json`**, served by the panel, `application/json`,
`200` with no redirect, on the shared host:

```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "tech.messora.app",
    "sha256_cert_fingerprints": ["<PLAY_APP_SIGNING_SHA256>", "<UPLOAD_KEY_SHA256>"]
  }
}]
```

It is configured on the **web** service:

| Variable | Value |
| --- | --- |
| `MOBILE_ANDROID_PACKAGE` | `tech.messora.app` (the default) |
| `MOBILE_ANDROID_CERT_SHA256` | comma-separated SHA-256 fingerprints (`AA:BB:…`, 32 bytes each) |

The file lists two keys:

- **The Play app signing key.** Installs from Google Play are signed with it. It is in Play Console → *Test and release* → *App integrity* → *App signing* → "App signing key certificate" → SHA-256.
- **The upload key.** EAS signs builds installed directly (`preview` and `development` APKs, internal testing outside Play) with it. Find it with `eas credentials -p android` → the keystore's SHA-256, or in Play Console → *App signing* → "Upload key certificate".

Without the variable the panel answers `404`, so nothing claims to be verified.

## iOS Universal Links

**Entitlement**, written by Expo from `app.config.ts`:
`ios.associatedDomains: ['applinks:app.messora.tech', 'webcredentials:messora.tech']`
(`webcredentials` is for passkeys). The App ID
`tech.messora.app` needs the **Associated Domains** capability. EAS turns it
on when it syncs capabilities during `eas build`, if EAS manages the
credentials. Otherwise turn it on at developer.apple.com → Identifiers.

**`/.well-known/apple-app-site-association`** has no extension, is served as
`application/json`, and answers `200` with no redirect:

```json
{
  "applinks": {
    "details": [{
      "appIDs": ["<TEAM_ID>.tech.messora.app"],
      "components": [
        { "/": "/", "comment": "dashboard" },
        { "/": "/inbox*" },
        { "/": "/reset-password", "?": { "token": "?*" } }
      ]
    }]
  }
}
```

The panel generates the components from `app-links.json`. Each prefix
becomes `"/prefix"` plus `"/prefix/*"`. The token pages require a `token`
query parameter.

| Variable | Value |
| --- | --- |
| `MOBILE_APPLE_APP_IDS` | comma-separated `<TEAM_ID>.<bundle id>`, e.g. `ABCDE12345.tech.messora.app` |

Apple's CDN fetches the file, not the phone, and it caches it for up to a
day. You can check what the CDN holds at
`https://app-site-association.cdn-apple.com/a/v1/app.messora.tech`.
Development builds can use `applinks:app.messora.tech?mode=developer` to
fetch the file directly. That mode is not used in store builds.

**Where it is served.** Both files are Next.js route handlers in
`apps/web`. The edge proxy (`src/proxy.ts`) treats `/.well-known/` like
`/api/health`: it never redirects there, never asks for a session and applies
no workspace host rules. Caddy already sends only the OAuth `.well-known`
paths to the API (`deployments/caddy/routes.caddy`), so the others reach the
panel. The panel serves the files on every host, and only `app.<base>` is in
the app's entitlements.

## Resend click tracking

Resend sends Messora's mail over SMTP. When **click tracking** is on, Resend
rewrites every link in the HTML to the domain's tracking subdomain (for
example `links.messora.tech`, a CNAME to Resend), records the click, and
redirects to the real URL. Universal links and App Links trigger only for a
tap on an associated https URL. A tap on `links.…` opens the browser, and
the redirect that follows does not hand over to the app. Most mail apps
behave this way, including iOS Mail, Gmail and Outlook. With click tracking
on, no e-mail button would open the app.

From Resend's documentation (checked December 2026):

- Tracking is a **per-domain** setting (`click_tracking`, `open_tracking` in the dashboard or `PATCH /domains/:id`). It is off by default, and it only works once a tracking subdomain is configured and verified.
- There is **no per-message or per-link opt-out**: no attribute, header or send option.
- The tracking subdomain is a CNAME to Resend. Messora cannot serve `/.well-known/apple-app-site-association` or `assetlinks.json` there.

The options:

| Option | Verdict |
| --- | --- |
| **A. Click tracking off on the transactional sending domain** | **Recommended.** Links stay `https://app.messora.tech/…` and open the app. It is also the right choice for security: with tracking on, every password-reset, verification and invitation **token** would pass through a third party's redirector and its logs. Open tracking can stay as it is, because it does not touch links. |
| B. Disable tracking only for deep-link buttons | Not possible. Resend has no per-link opt-out. |
| C. Custom tracking domain on a Messora subdomain associated with the app | Not possible as such. The subdomain is a CNAME to Resend, so the association files cannot be served there. Running our own proxy in front of it would add an extra hop and break when Resend changes. |
| D. A Messora redirect page (`app.messora.tech/l/<id>`) | It does not help while tracking is on: the first hop is still Resend's host. With tracking off it is not needed. |

**Recommendation: A.** In Resend → Domains → the sending domain (the one in
the platform sender's From address) → Configuration, set **Click tracking**
to off and leave the tracking subdomain empty. Then check with
`GET https://api.resend.com/domains/<id>`: it should show
`"click_tracking": false`. If tracked marketing mail is ever wanted, send it
from a separate subdomain (e.g. `news.messora.tech`) with its own Resend
domain and tracking on, and never send transactional mail from it.

Enterprise workspaces that send through their own SMTP server (`custom_smtp`)
are outside Messora's control. If their provider rewrites links, their
e-mails open the browser. The panel's [fallback](#fallback-in-the-browser)
still offers the app.

### Fallback in the browser

When a link opens in the browser anyway, the panel page still offers the
app. This happens when the app is not installed, the link was rewritten,
the link sits on a Kurumsal host, or the person chose "Open in Safari".

- **iOS**: the Smart App Banner (`<meta name="apple-itunes-app" content="app-id=<APP_STORE_ID>, app-argument=<this URL>">`) on the associated pages. It needs `MOBILE_IOS_APP_STORE_ID`.
- **Android**: nothing extra. Chrome offers "Open in app" for a verified App Link.

This is a follow-up and not part of the first implementation (see
[Deferred](#deferred)).

## Expo Router linking config

- `scheme: 'messora'` (exists), `ios.associatedDomains`, `android.intentFilters` (above).
- `src/app/+native-intent.tsx`: `redirectSystemPath({ path, initial })` returns `/open?url=…` for every https link on an associated host and for every `messora://` URL. It returns the path unchanged for Expo's own development URLs.
- `src/app/open.tsx`: the resolver described above. It is pure logic in `src/navigation/app-links.ts` (`parseAppLink`, `resolveLink`), covered by unit tests.
- `src/navigation/app-links.json`: the copy of the allow-list. `app.config.ts` imports it for the intent filters, and a jest test compares it with `apps/web/src/lib/app-links.json`.
- The sign-in screen takes `workspace` (the link's tenant), so a sign-in on the shared host opens that workspace when the person belongs to it. After any sign-in it opens the pending link.

## Testing

- **Unit**:
  - backend: `notify/applinks_test.go` pins every e-mail and notification path to the allow-list (billing never opens the app);
  - web: `node --test` for the two well-known documents (from env, empty env gives 404, AASA components from the list);
  - mobile: jest for `parseAppLink`, `resolveLink` and `routeForPath` against every row of the route map above, and the allow-list copy.
- **Android device**:
  - `adb shell pm get-app-links tech.messora.app` (should report `verified`);
  - `adb shell pm verify-app-links --re-verify tech.messora.app`;
  - `adb shell am start -a android.intent.action.VIEW -d "https://app.messora.tech/campaigns/<id>?workspace=<tenant>"`.
- **iOS device**:
  - tap the link in Notes or Mail (Safari's address bar never opens universal links);
  - `xcrun simctl openurl booted "https://app.messora.tech/inbox?c=<id>"`;
  - Settings → Developer → Universal Links → Diagnostics.
- **Validators**: Google's Statement List tester (`https://developers.google.com/digital-asset-links/tools/generator`) and Apple's CDN URL above.

## What the owner provides

| Value | Where it goes | Where to find it |
| --- | --- | --- |
| Apple **Team ID** (10 characters) | `MOBILE_APPLE_APP_IDS=<TEAM_ID>.tech.messora.app` on the web service | developer.apple.com → Membership details |
| **Associated Domains** capability on `tech.messora.app` | Apple Developer → Identifiers, or automatic in `eas build` | |
| **Play app signing key SHA-256** | `MOBILE_ANDROID_CERT_SHA256` on the web service | Play Console → App integrity → App signing |
| **Upload key SHA-256** (EAS keystore) | the same variable, comma-separated | `eas credentials -p android` |
| **Resend**: click tracking off, no tracking subdomain on the sending domain | Resend dashboard → Domains | [Resend](#resend-click-tracking) |
| DNS | No change: `app.messora.tech` already serves the panel over HTTPS. The files must answer `200` directly, with no redirect and no Cloudflare challenge (if Cloudflare sits in front, exempt `/.well-known/*` from bot protection). | |
| App Store ID (later, for the Smart App Banner) | `MOBILE_IOS_APP_STORE_ID` | App Store Connect → App Information → Apple ID |

## Deferred

- **Kurumsal hosts.** A Kurumsal workspace's links stay on its own host and open the browser. There are two ways to change that later:
  1. Add `applinks:*.messora.tech` and the wildcard intent filter, and serve the association files on the apex, for sub-domain addresses only.
  2. Let mail for Kurumsal workspaces link through `app.<base>` with `?workspace=`, which the shared host already serves for every plan. This costs their own domain in the visible link.

  Custom domains can never be associated, because they are not in the binary.
- **Native token screens.** Reset, verify and invitation would need public `/mobile/auth/…` operations, because today's operations are panel-only (`security: panel`) and outside the mobile subset. The in-app tab gives the same result without new API surface.
- **The Smart App Banner** (needs the App Store ID), and `workspace` on copied panel links.
- **Passkeys** use their own files on the base domain, served by the website (`docs/SIGN_IN.md`); the files here stay for links only.
- **Deferred deep links.** A person without the app who installs it from the store does not land on the link's screen after the first sign-in. Neither platform supports this without a third-party SDK, and the link still works in the browser.
