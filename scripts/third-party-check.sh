#!/usr/bin/env bash
# Checks that release/THIRD-PARTY.md names exactly the runtime jars of the release archive: every jar
# in the lib directory must be listed, and every listed jar must be in it. Prints each mismatch and
# exits 1 when there is one. Run after "mvn package" (which fills target/lib/).
# Usage: scripts/third-party-check.sh [lib-dir] [list-file]
set -euo pipefail

lib="${1:-target/lib}"
list="${2:-release/THIRD-PARTY.md}"
status=0

if ! compgen -G "${lib}/*.jar" > /dev/null; then
  echo "No jars in ${lib}: run the package step first" >&2
  exit 1
fi

for jar in "${lib}"/*.jar; do
  name="$(basename "${jar}")"
  if ! grep -qF "\`${name}\`" "${list}"; then
    echo "${name} is not listed in ${list}" >&2
    status=1
  fi
done

while IFS= read -r name; do
  if [ ! -f "${lib}/${name}" ]; then
    echo "${name} is listed in ${list} but not in ${lib}" >&2
    status=1
  fi
done < <(grep -oE '`[^`]+\.jar`' "${list}" | tr -d '`')

exit "${status}"
