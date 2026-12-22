#!/bin/sh
# Session start (AGENTS.md rule 12): tidy git, then tell the agent once what the user should know or do:
# a new playbook version and what it brings, an update PR to merge, upgrade work, open "Needs you" items,
# optional guides to choose or set up, steps after an update.
# At most 3 items are for the user, most urgent first; the rest goes to STATUS.md. Optional offers (guides, a new
# version, GitHub settings) are made once; "Needs you" items are reminded once per session (ADR 0061).
# Claude Code runs it as a SessionStart hook; its output reaches the agent. Other harnesses run it by rule.
# Prints nothing when there is nothing to do.
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || true
gitdir="$(git rev-parse --git-dir 2>/dev/null || echo .git)"
lockfile=.agents/playbook.lock
# The playbook's own repo installs its kit from source: no update offer there.
own=0; [ -d kit ] && [ -f install.sh ] && own=1
gh=0; command -v gh >/dev/null 2>&1 && gh=1

# Lookups run side by side, so session start costs one slow call, not the sum of all. Each writes one file in $t;
# the text below reads them in a fixed order. REST only: some cloud sessions refuse GraphQL (`gh pr ...`).
t="$(mktemp -d 2>/dev/null || echo "$gitdir/agent-playbook-start")"; mkdir -p "$t" 2>/dev/null || true
trap 'rm -rf "$t"' EXIT
sh .agents/skills/git-hygiene/tidy.sh --quiet > "$t/tidy" 2>/dev/null &
if [ "$gh" -eq 1 ]; then
  { base="$(gh api 'repos/{owner}/{repo}' --jq .default_branch 2>/dev/null || true)"; printf '%s\n' "$base" > "$t/base"
    [ -z "$base" ] || gh api "repos/{owner}/{repo}/actions/runs?branch=$base&per_page=50" --jq '[.workflow_runs[]
      | select(.status == "completed" and (.event == "push" or .event == "schedule" or .event == "workflow_dispatch"))]
      | group_by(.name) | map(max_by(.created_at)) | .[] | select(.conclusion == "failure")
      | "- \(.name): \(.html_url)"' > "$t/red" 2>/dev/null; } &
  sh .agents/scripts/before-stop.sh --list > "$t/redprs" 2>/dev/null &
  sh .agents/skills/maintain/due.sh --daily > "$t/due" 2>/dev/null &
  # Open PRs, one line each: head branch, author, number, URL, title, draft.
  gh api 'repos/{owner}/{repo}/pulls?state=open&per_page=100' \
    --jq '.[] | "\(.head.ref)\t\(.user.login)\t\(.number)\t\(.html_url)\t\(.title)\t\(.draft)"' > "$t/pulls" 2>/dev/null &
  sh .agents/scripts/approve-bot-checks.sh > "$t/held" 2>/dev/null &
  # gh prints the error body on a failed call, so keep the output only when the call worked.
  [ "$own" -eq 0 ] || { gh api -X GET search/issues -f q='repo:{owner}/{repo} is:issue is:open "Reported by an agent"' \
    --jq '.items[] | "- #\(.number) \(.title)"' > "$t/reports" 2>/dev/null || : > "$t/reports"; } &
fi
# GitHub settings that differ from the playbook standard (github-setup --check, at most once a day), only where
# the project chose the github-setup guide.
cache="$gitdir/agent-playbook-github"
if sh .agents/scripts/guides.sh --adopted github-setup 2>/dev/null && [ "$(sed -n 1p "$cache" 2>/dev/null)" != "$(date +%Y-%m-%d)" ]; then
  { d="$(sh .agents/skills/github-setup/setup.sh --check 2>/dev/null)" \
    && { date +%Y-%m-%d; printf '%s\n' "$d"; } > "$cache" 2>/dev/null || true; } &
fi
# A newer playbook release (GitHub is asked at most once a day).
[ "$own" -eq 1 ] || sh .agents/scripts/playbook-version.sh --outdated > "$t/ver" 2>/dev/null &
wait
cat "$t/tidy" 2>/dev/null || true
get() { cat "$t/$1" 2>/dev/null || true; }

# Items for the user: the first 3 print at once, later ones are held for STATUS.md. Urgent blocks come first.
items=0; held=""; max="${SESSION_START_MAX:-3}"
item() {
  items=$((items + 1))
  if [ "$items" -le "$max" ]; then printf '%s\n' "$1"; else held="$held$1
"; fi
}

# After an update: steps for the project's own content wait until they are done. The installer records the old
# version in the lock ("steps <version>"), so a fresh clone knows it too.
from="$(awk '$1=="steps" {print $2}' "$lockfile" 2>/dev/null | head -n 1)"
if [ -n "$from" ]; then
  echo "The playbook was updated (from $from). Do the steps in .agents/UPDATING.md for versions after $from, on the open update PR's branch or in a PR."
  echo "Ask before a BREAKING one. Then run: sh .agents/scripts/playbook-version.sh --steps-done, and commit the lock with them."
fi


# A red default branch: the latest run of a workflow failed there. It hides in merged PRs that all showed green,
# for example when a merge by a bot token started no push workflows. Fix it before other work.
if [ "$gh" -eq 1 ]; then
  base="$(get base)"; red="$(get red)"
  if [ -n "$red" ]; then
    item "$(
      echo "The default branch ($base) is red. Before other work, find the cause in the log, fix it in its own PR"
      echo "(verify skill), and tell the user in one line:"
      printf '%s\n' "$red"
    )"
  fi

  # Open PRs with a failed check or a merge conflict, any author: a session that ended red, or CI that turned red later.
  redprs="$(get redprs)"
  if [ -n "$redprs" ]; then
    item "$(
      echo "Open PRs with a failed check, a conflict or an unanswered review. Fix them first, push, tell the user in one line:"
      printf '%s\n' "$redprs"
    )"
  fi
  # Security work and other due maintenance come next (once a day).
  due="$(get due)"
  if [ -n "$due" ]; then
    item "$(
      echo "Maintenance due (maintain skill; slow CI: ci-speed skill). In your first answer, offer \"Fix now (recommended)\" and \"Later\", security first:"
      printf '%s\n' "$due"
    )"
  fi

  # Bot PRs that wait for the user: the playbook update and release PRs.
  update="$(get pulls | awk -F '\t' '$1 == "agent-playbook/update" {print $4; exit}')"
  # Only the bot's own commit: nobody finished it yet.
  if [ -n "$update" ]; then
    unum="$(get pulls | awk -F '\t' '$1 == "agent-playbook/update" {print $3; exit}')"
    upr="$(gh api "repos/{owner}/{repo}/pulls/$unum" --jq '"commits \(.commits)\n\(.body)"' 2>/dev/null || true)"
    if printf '%s\n' "$upr" | grep -qx 'commits 1'; then
      if printf '%s\n' "$upr" | grep -qE '^(Workflows|OpenSpec):'; then
        echo "Finish the playbook update PR (it cannot change workflows or refresh OpenSpec itself): on its branch,"
        echo "run ./agent update, refresh .agents/STATUS.md, commit (chore(deps): ...) and push; that also starts its checks: $update"
      fi
      # Not from main: a step can need files only this PR adds.
      if printf '%s\n' "$upr" | grep -q '^After updating:'; then
        echo "On the update PR's branch, not main, do the steps it lists (.agents/UPDATING.md), run"
        echo "sh .agents/scripts/playbook-version.sh --steps-done, commit them on their own and push: $update"
      fi
    fi
  # An update was merged before an agent finished it: the lock still says "workflows behind".
  elif grep -qx 'workflows behind' "$lockfile" 2>/dev/null; then
    echo "Workflow files are behind the playbook: run ./agent update, commit (chore(deps): ...) and open a PR."
  fi
  # GitHub holds their checks until someone with write access approves them: approve them with the user's login.
  heldchecks="$(get held)"
  if [ -n "$heldchecks" ]; then
    item "$(
      echo "Held checks you could not approve. Tell the user: open the PR, click \"Approve workflows to run\":"
      printf '%s\n' "$heldchecks"
    )"
  fi
  prs="$(get pulls | awk -F '\t' '$2 == "github-actions[bot]" && $6 != "true" {print "- " $5 ": " $4}' | head -n 5)"
  if [ -n "$prs" ]; then
    item "$(
      echo "PRs that wait for the user to merge. Remind once, one line each:"
      printf '%s\n' "$prs"
    )"
  fi
  # The playbook's own repo: reports from projects (retro skill, ADR 0058) wait for triage.
  reports="$(get reports | head -n 5)"
  [ -z "$reports" ] || { echo "Reports from projects. Plan a fix only when CONTRIBUTING.md allows it; else comment the sighting or close:"; printf '%s\n' "$reports"; }
  deps="$(get pulls | awk -F '\t' '$2 == "dependabot[bot]" {print "- " $5 ": " $4}' | head -n 5)"
  if [ -n "$deps" ]; then
    echo "Open Dependabot PRs. A major update or a failed check needs upgrade work: do it (maintain skill); the user merges:"
    printf '%s\n' "$deps"
  fi
else
  echo "gh is missing: PR checks are not watched here. Check a PR's state by hand before you call it ready."
fi

# A stale STATUS.md: many merges since it last changed, or any merge and a week without a change, so its items
# may be done already.
since="$(git log -1 --format=%H -- .agents/STATUS.md 2>/dev/null || true)"
behind="$([ -z "$since" ] || git rev-list --count "$since..HEAD" 2>/dev/null || echo 0)"
age="$([ -z "$since" ] || echo $(( ($(date +%s) - $(git log -1 --format=%ct "$since" 2>/dev/null || date +%s)) / 86400 )))"
if [ "${behind:-0}" -ge 5 ] || { [ "${behind:-0}" -ge 1 ] && [ "${age:-0}" -ge 7 ]; }; then
  echo ".agents/STATUS.md is stale: $behind commits and ${age:-0} days since it last changed. Refresh it (status skill) in your next change."
fi

# Open "Needs you" items in STATUS.md: remind the user once per session.
needs="$(sed -n '/^## Needs you/,/^## /p' .agents/STATUS.md 2>/dev/null | grep '^- ' | grep -v '(nothing)' || true)"
if [ -n "$needs" ]; then
  item "$(
    echo "Needs you (.agents/STATUS.md). Drop done items; remind the user of the rest once, one line each:"
    printf '%s\n' "$needs"
  )"
fi

# GitHub settings that differ from the standard. Asked once: an offer the user left open is in "Needs you" by
# then, and that reminder covers it.
drift="$(sed '1d' "$cache" 2>/dev/null | grep . || true)"
hash="$(printf '%s\n' "$drift" | { sha256sum 2>/dev/null || shasum -a 256; } | cut -d' ' -f1)"
if [ -n "$drift" ] && ! grep -qx "github-setup dismissed $hash" "$lockfile" 2>/dev/null \
  && ! printf '%s\n' "$needs" | grep -q 'github-setup'; then
  item "$(
    echo "GitHub settings differ from the playbook standard (github-setup skill):"
    printf '%s\n' "$drift" | sed 's/^/- /'
    echo "Offer once: \"Apply now (recommended)\" or \"Don't ask again\". No answer: add it to \"Needs you\" in STATUS.md."
  )"
fi

# A newer playbook: said once per release and clone, with what it brings, in the release's first 7 days. After that
# a fresh clone stays quiet. Session start never writes the lock. An open update PR is already in the list of PRs.
ver="$(get ver)"
latest="$(printf '%s\n' "$ver" | sed -n 's/.*(latest \([0-9][0-9.]*\).*/\1/p')"
if [ -n "$ver" ] && [ -z "${update:-}" ] && [ "$(cat "$gitdir/agent-playbook-news" 2>/dev/null)" != "$latest" ] \
  && sh .agents/scripts/playbook-version.sh --fresh 2>/dev/null; then
  news="$(sh .agents/scripts/playbook-version.sh --news 2>/dev/null | head -n 3 || true)"
  item "$(
    echo "Playbook update available: $ver. What it brings:"
    [ -z "$news" ] || printf '%s\n' "$news"
    echo "Say it once: \"Update now (recommended)\" (./agent update on a branch, then a PR) or \"Later\"."
  )"
  printf '%s\n' "$latest" > "$gitdir/agent-playbook-news" 2>/dev/null || true
fi

# Optional guides (ADR 0047): chosen but not set up yet, then not chosen yet.
wanted="$(sh .agents/scripts/guides.sh --wanted 2>/dev/null || true)"
if [ -n "$wanted" ]; then
  echo "Guides the user chose that are not set up yet. Set them up (guides skill), in their own PR, and say so in one line:"
  printf '%s\n' "$wanted"
fi
# Undecided guides are offered once per clone, for 7 days after the installer found them. ./agent guides still lists them.
open="$(sh .agents/scripts/guides.sh --offer 2>/dev/null || true)"
ends="$(awk '$1=="offer-until" {print $2}' "$lockfile" 2>/dev/null | head -n 1)"
if [ -n "$open" ] && [ "$(cat "$gitdir/agent-playbook-offered" 2>/dev/null)" != "$ends" ]; then
  printf '%s\n' "$ends" > "$gitdir/agent-playbook-offered" 2>/dev/null || true
  item "$(
    echo "Optional guides not chosen yet. Offer them once, in one multi-select question (guides skill)."
    echo "With a task open, the offer is one \"Needs you\" item; write nothing after the closing block:"
    printf '%s\n' "$open"
  )"
fi

if [ -n "$held" ]; then
  echo "More than 3 items: keep these out of your first answer. Add them to \"Needs you\" in STATUS.md, say more is there:"
  printf '%s' "$held"
fi

