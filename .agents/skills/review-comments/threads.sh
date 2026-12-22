#!/bin/sh
# shellcheck disable=SC2016 # GraphQL variables ($owner, $id) must not expand.
# Review threads of a pull request (review-comments skill, ADR 0021, 0060).
#
#   threads.sh list [pr-number]          unresolved threads: thread id, comment id, path:line, author, first line
#   threads.sh reply <comment-id> <text> reply on the thread of that comment
#   threads.sh resolve <thread-id>       mark the thread resolved
#   threads.sh done <comment-id> <text>  reply on the thread of that comment, then resolve it (the usual step)
#
# Needs gh with a login (the sandbox has it). PR number defaults to the PR of the current branch.
# Replies and the PR lookup use REST. Only "resolved" needs GraphQL, which some cloud sessions refuse: there,
# list shows every thread (thread id "-"), and done replies and says that it could not resolve.
set -eu

repo="$(gh api 'repos/{owner}/{repo}' --jq .full_name)"
owner="${repo%/*}"; name="${repo#*/}"
this_pr() {
  branch="$(git symbolic-ref -q --short HEAD)" || { echo "threads.sh: not on a branch; pass the PR number" >&2; exit 2; }
  n="$(gh api "repos/$repo/pulls?state=open&per_page=100" --jq ".[] | select(.head.ref == \"$branch\") | .number" | head -n 1)"
  [ -n "$n" ] || { echo "threads.sh: no open PR for branch $branch" >&2; exit 2; }
  echo "$n"
}
no_graphql() { echo "threads.sh: this session cannot use GraphQL, so $1" >&2; }

case "${1:-}" in
  list)
    pr="${2:-$(this_pr)}"
    gh api graphql -F owner="$owner" -F name="$name" -F pr="$pr" -f query='
      query($owner:String!,$name:String!,$pr:Int!){repository(owner:$owner,name:$name){pullRequest(number:$pr){
        reviewThreads(first:100){nodes{id isResolved path line
          comments(first:1){nodes{databaseId author{login} body}}}}}}}' \
      --jq '.data.repository.pullRequest.reviewThreads.nodes[] | select(.isResolved|not)
        | "\(.id)\t\(.comments.nodes[0].databaseId)\t\(.path):\(.line // "-")\t\(.comments.nodes[0].author.login)\t\(.comments.nodes[0].body | split("\n")[0])"' 2>/dev/null \
    || { no_graphql "resolved threads are listed too."
      gh api "repos/$repo/pulls/$pr/comments?per_page=100" --jq '.[] | select(.in_reply_to_id == null)
        | "-\t\(.id)\t\(.path):\(.line // "-")\t\(.user.login)\t\(.body | split("\n")[0])"'; }
    ;;
  reply)
    [ $# -eq 3 ] || { echo "usage: threads.sh reply <comment-id> <text>" >&2; exit 2; }
    pr="$(this_pr)"
    gh api "repos/$repo/pulls/$pr/comments/$2/replies" -f body="$3" --jq .html_url
    ;;
  resolve)
    [ $# -eq 2 ] || { echo "usage: threads.sh resolve <thread-id>" >&2; exit 2; }
    gh api graphql -f id="$2" -f query='mutation($id:ID!){resolveReviewThread(input:{threadId:$id}){thread{isResolved}}}' \
      --jq '.data.resolveReviewThread.thread.isResolved'
    ;;
  done)
    [ $# -eq 3 ] || { echo "usage: threads.sh done <comment-id> <text>" >&2; exit 2; }
    pr="$(this_pr)"
    gh api "repos/$repo/pulls/$pr/comments/$2/replies" -f body="$3" --jq .html_url
    thread="$(gh api graphql -F owner="$owner" -F name="$name" -F pr="$pr" -f query='
      query($owner:String!,$name:String!,$pr:Int!){repository(owner:$owner,name:$name){pullRequest(number:$pr){
        reviewThreads(first:100){nodes{id comments(first:100){nodes{databaseId}}}}}}}' \
      --jq ".data.repository.pullRequest.reviewThreads.nodes[] | select(any(.comments.nodes[]; .databaseId == $2)) | .id" 2>/dev/null)" \
      || { no_graphql "the thread has your reply but stays open. Say so in your report; the reply counts for the review-replies check."; exit 0; }
    [ -n "$thread" ] || { echo "replied; no review thread has comment $2, so nothing to resolve" >&2; exit 0; }
    "$0" resolve "$thread"
    ;;
  *) sed -n '3,12p' "$0"; exit 2 ;;
esac
