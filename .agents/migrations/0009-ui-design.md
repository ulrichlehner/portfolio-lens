---
id: 0009
title: UI design standard
check: grep -qx 'UI: none' AGENTS.md || { test -f docs/design-system.md && grep -qi '^## Audit' docs/design-system.md; }
---

# 0009 UI design standard

Projects with a user interface keep a design brief, tokens before components, and measured accessibility (`ui-design` skill, ADR 0043 upstream).

This migration changes no visible UI. It only writes a document. Visible changes come later, one step at a time, and only when the user agrees.

## Do

1. No user interface (library, CLI, service, infrastructure): add the line `UI: none` above the playbook block in `AGENTS.md`. Done.
2. Otherwise write `docs/design-system.md` from what the project already has: audience and mood if known, where the tokens live (or "none yet"), themes, and the UI kit in use. Ask the user only for what the code cannot tell you.
3. Add a section `## Audit` to it. Run the `ui-design` audit read-only and list the gaps: raw literals (`literals.sh`), missing token groups, contrast failures per theme, overflow at 320 px, missing reduced motion. Change no code.
4. Group the gaps into steps. Mark each one "no visible change" or "visible change", with one line on what users will see.

## Check

`AGENTS.md` says `UI: none`, or `docs/design-system.md` has an `## Audit` section.

## In the PR

One line: design brief and read-only UI audit; no visible change. Then add one "Needs you" item: "Pick which UI steps to apply". Offer the steps as clickable options (apply, skip, later). Apply each chosen visible step in its own PR, with before and after screenshots.
