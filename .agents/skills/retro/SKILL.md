---
name: retro
description: Use when the user corrects the same behaviour twice, says "remember this" or "always/never", or after a large change. Proposes a small rule for the project or the playbook.
---

# Retro

The playbook improves from real corrections. Keep rules few and short.

## Steps

1. Name the behaviour in one line: what the agent did, and what the user wanted.
2. Decide the best enforcement, strongest first:
   1. A check (test, lint rule, CI step, hook). A check is better than a sentence.
   2. A skill change, if the behaviour belongs to one workflow.
   3. One line in AGENTS.md, only if every session needs it.
3. Decide the scope:
   - **Project only:** edit `AGENTS.md` above the `agent-playbook` block, or a project skill. Never edit files listed in `.agents/playbook.lock`.
   - **General:** it would help in any project. Ask the user once: "Propose this to the playbook?" On yes:
     1. Write the body to a temp file: problem, proposed change, reason. The repo is public: describe the general case only. Replace project names, code, paths, people, hosts and data with generic words.
     2. Run `sh .agents/scripts/secret-scan.sh <file>`, and read the file once more for anything project-specific. Fix and repeat until clean.
     3. `gh issue create -R ulrichlehner/agent-playbook --title "<rule in one line>" --body-file <file>`.
4. Show the user the proposed change as a diff, with the reason in one line. Apply it after the user agrees.

## Limits

- AGENTS.md stays short. If a new line makes it longer than 60 lines in total, move detail into a skill.
- Do not add a rule for a one-time mistake.
- Remove a rule when a check now enforces it.
