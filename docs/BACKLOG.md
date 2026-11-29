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

### Core app — done (branch `mobile-core`)
Onboarding and sign-in (shared host or any address, password, TOTP, Google, biometric unlock, workspace switcher), single-flight refresh, inbox (filters, realtime, media, templates, 24-hour window, notes with @mentions, assign/hand-off/close/labels, offers, swipe actions, quick replies), contacts, notifications (push, center, preferences), search, settings, offline outbox and error boundaries, unit and component tests and Maestro flows. See [MOBILE.md](MOBILE.md#core-app-mobile-34).

Follow-ups:
- Run the Maestro flows against staging once a native build with the new modules exists.
- Template headers with media from the app (the media library picker of module parity).
- Shared quick replies (canned responses for members) need an API; today they live on the device.
- Labels are the contact's tags; a conversation-level label would need an API.
- Set `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` / `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` in EAS and in the admin panel.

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
