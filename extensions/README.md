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
  assets/            logo, cover, screenshots
```

- `key` is the folder name: lowercase letters, digits and dashes; it never changes.
- A published version is immutable: change anything, raise `version` and add a CHANGELOG entry.
- Every text in `extension.yaml` and `privacy.yaml` is a key of `locales/*.json`.
- `permissions` is the complete list of what an installation may do in Messora; the runtime's token gets exactly these scopes.
- Extensions with `runtime: service` have their Go code in `apps/backend/internal/extensions/<key>/`.

| Extension | Kind | Status |
|---|---|---|
| [twenty](twenty/) | integration (CRM) | design |
