#!/usr/bin/env bash
# Tests scripts/third-party-check.sh with a synthetic `deno info --json` output (no deno, no network).
# Usage: bash scripts/third-party-check.test.sh
set -euo pipefail

check="$(cd "$(dirname "$0")" && pwd)/third-party-check.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "${tmp}"' EXIT
failures=0

run() { # expected-status description
  local expected="$1" description="$2" actual=0
  bash "${check}" "${tmp}/list.md" "${tmp}/info.json" 2> "${tmp}/err" || actual=$?
  if [ "${actual}" -eq "${expected}" ]; then
    echo "ok   ${description}"
  else
    echo "FAIL ${description}: exit ${actual}, expected ${expected}" >&2
    cat "${tmp}/err" >&2
    failures=$((failures + 1))
  fi
}

expect_message() { # pattern description
  grep -q "$1" "${tmp}/err" || { echo "FAIL $2" >&2; failures=$((failures + 1)); }
}

cat > "${tmp}/info.json" <<'JSON'
{"modules":[
  {"specifier":"file:///job/src/main.ts"},
  {"specifier":"node:fs"},
  {"specifier":"npm:/a-lib@1.0.0"},
  {"specifier":"npm:/@scope/b-lib@2.0.0"},
  {"specifier":"https://jsr.io/@std/c/3.0.0/mod.ts"},
  {"specifier":"https://jsr.io/@std/c/3.0.0/other.ts"}
]}
JSON

printf '| `a-lib@1.0.0` | A | MIT |\n| `@scope/b-lib@2.0.0` | B | MIT |\n| `@std/c@3.0.0` | C | MIT |\n\n## Inside the new page\n\n| `d3-scale@4` | D3 | ISC |\n' > "${tmp}/list.md"
run 0 "all packages listed"

printf '| `a-lib@1.0.0` | A | MIT |\n| `@scope/b-lib@1.0.0` | B | MIT |\n| `@std/c@3.0.0` | C | MIT |\n' > "${tmp}/list.md"
run 1 "updated package not listed"
expect_message '@scope/b-lib@2.0.0 is not listed' "missing package not named"
expect_message '@scope/b-lib@1.0.0 is listed' "stale entry not named"

printf '| `a-lib@1.0.0` | A | MIT |\n| `@scope/b-lib@2.0.0` | B | MIT |\n' > "${tmp}/list.md"
run 1 "JSR package not listed"
expect_message '@std/c@3.0.0 is not listed' "missing JSR package not named"

printf '{"modules":[{"specifier":"file:///job/src/main.ts"}]}' > "${tmp}/info.json"
run 1 "no packages in the graph"

[ "${failures}" -eq 0 ] || exit 1
