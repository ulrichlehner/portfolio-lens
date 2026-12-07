---
id: 0019
title: No turn ends on a red PR
check: test ! -f .claude/settings.json || grep -q 'scripts/before-stop.sh' .claude/settings.json
---

# 0019 No turn ends on a red PR

Agents stopped with a failed check on their own PR and reported it done. A stop hook (`.agents/scripts/before-stop.sh`, Claude Code and Codex) now keeps the agent working once per state while the branch's PR has a failed or running check or a merge conflict. Session start lists open PRs with a failed check or a conflict, any author, to fix first. Both use the REST API only, so they also work in cloud sessions that refuse GraphQL (`gh pr ...`). Where hooks do not run (a session started above the repo), `sh .agents/scripts/before-stop.sh --check` is the step before calling a PR ready (`pr`, `verify` skills). `migrate.sh --check` names the migration whose check failed.

## Do

1. The playbook update adds the hook to `.claude/settings.json` and `.codex/hooks.json`. If it is missing (no `jq` at update time), add the `Stop` entry from the playbook's kit files by hand.
2. Nothing else to change.

## Check

The stop hook is wired for Claude Code.
