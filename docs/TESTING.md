# Testing

How the test suites are laid out, how to run them fast locally, and how CI
splits them.

## Go

| Command | What runs |
| --- | --- |
| `make test` | unit tests, race detector |
| `make test-integration` | unit + integration tests against real PostgreSQL 18 and Redis 8 (testcontainers, needs Docker) |
| `make cover` | the CI run: integration tests with the race detector and coverage, then the coverage gate (`COVERAGE_MIN`) |
| `make load-test` | the campaign load criterion at full size (`LOAD_RECIPIENTS`, default 100,000), no race detector |

### The integration harness (`apps/backend/internal/testutil`)

One PostgreSQL and one Redis container serve a whole test binary. They start
on the first test that needs them and stop when the binary exits
(`testutil.Main` in each package's `TestMain`; otherwise the testcontainers
reaper removes them).

- **PostgreSQL.** The migrations run once per binary into a template
  database. Every `testutil.TenantDB(t)` and `testutil.MigratedPostgres(t)`
  is a `CREATE DATABASE … TEMPLATE` copy of it, which takes about 0.15 s
  instead of a container start plus every migration (about 5 s). The copy is
  dropped when the test ends. The service roles (`messora_app`,
  `messora_system`, `messora_platform`) belong to the cluster. The
  template's migration creates them once and gives them their test
  passwords, so every copy shares them, as the databases of one installation
  would.
- **Tests that run the migrations themselves** (up, down, from an older
  version) use `testutil.Postgres(t)`. It still starts a container of its own:
  the down sections revoke the roles' grants across the cluster, and that
  must not reach other tests' databases.
- **Redis.** Each `testutil.Redis(t)` call gets a logical database of its
  own (the shared server has 1,024), flushed before the test sees it and
  again when it ends.

### Why the app tests are not `t.Parallel()`

Within one process, the tests of `./internal/app` share state that the
harness cannot separate. Every test database has the same tenant #1 ID, and
these are keyed by tenant ID or set once per process:

- `consent`'s settings cache and `campaigns`' analytics-settings cache;
- `consent.ObserveOptOuts`, which the services set at start-up;
- `alerts.SetDefault`, which `mountAPI` sets.

A trial run with `t.Parallel()` found a data race on the opt-out observer.
It also found a rate-limit check that missed its limit on a loaded machine.
So the parallelism comes from processes instead. CI runs the app tests
on six machines, three shards side by side on each, and `make cover APP_SHARDS=18 APP_JOBS=3` runs shards side by
side locally. Each shard is its own binary with its own containers. Making
those caches per service would allow `t.Parallel()` later.

Every test builds its own API server. What the server derives from the
embedded OpenAPI spec (checked routes, MCP tools, public documents) is built
once per process (`internal/app/contract.go`): under the race detector it
takes more than ten seconds, most of a test's time before. Keep per-server
work that depends on nothing but the binary out of `mountAPI`.

### Shards and the coverage gate

CI runs the Go suite as seven jobs:

- `rest`: every package except `./internal/app`, in one `go test`.
- `app 1/6` to `app 6/6`: `./internal/app`, split by `scripts/go-shard.sh`
  into eighteen shards. Each job runs three of them side by side (`JOBS=3`), from
  one binary, with a process and containers per shard.

`scripts/go-shard.sh run INDEX TOTAL` builds the race-instrumented test
binary once. It lists the tests and assigns them to shards greedily, longest
first, using the durations in `scripts/go-shard-weights.txt`. Tests missing
from that file count as the default weight. The split is therefore
deterministic for a given list of tests. Before running, the script checks
that its `-test.run` pattern selects exactly its own tests. It writes
`coverage-app-INDEX.out` and `shard-app-INDEX.manifest` (the suite plus the
tests this shard ran) into `apps/backend`, where `go tool cover` reads them.

`make cover-gate` (the `go-coverage` job) runs `scripts/go-shard.sh check`.
The check fails unless every shard 1..TOTAL is present and every test ran in
exactly one shard. The gate then merges `coverage-rest.out` with every
`coverage-app-*.out` and enforces `COVERAGE_MIN`.

Locally, `make cover` runs a single app shard (`APP_SHARDS=1`).
`make cover APP_SHARDS=18` reproduces the CI split, and `APP_JOBS=3` runs three
shards at a time.
To run a single CI shard:

```bash
make cover-shard SHARD=app INDEX=2 TOTAL=6 JOBS=3
```

When the shards drift out of balance, refresh the weights: run CI once with
`GO_TEST_ARGS: -test.v` in the workflow's `env`, download the logs of the app
jobs and put their `--- PASS: TestX (12.34s)` lines through:

```bash
cat *.log | grep -oE -e '--- (PASS|SKIP): Test[A-Za-z0-9_]+ \([0-9.]+s\)' | awk '{gsub(/[()s]/,"",$4); print $3, int($4+0.5)}' | sort -u > scripts/go-shard-weights.txt
```

The first test of each shard also starts the containers; give it an ordinary
weight.

### The load test

The 100,000-recipient criterion takes about a quarter of an hour. It runs
nightly, on release tags and on demand (`.github/workflows/load.yml`, with
an optional recipient count). Every CI run still covers the same test with
10,000 recipients and the race detector in its app shard
(`COVER_LOAD_RECIPIENTS`).

## Browser end-to-end tests (Playwright)

`scripts/e2e.sh` starts a throw-away Compose project, creates the platform
admin, runs Playwright and removes the project and its volumes again.
Arguments go to Playwright:

```bash
scripts/e2e.sh                          # everything, port 8090
scripts/e2e.sh billing.spec.ts          # one spec
scripts/e2e.sh $(scripts/e2e-shard.sh 2 6)   # one CI shard
E2E_PROJECT=messora-e2e-me E2E_PORT=8790 scripts/e2e.sh   # a second stack beside the first
```

**Images are reused.** The script tags the images with a hash of their build
inputs (`MESSORA_VERSION=e2e-<hash>`: the Go sources, the frontend, the edge
and backup images, without Go tests). It builds only when no image with that
tag exists. A second run on unchanged sources therefore starts the stack
without building, and runs on the same tree share their images. After a
change, BuildKit's layer cache keeps the rebuild short.

| Variable | Default | Effect |
| --- | --- | --- |
| `KEEP_IMAGES` | `1` | `0` removes the run's own images afterwards |
| `KEEP_STACK` | `0` | `1` leaves the project running (for debugging) |
| `E2E_BUILD` | `auto` | `always` rebuilds; `never` requires the images to exist (CI) |
| `E2E_KEEP_TAGS` | `4` | how many older `e2e-<hash>` tags stay; older unused ones are removed |
| `MESSORA_VERSION` | (the hash) | use images with this tag instead; `auto` then always builds them, and they are never removed |

`identity.spec.ts` creates the users that every other spec signs in with,
and it is a project dependency of the others: Playwright runs it first in
every shard, so each shard works on its own stack.

**Shards.** Playwright's `--shard` counts tests, not seconds, so CI splits the
spec files with `scripts/e2e-shard.sh INDEX TOTAL`: longest first, by the
seconds in `scripts/e2e-shard-weights.txt`. Every spec is in exactly one
shard; a spec without a weight counts as 20 seconds. When the shards drift
apart, add up the durations per file from the job logs
(`✓ … e2e/x.spec.ts:12:1 › … (3.4s)`) and update the file. A spec must not
need another one than `identity.spec.ts`: they may run on different stacks.

**Platform admins.** A TOTP code works once, so one account can sign in only
about twice a minute. `scripts/e2e.sh` creates helper admins, and
`signInAdmin` (`apps/web/e2e/platform.ts`) takes one with an unspent code
instead of waiting. Pass `email` when a spec needs one particular admin.

## CI layout

| Job | Needs | Notes |
| --- | --- | --- |
| Go tests (rest, app 1/6 to 6/6) | none | race detector; build caches (`rest`, `app`) saved by `main`, without what the build did not use |
| Go coverage gate | Go tests | every app test in exactly one shard; merged coverage ≥ `COVERAGE_MIN` |
| Go static | none | golangci-lint with its caches (`LINT_CACHE`) persisted |
| Images (backend, web, rest) | none | builds the images with per-image layer caches, checks that they run as non-root, uploads them as artifacts |
| Image scan | Images | known vulnerabilities (HIGH/CRITICAL with a fix); nothing waits for it but the gate |
| Stack | Images | loads the images; Compose up, restart, worker crash, backup and restore |
| Browser 1/6 to 6/6 | Images | loads the images; a stack per shard; cached Playwright browser |
| Browser report | Browser | merges the shards' blob reports into one HTML report |

### Changes gate

The first job, `changes`, reads the pull request's file list and runs only
the jobs those files need; `CI · every needed job passed` (`ci-ok`) waits
for every job and fails only when one failed or was cancelled, so it is the
check to require for merging. Pushes to `main`, manual runs, a pull request
that touches `.github/**`, `Makefile` or `scripts/**`, one with a file no
area claims and one of 3,000 files or more run everything.

| Area | Paths | Jobs it runs |
| --- | --- | --- |
| backend | `apps/backend/**`, `.squawk.toml` | Go tests + coverage, Go static, migrations, web, website, images + stack + browser |
| openapi | `packages/openapi/**` | Go tests + coverage, Go static (generated code, `docs/API.md`, mobile subset), web, mobile, images + stack + browser |
| packages | `packages/**` (other) | web, images + stack + browser |
| web | `apps/web/**` | web, website (the app's link check), images + stack + browser |
| docs | `apps/docs/**` | API reference, images + stack + browser |
| website | `apps/website/**` | website |
| extensions | `extensions/**` | Go tests + coverage, Go static, images + stack + browser |
| deploy | `deployments/**`, `docker-compose*.yml`, `.env.example`, `.trivyignore.yaml` | images + stack + browser |
| repo docs | `docs/**` | website (the link check reads `docs/`); `docs/API.md` and `docs/ASSISTANT.md` also Go |
| mobile | `apps/mobile/**` | mobile (`mobile-check.yml`, also run by `mobile.yml` before a release); `apps/mobile/openapi.yaml` also Go, `apps/mobile/src/i18n/**` also web |
| meta | root `*.md`, `LICENSE`, `NOTICE`, `.gitignore`, `.gitleaks.toml`, `loadtest/**`, `apps/promo-video/**` | none beyond the repository job |
| ci | `.github/**`, `Makefile`, `scripts/**` | everything |

The repository job (workflows, Dockerfiles, Compose, Caddy, secret scan)
runs on every change. A file that another area's tests read belongs in the
`case` of the `changes` job when a test starts reading it (the Go tests read
`apps/web/src/lib/auth/slug.ts`, for example). CodeQL (`codeql.yml`) does
the same per language on pull requests: Go for `apps/backend/**` and Go
files, JavaScript/TypeScript for the Node apps, `packages/**` and script
files, all three for `.github/**`; `main` and the weekly run analyse all
three.

A newer push to a branch or pull request cancels the run still in progress.
Runs on `main` always finish. Branch runs restore the build caches that
`main` saved.
