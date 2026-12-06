# Backlog

This file records work that is planned or only partly done and is not yet a phase document.

## Billing and plan-limit notifications, workspace quiet hours, MCP Client ID Metadata Documents

**Done** on branch `notify-quiet-hours` (from draft PR #3); decisions in
[PHASE-18.md §18](PHASE-18.md) and [NOTIFICATIONS.md](NOTIFICATIONS.md).
Migrations 00059 (plan-limit markers) and 00060 (CIMD) replace 00055/00056.
The list below is kept for the record.

**Fixes from review**
- Use migration numbers 00059 and 00060 (phase-18 reached 00058).
- CIMD: recognise a brand only when every `redirect_uri` is also on the brand's own domains.
- Exclude multi-tenant hosting suffixes from host-based recognition: n8n.cloud, vercel.app, netlify.app, github.io, pages.dev, herokuapp.com.
- Drop the unused `GRANT INSERT ON outbox_events TO messora_platform`.
- Send `limit_reached` after the outer transaction instead of opening a second pooled transaction.
- Read the period marker before inserting it.

**Remaining scope**
- Payment notifications:
  - `billing.payment_due`: when the renewal is scheduled, 3 days before the period end.
  - `billing.payment_failed`: on each failed attempt.
- Plan-limit notifications for storage, AI credits and API calls, and for the contact import path. There is no per-period message limit.
- Workspace quiet hours:
  - Settings: an enabled flag, start and end time, days of the week, in the workspace time zone.
  - Effect: campaign and automation sends that fall inside the window are deferred to its end. Inbox replies and transactional API sends are not affected.
  - Settings page in the Messaging group.
  - Tests: windows that cross midnight, DST, a campaign started inside the window, a window that ends during a batch, and tenant fairness.
- Integration tests and `docs/NOTIFICATIONS.md`.

## Mobile app (branch `mobile`)

The foundation (Expo SDK 58, design system, EAS/Xcode Cloud pipeline) is merged into `mobile`. The backend (native auth, devices, `mobile_push`, `x-mobile` OpenAPI subset) is in progress on branch `mobile-backend`, PR #6, migration 00057.

### Core app — done (branch `mobile-core`)
Onboarding and sign-in (shared host or any address, password, TOTP, Google, biometric unlock, workspace switcher), single-flight refresh, inbox (filters, realtime, media, templates, 24-hour window, notes with @mentions, assign/hand-off/close/labels, offers, swipe actions, quick replies), contacts, notifications (push, center, preferences), search, settings, offline outbox and error boundaries, unit and component tests and Maestro flows. See [MOBILE.md](MOBILE.md#core-app-mobile-34).

Follow-ups:
- Run the Maestro flows against staging once a native build with the new modules exists.
- Shared quick replies (canned responses for members) need an API; today they live on the device.
- Labels are the contact's tags; a conversation-level label would need an API.
- Create the Google and Apple clients and enter them in the admin panel; set `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` in EAS (docs/MOBILE.md "Google sign-in in the app", "Apple").
- Self-service account deletion (App Store guideline 5.1.1(v)): neither the app nor the panel offers it; only company owners can have data erased through data requests.

### Module parity — done (branch `mobile-modules`)
Every member module of the web panel except billing: overview with live campaign progress, campaigns (wizard, start, pause and resume, live stats, failed recipients) and analytics, templates (builder with library media, drafts, defaults), automations (on/off, runs, failures, read-only flow canvas), offers, the media library with a picker everywhere media is chosen (also media-header templates and library files in the inbox), support (tickets, screenshots, Markdown, rating, feedback), the streaming AI assistant with approvals, AI agents and the per-conversation AI mode, team, developer (API keys, webhooks, MCP apps), phone numbers and the audit log. Plan-locked modules show the web's locked state without upsell. See [MOBILE.md](MOBILE.md#module-parity-mobile-44).

Follow-ups:
- Run the new Maestro flows (create and start a campaign, enable an automation, ask the assistant) against staging.
- Editing automations on tablets (the canvas is read-only everywhere today).
- A date filter for the audit log and a status filter for automation runs need API parameters.
- Live team presence needs an API; Team shows the last sign-in.
- The contact's AI setting (`PUT /contacts/{id}/ai`) is not in the contact screen yet.
