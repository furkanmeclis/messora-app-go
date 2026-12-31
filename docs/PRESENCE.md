# Member status

Available, busy, on a break or offline. It is the core's
(`internal/modules/presence`): the panel (the person at the bottom of the
sidebar) and the app (the dot at the top of the inbox) show and change it with
or without the Departmanlar extension. Colleagues see it where they choose
somebody: handing conversations over, asking through Ora.

## It follows real use

- **Whoever uses the panel or the app is not offline.** Without a choice of
  their own they are available (`auto: true`).
- **Ten minutes without activity is offline** for the others.
- **A break or busy the member chose is theirs.** It survives an absence: they
  show as offline meanwhile and have it again when they come back, unless the
  time they named for its end has passed.
- **Offline can be chosen too.** It lasts until they were away for ten minutes
  or signed in again.

`current_member_status(user)` (migration 00490) says it in the database, from
`member_status` and the last activity of the member's sessions and devices.
`identity` tells the module about use at most once a minute per session
(`SetSeen`); support sessions count for nobody.

There is no history and no report of working time. `member_status` keeps one
row per member: the status, what they chose (`chosen`, `chosen_back_at`) and
whether it was set by itself.

## With Departments

The rules of automatic assignment are the same: conversations go to members
whose **stored** status is available. What is new is who has one: a member who
never chose gets it when they use the panel or the app, and one the sweep
marked offline is available again when they return. The extension adds, through
`presence.OnChange`, its own status history with the leads' report,
`presence.updated` on its departments' channels, and the drain of the waiting
conversations (docs/DEPARTMENTS.md).

## API and events

`GET /me/status`, `PUT /me/status`; `GET /colleagues` lists the others with
their status now. `presence.updated` goes to the member's own channel.
Mobile apps from before this read the same operations: their button now shows
only where Departments is installed, as before.
