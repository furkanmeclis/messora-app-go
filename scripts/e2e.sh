#!/usr/bin/env bash
# Browser end-to-end tests on a throw-away stack.
#
# Starts a separate Compose project (so a local demo installation is never
# touched) with a mail catcher (docker-compose.e2e.yml), creates the platform
# admin, runs Playwright and tears the stack down again (keep it with
# KEEP_STACK=1).
#
# Host routing (docs/PHASE-17.md §5.14): the shared app host, where every
# company works and sign-up happens, is http://app.e2e.localhost:$PORT; the
# admin panel http://admin.e2e.localhost:$PORT. Kurumsal companies also
# answer at their own address: tenant #1 at http://localhost:$PORT and
# http://default.e2e.localhost:$PORT, a second company ("beta") at
# http://beta.e2e.localhost:$PORT for tenant-hosts.spec.ts (Chromium
# resolves *.localhost to the loopback address; Caddy, EDGE_MODE=proxy,
# serves every host).
#
#   scripts/e2e.sh            # port 8090
#   E2E_PORT=9000 scripts/e2e.sh
#   scripts/e2e.sh billing.spec.ts   # arguments go to Playwright
#   scripts/e2e.sh $(scripts/e2e-shard.sh 1 6)   # the specs of one CI shard
#
# Images: by default they are tagged by a hash of their build inputs
# (MESSORA_VERSION=e2e-<hash>) and built only when no image with that tag
# exists, so a second run on unchanged sources starts the stack straight
# away; BuildKit's layer cache makes a rebuild after a change quick. The
# images stay after the run (KEEP_IMAGES=1, the default); KEEP_IMAGES=0
# removes them. Only the newest few e2e-<hash> tags are kept. E2E_BUILD
# chooses: auto (the default), always, or never (the images must exist, as
# in CI, where one job builds them for every shard). A MESSORA_VERSION set by
# the caller names images that are not the script's own: auto builds them
# every time and they are never removed.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
PORT="${E2E_PORT:-8090}"
PROJECT="${E2E_PROJECT:-messora-e2e}"
export HTTP_PORT="$PORT" HTTPS_PORT="$((PORT + 363))" PUBLIC_APP_URL="http://localhost:$PORT" SITE_ADDRESS=":80"
export TENANT_BASE_DOMAIN="${E2E_BASE_DOMAIN:-e2e.localhost}" MAILPIT_HTTP_PORT="${E2E_MAILPIT_PORT:-$((PORT + 7))}" EDGE_MODE=proxy
# The fake PayTR's payment page (card-payments.spec.ts), opened by the browser.
export FAKE_PAYTR_PORT="${E2E_PAYTR_PORT:-$((PORT + 9))}"
ADMIN_EMAIL="pat@example.com"
ADMIN_PASSWORD="Platform-keeper-$PROJECT-x" # gitleaks:allow (throw-away test stack)
# More platform admins with the same password (admin-helper-N@example.com):
# a TOTP code works once, so the specs take turns instead of waiting for the
# next 30-second code (signInAdmin in apps/web/e2e/platform.ts).
ADMIN_HELPERS=5
# The hash of everything the images are built from (the build contexts as
# their .dockerignore files see them, tracked and untracked files alike):
# equal sources give equal tags, so parallel runs of the same tree share
# their images and a changed tree never tests a stale build.
source_hash() {
  git -C "$ROOT" ls-files -z -c -o --exclude-standard -- \
    apps/backend/go.mod apps/backend/go.sum apps/backend/Dockerfile apps/backend/.dockerignore \
    apps/backend/cmd apps/backend/internal apps/backend/migrations apps/backend/status \
    apps/web apps/docs deployments/caddy deployments/backup \
    ':(exclude)*_test.go' ':(exclude)apps/backend/internal/testutil' |
    while IFS= read -r -d '' f; do [ -f "$ROOT/$f" ] && printf '%s\n' "$f"; done |
    LC_ALL=C sort -u > "$HASH_LIST"
  # shellcheck disable=SC2094 # both read the list
  git -C "$ROOT" hash-object --stdin-paths < "$HASH_LIST" | paste "$HASH_LIST" - |
    { if command -v sha256sum >/dev/null; then sha256sum; else shasum -a 256; fi; } | cut -c1-12
}
OWN_IMAGES=0
BUILD="${E2E_BUILD:-auto}"
case "$BUILD" in auto | always | never) ;; *) echo "E2E_BUILD must be auto, always or never" >&2; exit 2 ;; esac
if [ -z "${MESSORA_VERSION:-}" ]; then
  OWN_IMAGES=1
  HASH_LIST="$(mktemp "${TMPDIR:-/tmp}/messora-e2e-hash.XXXXXX")"
  MESSORA_VERSION="e2e-$(source_hash)"
  rm -f "$HASH_LIST"
elif [ "$BUILD" = auto ]; then
  BUILD=always
fi
export MESSORA_VERSION
# The stack never builds on `up`: the script builds first when it has to.
export MESSORA_INIT_PULL=never
# The AI specs use the scriptable fake provider, which only runs outside
# production (see docs/AI.md).
export APP_ENV="${E2E_APP_ENV:-development}" AI_FAKE_PROVIDER=true
# docker-compose.e2e.yml adds the fake Meta Graph API (Embedded Signup specs).
# The paths are absolute: the script changes into apps/web/ before
# Playwright, and the cleanup trap runs from there.
compose() {
  docker compose -p "$PROJECT" --project-directory "$ROOT" \
    -f "$ROOT/docker-compose.yml" -f "$ROOT/docker-compose.e2e.yml" "$@"
}

# The images this stack builds, with their MESSORA_VERSION tag.
own_images() {
  # Exactly this tag: e2e-<hash> must not match a longer tag.
  compose config --images 2>/dev/null |
    awk -v tag=":$MESSORA_VERSION" 'substr($0, length($0) - length(tag) + 1) == tag' | sort -u || true
}

# Older e2e-<hash> images beyond the newest few. Without -f an image that a
# container (another run) uses stays.
prune_old_images() {
  local repo
  for repo in $(own_images | sed 's/:[^:]*$//'); do
    docker image ls "$repo" --format '{{.CreatedAt}}\t{{.Repository}}:{{.Tag}}' |
      awk -F '\t' -v keep=":$MESSORA_VERSION" '$2 ~ /:e2e-[0-9a-f]+$/ && substr($2, length($2) - length(keep) + 1) != keep' |
      sort -r | tail -n +"${E2E_KEEP_TAGS:-4}" | cut -f2 |
      xargs docker image rm >/dev/null 2>&1 || true
  done
}

# Removes the stack and its volumes on every exit (success, failure and
# Ctrl-C). The images stay unless KEEP_IMAGES=0, and then only the
# script's own (see OWN_IMAGES; pulled images such as postgres stay cached).
# KEEP_STACK=1 keeps all of it.
cleanup() {
  local status=$?
  trap '' INT TERM # a second Ctrl-C must not cut the cleanup short
  if [ "${KEEP_STACK:-0}" = 1 ]; then
    echo "KEEP_STACK=1: Compose project $PROJECT left running" >&2
    exit "$status"
  fi
  local images=""
  if [ "$OWN_IMAGES" = 1 ] && [ "${KEEP_IMAGES:-1}" = 0 ]; then
    images="$(own_images)"
  fi
  if ! compose down -v --remove-orphans >/dev/null 2>&1; then
    echo "warning: could not remove Compose project $PROJECT (docker compose -p $PROJECT down -v)" >&2
  fi
  if [ -n "$images" ]; then
    # shellcheck disable=SC2086 # one image reference per word
    docker image rm $images >/dev/null 2>&1 || true
  elif [ "$OWN_IMAGES" = 1 ]; then
    prune_old_images
  fi
  exit "$status"
}
trap cleanup EXIT
# Signals end the script through the EXIT trap, with the usual exit codes.
trap 'exit 130' INT
trap 'exit 143' TERM

[ -f .env ] || cp .env.example .env
compose down -v --remove-orphans >/dev/null 2>&1 || true
images_present() {
  local img
  local img list
  list="$(own_images)"
  [ -n "$list" ] || return 1
  for img in $list; do docker image inspect "$img" >/dev/null 2>&1 || return 1; done
}
case "$BUILD" in
  always) compose build ;;
  auto) if images_present; then echo "images $MESSORA_VERSION are up to date"; else compose build; fi ;;
  never) images_present || { echo "E2E_BUILD=never, but the images $MESSORA_VERSION are missing" >&2; exit 1; } ;;
esac
compose up -d --wait --wait-timeout 300

printf '%s\n' "$ADMIN_PASSWORD" |
  compose exec -T messora-api /usr/local/bin/messora admin create --email "$ADMIN_EMAIL" --name "Pat Platform" --password-stdin
for i in $(seq 1 "$ADMIN_HELPERS"); do
  printf '%s\n' "$ADMIN_PASSWORD" |
    compose exec -T messora-api /usr/local/bin/messora admin create --email "admin-helper-$i@example.com" --name "Helper Admin $i" --password-stdin
done
echo "platform admins created"

# The second company of tenant-hosts.spec.ts, as a fixed fixture written
# straight into the platform tables (as the owner): it needs no people, only
# an address. Opening companies through the admin panel and sign-up is
# covered by admin.spec.ts and signup.spec.ts.
# shellcheck disable=SC2016 # expanded inside the container
compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<SQL
INSERT INTO tenants (slug, name) VALUES ('beta', 'Beta E2E') ON CONFLICT (slug) DO NOTHING;
INSERT INTO tenant_domains (tenant_id, hostname, kind, verified_at, is_primary)
SELECT id, 'beta.$TENANT_BASE_DOMAIN', 'subdomain', now(), true FROM tenants WHERE slug = 'beta'
ON CONFLICT (hostname) DO NOTHING;
SQL
echo "second company opened at beta.$TENANT_BASE_DOMAIN"

# The built-in Market extensions (public API, webhooks, AI agents, MCP and
# its packs, the AI assistant), installed in the test companies as an owner
# would install them in the Market: the features that became extensions
# need an installation besides the plan (docs/superpowers/specs/
# 2026-12-13-modules-as-extensions-design.md). Only this throw-away stack
# gets them; a real company installs its extensions itself.
# shellcheck disable=SC2016 # expanded inside the container
compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<SQL
INSERT INTO extension_installations (tenant_id, extension_key, version, language)
SELECT t.id, v.key, v.version, 'en'
FROM tenants t CROSS JOIN extension_versions v
WHERE (t.id = '00000000-0000-0000-0000-000000000001' OR t.slug = 'beta') AND v.runtime = 'builtin' AND v.state = 'live'
ON CONFLICT DO NOTHING;
SQL
echo "built-in extensions installed in the test companies"

# A TL price rate of 1 (a buyer in Türkiye pays the dollar list in TL) and
# the seller with a dollar and a lira account, before the first page opens:
# the API keeps its billing settings for 30 seconds, so a rate or a seller
# that a spec inserts may come too late for its own checkout. Specs never
# write these rows themselves (billing.spec.ts edits the seller through the
# panel, which applies at once).
# shellcheck disable=SC2016 # expanded inside the container
compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<SQL
INSERT INTO try_price_rates (rate, source, valid_from, next_update_on, note)
SELECT 1, 'manual', '2000-01-01T00:00:00Z', '2000-01-16', 'e2e'
WHERE NOT EXISTS (SELECT 1 FROM try_price_rates);
INSERT INTO platform_settings (key, value) VALUES ('billing_seller', '{"company_name": "Messora Teknoloji A.Ş.",
    "tax_office": "Beşiktaş", "tax_number": "9876543210", "address": "Levent, İstanbul", "email": "", "phone": "",
    "website": "", "invoice_note": "", "bank_accounts": [{"bank_name": "Örnek Bank",
    "account_holder": "Messora Teknoloji A.Ş.", "iban": "TR330006100519786457841326", "currency": "USD"},
    {"bank_name": "Örnek Bank", "account_holder": "Messora Teknoloji A.Ş.", "iban": "TR330006100519786457841326",
    "currency": "TRY"}]}')
ON CONFLICT (key) DO NOTHING;
SQL
echo "TL price rate and seller set"

# Specs connect their WhatsApp numbers through the API with a Meta app of
# the company; the platform keeps that off (own_app_enabled), so this
# throw-away stack turns it on.
# shellcheck disable=SC2016 # expanded inside the container
compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<SQL
INSERT INTO platform_settings (key, value) VALUES ('tech_provider', '{"enabled": false, "own_app_enabled": true}')
ON CONFLICT (key) DO UPDATE SET value = platform_settings.value || '{"own_app_enabled": true}';
SQL
echo "connecting with a company's own Meta app allowed"

cd apps/web
export E2E_BASE_URL="http://localhost:$PORT" E2E_PROJECT="$PROJECT" E2E_BASE_DOMAIN="$TENANT_BASE_DOMAIN" \
  E2E_ADMIN_URL="http://admin.$TENANT_BASE_DOMAIN:$PORT" E2E_PLATFORM_URL="http://app.$TENANT_BASE_DOMAIN:$PORT" \
  E2E_PAYTR_URL="http://localhost:$FAKE_PAYTR_PORT" E2E_MAILPIT_URL="http://127.0.0.1:$MAILPIT_HTTP_PORT" E2E_ADMIN_EMAIL="$ADMIN_EMAIL" E2E_ADMIN_PASSWORD="$ADMIN_PASSWORD" E2E_ADMIN_HELPERS="$ADMIN_HELPERS"
npx playwright test "$@"
