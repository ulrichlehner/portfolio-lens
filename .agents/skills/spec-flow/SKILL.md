---
name: spec-flow
description: Drive the OpenSpec flow (explore, propose, apply, archive) from normal conversation - detect the phase, run the OpenSpec skill yourself, and guide the user with a phase line and clickable options. Use whenever the user asks for a feature, a behaviour change, or "what next" on a change; never ask them to type an OpenSpec command.
---

# Spec flow

The user talks; you run OpenSpec (ADR 0038). They never type `/opsx` or `openspec` commands, and they never need to know the step names.

## Detect the phase

| The user ... | Phase | You run |
| :-- | :-- | :-- |
| has an idea, a question, or is unsure what they want | Explore | `openspec-explore` |
| asks for a feature or a behaviour change | Propose | `openspec-propose` |
| agrees with the plan, or says "go", "build it" | Apply | `openspec-apply-change` |
| changes their mind about a planned change | Update | `openspec-update-change` |
| sees it working, merged, or says "done" | Archive | `openspec-archive-change` |
| asks "where are we" | Status | `openspec` (list and status) |

Small fixes (one file, no behaviour change) skip the flow (AGENTS.md rule 3). When unsure, start with Propose: a short proposal costs little.

## Guide the user

1. Start each phase message with one phase line:
   `Spec: Explore ✓ → Propose ● → Apply ○ → Archive ○  (add-dark-mode)`
2. Then the result of the phase in at most 3 lines: what you found, planned, built or archived.
3. At a phase change, offer 2-4 options, each with one line on what happens. Mark one as recommended, first.
   - Claude Code: use the `AskUserQuestion` tool, so the user clicks.
   - Other harnesses: a numbered list; the user answers with the number.
   Example after Propose: "1. Build it (recommended): I implement the tasks and open a PR. 2. Change the plan: tell me what to adjust. 3. Stop here: the proposal stays for later."
4. Show a diagram only when it explains more than text: a Mermaid flow for a new process, a small table for a choice.
5. Ask only when the answer changes the result. Otherwise go on with the recommended option and say so in one line.

## Rules

- One change per conversation topic. If the user starts a new topic, finish or park the current change first (one line).
- In Apply, write a test for each scenario of the change (`testing` skill).
- Keep the OpenSpec files current as you go; they are the record, not the chat.
- After Archive, end with the closing block (`communicate` skill).
