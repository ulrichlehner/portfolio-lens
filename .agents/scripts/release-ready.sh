#!/bin/sh
# Shows on the release PR whether it is safe to merge (workflow release-ready.yml, pr skill "Order").
# Right after a merge, release-please refreshes the release PR and its checks start again; merged in that
# window, the release misses work or ships unchecked. So the release PR stays a draft (nobody can merge a
# draft, admins neither) with a "release-ready" status that names what it waits for, until nothing runs
# on the default branch, every check on the PR passed (a cancelled one did not) and no auto-merge PR is still open.
#
#   GH_TOKEN=... GITHUB_REPOSITORY=owner/repo sh .agents/scripts/release-ready.sh
#   TRIES and WAIT tune the wait (default 70 x 20 s plus the calls, inside the job's 35 minutes). GITHUB_RUN_ID: this run, left out of "still running".
set -eu
repo="${GITHUB_REPOSITORY:?}"
tries="${TRIES:-70}"; wait="${WAIT:-20}"; self="${GITHUB_RUN_ID:-0}"
branch="$(gh api "repos/$repo" --jq .default_branch)"
names() { tr '\n' ',' | sed 's/,$//; s/,/, /g'; }

# One verdict: "wait <why>", "fail <why>" or "ok".
verdict() { # $1 release PR number, $2 its head sha
  main="$(gh api "repos/$repo/commits/$branch" --jq .sha)"
  x="$(gh api "repos/$repo/actions/runs?head_sha=$main&per_page=100" \
    --jq ".workflow_runs[] | select(.id != $self and .status != \"completed\") | .name" | sort -u | names)"
  [ -z "$x" ] && [ "$(gh api "repos/$repo/pulls/$1" --jq .head.sha)" = "$2" ] || { echo "wait $branch is still running ${x:-a refresh}"; return; }
  # Without its own check: it runs on the release PR too, and a newer run cancels an older one.
  x="$(gh api "repos/$repo/commits/$2/check-runs?per_page=100" --jq '.check_runs | group_by(.name) | map(max_by(.started_at))[]
    | select(.name != "release-ready") | select(.conclusion == "failure" or .conclusion == "timed_out") | .name' | names)"
  [ -z "$x" ] || { echo "fail $x failed"; return; }
  x="$(gh api "repos/$repo/commits/$2/check-runs?per_page=100" --jq '.check_runs | group_by(.name) | map(max_by(.started_at))[]
    | select(.name != "release-ready" and .conclusion == "cancelled") | .name' | names)"
  [ -z "$x" ] || { echo "fail $x cancelled, re-run it"; return; }
  x="$(gh api "repos/$repo/actions/runs?head_sha=$2&status=action_required&per_page=100" --jq '.workflow_runs[].name' | sort -u | names)"
  [ -z "$x" ] || { echo "wait checks wait for approval: $x"; return; }
  x="$(gh api "repos/$repo/commits/$2/check-runs?per_page=100" --jq '.check_runs[] | select(.name != "release-ready" and .status != "completed") | .name' | sort -u | names)"
  [ -z "$x" ] || { echo "wait checks running: $x"; return; }
  x="$(gh api "repos/$repo/pulls?state=open&per_page=100" \
    --jq ".[] | select(.number != $1 and .draft == false and .auto_merge != null) | \"#\(.number)\"" | names)"
  [ -z "$x" ] || { echo "wait still merging: $x"; return; }
  echo ok
}

i=0
while :; do
  pr="$(gh api "repos/$repo/pulls?state=open&per_page=100" --jq '.[] | select(.user.login == "github-actions[bot]"
    and (.head.ref | startswith("release-please--")) and .head.repo.full_name == .base.repo.full_name)
    | "\(.number) \(.node_id) \(.head.sha) \(.draft)"' | head -n 1)"
  if [ -z "$pr" ]; then
    # release-please may still be opening it: wait while the default branch runs.
    i=$((i + 1)); main="$(gh api "repos/$repo/commits/$branch" --jq .sha)"
    gh api "repos/$repo/actions/runs?head_sha=$main&per_page=100" --jq ".workflow_runs[] | select(.id != $self and .status != \"completed\") | .id" |
      grep -q . && [ "$i" -lt "$tries" ] || { echo "no release PR"; exit 0; }
    sleep "$wait"; continue
  fi
  # shellcheck disable=SC2086 # four words
  set -- $pr; n="$1"; node="$2"; sha="$3"; draft="$4"
  v="$(verdict "$n" "$sha")"; why="${v#* }"
  i=$((i + 1))
  case "$v" in wait*) [ "$i" -lt "$tries" ] || v="stop $why" ;; esac
  case "$v" in
    ok) state=success; text="Safe to merge: everything is in and green"; want=false ;;
    fail*) state=failure; text="Not ready: $why"; want=true ;;
    *) state=pending; text="Not ready: $why"; want=true ;;
  esac
  if [ "$draft" != "$want" ]; then
    m=convertPullRequestToDraft; [ "$want" = true ] || m=markPullRequestReadyForReview
    gh api graphql -f query="mutation { $m(input: {pullRequestId: \"$node\"}) { clientMutationId } }" >/dev/null
  fi
  text="$(printf '%s' "$text" | cut -c1-140)"
  gh api -X POST "repos/$repo/statuses/$sha" -f state="$state" -f context=release-ready -f description="$text" >/dev/null
  echo "#$n: $text"
  case "$v" in wait*) sleep "$wait" ;; *) exit 0 ;; esac
done
