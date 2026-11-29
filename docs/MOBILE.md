# Mobile app — backend

The mobile app (`mobile/`, Expo) talks to the API directly; the panel keeps
signing in through its BFF. This page covers the backend side (TEC-1348).

## Decision: dedicated endpoints, not P10's OAuth server

P10's OAuth 2.1 server issues tokens bound to the MCP resource (`/mcp`,
RFC 8707) that only the MCP tools use, and its authorization code flow
needs the panel's consent page in a browser. The app needs native sign-in
(password, TOTP, Google ID token) and tokens for the whole member API, bound
to a device. So the app has its own operations under `/mobile/auth/…`,
which reuse identity's rules as they are: `checkPassword` (per-address and
per-account limits, lockout), the second factor, the new-device
`login_alert`, the workspace choice of the shared app host, and P7's
account linking.

## Tokens and devices

- A sign-in creates (or reuses) the **device** record (`mobile_devices`,
  per workspace and person, keyed by the app's random installation ID) and
  a **session** (`user_sessions` with `device_id`).
- **Access token** `msa_…`: the session's token, one hour. The API guard
  honours it from anywhere (panel tokens `mss_…` only through the BFF), and
  only for operations marked `x-mobile: true`; anything else answers
  `403 MOBILE_NOT_AVAILABLE`. An expired one answers
  `401 ACCESS_TOKEN_EXPIRED`.
- **Refresh token** `msf_<tenant>_<secret>`: single use, 30 days at most,
  never past the session's end (the workspace's session lifetime). It names
  its tenant, so the shared app host finds it under that tenant's RLS.
  `refreshMobileSession` needs the device's installation ID. A used refresh
  token presented again, or one presented by another installation, ends the
  session (the whole family) and is audited as `user.mobile_refresh_reuse`.
  The app must not run two refreshes at once.
- The web lists the sessions with their device (`GET /me/sessions`,
  `device`), and the devices (`GET /me/devices`, `DELETE /me/devices/{id}`):
  revoking ends the app at once. Signing out in the app deletes the device
  record with its tokens and push token.
- Hosts: at the shared app host the workspace is `workspace` when the person
  belongs to it, else the last used one; at a Kurumsal address or custom
  domain only that workspace (`getMobileAuthCapabilities` names it, so the
  app can be pointed at a workspace URL). `switchMobileWorkspace` opens a
  session of another workspace for the same installation (its own device
  record there); the current one stays until signed out. Tenant isolation
  and RLS are those of the panel's sessions.
- Realtime: the app calls `createRealtimeConnectionToken`,
  `createRealtimeSubscriptionToken` and `GET /realtime/sync` with its
  access token, exactly like the panel's `/bff/realtime` route.

## Google (native)

The Google provider of P7 (admin panel → Sign-in methods) gains Android and
iOS client IDs. The app asks `createMobileGoogleNonce` (single use, 10
minutes), passes it to Google's native sign-in and sends the ID token to
`mobileGoogleLogin`. The server checks the signature and issuer (Google's
discovery and keys), the audience (an Android or iOS client ID, or the web
client ID with one of them as `azp`, as Android's Credential Manager
issues) and the nonce. Linking follows P7: by `(provider, subject)`, or on
first use by a verified address on both sides. Sign-up stays on the web
(`403 OAUTH_NO_ACCOUNT`). TOTP is asked as after a password. No Apple
sign-in.

## Passkeys: later

P7's RP ID is the base domain (`messora.tech`). Native passkeys need the
app's associated domains: `/.well-known/assetlinks.json` (the Android
signing certificate fingerprints) and `/.well-known/apple-app-site-association`
(the Apple team and bundle ID) served by the web app, plus a native passkey
module in the Expo build. The signing identities come from the delivery
pipeline (TEC-1347), so passkeys follow once those exist; custom domains
cannot use the RP ID anyway (as on the web).

## Push (`mobile_push`)

A P6 channel next to `in_app`, `push` (web push) and `email`: its default is
web push's for every kind, and the person and workspace preference matrices
have a column for it. Delivery follows P6: only new notifications (no buzz
for a coalesced one), never in quiet hours. Messages go through Expo's push
service (`internal/platform/expopush`, one integration for FCM and APNs),
to the person's signed-in devices with a push token (`PUT /mobile/device`).
They carry IDs and the deep link (`notification_id`, `kind`, `category`,
`tenant_id`, `path`, `url`), and the notification's words only when the
person turns on previews (`mobile_previews`); otherwise a neutral line.
Tickets with `DeviceNotRegistered` drop the token at once; the receipts are
read 15 minutes later (`notify:mobile_receipts`) with the same rule; other
refusals count, five in a row drop the token. The platform admin turns it
on and stores Expo's access token sealed (`GET/PUT /platform/mobile-push`).

## The mobile OpenAPI subset

Operations the app uses carry `x-mobile: true` in `api/openapi.yaml`: every
member operation except billing (and the plan pages), platform
administration, operations only API keys or the panel may call, and the
browser-only flows (the panel's workspace switch, provider linking, passkey
registration, web push subscriptions, the MCP consent page).
`make mobile-api` writes `mobile/openapi.yaml` (`cmd/mobileapi`,
`internal/platform/mobileapi`): only those operations and what they
reference, sorted, so a change elsewhere produces no diff. CI runs
`make mobile-api-check`. The lint (also enforced by the API guard at start)
refuses a marked billing, platform, API-key-only or panel-only operation,
and the `mobile` scheme outside `/mobile/auth/`.
