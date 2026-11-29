# Backlog

This file records work that is planned or only partly done and is not yet a phase document.

## Billing and plan-limit notifications, workspace quiet hours, MCP Client ID Metadata Documents

Draft PR #3 holds the partial work. MCP CIMD is done; plan-limit notifications are half done.

**Fixes from review**
- Use migration numbers 00055 and 00056.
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

### Core app
These rules apply to every mobile screen:
- Original, polished UI on phones and tablets, with split views on tablets.
- TR/EN, light and dark.
- No billing anywhere.

Screens:
- **Onboarding and sign-in:**
  - workspace URL or the shared host;
  - e-mail and password, TOTP, Google;
  - biometric unlock;
  - a workspace switcher with each workspace's logo and accent.
- **Inbox:**
  - filters: mine, unassigned, all if permitted, status, labels; unread badges;
  - realtime through Centrifugo;
  - media upload from the camera and the library;
  - templates rendered as on the web;
  - the 24-hour window and template send when it is closed;
  - internal notes with @mentions; assign, hand-off, close, labels; send an offer;
  - swipe actions and quick replies.
- **Contacts:** list, search, detail with history and custom fields, create, edit, tag, start a conversation. Respect the contact-tier limits; the limit error must not link to billing.
- **Notifications:**
  - push with deep links, plus an in-app center;
  - the preference matrix, quiet hours and digest;
  - the permission flow and Android notification channels.
- **Search:** global search with grouped results and quick actions.
- **Settings:**
  - account: profile, language, theme, security (2FA, devices and sessions);
  - workspace settings, per the member's role;
  - about: version and OTA channel;
  - sign out of this device or of all devices.
- **Offline:**
  - cached lists;
  - an optimistic outbox for messages typed offline, with retry and visible state;
  - error boundaries.
- **Refresh tokens:** refresh must be single-flight, because concurrent refreshes look like token reuse.
- **Tests:** hooks and stores, key screens, and Maestro flows (sign in, open a conversation, send, receive in realtime).

### Module parity
Everything a member can do in the web panel, except billing. Modules locked by the plan show the same locked state as the web, with no upsell.
- **Dashboard and analytics:** KPIs, charts, live campaign progress.
- **Campaigns:** list, create, start, pause and resume, live stats, failed recipients.
- **Templates:** list, status, the builder (media from the library, variables, buttons, preview, submit), drafts.
- **Automations:** list, enable and disable, run history, a read-only flow canvas (full editing on tablet if feasible), failures.
- **Offers:** list, create, send in a conversation.
- **Media library:** grid, upload, share with the team, "where it is used", a picker everywhere media is chosen.
- **Support:** tickets, a new ticket with a screenshot and context, the thread, rating, feedback.
- **AI assistant:** streaming, approve or deny cards for write tools, thread history.
- **AI agents and profiles:** view and toggle per conversation, edit instructions.
- **Team:** members and roles (view; invite if permitted), presence.
- **Developer:** API keys, webhooks with their delivery log, connected MCP apps.
- **Read-only:** phone numbers and channel status; the audit log for permitted roles.
- **Tests:** each module's data layer and key screens; Maestro flows (create and start a campaign, enable an automation, ask the assistant).
