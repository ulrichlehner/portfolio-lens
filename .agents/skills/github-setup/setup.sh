#!/bin/sh
# Apply the playbook's GitHub repository standard (ADR 0018). Safe to run again.
#
#   ./agent github-setup [--repo owner/name] [--checks "a,b"] [--approvals N] [--dry-run] [--yes]
#
# Runs in the sandbox (gh is included). Logs in to GitHub interactively if needed; the login stays in
# the sandbox volume. Shows the plan and asks once before it changes anything (skip with --yes).
set -eu

REPO=""; CHECKS=""; APPROVALS=0; DRY=0; YES=0
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="$2"; shift 2 ;;
    --checks) CHECKS="$2"; shift 2 ;;
    --approvals) APPROVALS="$2"; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    --yes|-y) YES=1; shift ;;
    -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

command -v gh >/dev/null 2>&1 || { echo "gh is required. Run this with ./agent github-setup (gh is in the sandbox)." >&2; exit 1; }

# GitHub login: GH_TOKEN, an existing gh login, or an interactive device login (works without a browser).
if [ -z "${GH_TOKEN:-}" ] && ! gh auth status >/dev/null 2>&1; then
  [ -t 0 ] || { echo "Not logged in to GitHub. Set GH_TOKEN or run interactively." >&2; exit 1; }
  echo "Log in to GitHub: open the URL below on any device and enter the code."
  # stdin from /dev/null: gh prints the URL and code only, with no browser, prompt or "Press Enter".
  gh auth login --hostname github.com --git-protocol https --web --scopes repo,workflow </dev/null
  gh auth setup-git --hostname github.com >/dev/null 2>&1 || true
fi

if [ -z "$REPO" ]; then
  url="$(git remote get-url origin 2>/dev/null || true)"
  REPO="$(printf '%s' "$url" | sed -E 's#^(https://|git@)github\.com[:/]##; s#\.git$##')"
  case "$REPO" in */*) ;; *) echo "Cannot detect the repo. Use --repo owner/name." >&2; exit 1 ;; esac
fi

DEFAULT_BRANCH="$(gh api "repos/$REPO" --jq .default_branch)"

# Required checks: every CI job that ran on the last 5 pull requests, whatever the language or build tool
# (GitHub check runs, not build files). Bot PRs often run none, so one PR is not enough.
# CodeQL default setup (Analyze jobs) reports to the Security tab and is not a gate.
if [ -z "$CHECKS" ]; then
  gates='.check_runs[] | select(.app.slug == "github-actions" and (.name | startswith("Analyze (") | not)) | .name'
  CHECKS="$(for sha in $(gh api "repos/$REPO/pulls?state=all&per_page=5" --jq '.[].head.sha'); do
    gh api "repos/$REPO/commits/$sha/check-runs" --jq "$gates"; done | sort -u | paste -sd, -)"
  # PR order (ADR 0023): the dependencies check is always required when its workflow exists.
  if [ -f .github/workflows/pr-dependencies.yml ]; then
    case ",$CHECKS," in *,dependencies,*) ;; *) CHECKS="${CHECKS:+$CHECKS,}dependencies" ;; esac
  fi
  # Secret scan (ADR 0034): always required when its workflow exists.
  if [ -f .github/workflows/secret-scan.yml ]; then
    case ",$CHECKS," in *,secrets,*) ;; *) CHECKS="${CHECKS:+$CHECKS,}secrets" ;; esac
  fi
fi

checks_json=""
old_ifs="$IFS"; IFS=','
for c in $CHECKS; do
  [ -n "$c" ] && checks_json="$checks_json${checks_json:+,}{\"context\":\"$c\"}"
done
IFS="$old_ifs"

RULESET_NAME="agent-playbook: default branch"
rules="{\"type\":\"deletion\"},{\"type\":\"non_fast_forward\"},{\"type\":\"required_linear_history\"},"
rules="$rules{\"type\":\"pull_request\",\"parameters\":{\"required_approving_review_count\":$APPROVALS,\"dismiss_stale_reviews_on_push\":true,\"require_code_owner_review\":false,\"require_last_push_approval\":false,\"required_review_thread_resolution\":true,\"allowed_merge_methods\":[\"squash\"]}}"
[ -n "$checks_json" ] && rules="$rules,{\"type\":\"required_status_checks\",\"parameters\":{\"strict_required_status_checks_policy\":false,\"required_status_checks\":[$checks_json]}}"
ruleset="{\"name\":\"$RULESET_NAME\",\"target\":\"branch\",\"enforcement\":\"active\",\
\"conditions\":{\"ref_name\":{\"include\":[\"~DEFAULT_BRANCH\"],\"exclude\":[]}},\
\"bypass_actors\":[{\"actor_id\":5,\"actor_type\":\"RepositoryRole\",\"bypass_mode\":\"pull_request\"}],\
\"rules\":[$rules]}"

say() { printf '%s\n' "$*"; }
say "Repo:            $REPO (default branch: $DEFAULT_BRANCH)"
say "Merge:           squash only, title = PR title, body = PR body, delete branch, auto-merge on"
say "Actions:         read-only token by default, may open and approve PRs (release-please, self-update)"
say "Ruleset:         no force-push or deletion, linear history, PR required ($APPROVALS approvals), threads resolved"
say "Required checks: ${CHECKS:-none found (run again after the first PR with CI)}"
say "Bypass:          repository admins, through a PR only (lets you merge bot PRs whose checks did not run)"
say "Security:        Dependabot alerts and security updates, secret scanning with push protection, CodeQL"
[ "$DRY" -eq 1 ] && { say "Dry run: nothing changed."; exit 0; }
if [ "$YES" -eq 0 ]; then
  if [ -t 0 ]; then
    printf 'Apply these settings to %s? [y/N] ' "$REPO"; read -r answer
    case "$answer" in y|Y|yes) ;; *) say "Nothing changed."; exit 0 ;; esac
  else
    say "Not a terminal. Re-run with --yes to apply."; exit 1
  fi
fi

gh api -X PATCH "repos/$REPO" \
  -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false \
  -f squash_merge_commit_title=PR_TITLE -f squash_merge_commit_message=PR_BODY \
  -F delete_branch_on_merge=true -F allow_auto_merge=true -F allow_update_branch=false >/dev/null

gh api -X PUT "repos/$REPO/actions/permissions/workflow" \
  -f default_workflow_permissions=read -F can_approve_pull_request_reviews=true >/dev/null

id="$(gh api "repos/$REPO/rulesets" --jq ".[] | select(.name==\"$RULESET_NAME\") | .id" | head -n 1)"
if [ -n "$id" ]; then
  printf '%s' "$ruleset" | gh api -X PUT "repos/$REPO/rulesets/$id" --input - >/dev/null
else
  printf '%s' "$ruleset" | gh api -X POST "repos/$REPO/rulesets" --input - >/dev/null
fi

# Security (ADR 0036). Free on public repos. Private repos may need GitHub Advanced Security: skip, do not fail.
on=""; off=""
turn_on() { label="$1"; shift; if "$@" >/dev/null 2>&1; then on="$on${on:+, }$label"; else off="$off${off:+, }$label"; fi; }
turn_on "Dependabot alerts" gh api -X PUT "repos/$REPO/vulnerability-alerts"
turn_on "Dependabot security updates" gh api -X PUT "repos/$REPO/automated-security-fixes"
turn_on "secret scanning with push protection" gh api -X PATCH "repos/$REPO" \
  -f "security_and_analysis[secret_scanning][status]=enabled" \
  -f "security_and_analysis[secret_scanning_push_protection][status]=enabled"
turn_on "CodeQL" gh api -X PATCH "repos/$REPO/code-scanning/default-setup" -f state=configured

say "---"
say "Result:    $REPO follows the playbook GitHub standard."
say "Security:  on: ${on:-none}${off:+. Not available for this repo: $off}"
say "Next:      open PRs with a Conventional Commit title; squash-merge them."
