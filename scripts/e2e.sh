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
# Separate image tags per project, so parallel runs never test each other's build.
# Only a tag the script chose itself is its own to delete afterwards: a
# MESSORA_VERSION set by the caller (dev, a release such as 0.13.0) may name
# images that were there before the run.
OWN_IMAGES=0
if [ -z "${MESSORA_VERSION:-}" ]; then
  OWN_IMAGES=1
fi
export MESSORA_VERSION="${MESSORA_VERSION:-$PROJECT}"
# The AI specs use the scriptable fake provider, which only runs outside
# production (see docs/AI.md).
export APP_ENV="${E2E_APP_ENV:-development}" AI_FAKE_PROVIDER=true
# docker-compose.e2e.yml adds the fake Meta Graph API (Embedded Signup specs).
# The paths are absolute: the script changes into frontend/ before
# Playwright, and the cleanup trap runs from there.
compose() {
  docker compose -p "$PROJECT" --project-directory "$ROOT" \
    -f "$ROOT/docker-compose.yml" -f "$ROOT/docker-compose.e2e.yml" "$@"
}

# Removes the stack and its volumes on every exit (success, failure and
# Ctrl-C), and the images this run built when their tag is the script's own
# per-project default (see OWN_IMAGES; pulled images such as postgres stay
# cached). KEEP_STACK=1 keeps all of it.
cleanup() {
  local status=$?
  trap '' INT TERM # a second Ctrl-C must not cut the cleanup short
  if [ "${KEEP_STACK:-0}" = 1 ]; then
    echo "KEEP_STACK=1: Compose project $PROJECT left running" >&2
    exit "$status"
  fi
  local images=""
  if [ "$OWN_IMAGES" = 1 ]; then
    # Exactly this tag: messora-e2e must not match a parallel messora-e2e2.
    images="$(compose config --images 2>/dev/null |
      awk -v tag=":$MESSORA_VERSION" 'substr($0, length($0) - length(tag) + 1) == tag' | sort -u || true)"
  fi
  if ! compose down -v --remove-orphans >/dev/null 2>&1; then
    echo "warning: could not remove Compose project $PROJECT (docker compose -p $PROJECT down -v)" >&2
  fi
  if [ -n "$images" ]; then
    # shellcheck disable=SC2086 # one image reference per word
    docker image rm -f $images >/dev/null 2>&1 || true
  fi
  exit "$status"
}
trap cleanup EXIT
# Signals end the script through the EXIT trap, with the usual exit codes.
trap 'exit 130' INT
trap 'exit 143' TERM

[ -f .env ] || cp .env.example .env
compose down -v --remove-orphans >/dev/null 2>&1 || true
compose up -d --build --wait --wait-timeout 300

printf '%s\n' "$ADMIN_PASSWORD" |
  compose exec -T messora-api /usr/local/bin/messora admin create --email "$ADMIN_EMAIL" --name "Pat Platform" --password-stdin
echo "platform admin created"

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

cd frontend
export E2E_BASE_URL="http://localhost:$PORT" E2E_PROJECT="$PROJECT" E2E_BASE_DOMAIN="$TENANT_BASE_DOMAIN" \
  E2E_ADMIN_URL="http://admin.$TENANT_BASE_DOMAIN:$PORT" E2E_PLATFORM_URL="http://app.$TENANT_BASE_DOMAIN:$PORT" \
  E2E_PAYTR_URL="http://localhost:$FAKE_PAYTR_PORT" E2E_MAILPIT_URL="http://127.0.0.1:$MAILPIT_HTTP_PORT" E2E_ADMIN_EMAIL="$ADMIN_EMAIL" E2E_ADMIN_PASSWORD="$ADMIN_PASSWORD"
npx playwright test "$@"
