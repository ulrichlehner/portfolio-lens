---
id: 0022
title: Dependency checks run again after the merge
check: grep -q 'actions: write' .github/workflows/pr-conflicts.yml
---

# 0022 Dependency checks run again after the merge

A PR that says "Depends on #12" fails its `dependencies` check while #12 is open. Before, someone had to press "Update branch" after #12 merged. Now the `pr-conflicts` workflow re-runs that check after each merge to the default branch, once every PR it depends on is closed. An out-of-date branch alone does not block a merge (github-setup does not require branches to be up to date), so nobody needs "Update branch".

## Do

1. The playbook update replaces `.github/workflows/pr-conflicts.yml` (it now needs `actions: write`). If the update could not write workflow files, copy it from the playbook's kit.
2. If the project requires branches to be up to date (ruleset "Require branches to be up to date"), run `./agent github-setup`; it turns that off.

## Check

The workflow can re-run jobs.
