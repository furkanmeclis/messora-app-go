# Contributing to Messora

Thank you for helping! Messora is a hosted WhatsApp Business Cloud API
platform built as a Go modular monolith with a Next.js panel.

## Ground rules

- **Reliability first.** Message loss and duplicate sends are the worst bugs
  this project can have. Read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
  §6 before touching anything that sends messages.
- **Official APIs only.** No WhatsApp Web, QR-code sessions or unofficial
  libraries.
- **No placeholders.** Do not merge stub endpoints, fake success responses or
  TODOs that stand in for required behaviour.
- **Tests are part of the change.** A feature without tests is not done.
- **Never commit secrets.** `make secrets-scan` must pass.

## Development setup

Requirements: Docker, Go (any version — `GOTOOLCHAIN=auto` fetches the one in
`apps/backend/go.mod`), Node.js 26.

```bash
cp .env.example .env
make up                 # full stack at http://localhost (see HTTP_PORT)
make test               # unit tests
make test-integration   # + real PostgreSQL/Redis via testcontainers
make lint web-lint      # Go and frontend linters
make help               # everything else
```

[docs/TESTING.md](docs/TESTING.md) explains the test harness (one database
container per test binary, a template copy per test), the CI shards and the
coverage gate, and how `scripts/e2e.sh` reuses its images.

After changing SQL in `apps/backend/queries/` or `apps/backend/migrations/`, run `make sqlc` and commit
the generated code.

### Database migrations

- Add a new file `apps/backend/migrations/NNNNN_description.sql`; never edit a migration
  that has been released.
- Provide a working `-- +goose Down` section; the integration tests run
  up → down → up.
- Large tables: create indexes `CONCURRENTLY` in a migration marked
  `-- +goose NO TRANSACTION`.

## Commits and pull requests

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/):

```text
feat(campaigns): add campaign scheduling
fix(worker): prevent duplicate message dispatch
docs(deployment): document docker compose setup
```

Before opening a PR run `make check` (lint, unit tests, vulnerability, license,
migration, Dockerfile and workflow checks) and, if you touched persistence or
queues, `make cover`. CI additionally builds and scans the images and runs the
whole Docker Compose stack end to end (`scripts/stack-smoke.sh`). Describe what changed, why, and how you
tested it. Keep PRs focused; open an issue first for large changes.

## UI components

Components in `apps/web/src/components/ui` are generated with the shadcn CLI
(`npx shadcn@4.23.0 add <name>` inside `apps/web/`). Prefer adding components
that way over hand-writing new primitives, and keep styling on the theme
tokens in `apps/web/src/app/globals.css`.

These are the same on every page, so use them instead of drawing your own:

- `Button` with an icon and a word. Cancel stands left, the main action right.
- `DialogHeader`, `AlertDialogHeader` and `SheetHeader` with `icon` (and
  `tone`); buttons in the matching footer.
- `useConfirm()` before deleting (`deletes: true`, the name of the thing in
  `title`) or stopping something (`destructive: true`).
- `Badge` with `success`, `warning`, `danger`, `info`, `neutral` or `ai` for a
  status, with an icon and a short word; `IconBox` for an icon in its tinted
  box. Green is good, orange waits, red is a problem. Colour is never the only
  sign.
- `Alert` for a notice, `Empty` for a list without content, `ListRow` for a
  row, `FilterChip` for a filter with a count, `PersonAvatar` for a person.

The mobile app's counterparts are in [docs/MOBILE.md](docs/MOBILE.md#ui-kit).

## Code of conduct

Participation is governed by our [Code of Conduct](CODE_OF_CONDUCT.md).
