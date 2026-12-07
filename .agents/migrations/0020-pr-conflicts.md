---
id: 0020
title: Flag PRs that a merge left in conflict
check: test -f .github/workflows/pr-conflicts.yml
---

# 0020 Flag PRs that a merge left in conflict

A PR reported ready goes stale when another PR merges first. The new `pr-conflicts` workflow runs after each push to the default branch, labels each open PR that now conflicts `conflict` and comments once, so the agent that owns it merges the base and resolves it (`pr` skill). The label goes when the PR is clean again.

## Do

1. The playbook update adds `.github/workflows/pr-conflicts.yml`. If the update could not write workflow files, add it from the playbook's kit.
2. Nothing else to change. Do not make `pr-conflicts` a required check: it runs on pushes to the default branch, not on every PR.

## Check

The workflow is installed.
