---
name: guides
description: Offer, adopt and set up the playbook's optional guides (testing, UI design, maintenance, CI speed, dev tooling) - one clear multi-select choice that is never missed, then a PR that sets up the chosen ones. Use when session start lists open or wanted guides, after a playbook update, when adopting the playbook, and when the user asks which standards fit the project.
---

# Guides

The playbook has a small core that every project follows (`AGENTS.md`) and optional guides (ADR 0047). A guide is a skill with an "Adopt" section and a check. Until a project adopts it, a guide changes nothing and blocks nothing: no migration, no CI check, no session-start work.

`.agents/guides.md` lists the guides. `sh .agents/scripts/guides.sh` shows each one with its state. Choices live in `.agents/playbook.lock` as `guide <name> <state>` lines:

| State | Meaning | Session start |
| --- | --- | --- |
| open | Nobody chose yet. | Offers it, every session. |
| wanted | The user chose it; not set up yet. | Asks you to set it up. |
| adopted | Set up. Its check runs in CI. | Nothing. |
| declined | The user said no. | Nothing. `./agent guides` still lists it. |

## Offer

Never let an offer slip. When session start lists open guides, offer them in your first answer, before other work, and again every session until each one is adopted or declined.

1. Read the project first and pick a recommendation per guide: `ui-design` only with a user interface, `testing` where there is code, `ci-speed` where CI runs on PRs. A guide marked "(already set up)" passes its check: recommend adopting it, it needs no work.
2. Ask one multi-select question: one option per open guide, one line on what it brings, "(recommended)" on your picks. Use your harness's question tool (Claude Code: `AskUserQuestion` with `multiSelect`; max 4 options per question, so split into two questions if needed).
3. No question tool: a numbered list under "Needs you". The user answers with numbers, "all" or "none".
4. Also offer "Not now" (asked again next session) and "Never" for the rest (declined).

Record each answer at once:

```sh
sh .agents/scripts/guides.sh --set <name> wanted     # chosen; "adopted" if already set up
sh .agents/scripts/guides.sh --set <name> declined   # never
```

"Not now" records nothing: the guide stays open and comes back next session.

In a plain terminal, the user runs `./agent guides` for the same choice.

## Set up

For guides in state "wanted":

1. Work on a branch `agent-playbook/guides`.
2. For each guide, follow the "Adopt" section of its skill. Change no visible UI and write no new feature code; list larger work as "Needs you" decisions.
3. Run its check (the `check:` line in `.agents/guides.md`) until it passes. Then `sh .agents/scripts/guides.sh --set <name> adopted`.
4. Commit: `chore: adopt the <name> guide`. Open one PR with the `pr` skill, one line per guide.
5. Add "Merge the guides PR" to "Needs you". Close with "Next: you merge the PR."

## Leave a guide

The user can change their mind at any time: `--set <name> declined` stops its checks and session-start work. Nothing is removed from the project; say what stays (for example the `## Tests` section) in one line.
