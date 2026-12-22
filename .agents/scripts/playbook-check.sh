#!/bin/sh
# Fails when a playbook-managed file was edited by hand (ADR 0028). Managed files are listed in .agents/playbook.lock.
set -eu
lock=.agents/playbook.lock
[ -f "$lock" ] || exit 0
sha() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
# The project's own part of AGENTS.md loads in every session too. Past 1500 tokens (bytes / 4), say so and name the
# largest sections: detail belongs in a project skill, which loads only on use. A warning, never a failure.
if [ -f AGENTS.md ]; then
  own="$(awk '/agent-playbook:start/ { exit } { print }' AGENTS.md)"
  owntok=$(( ($(printf '%s' "$own" | wc -c) + 3) / 4 ))
  if [ "$owntok" -gt 1500 ]; then
    msg="AGENTS.md: the project's own part is about $owntok tokens in every session (aim for 1500). Move detail into project skills (.agents/skills/<name>/). Largest sections: $(printf '%s\n' "$own" | awk '
      /^## / { if (h != "") printf "%d\t%s\n", (n + 3) / 4, h; h = substr($0, 4); n = 0; next } { n += length($0) + 1 }
      END { if (h != "") printf "%d\t%s\n", (n + 3) / 4, h }' | sort -rn | head -n 3 | awk -F '\t' '{ printf "%s%s (%s)", (NR > 1 ? ", " : ""), $2, $1 }')."
    if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::warning file=AGENTS.md::$msg"; else echo "$msg"; fi
  fi
fi
edited=""
while read -r sum path; do
  [ "${#sum}" -eq 64 ] || continue   # state lines: version, harness, guide, news, steps ...
  [ -f "$path" ] && [ "$(sha "$path")" != "$sum" ] && edited="$edited $path"
done < "$lock"
[ -z "$edited" ] && exit 0
echo "These files belong to the agent playbook and are replaced on the next update:"
for f in $edited; do echo "  - $f"; done
echo "Put project rules above the playbook block in AGENTS.md, or in your own skill in .agents/skills/<name>/."
echo "Undo the edit (git checkout -- <file>). If the playbook is wrong there, report it: retro skill, .agents/scripts/upstream-report.sh."
exit 1
