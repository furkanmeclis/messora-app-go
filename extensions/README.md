# Extensions registry

One folder per extension of the Messora Market. The design, the runtime and
the rules are in [docs/EXTENSIONS.md](../docs/EXTENSIONS.md).

```
<key>/
  extension.yaml     manifest (schema/extension.schema.json)
  privacy.yaml       data declaration (schema/privacy.schema.json)
  CHANGELOG.md
  locales/<lang>.json   tr, en required; de, fr, it, es fall back to en
  docs/<lang>/guide.md  what it connects to, where it appears, what it can change
  assets/            icon.svg (≤ 32 KiB, no scripts), cover, screenshots
  content.yaml       content packs only (schema/content.schema.json)
```

- `key` is the folder name: lowercase letters, digits and dashes; it never changes.
- A published version is immutable: change anything, raise `version` and add a CHANGELOG entry.
- Every text in `extension.yaml` and `privacy.yaml` is a key of `locales/*.json`.
- `permissions` is the complete list of what an installation may do in Messora; the runtime's token gets exactly these scopes.
- Extensions with `runtime: service` have their Go code in `apps/backend/internal/extensions/<key>/`.

## Content packs

`kind: content` with `runtime: none` and `content: content.yaml`: ready
items a workspace installs in one step, no code and no connection. Sections:
`tags`, `groups`, `segments` (the segment editor's JSON), `templates`
(created as WhatsApp template **drafts**, never submitted to Meta) and
`automations` (created **disabled**). Texts are `{tr, en, …}` objects
(missing languages fall back to `en`); `"$tag:<id>"` refers to one of the
pack's tags by id. `previews: [automations, templates, tags, segments]` in
`extension.yaml` (opt-in, default none) lets the Market show those items in
full before installing. Details, previews, install and uninstall rules:
[docs/EXTENSIONS.md §12](../docs/EXTENSIONS.md#12-content-packs).

A pack with `bundled: true` is shipped and published by the main app with
the built-ins (`make builtins` copies it; the ready automations
`automation-*`), and an automation may carry `setup` items: values the
member picks after installing (a template, an agent).

## Built-in extensions

`kind: addon` with `runtime: builtin`: modules whose code is the main app's
own (Public API, Webhook, AI agents, MCP with its tool packs, the AI
assistant and the Departmanlar package). The main image is built from `apps/backend` only, so
`make builtins` copies `schema/` and every `runtime: builtin` folder into
`apps/backend/internal/extensions/builtin/registry/` (committed, embedded);
`messora migrate` publishes them live and the `messora-extensions` service
skips them. Run `make builtins` after changing such a folder:
`TestBuiltinCopyIsCurrent` fails on a stale copy. A built-in may `requires`
only other built-ins, and ships all six languages (texts and guide).
Sub-extensions name their main one in `requires` and `package`
(`requires: [mcp]`, `package: mcp`).

## Checks

`make extensions-check` (or `messora-extensions validate <dir>`) validates
every folder; CI runs the same through the Go tests of
`internal/extensions/registry` and `internal/modules/extensions`, and the
image build validates the registry it copies.

| Extension | Kind | Status |
|---|---|---|
| [ecommerce-starter](ecommerce-starter/) | content pack (e-commerce) | 1.1.0, free |
| `automation-*` (11) | bundled content packs: the ready automations (category `automation-recipes`) | 1.0.0, free |
| [woocommerce](woocommerce/) | integration (e-commerce) with its own automation pack | 1.0.0, free (not published yet) |
| [twenty](twenty/) | integration (CRM) | design (not published: no runtime yet) |
| [public-api](public-api/), [webhooks](webhooks/), [ai-agents](ai-agents/) | built-in add-ons | 1.0.0 |
| [mcp](mcp/) and its packs (`mcp-*`), [Ora, the assistant](ai-assistant/) | built-in add-ons, the MCP package | 1.0.1, 1.1.0 |
| [departments](departments/) with [departments-tickets](departments-tickets/), [departments-notes](departments-notes/), [departments-sla](departments-sla/) (and the MCP packs [mcp-departments](mcp-departments/), [mcp-tickets](mcp-tickets/)) | built-in add-ons, the Departmanlar package | 1.0.0, free |
