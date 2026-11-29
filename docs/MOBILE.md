# Messora mobile app

The Android and iOS app for phones and tablets lives in [`mobile/`](../mobile). It is an
Expo app (SDK 58, React Native 0.88, New Architecture, Hermes) with its own
`package.json` and `package-lock.json` (npm). It does not share a workspace with
the panel. Every version is pinned exactly.

## Architecture

| Area | Where | Notes |
|---|---|---|
| Routes | `src/app/` (Expo Router) | `(app)/` is the signed-in shell, with one route per module. `welcome` and `workspace/add` come before sign-in. |
| Navigation | `src/navigation/` | One tabs navigator with a custom bar: bottom tabs below 600 dp, an icon rail from 600 dp, a sidebar with every module from 1024 dp. `modules.ts` lists the modules. There is no billing module, and billing must never be added. |
| Design system | `src/design/`, `src/ui/` | Tokens (`tokens.ts`) follow the panel's palette and the brand (Night, Indigo, Mint). Headings use Plus Jakarta Sans and the UI uses Inter. Light and dark follow the system unless overridden in Settings. Components: button, text field, list row, avatar, badge, sheet, toast, empty, loading and error states, skeletons, split view. |
| Accessibility | everywhere | Roles, labels and states on every control, 44 pt touch targets, dynamic type (capped per text style), AA contrast (unit tested), reduced motion (`useReducedMotion`, `ReduceMotion.System`), and haptics that can be turned off. |
| Tablets | `src/design/layout.ts`, `src/ui/split-view.tsx` | Size classes, list/detail split from 720 dp, landscape everywhere (`orientation: default`). |
| Workspaces | `src/workspace/` | Every workspace has its own host: the shared `app.<base>`, `<slug>.<base>` or a custom domain ([PHASE-17](PHASE-17.md) §5). A host is checked with the public `GET /api/v1/status` before it is saved. The active workspace decides the API base URL, the query cache scope and the branding. |
| Workspace branding | `src/workspace/brand.ts` | Name and logo come from `GET /appearance`. The panel uses one palette for every workspace today, so the app reads an `accent_color` only if the API starts sending one, and keeps it only when it passes AA contrast. |
| API client | `src/api/` | `openapi-fetch` with types generated from `mobile/openapi.yaml` (`npm run api:generate`). Bearer tokens come from `expo-secure-store` (`src/auth/token-store.ts`), with one entry per host that never leaves the device. |
| Caching | `src/api/query.tsx` | TanStack Query in `offlineFirst` mode. Query keys start with `['ws', host]`. Workspace data is persisted to AsyncStorage for a day, and nothing auth-related is persisted. |
| i18n | `src/i18n/` | Turkish and English, with the same key style as the panel (`nav.inbox`, `{name}`, `one\|other`). The device language is used unless overridden in Settings. A test checks that both dictionaries have the same keys and placeholders. |

### The API contract

`mobile/openapi.yaml` is the subset of [`api/openapi.yaml`](../api/openapi.yaml) that the app calls.
Mobile CI, OTA updates and native builds react only to this file, so changes to other
operations never ship anything to phones. Today it is a placeholder copied from the
main spec: sign-in, appearance and service status. Mobile 2/4 replaces it with the
generated subset. CI fails if `src/api/schema.gen.ts` is out of date.

The sign-in operations in the placeholder are `panel`-only (BFF) today. The mobile
sign-in and the workspace list on the shared host arrive with Mobile 2/4.

## Run locally

```bash
cd mobile
npm ci
npm start                      # Metro for a development build
npx expo run:android           # or: npx expo run:ios (macOS, Xcode)
npm run lint && npm run typecheck && npm test && npm run test:scripts
npm run doctor                 # expo-doctor
npm run api:generate           # after editing openapi.yaml
npm run brand:assets           # re-render icon, adaptive icon and splash
```

The app needs a development build (`expo-dev-client`) because Expo Go lacks some
of its native modules. You can also build one with
`npx eas-cli@27.11.0 build --profile development --platform android`.
In debug builds you can add a local stack as a workspace with `http://localhost:8080`
(or `10.0.2.2:8080` from the Android emulator). Release builds accept HTTPS only.

## Release flow

```text
push to mobile/** on `mobile` (preview) or `main` (production)
        │
        ▼
  check: lint · types · format · jest · planner tests · expo-doctor · API types
        │
        ▼
  fingerprint per platform (@expo/fingerprint = runtime version)
        │
        ├─ Android: is there an EAS build on this channel with this fingerprint?
        │     ├─ finished     → eas update --platform android  (OTA)
        │     ├─ running      → skip (no duplicate build)
        │     └─ none         → eas build (preview: internal APK, production: AAB)
        │                          └─ production + PLAY_FIRST_RELEASE_DONE=true
        │                                → eas submit → Play internal track, draft
        │
        └─ iOS (only when IOS_RELEASES_ENABLED=true)
              ├─ Xcode Cloud uploaded a binary with this fingerprint → eas update --platform ios
              └─ none → Xcode Cloud's own workflow builds this commit
```

- **Runtime version = fingerprint** (`runtimeVersion: { policy: 'fingerprint' }`). An
  update only reaches binaries built from the same native fingerprint, so an OTA can
  never land on an incompatible binary.
- `mobile/fingerprint.config.js` keeps npm scripts, ignore files, the version string,
  `extra` and Xcode Cloud's scripts out of the fingerprint. Native dependencies,
  config plugins, icons, splash and `eas.json` stay in it.
- The decision lives in `mobile/scripts/release-plan.mjs` (pure function, tested in
  `release-plan.test.mjs`). Every PR prints a dry run, and every release writes its
  plan to the job summary.
- Path filters: only `mobile/**` and `.github/workflows/mobile.yml` start the mobile
  workflow. `api/openapi.yaml`, `internal/**` and the web app never do, and
  [`ci.yml`](../.github/workflows/ci.yml) has no mobile jobs.

### EAS

- Project `13c1f783-8eec-4d66-86df-127cc61247b0` in the `messora` organisation (set
  in `app.config.ts`). Android package and iOS bundle: `tech.messora.app`.
- `eas.json` has three profiles: `development` (dev client, internal), `preview`
  (internal APK, channel `preview`) and `production` (AAB, channel `production`).
  It uses `appVersionSource: remote` and `autoIncrement`, so build numbers live on EAS.

### Secrets and variables

| Name | Where | Status |
|---|---|---|
| `EXPO_TOKEN` | GitHub repository secret | Set. Robot `messora-ci`, Developer role in `messora`. Without it every release step skips. |
| `GOOGLE_SERVICE_ACCOUNT_KEY` | EAS file variable (`preview`, `production`) | Set. Play service account with release permissions. `eas.json` uses `serviceAccountKeyPath: "$GOOGLE_SERVICE_ACCOUNT_KEY"`, and CI pulls it with `eas env:pull`. Its visibility must be **Sensitive**, not Secret: Secret values cannot be read outside EAS servers. |
| `PLAY_FIRST_RELEASE_DONE` | GitHub repository variable | Not set yet. Set it to `true` after the first AAB has been uploaded by hand. |
| `IOS_RELEASES_ENABLED` | GitHub repository variable | Not set yet. Set it to `true` once Apple approves the account (see below). |
| `EXPO_TOKEN` | Xcode Cloud environment secret | Optional. Lets `ci_post_xcodebuild.sh` register each binary with EAS. |

### Android: first Play release (manual)

Google Play accepts API uploads only after the app has one release, so the first upload
is done by hand:

1. Push to `main` (or run the workflow on `main`). The production AAB is built on EAS,
   and submission is skipped with a notice.
2. Download the AAB from the EAS build page. In the Play Console, open
   **Testing → Internal testing**, create a release and upload it.
3. Set the repository variable `PLAY_FIRST_RELEASE_DONE=true`. From then on every
   production build is submitted to the internal track as a draft. Promote it in
   the Play Console.

### iOS: Xcode Cloud (Apple approval pending)

Until approval, `IOS_RELEASES_ENABLED` stays unset: the iOS steps skip with a reason
and never fail. The scripts are committed already:

- `mobile/ios/ci_scripts/ci_post_clone.sh` installs Node 24 and CocoaPods, runs
  `npm ci`, records the iOS fingerprint (before prebuild, as CI does), runs
  `npx expo prebuild --platform ios`, writes the EAS Update channel into `Expo.plist`
  (`main` → `production`, else `preview`) and runs `pod install`.
- `mobile/ios/ci_scripts/ci_post_xcodebuild.sh` runs after an archive. It registers
  the signed `.ipa` and its fingerprint with EAS (`eas upload`), so the GitHub workflow
  can send OTA updates to it. It skips without failing when `EXPO_TOKEN` or the signed
  app is missing.

Only `ios/ci_scripts/` is committed. The rest of `mobile/ios` is generated and ignored,
so the fingerprint still treats the project as managed.

Once Apple approves the account:

1. In App Store Connect, create the app with bundle ID `tech.messora.app` (the SKU is up to you).
2. On a Mac, run `cd mobile && npx expo prebuild --platform ios` and open
   `ios/Messora.xcworkspace` in Xcode. Under **Product → Xcode Cloud → Create Workflow**,
   connect the GitHub repository.
3. Create two workflows on the workspace `mobile/ios/Messora.xcworkspace`, scheme `Messora`:
   - **Preview**: start on changes to branch `mobile`, with files under `mobile/` only.
     Archive for iOS, then deploy to TestFlight (internal testing).
   - **Production**: the same, on branch `main`, deploying to TestFlight. Submit to
     App Review by hand.
4. In each workflow's environment, add the secret `EXPO_TOKEN` (the same robot token)
   and select the latest stable Xcode and macOS.
5. Set the GitHub variable `IOS_RELEASES_ENABLED=true`.
6. On the first TestFlight build, open **Settings → About** and check that the runtime
   matches the iOS fingerprint printed by the Xcode Cloud log (`› iOS fingerprint …`).
