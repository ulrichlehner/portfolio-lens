---
id: 0008
title: Testing standard
check: grep -q '^## Tests' AGENTS.md && sh .agents/scripts/editor-check.sh
breaking: adds a CI test job as a required check and test tasks in editors
---

# 0008 Testing standard

Tests have three levels, come with each change, and run only in the dev container (`testing` skill, ADR 0041 upstream).

## Do

1. Find the project's test commands: package scripts, `Makefile`, CI workflows, the stack's default runner.
2. Add a `## Tests` section to `AGENTS.md`, above the playbook block. List one command per level: unit, integration, end-to-end, all. A level the project does not have: `none - <reason>`.
3. Make each command run in the dev container: `./agent sh -c '<command>'`. Move missing test tools into `.devcontainer/Dockerfile`.
4. Add the test tasks (`Test: unit`, `Test: integration`, `Test: e2e`, `Test: all`) to `.vscode/tasks.json` and `.zed/tasks.json`, and a `Tests (debug)` config to `.vscode/launch.json` and `.zed/debug.json`. Leave out levels the project does not have.
5. If CI does not run the tests on PRs, add a job that runs `Test: all` in the dev container, for example with `devcontainers/ci`. Pin the action by commit SHA.
6. Do not write new tests in this migration. List missing levels as a "Needs you" decision.

## Check

`AGENTS.md` has a `## Tests` section and `editor-check.sh` passes.

## In the PR

One line: test commands per level, editor test tasks, and the CI test job. Name levels marked `none`.
