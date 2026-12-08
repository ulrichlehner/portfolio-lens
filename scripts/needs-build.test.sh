#!/usr/bin/env bash
# Tests for needs-build.sh. Run: bash scripts/needs-build.test.sh
set -uo pipefail

script="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/needs-build.sh"
failed=0
total=0

check() { # name expected input   (input is a printf format, one path per line)
  local actual
  actual=$(printf "$3" | "$script")
  total=$((total + 1))
  if [ "$2" = "$actual" ]; then
    echo "ok   $1"
  else
    echo "FAIL $1: expected [$2] actual [$actual]"
    failed=$((failed + 1))
  fi
}

check "archived change"        false 'openspec/changes/archive/2026-01-01-x/tasks.md\nopenspec/specs/x/spec.md\n'
check "openspec config"        false 'openspec/config.yaml\n'
check "readme and agents"      false 'README.md\nAGENTS.md\n'
check "nested markdown"        false 'docs/notes.md\n'
check "third-party list ships" true  'release/THIRD-PARTY.md\n'
check "job source"             true  'README.md\njob/src/main.ts\n'
check "page source"            true  'web/src/App.svelte\n'
check "schema"                 true  'job/schema/page-data/schema-1.json\n'
check "workflow"               true  '.github/workflows/ci.yml\n'
check "script"                 true  'scripts/dev.sh\n'
check "lock file"              true  'job/deno.lock\n'
check "no input"               true  ''
check "blank lines only"       true  '\n\n'

echo "${total} checks, ${failed} failed"
[ "${failed}" -eq 0 ]
