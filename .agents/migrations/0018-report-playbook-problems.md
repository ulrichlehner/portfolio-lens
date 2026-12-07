---
id: 0018
title: Report playbook problems upstream
check: test -f .agents/scripts/upstream-report.sh
---

# 0018 Report playbook problems upstream

When the playbook itself is wrong or missing something, the agent now reports it to the playbook repo on its own, through `.agents/scripts/upstream-report.sh`, and tells the user in one line (AGENTS.md rule 13, `retro` skill, ADR 0058 upstream). The script blocks private details. Reports are filed under the GitHub account the agent uses; set `AGENT_PLAYBOOK_REPORTS=link` to get a prefilled link instead.

## Do

1. Read the project rules above the playbook block in `AGENTS.md` and the project skills. Find rules that work around a playbook problem (a contradiction, a missing step, a script bug).
2. Report each one (`retro` skill, "Playbook problems"). Keep the project rule until a playbook update fixes it.
3. If there are none, nothing to do.

## Check

The report script is installed.

## In the PR

One line: playbook problems are now reported upstream automatically; list the reports filed, if any.
