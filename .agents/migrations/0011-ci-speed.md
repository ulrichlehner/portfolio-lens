---
id: 0011
title: CI speed
check: sh .agents/skills/ci-speed/ci-lint.sh
---

# 0011 CI speed

CI stays fast and is watched: run only what a change needs, cache, cancel stale runs, time out hung jobs (`ci-speed` skill, ADR 0045 upstream). Session start now lists CI that got slower.

This migration changes CI workflows only. Users of the project notice nothing.

## Do

1. Run `sh .agents/skills/ci-speed/ci-time.sh --report` and keep the output for the PR (times before).
2. Run `sh .agents/skills/ci-speed/ci-lint.sh`. Fix each finding: a concurrency group with `cancel-in-progress` in every PR workflow, `timeout-minutes` on every job (about 3 times its normal time).
3. Go through "Make it fast" in the `ci-speed` skill for each workflow. Add what is missing and cheap: dependency caches, layer caches, skipped steps for unrelated changes. Keep every required check, and keep it reporting.
4. If PR checks need more than 10 minutes and cannot get under it now, add a `CI budget: <n> min - <reason>` line to `AGENTS.md` above the playbook block.

## Check

`ci-lint.sh` passes.

## In the PR

One line per workflow changed, with the times before and, once CI ran, after.
