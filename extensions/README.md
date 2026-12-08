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

## Checks

`make extensions-check` (or `messora-extensions validate <dir>`) validates
every folder; CI runs the same through the Go tests of
`internal/extensions/registry` and `internal/modules/extensions`, and the
image build validates the registry it copies.

| Extension | Kind | Status |
|---|---|---|
| [ecommerce-starter](ecommerce-starter/) | content pack (e-commerce) | 1.1.0, free |
| [woocommerce](woocommerce/) | integration (e-commerce) with its own automation pack | 1.0.0, free (not published yet) |
| [twenty](twenty/) | integration (CRM) | design (not published: no runtime yet) |
