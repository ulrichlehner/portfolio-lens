---
id: 0023
title: Spacing that shows grouping
guide: ui-design
check: grep -q 'Spacing and grouping' .agents/skills/ui-design/ux.md
---

# 0023 Spacing that shows grouping

The `ui-design` guide now has spacing rules: one scale of role tokens, inside smaller than between, headings closer to what follows, nothing touches (`ux.md` section 5). `literals.sh` also lists raw spacing lengths, and `spacing-check.js` checks a rendered page and draws a spacing overlay.

## Do

1. Run `sh .agents/skills/ui-design/literals.sh` with the token source. List new spacing literals under `## Audit` in `docs/design-system.md`, as "no visible change" where a token holds the same value.
2. Run `spacing-check.js` on one page of every layout. List its findings in the audit as "visible change", with one line each on what users will see.
3. Change no UI. The user picks which visible steps to apply, as for the first audit.

## Check

`ux.md` in the guide has the spacing section.

## In the PR

One line: spacing audit added; no visible change. Then the "Needs you" item to pick the spacing steps.
