#!/bin/sh
# Give an agent its own working copy, so it never moves files under the user's editor or another agent.
#
#   sh .agents/skills/git-hygiene/worktree.sh <branch>   print the path of a worktree on <branch>; cd there and work
#
# The worktree lives next to the project, outside it: <parent>/.worktrees/<project>/<branch with / as ->. The
# user's editor shows the project folder only, so the agent's commits, pulls and rebases stay out of its git panel.
# In a container (dev container, agent sandbox) it lives in <project>/.git/agent-worktrees/<branch with / as ->.
# A new branch starts at origin/<main>; an existing local or remote branch is checked out as it is. The project's
# .env (git-ignored local settings) is copied over. `tidy.sh` in the project removes the worktree once its branch
# is merged, clean and pushed.
set -eu

branch="${1:-}"
[ -n "$branch" ] || { echo "Usage: worktree.sh <branch>" >&2; exit 2; }
git rev-parse --git-dir >/dev/null 2>&1 || { echo "Not a git repository." >&2; exit 1; }
# The main worktree, also when this runs from a linked one.
common="$(cd "$(git rev-parse --git-common-dir)" && pwd -P)"
project="$(dirname "$common")"
name="$(printf '%s' "$branch" | tr '/' '-')"
# Inside a container only the project folder is mounted: a folder next to it would vanish with the container. The
# worktree goes into .git instead, which the editor hides and git status ignores.
if [ -n "${AGENT_SANDBOX:-}" ] || [ -n "${REMOTE_CONTAINERS:-}" ] || [ -n "${CODESPACES:-}" ] \
  || [ -f /.dockerenv ] || [ -f /run/.containerenv ]; then
  dir="$common/agent-worktrees/$name"
else
  dir="$(dirname "$project")/.worktrees/$(basename "$project")/$name"
fi

existing="$(git worktree list --porcelain | awk -v b="refs/heads/$branch" '$1=="worktree" {w=substr($0, 10)} $1=="branch" && $2==b {print w}')"
if [ -n "$existing" ]; then
  [ "$existing" = "$project" ] && { echo "$branch is checked out in the project itself ($project). Pick another branch, or ask the user to switch the project back to main." >&2; exit 1; }
  printf '%s\n' "$existing"; exit 0
fi

main="$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null | sed 's#^origin/##')"
[ -n "$main" ] || main=main
git fetch --quiet origin 2>/dev/null || echo "Fetch failed; using what this clone knows." >&2
mkdir -p "$(dirname "$dir")"
if git show-ref --verify --quiet "refs/heads/$branch"; then
  git worktree add --quiet "$dir" "$branch"
elif git show-ref --verify --quiet "refs/remotes/origin/$branch"; then
  git worktree add --quiet --track -b "$branch" "$dir" "origin/$branch"
else
  git worktree add --quiet --no-track -b "$branch" "$dir" "origin/$main"
fi
[ ! -f "$project/.env" ] || [ -e "$dir/.env" ] || cp -p "$project/.env" "$dir/.env"
printf '%s\n' "$dir"
