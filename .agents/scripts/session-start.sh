#!/bin/sh
# Session start (AGENTS.md rule 12): tidy git, then tell the agent once what the user should know or do:
# a new playbook version, an update PR to merge, open "Needs you" items, an update due, pending migrations.
# Claude Code runs it as a SessionStart hook; its output reaches the agent. Other harnesses run it by rule.
# Prints nothing when there is nothing to do.
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || true
sh .agents/skills/git-hygiene/tidy.sh --quiet 2>/dev/null || true

gitdir="$(git rev-parse --git-dir 2>/dev/null || echo .git)"
lockfile=.agents/playbook.lock

# First session after an update: say it once.
now="$(awk '$1=="version" {print $2}' "$lockfile" 2>/dev/null || true)"
seen="$(sed -n 1p "$gitdir/agent-playbook-seen" 2>/dev/null || true)"
if [ -n "$now" ] && [ "$now" != "$seen" ]; then
  if [ -n "$seen" ]; then
    echo "Playbook: now on $now (was $seen). Tell the user once, in one line, with the release notes link:"
    echo "https://github.com/ulrichlehner/agent-playbook/releases/tag/v$now"
  fi
  printf '%s\n' "$now" > "$gitdir/agent-playbook-seen" 2>/dev/null || true
fi

# Bot PRs that wait for the user: the playbook update, release PRs, major Dependabot updates,
# and minor ones that did not auto-merge (a failed check).
if command -v gh >/dev/null 2>&1; then
  prs="$( { gh pr list --state open --author app/github-actions --json title,url --jq '.[] | "- \(.title): \(.url)"'
            gh pr list --state open --author app/dependabot --json title,url --jq '.[] | "- \(.title): \(.url)"'; } 2>/dev/null | head -n 5 || true)"
  if [ -n "$prs" ]; then
    echo "PRs that wait for the user (merge, or fix a failed check first). Remind the user once, one line each:"
    printf '%s\n' "$prs"
  fi
fi

# Open "Needs you" items in STATUS.md: remind the user once per session.
needs="$(sed -n '/^## Needs you/,/^## /p' .agents/STATUS.md 2>/dev/null | grep '^- ' | grep -v '(nothing)' || true)"
if [ -n "$needs" ]; then
  echo "Needs you (from .agents/STATUS.md). Remind the user once, one line each, unless done:"
  printf '%s\n' "$needs"
fi

# CI checks that run on PRs but are not required: a PR could merge while they are red (once a day).
missing="$(sh .agents/scripts/required-checks.sh --daily 2>/dev/null | paste -sd, - || true)"
[ -n "$missing" ] && echo "CI checks not required, so a PR can merge while they fail: $missing. Tell the user once: run ./agent github-setup (it asks before it changes anything)."

# Version line only when an update or a migration is due (GitHub is asked at most once a day).
sh .agents/scripts/playbook-version.sh --outdated 2>/dev/null || true

pending="$(sh .agents/skills/migrate/migrate.sh 2>/dev/null || true)"
[ -n "$pending" ] || exit 0
n="$(printf '%s\n' "$pending" | grep -c .)"
echo "Playbook: $n migration(s) pending after an update:"
for f in $pending; do
  impact="$(sed -n '2,8s/^breaking: //p' "$f" | head -n 1)"
  printf -- '- %s %s%s\n' "$(sed -n '2,8s/^id: //p' "$f" | head -n 1)" "$(sed -n '2,8s/^title: //p' "$f" | head -n 1)" \
    "${impact:+  [BREAKING: $impact]}"
done
echo "In your first answer, before other work, offer to apply them (migrate skill) with clickable options:"
echo "\"Apply now (recommended)\" and \"Later\". One line on what they change. Apply them in their own branch and PR."
if sh .agents/skills/migrate/migrate.sh --breaking 2>/dev/null | grep -q .; then
  echo "BREAKING migrations change what users of this project see or do. Never apply one silently or together with others."
  echo "For each: explain the impact in plain words, show a preview before applying, and offer"
  echo "\"Preview first (recommended)\", \"Apply now\", \"Later\". Apply it in its own PR; track it in Needs you until merged."
fi
