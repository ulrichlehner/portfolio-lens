#!/usr/bin/env bash
# Reads changed file paths, one per line, on standard input and prints "true" when one of them can
# change what the build tests or ships, else "false". Planning files (openspec/) and Markdown files
# outside release/ need no build: no test reads them. release/ ships with the archive, so it needs
# one. No input prints "true", so an unknown change is always built.
# Usage: git diff --name-only origin/main...HEAD | scripts/needs-build.sh
set -euo pipefail

seen=false
while IFS= read -r path; do
  [ -z "${path}" ] && continue
  seen=true
  case "${path}" in
    release/*) echo true; exit 0 ;;
    openspec/* | *.md) ;;
    *) echo true; exit 0 ;;
  esac
done

if [ "${seen}" = true ]; then
  echo false
else
  echo true
fi
