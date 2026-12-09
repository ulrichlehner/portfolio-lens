# Design system

Portfolio Lens writes one static HTML page. This file is the short design brief and the last UI audit.
The rules of the page live in the [page design spec](../openspec/specs/page-design/spec.md) and in
project rule 8 in [AGENTS.md](../AGENTS.md). This file does not repeat them.

## Brief

- **Audience.** Private investors who use Portfolio Performance and want to see what their funds hold
  and whether their way of investing pays off ([README](../README.md), [how it works](how-it-works.md)).
- **Purpose.** One page that works offline: overview, performance, strategy, signals, exposure, funds,
  data quality. It reads only and never gives advice.
- **Mood.** Calm and factual, like a statement: dense tables, few colours, three text emphasis levels,
  state colours only for ahead and behind. No brand assets.
- **Avoid.** Colour as the only carrier of meaning, chart colours on controls, the accent as data.
- **Tokens.** CSS custom properties on `:root` in
  [`style.ts`](../job/src/page/style.ts), one light block and one dark block.
  Groups today: surfaces, text levels, accent, state colours, data colours (`--c-*`, `--tm-*`, `--cov-*`,
  `--mx-*`), type sizes `--fs-*`, spacing `--sp-*`, radii, control height, shadow, column widths `--w-*`,
  bar heights. `StyleTest.*` (Deno tests) check the light/dark pairs, hex literals outside the blocks, and some contrast pairs.
- **Themes.** Light and dark follow the system (`prefers-color-scheme`, `color-scheme: light dark`).
  There is no switch on the page, so nothing to store and no flash before first paint.
- **UI kit.** None. Hand-written CSS in `style.ts`, scripts in `script.ts`, `view_script.ts` and
  `performance_script.ts`, SVG charts written in TypeScript and in the page script.

## Audit

Read-only, on synthetic pages from `PageSmokeTest` and `LargePortfolioTest` (`-Dlens.demo`). No code changed.

### Raw literals

- **Colour.** `literals.sh` on the extracted CSS finds 1 literal: `stroke:rgba(0,0,0,.25)` on treemap
  labels. Outside the CSS, the treemap and its legend bypass the tokens: `ChartColors.java` and
  `tileColor()` in `Script.java` write `#2CA02C`/`#1F77B4` and blends as SVG `fill` and inline
  `background`. They are the same in both themes and duplicated in Java and JS.
  `StyleTest` checks hex only, so `rgba()` passes it.
- **Size.** 307 `px` values outside `:root`: 111 spacing declarations (margin, padding, gap) use raw
  `px` (61 use `--sp-*`), about 60 widths, heights and offsets. Raw font sizes in charts: 10, 11 and
  12 px. Line heights are mixed (1, 1.25, 1.3, 1.4, 1.45, 18–26 px). Radii: 2 px (3), 4 px (2), 50 %.
- **Duration.** One: `transition: transform .15s ease` on the disclosure chevron.
- **Breakpoints.** 640, 700, 1100, 1280 px and `min-height: 960px`, plus a 640 px container query.
  None is named. `literals.sh` cannot see Java sources; it ran on CSS taken from the built page.

### Missing token groups

| Group | State |
| :--- | :--- |
| Colour, type size, spacing, radius, shadow, control height | present |
| Typography | no font family, weight or line-height tokens; font stacks are literal |
| Spacing | 4 steps; many gaps use other raw values (6, 10, 12, 14 px) |
| Layout widths | column widths present; page width `1680px`, hint width `420px` are literal |
| Breakpoints | none named (CSS cannot use custom properties in media queries; name them in the spec) |
| Elevation | one `--shadow`; no levels |
| Motion | none: no duration or easing token |
| Z-index | none: literal 5, 15, 19, 20 |

### Contrast (WCAG 2.2 AA, computed from token values)

Text levels (`--fg`, `--muted`, `--faint`), `--accent`, `--good` and `--bad` pass 4.5:1 on `--bg`,
`--panel`, `--row-alt` and `--hover` in both themes. Failing pairs:

| Pair | Light | Dark | Need | Use |
| :--- | ---: | ---: | ---: | :--- |
| `--warn-line` as text on `--bg` / `--panel` | 2.38 / 2.46 | pass | 4.5 | `.card-mark`, warning summary, `.health-warning` |
| `--tm-label` (white) on `--c-direct` | 3.40 | 3.40 | 4.5 | treemap labels on mostly-direct tiles (11 px) |
| `--tm-label` on `--tm-other` | 2.90 | pass | 4.5 | merged treemap tile label |
| `--line` on `--panel` / `--bg` | 1.38 / 1.33 | 1.39 / 1.53 | 3 | border of select, search, buttons |
| `--warn-line` on `--warn-bg` | 2.25 | pass | 3 | stale chip and warning border |
| `--good-line` / `--bad-line` on their tint | 1.44 / 1.48 | 1.91 / 1.82 | 3 | lead card outline (the tint itself marks the card) |
| Data marks on `--bg` | `--c-share-2` 1.77, `--cov-ungrouped` 2.13, `--cov-unverified` 2.13, `--cov-cash` 2.52, `--tm-other` 2.80 | `--c-share-2` 2.12, `--tm-other` 2.35 | 3 | bars and segments; legends carry the text |

Treemap labels have a dark halo, so their real contrast is a bit higher; the check above ignores it.

### Overflow and motion

- **320 px.** No horizontal scroll: `scrollWidth <= clientWidth` in every view, light and dark,
  on the small and the large synthetic page (Chromium, Playwright in Docker). 375 px also passes.
- **Reduced motion.** The only transition (chevron) is turned off under `prefers-reduced-motion`.
  No animations run (`document.getAnimations()` is 0). Scrolls are instant. Nothing to fix.
- **Other.** No `forced-colors` rules; `.back` and `.show-more` are 22 px high on a mouse (target
  minimum is 24 px unless spaced). `.health-ok` and `.health-error` use data colours (`--cov-*`) as text, against rule 8.

### Not checked

Axe or another automated scan, keyboard paths and focus order, screen readers, Windows forced colours,
a real phone, hover/focus/selected states beyond the token pairs, the dark-halo effect on treemap
labels, and a page with real data.

## Steps

1. **Name what exists** - done (change `name-ui-tokens`), no visible change. Add tokens with today's values: motion (`--dur-*`,
   `--ease`), z-index (`--z-*`), font families, line heights, page width; move the `rgba` halo into
   `:root`; list the breakpoints in the spec. Make `StyleTest` also reject `rgba()`/`hsl()`.
2. **Spacing to tokens** - done for values that match a step (4, 8, 16, 32 px), no visible change.
   Open: values that do not match (2, 6, 10, 12, 14 px) would change by 1–4 px: a visible step of its own.
3. **Treemap colours as tokens** - done, no visible change (tile mixes may differ by one unit per
   colour channel through rounding). Read tile and legend colours from `--c-direct`
   and `--c-indirect` (blend with `color-mix`) instead of hex in Java and JS.
4. **Warning text** - visible change: the warning mark and warning text get a darker amber in the
   light theme (new text token, `--warn-line` stays for lines).
5. **Control borders** - visible change: select, search and small buttons get a darker outline
   in both themes so they read as controls (new `--line-strong` or similar, 3:1).
6. **Treemap labels** - visible change: labels on green and merged tiles switch to dark text, or the
   tiles get darker, so 11 px labels reach 4.5:1.
7. **Weak data colours** - visible change: the light share bar, "ungrouped", "unverified" and "cash"
   segments, and the merged tile get deeper shades to reach 3:1 against the page.
8. **Small buttons** - visible change: `.back` and `.show-more` grow from 22 to 24 px.
9. **Lead card outline** (optional) - visible change: a stronger green/red outline. Not required
   while the tint marks the card.

## New page on phones

- **Fits the screen.** No view scrolls sideways from 320 px up. Names in table and list rows show at most two lines
  (three on the holding cards of "Try it") and end with "…"; the full name stays in the page for screen readers and
  shows as a tooltip. Headings and sentences wrap in full. `tests/e2e/phone.spec.ts` checks every view at 320 and
  375 px, light and dark, with long synthetic names (`web/scripts/long-names.mjs`).
- **View tabs.** When the tabs do not fit their row, a previous and a next button sit at its ends. A button is
  disabled, not hidden, at its end, so an extra tap does nothing instead of opening the tab that slid under the
  finger. The row fades only at an end where more tabs follow, the open view's tab is scrolled into view, and the
  buttons stay out of the tab order (each tab takes focus and scrolls into view on its own). The logic is in
  `web/src/lib/scrollrow.ts`.
