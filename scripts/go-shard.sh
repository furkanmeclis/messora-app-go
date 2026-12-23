#!/usr/bin/env bash
# Splits the ./internal/app integration suite (of the Go module in
# apps/backend) into shards, runs one, and
# checks that the shards together ran every test exactly once.
#
#   scripts/go-shard.sh run INDEX TOTAL [JOBS]   # shard INDEX of TOTAL (1-based), with -race and coverage
#   scripts/go-shard.sh check [DIR]       # the manifests in DIR (default apps/backend) cover the suite exactly once
#
# `run` builds the test binary once (race detector, -coverpkg=./internal/...),
# lists its tests (-test.list) and keeps those of its shard: a greedy split by
# the durations in scripts/go-shard-weights.txt (tests not in the file count
# as the default weight), so the split is deterministic for a given list of
# tests. It then checks that its -test.run pattern selects exactly those
# tests (the same matcher runs them), runs them and writes, in apps/backend:
#
#   coverage-app-INDEX.out      coverage profile (merged by make cover-gate)
#   shard-app-INDEX.manifest    "total TOTAL", then "all NAME" for every test of the
#                               suite and "ran NAME" for each test of this shard
#
# With JOBS > 1 the suite is split into TOTAL*JOBS shards and `run` runs the
# JOBS shards of machine INDEX side by side: one binary, a process and
# containers per shard, each with its own profile and manifest. The output of
# a shard is printed when it ends.
#
# `check` reads every shard-app-*.manifest: all must agree on the suite and
# the shard count, every shard 1..TOTAL must be present, and every test must
# be in exactly one shard.
#
# Environment: GO_TEST_TIMEOUT (default 40m), GO_TEST_PARALLEL (default:
# GOMAXPROCS), GO_TEST_ARGS (more test binary flags, such as -test.v),
# MESSORA_LOAD_RECIPIENTS (passed through to the load test).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MOD="$ROOT/apps/backend"
PKG=./internal/app
PKG_DIR="$MOD/internal/app"
WEIGHTS="$ROOT/scripts/go-shard-weights.txt"
DEFAULT_WEIGHT=13

usage() {
  sed -n '2,8p' "$0" >&2
  exit 2
}

# shard_of TOTAL < names: prints "INDEX NAME" for every test. Longest first
# onto the shard with the least work so far (ties: lowest index; names
# sorted, so the result depends only on the list and the weights).
shard_of() {
  awk -v total="$1" -v def="$DEFAULT_WEIGHT" -v wfile="$WEIGHTS" '
    BEGIN {
      while ((getline line < wfile) > 0) {
        if (line ~ /^[[:space:]]*(#|$)/) continue
        split(line, f, /[[:space:]]+/); w[f[1]] = f[2] + 0
      }
    }
    { name[NR] = $0; weight[NR] = ($0 in w) ? w[$0] : def }
    END {
      n = NR
      # Sort by weight (descending), then name: insertion sort, n is small.
      for (i = 1; i <= n; i++) order[i] = i
      for (i = 2; i <= n; i++) {
        k = order[i]; j = i - 1
        while (j >= 1 && (weight[order[j]] < weight[k] || (weight[order[j]] == weight[k] && name[order[j]] > name[k]))) {
          order[j + 1] = order[j]; j--
        }
        order[j + 1] = k
      }
      for (s = 1; s <= total; s++) load[s] = 0
      for (i = 1; i <= n; i++) {
        k = order[i]; best = 1
        for (s = 2; s <= total; s++) if (load[s] < load[best]) best = s
        load[best] += weight[k]
        print best, name[k]
      }
    }'
}

run() {
  local index="$1" total="$2" jobs="${3:-1}"
  [[ "$index" =~ ^[0-9]+$ && "$total" =~ ^[0-9]+$ && "$index" -ge 1 && "$index" -le "$total" ]] || usage
  [[ "$jobs" =~ ^[0-9]+$ && "$jobs" -ge 1 ]] || usage
  # One binary per call, so calls can run side by side (make cover APP_JOBS=n).
  local bin="$MOD/bin/app-shard-$index.test"
  mkdir -p "$MOD/bin"
  (cd "$MOD" && go test -c -race -tags=integration -coverpkg=./internal/... -o "$bin" "$PKG")
  if [ "$jobs" -eq 1 ]; then
    run_shard "$bin" "$index" "$total"
    return
  fi
  local first=$(((index - 1) * jobs + 1)) s i failed=0
  local pids=() logs=()
  for ((s = first; s < first + jobs; s++)); do
    logs+=("$MOD/bin/app-shard-$s.log")
    # A process of its own, so set -e stops it at its first error.
    "$0" run-built "$bin" "$s" "$((total * jobs))" > "$MOD/bin/app-shard-$s.log" 2>&1 &
    pids+=("$!")
  done
  for i in "${!pids[@]}"; do
    wait "${pids[$i]}" || failed=1
    echo "── shard $((first + i)) of $((total * jobs))"
    cat "${logs[$i]}"
  done
  return "$failed"
}

# run_shard BIN INDEX TOTAL runs shard INDEX of TOTAL with the built binary.
run_shard() {
  local bin="$1" index="$2" total="$3"
  local out="$MOD/coverage-app-$index.out" manifest="$MOD/shard-app-$index.manifest"
  rm -f "$out" "$manifest"

  # Every test, example and fuzz target `go test` would run (not benchmarks).
  local all mine
  all="$(cd "$PKG_DIR" && "$bin" -test.list '.*' | grep -E '^(Test|Example|Fuzz)' | LC_ALL=C sort)"
  [ -n "$all" ] || { echo "go-shard: no tests found in $PKG" >&2; exit 1; }
  mine="$(printf '%s\n' "$all" | shard_of "$total" | awk -v i="$index" '$1 == i { print $2 }' | LC_ALL=C sort)"
  {
    echo "total $total"
    printf '%s\n' "$all" | sed 's/^/all /'
    [ -z "$mine" ] || printf '%s\n' "$mine" | sed 's/^/ran /'
  } > "$manifest"
  if [ -z "$mine" ]; then
    echo "go-shard: shard $index/$total has no tests"
    # An empty profile keeps cover-gate's input set complete.
    echo "mode: atomic" > "$out"
    return 0
  fi
  local pattern
  pattern="^($(printf '%s\n' "$mine" | paste -sd '|' -))\$"
  # The pattern must select exactly this shard's tests.
  local selected
  selected="$(cd "$PKG_DIR" && "$bin" -test.list "$pattern" | grep -E '^(Test|Example|Fuzz)' | LC_ALL=C sort)"
  if [ "$selected" != "$mine" ]; then
    echo "go-shard: the -test.run pattern of shard $index/$total does not select exactly its tests" >&2
    diff <(printf '%s\n' "$mine") <(printf '%s\n' "$selected") >&2 || true
    exit 1
  fi
  echo "go-shard: shard $index/$total runs $(printf '%s\n' "$mine" | wc -l | tr -d ' ') of $(printf '%s\n' "$all" | wc -l | tr -d ' ') tests"
  local args=(-test.run "$pattern" -test.count=1 -test.timeout="${GO_TEST_TIMEOUT:-40m}" -test.coverprofile="$out")
  [ -z "${GO_TEST_PARALLEL:-}" ] || args+=(-test.parallel="$GO_TEST_PARALLEL")
  # Extra test binary flags, e.g. GO_TEST_ARGS=-test.v for the durations of go-shard-weights.txt.
  # shellcheck disable=SC2206 # split on purpose
  [ -z "${GO_TEST_ARGS:-}" ] || args+=($GO_TEST_ARGS)
  # go test runs a package's tests in its directory (testdata, relative paths).
  (cd "$PKG_DIR" && "$bin" "${args[@]}")
}

check() {
  local dir="${1:-$MOD}"
  shopt -s nullglob
  local manifests=("$dir"/shard-app-*.manifest)
  [ "${#manifests[@]}" -gt 0 ] || { echo "go-shard: no shard-app-*.manifest in $dir" >&2; exit 1; }
  awk '
    FNR == 1 { files++ }
    $1 == "total" { t = $2; if (total == "") total = t; else if (total != t) { print "shard counts disagree: " total " and " t > "/dev/stderr"; bad = 1 } next }
    $1 == "all"   { all[FILENAME, $2] = 1; suite[$2] = 1; next }
    $1 == "ran"   { ran[$2]++; next }
    END {
      if (files != total) { print "expected " total " shard manifests, found " files > "/dev/stderr"; bad = 1 }
      for (f in all) { split(f, p, SUBSEP); per[p[1]]++ }
      n = 0; for (s in suite) n++
      for (f in per) if (per[f] != n) { print f ": lists " per[f] " of the " n " tests of the suite" > "/dev/stderr"; bad = 1 }
      for (s in suite) {
        if (!(s in ran)) { print "not run by any shard: " s > "/dev/stderr"; bad = 1 }
        else if (ran[s] > 1) { print "run by " ran[s] " shards: " s > "/dev/stderr"; bad = 1 }
      }
      for (s in ran) if (!(s in suite)) { print "run but not in the suite: " s > "/dev/stderr"; bad = 1 }
      if (!bad) printf "go-shard: %d tests, each in exactly one of %d shards\n", n, total
      exit bad
    }' "${manifests[@]}"
}

case "${1:-}" in
  run) [ $# -eq 3 ] || [ $# -eq 4 ] || usage; run "$2" "$3" "${4:-1}" ;;
  run-built) [ $# -eq 4 ] || usage; run_shard "$2" "$3" "$4" ;; # used by run
  check) check "${2:-$MOD}" ;;
  *) usage ;;
esac
