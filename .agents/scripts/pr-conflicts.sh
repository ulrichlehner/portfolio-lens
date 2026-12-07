#!/bin/sh
# Flags open PRs that a merge into the base branch left in conflict (workflow pr-conflicts.yml).
# A PR goes stale after it was reported ready when another PR merges first. Nobody notices until
# the user tries to merge. This labels it "conflict" and comments once, so the agent that owns it
# is woken (PR subscriptions, session start) and merges the base. The label goes once it is clean.
#
#   GH_TOKEN=... GITHUB_REPOSITORY=owner/repo sh .agents/scripts/pr-conflicts.sh [PR number ...]
#   No number: every open PR. TRIES and WAIT tune the wait for GitHub's mergeability check.
#   DRY_RUN=1 prints what it would do and changes nothing.
set -eu
repo="${GITHUB_REPOSITORY:?}"
tries="${TRIES:-6}"; wait="${WAIT:-5}"
# shellcheck disable=SC2046 # PR numbers, one word each
[ $# -gt 0 ] || set -- $(gh api "repos/$repo/pulls?state=open&per_page=100" --jq '.[].number')
for n in "$@"; do
  # GitHub computes mergeability after a push: "unknown" until it is done.
  i=0
  while :; do
    state="$(gh api "repos/$repo/pulls/$n" --jq '"\(.mergeable_state) \(.base.ref) \([.labels[].name] | index("conflict") != null)"')"
    case "$state" in unknown* | null*) ;; *) break ;; esac
    i=$((i + 1)); [ "$i" -lt "$tries" ] || break
    sleep "$wait"
  done
  # shellcheck disable=SC2086 # three words
  set -- $state; ms="$1"; base="$2"; labelled="$3"
  if [ "$ms" = dirty ] && [ "$labelled" = false ]; then
    [ -n "${DRY_RUN:-}" ] && { echo "#$n: conflict, would label"; continue; }
    gh api -X POST "repos/$repo/issues/$n/labels" -f 'labels[]=conflict' >/dev/null
    gh api -X POST "repos/$repo/issues/$n/comments" -f body="This PR now conflicts with \`$base\`. Merge \`$base\` into the branch, resolve the conflict, run the checks and push; the label goes when it is clean." >/dev/null
    echo "#$n: conflict, labelled"
  elif [ "$ms" != dirty ] && [ "$ms" != unknown ] && [ "$labelled" = true ]; then
    [ -n "${DRY_RUN:-}" ] && { echo "#$n: clean, would remove label"; continue; }
    gh api -X DELETE "repos/$repo/issues/$n/labels/conflict" >/dev/null
    echo "#$n: clean, label removed"
  fi
done
