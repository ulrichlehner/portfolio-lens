# Proposal

## Why

The UI audit in `docs/design-system.md` found values the page uses without a token: one colour literal, the treemap
colours written as hex in Java and in the page script, durations, layers, font families, line heights, the page width
and many spacing values. Steps 1-3 of that audit give these values names without changing what anyone sees, so later
visible changes touch one token instead of many rules.

## What Changes

- Step 1, name what exists: new tokens on `:root` with today's values: motion (`--dur-1`, `--ease`), layers
  (`--z-head`, `--z-hint`, `--z-tool`, `--z-bar`), font families (`--font`, `--font-mono`), line heights
  (`--lh-1` to `--lh-5`), widths (`--w-page`, `--w-hint`) and the treemap label halo (`--tm-halo`, light and dark).
  The page design spec lists the breakpoints, which CSS cannot read from tokens. `StyleTest` also rejects `rgba()`,
  `hsl()` and `hsla()` outside the token blocks.
- Step 2, spacing to tokens: every margin, padding and gap value of 4, 8, 16 or 32 px uses `--sp-1` to `--sp-4`.
  Other values (2, 6, 10, 12, 14 px and negative ones) stay as they are: changing them would be visible.
- Step 3, treemap colours as tokens: tiles and their legend take their colours from `--c-direct` and
  `--c-indirect`. A tile carries only its direct share in 5 % steps; CSS mixes the two colours (`color-mix`). Java and
  the page script no longer hold the hex values.
- `docs/design-system.md`: steps 1-3 marked done.

No visible change: the mixed tile colours can differ from today's by rounding, at most one unit per colour channel.
This is a `refactor`: no release.

Out of scope:
- visible steps 4-9 of the audit (warning text, control borders, treemap labels, data colours, button size, lead card
  outline);
- spacing values that do not match a spacing step, and line heights in px that set a box height;
- the onboarding guide (change `add-page-guide`), which builds on these tokens.
