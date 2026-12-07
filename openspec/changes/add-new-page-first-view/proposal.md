# Proposal: the new page, its design system and the first view

## Why

The page data contract (ADR 0001, `add-page-data-contract`) holds every figure of the page as facts. The next step is
a new page that reads it: clearer for people without a finance background, with fewer duplications, no layout shifts
and room for what-ifs later. It starts with the design system and the first of five views, "How am I doing?", and
ships next to today's page, which stays the default until all views are done.

## What Changes

- A SvelteKit app (Svelte 5, TypeScript, static build) in `web/`: the page shell, the design tokens of the approved
  design, and the view "How am I doing?".
- The build is one self-contained HTML file: scripts, styles and the two fonts inlined, nothing loaded from the
  internet, like today's page.
- Lens writes it as `lens-next.html` next to `index.html`, with the page data embedded. `index.html` does not change.
- Page shell: masthead with the five views (only the first is active, the others say "coming"), a three-way theme
  switch (dark, automatic, light), the period choice and the benchmark by its real name.
- "How am I doing?": the gap to the benchmark in euros as the headline, per year and how sure, "How €100 grew"
  (portfolio, benchmark, gold, with axes and values), three figures (value today, return, gap after taxes), "What made
  the gap" (the holdings that cost or helped most) and "Worth a look" (the first three signals). Coverage of the
  look-through appears only as a warning when low, otherwise as one footer sentence.
- Page data schema 1.1: adds the gap level of each period ("could be luck" or "a clear gap"), which today only the
  page computes. Additions only, so the version stays 1.
- Tests for the new page: unit tests (Vitest), browser tests (Playwright) on the synthetic page data from the golden
  files, a check for layout shifts and an accessibility check, in CI.

## Capabilities

### New Capabilities
- `new-page`: the app, its shell, design rules and the "How am I doing?" view.

### Modified Capabilities
- `page-data`: the gap level per period.

## Impact

- New: `web/` (SvelteKit app), a CI job for it, `lens-next.html` in the output directory.
- Java: `PageData` adds the gap level; the job embeds the page data into the built app and writes `lens-next.html`.
- Build: the release builds the app first and packs the HTML into the jar.
- Dependencies (all with licenses compatible with Apache-2.0): svelte, @sveltejs/kit, @sveltejs/adapter-static, vite,
  d3-scale, d3-shape (ISC), vitest, @playwright/test, axe-core (MPL-2.0, test only). Fonts: Syne and Schibsted
  Grotesk (SIL Open Font License), with their license files.
- Docs: README and `docs/how-it-works.md` name the new page as a preview.
- Not in this change: the other four views, the treemap, the benchmark switch with more than the configured
  benchmark, the what-ifs, the TypeScript job.
