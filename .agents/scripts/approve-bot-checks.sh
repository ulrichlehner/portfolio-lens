#!/bin/sh
# Starts the checks GitHub holds on PRs that github-actions[bot] opened (the playbook update PR, a release PR).
# Since 2026-06 GitHub runs their workflows only after someone with write access approves them. Session start
# approves them with the user's own login, so the user never has to click "Approve workflows to run".
# Fork PRs are left alone: their code is untrusted.
#
#   sh .agents/scripts/approve-bot-checks.sh     prints one "- title: url" line per PR it could not approve
set -u
repo="${GITHUB_REPOSITORY:-}"; [ -n "$repo" ] || repo='{owner}/{repo}'  # gh fills in the current repo
gh api "repos/$repo/pulls?state=open&per_page=50" --jq '.[]
  | select(.user.login == "github-actions[bot]" and .head.repo.full_name == .base.repo.full_name)
  | "\(.head.sha) \(.html_url) \(.title)"' 2>/dev/null |
while read -r sha url title; do
  for id in $(gh api "repos/$repo/actions/runs?status=action_required&head_sha=$sha&per_page=50" \
    --jq '.workflow_runs[].id' 2>/dev/null); do
    gh api -X POST "repos/$repo/actions/runs/$id/approve" >/dev/null 2>&1 || { echo "- $title: $url"; break; }
    echo "$sha" >&3
  done
done 3> "${TMPDIR:-/tmp}/approved.$$"
# Approved checks: let release-ready.yml wait for them, so the release PR says when it is safe to merge.
if [ -s "${TMPDIR:-/tmp}/approved.$$" ] && [ -f .github/workflows/release-ready.yml ]; then
  ref="$(gh api "repos/$repo" --jq .default_branch 2>/dev/null)" && [ -n "$ref" ] &&
    gh api -X POST "repos/$repo/actions/workflows/release-ready.yml/dispatches" -f ref="$ref" >/dev/null 2>&1 || :
fi
rm -f "${TMPDIR:-/tmp}/approved.$$"
exit 0
