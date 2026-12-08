#!/bin/sh
# Session start (AGENTS.md rule 12): tidy git, then tell the agent once what the user should know or do:
# a new playbook version and what it brings, an update PR to merge, upgrade work, open "Needs you" items,
# optional guides to choose or set up, pending migrations. Offers repeat every session until the user decides.
# Claude Code runs it as a SessionStart hook; its output reaches the agent. Other harnesses run it by rule.
# Prints nothing when there is nothing to do.
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || true
sh .agents/skills/git-hygiene/tidy.sh --quiet 2>/dev/null || true

gitdir="$(git rev-parse --git-dir 2>/dev/null || echo .git)"
lockfile=.agents/playbook.lock

# First session in this clone: greet and guide. First session after an update: say what it brings. Once each.
now="$(awk '$1=="version" {print $2}' "$lockfile" 2>/dev/null || true)"
seen="$(sed -n 1p "$gitdir/agent-playbook-seen" 2>/dev/null || true)"
if [ -n "$now" ] && [ "$now" != "$seen" ]; then
  if [ -n "$seen" ]; then
    echo "Playbook: now on $now (was $seen). Tell the user in one line what it brings, with this link:"
    echo "https://github.com/ulrichlehner/agent-playbook/releases/tag/v$now"
  else
    echo "First session here: open with what the playbook does for the user and their next step, max 3 lines."
  fi
  printf '%s\n' "$now" > "$gitdir/agent-playbook-seen" 2>/dev/null || true
fi

# A red default branch: the latest run of a workflow failed there. It hides in merged PRs that all showed green,
# for example when a merge by a bot token started no push workflows. Fix it before other work.
if command -v gh >/dev/null 2>&1; then
  base="$(gh api 'repos/{owner}/{repo}' --jq .default_branch 2>/dev/null || true)"
  red="$([ -z "$base" ] || gh api "repos/{owner}/{repo}/actions/runs?branch=$base&per_page=50" --jq '[.workflow_runs[]
    | select(.status == "completed" and (.event == "push" or .event == "schedule" or .event == "workflow_dispatch"))]
    | group_by(.name) | map(max_by(.created_at)) | .[] | select(.conclusion == "failure")
    | "- \(.name): \(.html_url)"' 2>/dev/null || true)"
  if [ -n "$red" ]; then
    echo "The default branch ($base) is red. Before other work, find the cause in the log, fix it in its own PR"
    echo "(verify skill), and tell the user in one line:"
    printf '%s\n' "$red"
  fi

  # Open PRs with a failed check or a merge conflict, any author: a session that ended red, or CI that turned red later.
  redprs="$(sh .agents/scripts/before-stop.sh --list 2>/dev/null || true)"
  if [ -n "$redprs" ]; then
    echo "Open PRs with a failed check, a conflict or an unanswered review. Fix them first, push, tell the user in one line:"
    printf '%s\n' "$redprs"
  fi

  # Bot PRs that wait for the user: the playbook update and release PRs.
  update="$(gh pr list --state open --head agent-playbook/update --json url --jq '.[0].url // empty' 2>/dev/null || true)"
  # Only the bot's own commit: nobody finished it yet.
  if [ -n "$update" ] && gh pr view "$update" --json body --jq .body 2>/dev/null | grep -qE '^(Workflows|OpenSpec):' \
    && [ "$(gh pr view "$update" --json commits --jq '.commits | length' 2>/dev/null)" = 1 ]; then
    echo "Finish the playbook update PR (it cannot change workflows or refresh OpenSpec itself): on its branch,"
    echo "run ./agent update, commit (chore(deps): ...) and push; that also starts its checks: $update"
  fi
  # GitHub holds their checks until someone with write access approves them: approve them with the user's login.
  held="$(sh .agents/scripts/approve-bot-checks.sh 2>/dev/null || true)"
  if [ -n "$held" ]; then
    echo "Held checks you could not approve. Tell the user: open the PR, click \"Approve workflows to run\":"
    printf '%s\n' "$held"
  fi
  prs="$(gh pr list --state open --author app/github-actions --json title,url --jq '.[] | "- \(.title): \(.url)"' 2>/dev/null | head -n 5 || true)"
  if [ -n "$prs" ]; then
    echo "PRs that wait for the user to merge. Remind once, one line each:"
    printf '%s\n' "$prs"
  fi
  # The playbook's own repo: reports from projects (retro skill, ADR 0058) wait for triage.
  if [ -d kit ] && [ -f install.sh ]; then
    reports="$(gh api -X GET search/issues -f q='repo:{owner}/{repo} is:issue is:open "Reported by an agent"' \
      --jq '.items[] | "- #\(.number) \(.title)"' 2>/dev/null | head -n 5 || true)"
    [ -n "$reports" ] && { echo "Reports from projects. Triage: plan a fix (spec-flow) or close with a reason:"; printf '%s\n' "$reports"; }
  fi
  deps="$(gh pr list --state open --author app/dependabot --json title,url --jq '.[] | "- \(.title): \(.url)"' 2>/dev/null | head -n 5 || true)"
  if [ -n "$deps" ]; then
    echo "Open Dependabot PRs. A major update or a failed check needs upgrade work: do it (maintain skill); the user merges:"
    printf '%s\n' "$deps"
  fi
fi

# Maintenance that is due: security alerts, end of life, slow CI (once a day).
due="$(sh .agents/skills/maintain/due.sh --daily 2>/dev/null || true)"
if [ -n "$due" ]; then
  echo "Maintenance due (maintain skill; slow CI: ci-speed skill). In your first answer, offer \"Fix now (recommended)\" and \"Later\", security first:"
  printf '%s\n' "$due"
fi

# A stale STATUS.md: many merges since it last changed, so its items may be done already.
since="$(git log -1 --format=%H -- .agents/STATUS.md 2>/dev/null || true)"
behind="$([ -z "$since" ] || git rev-list --count "$since..HEAD" 2>/dev/null || echo 0)"
if [ "${behind:-0}" -ge 5 ]; then
  echo ".agents/STATUS.md is stale: $behind commits since it last changed. Refresh it (status skill) in your next change."
fi

# Open "Needs you" items in STATUS.md: remind the user once per session.
needs="$(sed -n '/^## Needs you/,/^## /p' .agents/STATUS.md 2>/dev/null | grep '^- ' | grep -v '(nothing)' || true)"
if [ -n "$needs" ]; then
  echo "Needs you (.agents/STATUS.md). Drop done items; remind the user of the rest once, one line each:"
  printf '%s\n' "$needs"
fi

# GitHub settings that differ from the playbook standard (github-setup --check, at most once a day; the result is
# kept, so every session asks again until the user applies them or dismisses these differences).
cache="$gitdir/agent-playbook-github"
if [ "$(sed -n 1p "$cache" 2>/dev/null)" != "$(date +%Y-%m-%d)" ]; then
  d="$(sh .agents/skills/github-setup/setup.sh --check 2>/dev/null)" \
    && { date +%Y-%m-%d; printf '%s\n' "$d"; } > "$cache" 2>/dev/null || true
fi
drift="$(sed '1d' "$cache" 2>/dev/null | grep . || true)"
hash="$(printf '%s\n' "$drift" | { sha256sum 2>/dev/null || shasum -a 256; } | cut -d' ' -f1)"
if [ -n "$drift" ] && ! grep -qx "github-setup dismissed $hash" "$lockfile" 2>/dev/null; then
  echo "GitHub settings differ from the playbook standard (github-setup skill):"
  printf '%s\n' "$drift" | sed 's/^/- /'
  echo "In your first answer, every session until decided: offer \"Apply now (recommended)\": run ./agent github-setup --yes,"
  echo "or give the user ./agent github-setup if you lack admin rights; and \"Don't ask again\": run ./agent github-setup --dismiss."
fi

# A newer playbook: shown every session until updated, with what it brings (GitHub is asked at most once a day).
ver="$(sh .agents/scripts/playbook-version.sh --outdated 2>/dev/null || true)"
news="$(sh .agents/scripts/playbook-version.sh --news 2>/dev/null || true)"
if [ -n "$news" ]; then
  echo "Playbook update available: $ver. What it brings:"
  printf '%s\n' "$news"
  echo "In your first answer, every session until updated: the version, up to 3 points, and options \"Update now (recommended)\""
  echo "and \"Later\". Update now: the user merges the update PR above, else run ./agent update on a new branch and open a PR."
elif [ -n "$ver" ]; then
  echo "Playbook: $ver"
fi

# Optional guides (ADR 0047): kept when already met, then chosen but not set up yet, then not chosen yet.
kept="$(sh .agents/scripts/guides.sh --keep-met 2>/dev/null | sed 's/^- //' | paste -sd, - | sed 's/,/, /g' || true)"
if [ -n "$kept" ]; then
  echo "Guides kept because the project already meets them: $kept. Tell the user in one line; do not ask."
  echo "Commit .agents/playbook.lock with your next change."
fi
wanted="$(sh .agents/scripts/guides.sh --wanted 2>/dev/null || true)"
if [ -n "$wanted" ]; then
  echo "Guides the user chose that are not set up yet. Set them up (guides skill), in their own PR, and say so in one line:"
  printf '%s\n' "$wanted"
fi
open="$(sh .agents/scripts/guides.sh --open 2>/dev/null || true)"
if [ -n "$open" ]; then
  echo "Optional guides not chosen yet. In your first answer, offer them in one multi-select question (guides skill). Never skip it:"
  printf '%s\n' "$open"
fi

pending="$(sh .agents/skills/migrate/migrate.sh 2>/dev/null || true)"
[ -n "$pending" ] || exit 0
n="$(printf '%s\n' "$pending" | grep -c .)"
echo "Playbook: $n migration(s) pending after an update:"
for f in $pending; do
  impact="$(sed -n '2,8s/^breaking: //p' "$f" | head -n 1)"
  printf -- '- %s %s%s\n' "$(sed -n '2,8s/^id: //p' "$f" | head -n 1)" "$(sed -n '2,8s/^title: //p' "$f" | head -n 1)" \
    "${impact:+  [BREAKING: $impact]}"
done
echo "In your first answer, before other work, offer \"Apply now (recommended)\" and \"Later\" (migrate skill),"
echo "with one line on what they change. Apply them in their own PR."
if sh .agents/skills/migrate/migrate.sh --breaking 2>/dev/null | grep -q .; then
  echo "BREAKING migrations: never apply one silently or with others. For each, explain"
  echo "the impact, offer \"Preview first (recommended)\", \"Apply now\", \"Later\", and apply it in its own PR (migrate skill)."
fi
