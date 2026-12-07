---
id: 0021
title: Guide the user without docs
check: grep -q 'never need docs or commands' AGENTS.md
---

# 0021 Guide the user without docs

The user never needs to read docs or learn commands. The agent brings each step to them, unasked, when it matters: what to do, why now and what they will see (AGENTS.md rule 1, `communicate` skill, ADR 0059 upstream).

## Do

1. Read the project's own docs and rules above the playbook block in `AGENTS.md`. Find steps that only work if the user reads a doc first (setup steps in a README, "see the docs" in a project skill).
2. For each step the agent can do, let a project rule or skill say the agent does it. For each step only the user can do, add it to "Needs you" in `.agents/STATUS.md` if it is still open.
3. If there are none, nothing to do.

## Check

Rule 1 in `AGENTS.md` names the duty.

## In the PR

One line: the agent now guides the user without docs; list any project steps moved out of docs.
