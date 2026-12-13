# Platform admin cleanup and tenant home redesign — design sketch

Date: 2026-12-13 · Status: queued as item **3b**, after the search/MCP/assistant
coverage plan and before the departments module. Finish the design with the
owner (brainstorming, with mockups) before writing the plan.

## Owner's request (2026-12-13)

1. **Platform admin, A to Z.** The admin panel is "çok karmakarışık". Review
   every page and put everything where it belongs: navigation, grouping,
   naming, duplicated or orphaned pages, consistent lists/filters/actions.
2. **Tenant home (`/`, "Genel bakış") redesign.** Today it is a stack of
   blocks: 2FA banner, sector recommendations, ten equal stat tiles, a red
   warnings box (e.g. token expiry), "Meta'dan gelenler", campaigns table.
   The owner finds it messy, unprioritised and not innovative. Errors and
   warnings in particular feel noisy.

## First thoughts (author's proposals, to confirm with mockups)

- Admin: start with an inventory (every route, what it does, who uses it,
  how often), then a new information architecture (e.g. Customers, Revenue,
  Messaging health, Support, Content/Market, System), merge duplicates,
  one list/detail pattern everywhere. Admin MCP (PR #143) tools map to the
  same sections.
- Home: one "what needs you now" column ranked by urgency (unassigned chats,
  failing campaigns, expiring tokens) with a single action each; a compact
  KPI strip with trends instead of ten zero tiles; setup and recommendation
  cards collapse once done or dismissed; warnings grouped by severity with
  "resolve" links; empty states that teach. Same data on mobile home.
- Tiles that are zero and irrelevant are hidden, not shown as "0".

## Open for brainstorming

1. Who uses the admin daily (only the owner, or support staff too)?
2. Home: role-specific (agent vs owner) or one layout for all?
3. Any product the owner likes as a reference for the home screen?
