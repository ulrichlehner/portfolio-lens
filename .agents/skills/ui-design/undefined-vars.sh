#!/bin/sh
# Lists CSS custom properties that are used without a fallback but set nowhere (ui-design skill, agent-playbook ADR 0043).
# A browser drops the whole declaration then, without an error: the padding, colour or duration is just missing.
# Set = declared in CSS or a style attribute, registered with @property, or named in quotes in script (setProperty).
# Exits 1 if it finds any. A line that contains a comment with "token-ok" is allowed.
#
#   sh .agents/skills/ui-design/undefined-vars.sh DIR...
#   example: sh .agents/skills/ui-design/undefined-vars.sh src
set -eu
[ $# -gt 0 ] || { sed -n '2,8p' "$0"; exit 2; }

grep -rHnE -e '--[A-Za-z0-9_-]+' "$@" \
  --include='*.css' --include='*.scss' --include='*.less' --include='*.vue' --include='*.svelte' \
  --include='*.astro' --include='*.html' --include='*.liquid' --include='*.js' --include='*.mjs' \
  --include='*.ts' --include='*.jsx' --include='*.tsx' \
  --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=build --exclude-dir=.git 2>/dev/null |
awk '
  {
    line = $0
    # Declared: --x: value, "--x": value, @property --x, or the name in quotes.
    rest = line
    while (match(rest, /--[A-Za-z0-9_-]+/)) {
      name = substr(rest, RSTART, RLENGTH)
      before = RSTART > 1 ? substr(rest, 1, RSTART - 1) : ""
      after = substr(rest, RSTART + RLENGTH)
      quoted = before ~ /["\047`]$/ && after ~ /^["\047`]/
      if (before !~ /[A-Za-z0-9_-]$/ && (after ~ /^["\047`]?[ \t]*:/ || quoted || before ~ /@property[ \t]+$/)) set[name] = 1
      # A name built at run time (--font-{{ x }}, --col-${i}) sets every name with that start.
      if (after ~ /^(\{\{|\$\{)/) starts[name] = 1
      rest = after
    }
    if (line ~ /token-ok/) next
    # Used without a fallback: var(--x).
    rest = line
    while (match(rest, /var\([ \t]*--[A-Za-z0-9_-]+[ \t]*\)/)) {
      name = substr(rest, RSTART, RLENGTH); gsub(/var\(|[ \t)]/, "", name)
      n++; used[n] = name
      if (match(line, /^[^:]+:[0-9]+:/)) at[n] = substr(line, 1, RLENGTH - 1)
      rest = substr(rest, index(rest, name) + length(name))
    }
  }
  END {
    for (i = 1; i <= n; i++) {
      ok = used[i] in set
      for (s in starts) if (index(used[i], s) == 1) ok = 1
      if (!ok) { print at[i] ": " used[i] " is not set anywhere"; found = 1 }
    }
    if (!found) print "undefined-vars: every custom property in use is set."
    exit found
  }'
