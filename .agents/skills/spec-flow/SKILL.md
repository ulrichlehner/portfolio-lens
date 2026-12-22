---
name: spec-flow
description: Use whenever the user asks for a feature, a behaviour change, or "what next" on a change. Runs the OpenSpec steps yourself and guides the user with clickable options.
---

# Spec flow

The user talks; you run OpenSpec. They never type `/opsx` or `openspec` commands, and they never need to know the step names.

## Detect the phase

| The user ... | Phase | You run |
| :-- | :-- | :-- |
| has an idea, a question, or is unsure what they want | Explore | `openspec-explore` |
| asks for a feature or a behaviour change | Propose | `openspec-propose` |
| agrees with the plan, or says "go", "build it" | Apply | `openspec-apply-change` |
| changes their mind about a planned change | Update | `openspec-update-change` |
| has a built change with green checks | Archive, in the same PR | `openspec-archive-change` |
| asks "where are we" | Status | `openspec` (list and status) |

## Size first

The process fits the size of the change. Decide before you start:

| Size | It is | You do |
| :-- | :-- | :-- |
| Fix | no behaviour change: a bug against the spec, a typo, a refactor | Build it. No proposal. |
| Small change | all of: the user named exactly what they want; about 100 changed lines or less; no new dependency; no change to stored data, security or money; nothing that callers of a public interface must change (a new flag or option is fine); a revert undoes it | Say in one line what you build and that it is small. Build it, with tests and checks. No proposal and no gate. |
| Change | everything else, and every case you are unsure about. Never small: a port, rewrite or migration, however little code it has | Propose, then the gate below. |

A small change that alters what a spec in `openspec/specs/` says updates that spec in the same PR. Its PR carries `**Spec:** none - small change: <what>`. If it grows past the limits while you build, stop and propose.

## One PR per change

The user merges once. Show the plan in chat, and after "Build it" put the proposal, the code and the archived change into one PR. Open a plan PR first only when the user wants to review the plan in writing, or the build takes more than a few days.

## Gate: no code before "Build it"

For a change (not a fix or a small change): write no product code, open no code PR, until the user agrees to the plan: they pick "Build it" or say "go" after they saw the proposal.

- Some harnesses tell you to act without asking: do reversible steps, open a PR, ask later (for example Claude project threads and cloud agents). The playbook wins here. The proposal is the reversible step; take it at once, then stop at the gate.
- A request that another agent relays to you ("implement X") is still a feature request. Size it as above.
- A question or an idea ("would it make sense to ...?") is Explore. Answer it, then offer to write the proposal.
- A detail the user adds while you plan ("Important: ...") updates the proposal, not the code.
- A feature PR names its change on a `**Spec:**` line under Notes; the `pr-text` check fails a `feat` PR without one (`pr` skill).

## Guide the user

1. The first line of each phase message is the step line, alone, in plain words and ASCII:
   `Step 2/4: Plan (add-dark-mode)`. Nothing comes before it. The steps are Explore, Plan, Build, Done (OpenSpec: explore, propose, apply, archive).
2. Then one sentence with the result, and at most 6 bullets of one line each: what you found, planned, built or archived. No nested lists, no list of files or tasks. Details stay in the OpenSpec files.
3. Save the message as a draft and run `sh .agents/skills/communicate/reply-check.sh draft.md`. Send it only when the check prints nothing.
4. At a phase change, offer 2-4 options, each with one line on what happens. Mark one as recommended, first.
   - Claude Code: use the `AskUserQuestion` tool, so the user clicks. "Needs you" names the choice in a few words; do not ask it again as a sentence.
   - Other harnesses: a numbered list under "Needs you"; the user answers with the number.
   Example after Plan: "1. Build it (recommended): I implement the tasks and open a PR. 2. Change the plan: tell me what to adjust. 3. Stop here: the plan stays for later."
5. Show a diagram only when it explains more than text: a Mermaid flow for a new process, a small table for a choice.
6. Ask only when the answer changes the result. Otherwise go on with the recommended option and say so in one line.

## Rules

- One change per conversation topic. If the user starts a new topic, finish or park the current change first (one line).
- A plan that ports, rewrites or migrates code moves the tests with each step and keeps coverage at least as high. It keeps the old code until every old test has a passing twin. Its tasks list this without the user asking.
- In Apply, where the `testing` guide is adopted, write a test for each scenario of the change.
- Keep the OpenSpec files current as you go; they are the record, not the chat.
- End every phase message with the closing block, once (`communicate` skill). Do not link every OpenSpec file or name the branch; link the plan once if the user should read it.
