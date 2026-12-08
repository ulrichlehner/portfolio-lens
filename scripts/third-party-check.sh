#!/usr/bin/env bash
# Checks that release/THIRD-PARTY.md names exactly the npm and JSR packages that the executable carries: the
# packages in the module graph of job/src/main.ts. Every package must be listed as `name@version` in backticks, and
# every listed package must be in the graph. Prints each mismatch and exits 1 when there is one. Needs deno and jq.
# Usage: scripts/third-party-check.sh [list-file] [deno-info-json]
#   deno-info-json: the output of `deno info --json job/src/main.ts`; without it the script runs deno itself.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
list="${1:-${root}/release/THIRD-PARTY.md}"
info="${2:-}"
status=0

if [ -z "${info}" ]; then
  info="$(mktemp)"
  trap 'rm -f "${info}"' EXIT
  (cd "${root}/job" && deno info --json src/main.ts) > "${info}"
fi

# npm:/name@1.2.3 and https://jsr.io/@scope/name/1.2.3/mod.ts, both as name@version
packages="$(jq -r '
  [.modules[].specifier
   | if test("^npm:/") then capture("^npm:/(?<p>(@[^/]+/)?[^/@]+@[^/_]+)").p
     elif test("^https://jsr.io/") then capture("^https://jsr.io/(?<n>@[^/]+/[^/]+)/(?<v>[^/]+)/") | "\(.n)@\(.v)"
     else empty end]
  | unique | .[]' "${info}")"

if [ -z "${packages}" ]; then
  echo "No npm or JSR packages in the module graph: the list cannot be right" >&2
  exit 1
fi

while IFS= read -r name; do
  if ! grep -qF "\`${name}\`" "${list}"; then
    echo "${name} is not listed in ${list}" >&2
    status=1
  fi
done <<< "${packages}"

while IFS= read -r name; do
  if ! grep -qxF "${name}" <<< "${packages}"; then
    echo "${name} is listed in ${list} but not in the module graph" >&2
    status=1
  fi
done < <(sed -n '/^## Inside the new page$/q;p' "${list}" | grep -oE '`(@[^`/]+/)?[^`/@ ]+@[^`]+`' | tr -d '`')

exit "${status}"
