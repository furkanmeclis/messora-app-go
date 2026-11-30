#!/usr/bin/env bash
# Generates content from the real panel on a throw-away E2E stack: the help
# center screenshots (apps/website/src/assets/help/<lang>/*.webp) and the Meta
# App Review screencasts (MP4, not committed).
#
# The stack is scripts/e2e.sh's (docker-compose.e2e.yml: fake Meta Graph
# API, Mailpit), in a Compose project of its own. Messora is set up as a
# Meta Tech Provider with the fake's app, so "Connect with Meta" (Embedded
# Signup) works without Facebook. The specs live in apps/web/e2e-content
# and never run in the normal E2E suite.
#
#   scripts/content.sh help-screenshots.spec.ts   # make help-screenshots
#   scripts/content.sh meta-review.spec.ts        # make meta-review-videos
#   KEEP_STACK=1 scripts/content.sh …             # keep the stack (and images)
#
# META_REVIEW_OUT names the directory of the videos (default
# apps/web/e2e-content/out/meta-review); ffmpeg converts them to MP4 (FFMPEG=
# another binary). REUSE_STACK=1 runs against a kept stack.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$PWD"
PORT="${CONTENT_PORT:-8590}"
PROJECT="${CONTENT_PROJECT:-messora-e2e-p14}"
export HTTP_PORT="$PORT" HTTPS_PORT="$((PORT + 363))" PUBLIC_APP_URL="http://localhost:$PORT" SITE_ADDRESS=":80"
export TENANT_BASE_DOMAIN="e2e.localhost" MAILPIT_HTTP_PORT="$((PORT + 7))" EDGE_MODE=proxy
export FAKE_PAYTR_PORT="$((PORT + 9))"
ADMIN_EMAIL="pat@example.com"
ADMIN_PASSWORD="Platform-keeper-$PROJECT-x" # gitleaks:allow (throw-away stack)
# The fake Meta's app (FAKE_META_APP_ID) and a secret for its webhooks.
TP_APP_ID="1234"
TP_APP_SECRET="content-tech-provider-app-secret-01" # gitleaks:allow (throw-away stack)
export MESSORA_VERSION="$PROJECT" APP_ENV=development AI_FAKE_PROVIDER=true
compose() { docker compose -p "$PROJECT" -f docker-compose.yml -f docker-compose.e2e.yml "$@"; }

cleanup() {
  if [ "${KEEP_STACK:-0}" = 1 ]; then return; fi
  cd "$ROOT" # the specs run in apps/web/
  compose down -v --remove-orphans >/dev/null 2>&1 || true
  # The images this project built (tagged with the project name).
  docker images --format '{{.Repository}}:{{.Tag}}' | grep ":$PROJECT\$" | xargs -r docker rmi >/dev/null 2>&1 || true
}
trap cleanup EXIT

[ -f .env ] || cp .env.example .env
if [ "${REUSE_STACK:-0}" != 1 ]; then
  compose down -v --remove-orphans >/dev/null 2>&1 || true
  # The platform admin's second factor of an earlier stack (platform-setup.ts).
  rm -f "${TMPDIR:-/tmp}/$PROJECT-platform-admin.json" "${TMPDIR:-/tmp}/$PROJECT-platform-totp-steps.json"
  compose up -d --build --wait --wait-timeout 600
  printf '%s\n' "$ADMIN_PASSWORD" |
    compose exec -T messora-api /usr/local/bin/messora admin create --email "$ADMIN_EMAIL" --name "Pat Platform" --password-stdin
  printf '%s' "$TP_APP_SECRET" |
    compose exec -T messora-api /usr/local/bin/messora tech-provider set -enable -app-id "$TP_APP_ID" \
      -configuration-id 555000111 -app-secret-stdin
fi

[ -d apps/website/node_modules ] || (cd apps/website && npm ci --no-audit --no-fund) # sharp, for the WebP files
cd apps/web
export E2E_BASE_URL="http://app.$TENANT_BASE_DOMAIN:$PORT" E2E_PROJECT="$PROJECT" E2E_BASE_DOMAIN="$TENANT_BASE_DOMAIN" \
  E2E_PLATFORM_URL="http://app.$TENANT_BASE_DOMAIN:$PORT" E2E_MAILPIT_URL="http://127.0.0.1:$MAILPIT_HTTP_PORT" \
  E2E_ADMIN_URL="http://admin.$TENANT_BASE_DOMAIN:$PORT" E2E_ADMIN_EMAIL="$ADMIN_EMAIL" E2E_ADMIN_PASSWORD="$ADMIN_PASSWORD" \
  E2E_TP_APP_SECRET="$TP_APP_SECRET"
npx playwright test -c e2e-content/playwright.config.ts "$@"
