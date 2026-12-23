#!/usr/bin/env bash
# Splits the browser specs (apps/web/e2e) into shards of about the same
# duration and prints those of one, as file filters for Playwright.
#
#   scripts/e2e-shard.sh INDEX TOTAL     # shard INDEX of TOTAL (1-based)
#
# Playwright's own --shard counts tests, not seconds. This is a greedy split,
# longest first, by the durations in scripts/e2e-shard-weights.txt (a spec
# that is not in the file counts as DEFAULT_WEIGHT), so every spec is in
# exactly one shard and the result depends only on the files and the weights.
# identity.spec.ts is left out: it is a project dependency of the others
# (apps/web/playwright.config.ts), so Playwright runs it first in each shard.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEIGHTS="$ROOT/scripts/e2e-shard-weights.txt"
DEFAULT_WEIGHT=20

INDEX="${1:-}" TOTAL="${2:-}"
if ! [[ "$INDEX" =~ ^[1-9][0-9]*$ && "$TOTAL" =~ ^[1-9][0-9]*$ ]] || [ "$INDEX" -gt "$TOTAL" ]; then
  echo "usage: scripts/e2e-shard.sh INDEX TOTAL" >&2
  exit 2
fi

specs="$(cd "$ROOT/apps/web/e2e" && find . -name '*.spec.ts' ! -path ./identity.spec.ts | sed 's|^\./||')"
[ -n "$specs" ] || { echo "no specs in apps/web/e2e" >&2; exit 1; }

mine="$(printf '%s\n' "$specs" |
  awk -v def="$DEFAULT_WEIGHT" -v wfile="$WEIGHTS" '
    BEGIN { while ((getline line < wfile) > 0) if (line !~ /^[[:space:]]*(#|$)/) { split(line, f, " "); w[f[1]] = f[2] + 0 } }
    { print (($0 in w) ? w[$0] : def), $0 }' |
  LC_ALL=C sort -k1,1nr -k2,2 |
  awk -v total="$TOTAL" -v index_="$INDEX" '
    { best = 1; for (s = 2; s <= total; s++) if (load[s] + 0 < load[best] + 0) best = s
      load[best] += $1; if (best == index_) print $2 }')"
# No filter would run every spec.
[ -n "$mine" ] || { echo "shard $INDEX/$TOTAL has no specs" >&2; exit 1; }
# "/e2e/admin.spec.ts" is not "/e2e/visual-admin.spec.ts": the slash anchors.
printf '%s\n' "$mine" | sed 's|^|/e2e/|'
