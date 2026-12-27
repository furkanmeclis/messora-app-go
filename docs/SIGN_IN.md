# Sign-in

One sign-in flow for the panel and the mobile app. This page says how it works,
the rules behind it, the states and operations, what has to be configured and
in which order it is turned on. Related: [SECURITY.md](SECURITY.md) (sessions,
second factor), [MOBILE.md](MOBILE.md) (device sessions, tokens),
[EMAIL.md](EMAIL.md) (templates and sender).

## The flow

1. **Passkey**: Face ID, fingerprint or the device's PIN. User verification is
   required, so a passkey is both factors: no password, no code.
2. **E-mail and password**, then
   - **two-factor sign-in on**: the authenticator code or a recovery code. The
     e-mail code is never offered to, or accepted for, such an account;
   - **two-factor sign-in off**: on a device the account has not used, a 6-digit
     code sent by e-mail; on a recognised device the password is enough.
3. **Google and Apple** ask for no e-mail code. Two-factor sign-in is asked
   after them when it is on.

The platform admin panel requires two-factor sign-in and has no e-mail code.

```mermaid
flowchart TD
  P[Passkey] --> S[Session]
  W[E-mail and password] --> C{Correct, a member and address confirmed?}
  C -- no --> E[Error]
  C -- yes --> T{Two-factor on?}
  T -- yes --> M[Authenticator or recovery code] --> S
  T -- no --> O{E-mail code switched on?}
  O -- no --> S
  O -- yes --> R{Recognised device?}
  R -- yes --> S
  R -- no --> K[Code by e-mail] --> S
```

## The e-mail code

| Rule | Value |
|---|---|
| Started | only after a correct password and the account checks, so nothing tells whether an account exists |
| Code | 6 random digits, kept as a hash bound to the attempt's token; never logged |
| Valid | 10 minutes from the last e-mail; the attempt itself 30 minutes |
| Use | once |
| Wrong codes | 5 per attempt (sending again does not reset them); each one counts towards the account's lockout |
| Bound to | the attempt, its address (workspace or shared app host), the client kind (panel or app; for the app also the installation) and the account as it was (password, e-mail address) |
| Send again | after 60 seconds; at once when the last e-mail could not be handed over |
| Limit | 6 e-mails an hour and 15 a day per account |
| Checked again at the end | membership, lockout, password and address unchanged, two-factor sign-in still off |

The e-mail (`two_factor_code`, six languages) comes from Messora, never through
a company's own SMTP server. It names the device, IP address and time that asked, and
what to do when it was not the reader. When it cannot be handed over the answer
says so (`sent: false`): the screen offers "send again" and the other methods.

A new code replaces the previous one.

## Recognised devices

Recognition belongs to the account, not to a workspace, and is separate from
sessions (table `recognized_devices`).

- **Panel**: a random token in the cookie `__Host-messora_device` (HttpOnly,
  Secure, SameSite=Lax, one per host), set by the BFF. The server keeps its
  hash.
- **App**: the installation ID that the device record uses, as a hash. Its own row
  outlives a sign-out, so signing in again on the same phone asks no code;
  removing the device forgets it.
- An IP address never makes a device recognised.
- It lasts 180 days from the last sign-in on that device.

**A device becomes recognised** when a sign-in on it proved more than the
password: the e-mail code, the authenticator or a recovery code, a passkey,
Google or Apple, or an e-mailed link followed on it (address confirmation,
password reset, an invitation that was e-mailed). A password alone, a
hand-over link and a workspace switch do not. Nothing is recorded while the
e-mail code is switched off, so every device is asked once after it is
switched on.

An invitation link that was handed over rather than e-mailed does not prove
the mailbox. Someone who already has an account joins with it, then signs in as
usual (`SIGN_IN_TO_CONTINUE`), unless the device is recognised.

**A device is forgotten**

| When | Which |
|---|---|
| Password changed or reset, e-mail address changed, account disabled | all |
| "Sign out everywhere" (`DELETE /me/sessions`) | all, this one too |
| Two-factor sign-in reset by support | all |
| The device, or its session, is removed in the list | that one |
| 180 days unused | that one |

After a password reset, the browser in which the link was followed is
recognised again.

Account → Security lists the recognised devices next to the sessions and
removes them.

## App versions without the code step

The app declares the step with the header `X-App-Supports: email_code` on the
sign-in request (a header, because a server without this feature rejects unknown
body fields). A request without it, on a device that is not recognised:

- is handled as before while **all** of these hold: the platform setting "allow
  older app versions" is on (default), and the platform's minimum app version is
  below 1.0.3;
- otherwise gets `409 UPDATE_REQUIRED` with a text that asks for the update.

The device is not recognised by such a sign-in and the audit entry of the sign-in notes it.
The exception exists only for the change-over: close it as soon as 1.0.3 is in
the stores (see Rollout). Raising the minimum version closes it by itself and
shows the older app its update screen. It is per platform: the e-mail code is
fully in force only once the exception is closed for iOS **and** Android.

## Passkeys in the app

The RP ID is the base domain (`messora.tech`) for the panel and the app, so one
passkey works in both. The web ceremony is unchanged: it accepts exactly the
origin it began at. The app has its own ceremonies, bound to the platform:

| Platform | Accepted origin |
|---|---|
| iOS | `https://<base domain>` |
| Android | `android:apk-key-hash:<base64url SHA-256>` of each configured signing certificate |

A ceremony of one kind is never accepted by the other, nor one platform's by
the other's. Rules shared with the panel: user verification, discoverable
credentials, recent re-authentication before adding or removing, the security
notice, audit, at most 20 passkeys, 5 minutes, single use. Custom domains have no
passkeys, in the app neither.

Apple and Google check that the app belongs to the domain through two files, served by
the website at the base domain and without a redirect:

- `/.well-known/apple-app-site-association` with `webcredentials`;
- `/.well-known/assetlinks.json` with `delegate_permission/common.get_login_creds`.

The website itself never asks for a passkey: its `Permissions-Policy` switches them
off. Anything else served at the base domain must do the same.

The files on `app.<base domain>` (links into the app) are separate and stay as they are.

`passkeys` in the app's capabilities is true only when the admin switch is on
**and** the server has the Apple app IDs and the Android package and certificates, at an address
under the base domain. The switch can only be turned on after the server
fetched both files and found those values in them.

## States

`POST /auth/login` and `POST /mobile/auth/login` answer one of:

| `status` | Next |
|---|---|
| `authenticated` | `session` |
| `mfa_required` | `mfa_token` → `/auth/login/mfa`, `/mobile/auth/login/mfa` |
| `email_code_required` | `email_code` (`token`, `sent`, `expires_at`, `resend_at`) → the operations below |

| Error | Meaning |
|---|---|
| `EMAIL_CODE_INVALID` (401) | wrong code |
| `EMAIL_CODE_EXPIRED` (401) | the code is older than 10 minutes: send again |
| `EMAIL_SIGN_IN_EXPIRED` (401) | the attempt is over (time, too many wrong codes, used, or the account changed): start again |
| `EMAIL_CODE_COOLDOWN` (429) | sent less than a minute ago |
| `EMAIL_CODE_LIMIT` (429) | the hourly or daily limit |
| `ACCOUNT_LOCKED` (429) | as after wrong passwords |
| `UPDATE_REQUIRED` (409) | an app version without the step |

## Operations

| Operation | Panel | App |
|---|---|---|
| Enter the code | `POST /auth/login/email-code` | `POST /mobile/auth/login/email-code` |
| Send again | `POST /auth/login/email-code/resend` | `POST /mobile/auth/login/email-code/resend` |
| Begin a passkey sign-in | `POST /auth/passkey/options` | `POST /mobile/auth/passkey/options` |
| Finish it | `POST /auth/passkey/login` | `POST /mobile/auth/passkey/login` |
| Add a passkey | `POST /me/passkeys/options`, `POST /me/passkeys` | the same (the session decides the kind) |
| List, rename, remove passkeys | `/me/passkeys`, `/me/passkeys/{id}` | the same |
| List, remove recognised devices | `/me/recognized-devices`, `/me/recognized-devices/{id}` | the same |
| Admin switches | `GET`/`PATCH /platform/settings/sign-in` | |

The BFF sends the device cookie to the API in `X-Messora-Device` and stores the
value the API answers in the same header. The browser never sees the header.

## Configuration

| Value | Where | Used for |
|---|---|---|
| `TENANT_BASE_DOMAIN` | API, panel | the RP ID |
| `MOBILE_APPLE_APP_IDS` | API, panel, website | `<Team ID>.<bundle ID>`, comma separated |
| `MOBILE_ANDROID_PACKAGE` | API, panel, website | default `tech.messora.app` |
| `MOBILE_ANDROID_CERT_SHA256` | API, panel, website | SHA-256 fingerprints of the signing certificates, comma separated (Play's app signing key; also the upload key when builds are installed directly) |
| Admin panel → Sign-in methods | | e-mail code (off), allow older app versions (on), passkeys in the app (off) |

With `docker-compose.yml` the values are written once in `.env`. The website is
deployed on its own (`apps/website/docker-compose.yml`): enter the three
`MOBILE_…` values there too.

## Rollout

1. Deploy server, panel and website. Everything is off: sign-in is as before.
2. Set the three `MOBILE_…` values in both deployments, redeploy, and open both files on the base domain.
3. Admin panel → Platform settings: send a test e-mail and check that it arrives.
4. Turn on **E-mail code on new devices**. Sign in from a private window, then
   again from the same browser (no code the second time).
5. Release app 1.0.3. Turn on **Passkeys in the mobile app** and try it on an iPhone and
   an Android phone.
6. When 1.0.3 is in both stores, set the minimum app version to 1.0.3 (or turn off
   **Allow older app versions**).

**Going back:** turn the switch off; sign-in is as before at once. A pending code
attempt still works. Passkeys that were added stay usable in the panel.
