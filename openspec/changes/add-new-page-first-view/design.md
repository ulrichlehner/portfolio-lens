# Design

## Context

Today's page is built in Java (`page/`, about 12,000 lines) as one self-contained HTML file. The page data
(`lens-data.json`, schema 1) now holds its figures as facts. The approved design for the first view is the mock canvas
of the design work (file `project/Main.dc.html`, tokens in `.pl` and `.pl[data-theme="dark"]`), with invented figures.

## Decisions

1. **Svelte 5, TypeScript, Vite.** One page, so no router: SvelteKit's routing and server parts add nothing here.
   No server, no API.
2. **One file, data inside.** `vite-plugin-singlefile` inlines the scripts, styles and the fonts (woff2, subset to Latin) into
   one HTML file with an empty `<script type="application/json" id="lens-data">`. The job fills it with the page data
   and writes `lens-next.html`. The page works when opened from disk and loads nothing from the internet. For 4,000
   companies the file is about 12 MB, 1.8 MB compressed.
3. **Ships next to today's page.** `index.html` stays as it is until all five views are done; the PR that switches
   carries the before and after report. Until then the new page is a preview.
4. **Tokens before components.** `web/src/lib/tokens.css` holds the colour, type, space, radius and shadow tokens of
   the design, each with a light and a dark value. No colour, radius or shadow outside the token file.
5. **Accent is not data.** The design uses the same indigo for the accent and for "your portfolio" in charts, which
   breaks the rule "the accent is never data". The fix: `--you` keeps the indigo as a data colour; the accent for
   links, the active view and focus becomes `--ink` with an indigo underline only on the active view. Charts never
   use `--accent`.
6. **Numbers.** One `Num` component formats every figure: tabular figures for digits, separators set without them,
   so "1,978" has no gap; lining figures and no tabular figures on Syne. Minus as U+2212. Amounts with the currency
   code or symbol of the reporting currency.
7. **No layout shifts.** Fixed heights for the hero, the chart (aspect ratio) and the figure tiles; a period change
   swaps values, not layout. The browser test measures the cumulative layout shift and requires 0.
8. **Charts in SVG with d3-scale and d3-shape**, drawn by Svelte. "How €100 grew" has a y axis in euros starting at
   a round value, x ticks by month or year, the start line at €100, end labels with values, and a hover readout that
   also works with the keyboard.
9. **Wording lives in the page.** The page data has no wording; the app holds the texts of the first view in one
   module so the next views reuse them.
10. **Gap level from the page data.** Each period's `compare.reading` (difference, usual swing, level) and
    `compare.growth` are already in the page data, so the page shows the same verdict and growth as today's lead card.
    The schema stays 1.0.
11. **Tests.** Vitest for formatting and scales; Playwright on three fixtures (the synthetic golden page data:
    standard, with performance, large) at phone and desktop width, light and dark: screenshots for review, a layout
    shift check, axe-core for accessibility. CI runs them in the existing Node 22 setup.
12. **Build in the dev image.** `scripts/dev.sh` gets `web` tasks (install, test, build); the Maven build packs
    `web/build/lens-next.html` as a resource. A build without it writes no `lens-next.html` and logs why.

## Risks

- **Two pages for a while.** Today's page stays the reference; the new page reads the same data, so figures cannot
  differ, only their presentation.
- **Size.** The embedded page data of a large portfolio is large; a leaner format is a later schema version.
- **Build chain.** Java now needs a built web app. CI builds both; a missing web build only drops the preview.
