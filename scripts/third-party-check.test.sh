#!/usr/bin/env bash
# Tests scripts/third-party-check.sh with synthetic jar names.
# Usage: bash scripts/third-party-check.test.sh
set -euo pipefail

check="$(cd "$(dirname "$0")" && pwd)/third-party-check.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "${tmp}"' EXIT
failures=0

run() { # expected-status description
  local expected="$1" description="$2" actual=0
  bash "${check}" "${tmp}/lib" "${tmp}/list.md" 2> "${tmp}/err" || actual=$?
  if [ "${actual}" -eq "${expected}" ]; then
    echo "ok   ${description}"
  else
    echo "FAIL ${description}: exit ${actual}, expected ${expected}" >&2
    cat "${tmp}/err" >&2
    failures=$((failures + 1))
  fi
}

mkdir -p "${tmp}/lib"
: > "${tmp}/lib/a-1.0.jar"
: > "${tmp}/lib/b-2.0.jar"

printf '| `a-1.0.jar` | A | MIT |\n| `b-2.0.jar` | B | MIT |\n' > "${tmp}/list.md"
run 0 "all jars listed"

printf '| `a-1.0.jar` | A | MIT |\n| `b-1.0.jar` | B | MIT |\n' > "${tmp}/list.md"
run 1 "updated jar not listed"
grep -q 'b-2.0.jar is not listed' "${tmp}/err" || { echo "FAIL missing jar not named" >&2; failures=$((failures + 1)); }
grep -q 'b-1.0.jar is listed' "${tmp}/err" || { echo "FAIL stale entry not named" >&2; failures=$((failures + 1)); }

rm "${tmp}"/lib/*.jar
run 1 "no jars built"

[ "${failures}" -eq 0 ] || exit 1
