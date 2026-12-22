#!/bin/sh
# Keep the local clone clean (ADR 0019). Safe: never deletes unpushed work or a dirty branch.
#
#   ./agent tidy            (or: sh .agents/skills/git-hygiene/tidy.sh)
#   tidy.sh --quiet         print only what changed (for session-start hooks)
#
# 1. Fetch and prune remote branches.
# 2. If the current branch is merged (its remote branch is gone) and the tree is clean: switch to main.
# 3. Fast-forward main to origin/main.
# 4. Delete local branches whose remote branch is gone (merged PRs; GitHub deletes them after merge),
#    but only if every local commit was pushed: the local tip must equal the remote tip seen before the prune.
# 5. Remove worktrees of merged branches (worktree.sh) when they are clean and pushed.
# 6. List branches it kept, with the reason.
set -eu

QUIET=0; [ "${1:-}" = "--quiet" ] && QUIET=1
info() { [ "$QUIET" -eq 1 ] || echo "$*"; }   # status lines; changes always print with echo

git rev-parse --git-dir >/dev/null 2>&1 || { info "Not a git repository."; exit 0; }
git remote get-url origin >/dev/null 2>&1 || { info "No origin remote."; exit 0; }
# In the sandbox, let git use the gh login for https remotes.
if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then gh auth setup-git >/dev/null 2>&1 || true; fi

main="$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null | sed 's#^origin/##')"
[ -n "$main" ] || main=main

# Remote tips before the prune: a gone branch is safe to drop only if its local tip was pushed.
known="$(git for-each-ref --format='%(refname:lstrip=3) %(objectname)' refs/remotes/origin)"
pushed() { [ "$(printf '%s\n' "$known" | awk -v b="$1" '$1==b {print $2}')" = "$(git rev-parse "refs/heads/$1")" ]; }

# A linked worktree (worktree.sh) never switches branch, since main is checked out in the project itself. It
# fetches without prune and deletes nothing: tidy in the project needs the remote tips to see what was pushed.
linked=0; [ "$(git rev-parse --absolute-git-dir)" = "$(cd "$(git rev-parse --git-common-dir)" && pwd -P)" ] || linked=1
if [ "$linked" -eq 1 ]; then git fetch --quiet origin || { info "Fetch failed; nothing changed."; exit 0; }
else git fetch --prune --quiet origin || { info "Fetch failed; nothing changed."; exit 0; }; fi

current="$(git symbolic-ref --quiet --short HEAD || echo "")"
clean=1; [ -z "$(git status --porcelain)" ] || clean=0
# An agent may switch branches while tidy runs in the background (#261): move the checkout only if HEAD is still here.
still() { [ "$(git symbolic-ref --quiet --short HEAD || true)" = "$1" ]; }
gone() { git for-each-ref --format='%(refname:short) %(upstream:track)' refs/heads | awk '$2=="[gone]" {print $1}'; }

if [ -n "$current" ] && [ "$current" != "$main" ] && gone | grep -qx "$current"; then
  if ! still "$current"; then
    exit 0
  elif [ "$linked" -eq 1 ]; then
    info "Kept $current: merged. This is a worktree; tidy in the project removes it once it is clean and pushed."
  elif [ "$clean" -eq 1 ] && pushed "$current"; then
    git switch --quiet "$main"; current="$main"
    echo "Switched to $main (your branch was merged)."
  elif [ "$clean" -eq 0 ]; then
    info "Kept $current: merged, but you have uncommitted changes."
  else
    info "Kept $current: its remote branch is gone, but it may have commits that were never pushed."
  fi
fi

if [ "$current" = "$main" ]; then
  before="$(git rev-parse HEAD)"
  if ! still "$main"; then
    exit 0
  elif [ "$clean" -eq 1 ] && git merge --ff-only --quiet "origin/$main" 2>/dev/null; then
    [ "$before" = "$(git rev-parse HEAD)" ] && info "$main is at origin/$main." || echo "$main updated to origin/$main."
  else info "Kept $main: local commits or changes that are not on origin/$main."; fi
else
  before="$(git rev-parse "refs/heads/$main" 2>/dev/null || true)"
  if git fetch --quiet origin "$main:$main" 2>/dev/null && [ "$before" != "$(git rev-parse "refs/heads/$main")" ]; then
    echo "$main updated to origin/$main (you stay on $current)."
  fi
fi

# Worktrees of merged branches: only clean and pushed ones go. A worktree whose folder this machine cannot see
# (a host path inside a container) fails the status check and stays.
removed=""; kept=" "
if [ "$linked" -eq 0 ]; then
  here="$(pwd -P)"
  trees="$(git worktree list --porcelain | awk '$1=="worktree" {w=substr($0, 10)} $1=="branch" {sub("refs/heads/", "", $2); print $2 "\t" w}')"
  tab="$(printf '\t')"
  while IFS="$tab" read -r b path; do
    if [ -z "$b" ] || [ "$path" = "$here" ] || ! gone | grep -qx "$b"; then continue; fi
    if pushed "$b" && st="$(git -C "$path" status --porcelain 2>/dev/null)" && [ -z "$st" ] \
      && git worktree remove "$path" 2>/dev/null; then removed="$removed $path"
    else kept="$kept$b "; info "Kept worktree $path: its branch $b is merged, but it has changes or commits that were never pushed."; fi
  done <<EOF
$trees
EOF
fi
[ -n "$removed" ] && echo "Removed worktrees of merged branches:$removed"

[ "$linked" -eq 0 ] || exit 0

deleted=""
for b in $(gone); do
  [ "$b" = "$current" ] && continue
  case "$kept" in *" $b "*) continue ;; esac # still checked out in a kept worktree; git would refuse
  if pushed "$b"; then git branch -D --quiet "$b" && deleted="$deleted $b"
  else info "Kept $b: remote branch is gone, but it may have commits that were never pushed. Delete it with: git branch -D $b"; fi
done
[ -n "$deleted" ] && echo "Deleted merged branches:$deleted"
[ "$QUIET" -eq 1 ] && exit 0

git for-each-ref --format='%(refname:short) %(upstream) %(upstream:track)' refs/heads | while read -r b up track; do
  [ "$b" = "$main" ] && continue
  if [ -z "$up" ]; then echo "Kept $b: never pushed."
  elif [ "$b" != "$current" ] && [ "$track" != "[gone]" ]; then echo "Kept $b: open (remote branch exists)."; fi
done
echo "Now on: $(git symbolic-ref --quiet --short HEAD || git rev-parse --short HEAD)"
