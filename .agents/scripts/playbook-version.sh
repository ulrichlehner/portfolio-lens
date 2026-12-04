#!/bin/sh
# Installed agent-playbook version, the latest release, and pending migrations, in one line.
#
#   sh .agents/scripts/playbook-version.sh            e.g. "agent-playbook 0.17.0 (latest 0.19.0, 3 migrations pending)"
#   sh .agents/scripts/playbook-version.sh --outdated  print only when an update or a migration is due;
#                                                      asks GitHub at most once a day (session start)
# Needs only curl. Offline: the latest release shows as unknown.
set -eu
repo="ulrichlehner/agent-playbook"
mode="${1:-}"
installed="$(awk '$1=="version" {print $2}' .agents/playbook.lock 2>/dev/null || true)"
pending="$(sh .agents/skills/migrate/migrate.sh 2>/dev/null | grep -c . || true)"

latest=""
stamp="$(git rev-parse --git-dir 2>/dev/null || echo .git)/agent-playbook-checked"
today="$(date +%Y-%m-%d)"
if [ "$mode" != --outdated ] || [ "$(sed -n 1p "$stamp" 2>/dev/null)" != "$today" ]; then
  latest="$(curl -fsSL --max-time 5 "https://api.github.com/repos/$repo/releases/latest" 2>/dev/null \
    | sed -n 's/.*"tag_name": *"v\{0,1\}\([^"]*\)".*/\1/p' | head -n 1 || true)"
  [ "$mode" = --outdated ] && [ -n "$latest" ] && printf '%s\n' "$today" > "$stamp" 2>/dev/null || true
fi

newer=0
case "$installed" in [0-9]*) ;; *) [ -n "$latest" ] && newer=1 ;; esac  # old installs may record a ref like "main"
if [ -n "$latest" ] && [ "$latest" != "$installed" ] \
  && [ "$(printf '%s\n%s\n' "$installed" "$latest" | sort -t. -k1,1n -k2,2n -k3,3n | tail -n 1)" = "$latest" ]; then
  newer=1
fi
[ "$mode" = --outdated ] && [ "$newer" -eq 0 ] && [ "$pending" -eq 0 ] && exit 0

if [ -z "$latest" ]; then state="latest unknown"
elif [ "$newer" -eq 1 ]; then state="latest $latest, update with ./agent update"
else state="latest"; fi
breaking="$(sh .agents/skills/migrate/migrate.sh --breaking 2>/dev/null | grep -c . || true)"
case "$pending" in 0) mig="no migrations pending" ;; 1) mig="1 migration pending" ;; *) mig="$pending migrations pending" ;; esac
[ "${breaking:-0}" -gt 0 ] && mig="$mig, $breaking breaking"
printf 'agent-playbook %s (%s, %s)\n' "${installed:-not installed}" "$state" "$mig"
