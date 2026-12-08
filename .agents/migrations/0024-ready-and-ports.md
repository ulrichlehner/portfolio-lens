---
id: 0024
title: No conditional ready, ports carry their tests
check: grep -q 'before-stop.sh --check \[<number>' .agents/skills/pr/SKILL.md
---

# 0024 No conditional ready, ports carry their tests

An agent called two PRs "ready once CI finishes". That counts as calling them ready: while a check runs, the reply says "not ready yet" and names the check. `sh .agents/scripts/before-stop.sh --check 12 13` checks each PR the reply names, on any branch. A plan that ports, rewrites or migrates code now moves its tests with each step and keeps coverage at least as high (`spec-flow` skill).

## Do

1. Nothing to change in the project. If a port, rewrite or migration plan is open, add its test and coverage tasks to the plan.

## Check

The `pr` skill names `--check` with PR numbers.
