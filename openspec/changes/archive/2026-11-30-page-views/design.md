# Design

## Context

The page is one static HTML file written by `page/PageWriter`, with sections rendered by `PageWriter`,
`PerformanceSection` and `ReviewSection`, styles in `page/Style` (design tokens on `:root`, four building blocks)
and scripts in `page/Script` and `page/PerformanceScript`. The address fragment already carries
`grouping`, `chart`, treemap `zoom`, `period` and `psort` (`Script.parseAddress`).

Observed causes of layout shifts:

- The Exposure tables use `table-layout: fixed` with column widths in `ch` on header classes (`th.num`,
  `th.rank`), resolved at header weight. That is why they are stable.
- The performance tables use `table.perf{table-layout:auto}`. Column widths follow the content, so a period
  switch, which rebuilds the tables in `PerformanceScript` from embedded JSON, moves columns.
- Rebuilt tables change their row count and height, and the content below them moves.
- Chips inside the name cell wrap names and change row heights.
- No rule reserves the scrollbar space, and numbers use proportional digits.

## Goals / Non-Goals

**Goals:**
- One view at a time with scripts, all views stacked without scripts, from the same markup.
- No layout measurement in script: stability comes from CSS and server-rendered markup.
- The page stays below the existing size limits.

**Non-Goals:**
- No client-side rendering framework and no network resource.
- No change to the Exposure charts, treemap navigation or the signal and performance calculations.

## Decisions

### D1 Views as sections with a view attribute
Each view stays a `<section>` with its heading, in the order of the spec. The script sets `data-view` on the root
element, and CSS shows only the matching section (`[data-view] section.view:not(.current){display:none}`).
Without scripts there is no `data-view`, so every section is shown and the tabs are plain links to the section
headings. Alternative: separate HTML files per view. Rejected because the page is one self-contained file and
shared addresses must keep working.

### D2 Address
`view=<id>` is added to the address fragment next to the existing parts, written by the same function that writes
the others. Without `view`, the mapping in the spec applies: `grouping`, `chart` or `zoom` → Exposure,
`period` or `psort` → Performance, otherwise Overview. Internal links (data quality line, chips, overview items)
set the view and the target in one address update, so the existing hash change handler does not reset the
grouping (the issue the review chips worked around).

### D3 Periods rendered on the server
All available periods are rendered on the server as stacked variants of the key figures, the instrument table,
the sub-tab panels and the Overview contributors. The script only switches which variant is visible and sorts rows
within a table body. `PerformanceScript`'s table building and the period JSON block are removed. Alternative: keep
the script rendering and fix widths. Rejected because the server-rendered 1-year view and the script-built views
would remain two implementations of the same table, and the no-script page needs the server rendering anyway.

### D4 Stacked variants keep the tallest height
Variants of one tab panel are placed in the same grid cell (`display:grid` with every variant at
`grid-area:1/1`), and inactive variants get `visibility:hidden`. The panel then has the height of its tallest
variant without measuring, and hidden variants are hidden from assistive technology. Without scripts only the 1-year
variant is shown, as the spec "Performance section without scripts" requires. The other variants stay in the
HTML with `display:none`.

### D5 Fixed column widths everywhere
Performance, open lot, Review and Overview tables switch to `table-layout:fixed` with `ch`-based widths per column
kind (amount, percent, percentage points, date, chips), following the Exposure tables' pattern and resolved at
header weight as there. The widths are wide enough for the longest value the formatting rules can produce for the
column kind. Name columns take the remaining width and truncate with an ellipsis, with the full name in the cell
title and the Review view.

### D6 Chip column
Chips move from the name cell into their own column of fixed width for two chips. A row with more kinds shows two
chips and "+n", which links to the first signal of the row in the Review view.

### D7 Global rules
`html{scrollbar-gutter:stable}` reserves the scrollbar space. `font-variant-numeric:tabular-nums` applies to
tables and key figures. The staleness notice already has reserved space in the top bar (existing requirement).

### D8 Overview
A new renderer `page/OverviewSection` builds the Overview from `PageInput`: the key figure row reuses the
summary data of Exposure and Performance, the contributors reuse `PerformanceAnalysis` results per period (as
stacked variants, D4), the first five signals come from `ReviewSignals.Result` in Review order, the largest
exposures from the look-through rows already used by the Company table, and the data quality line is the existing
one. It uses the card and type building blocks.

### D9 Toolbars
Each view may have a toolbar row directly below the top bar, sticky with it, using the existing control block.
Exposure's toolbar holds "Breakdown by" and the company search. Performance's holds the period tabs. Views without
controls have no toolbar row.

## Risks / Trade-offs

- [Rendering four periods on the server grows the page] → The page size test already covers four periods of 200
  instruments through embedded JSON. Server-rendered rows replace that JSON. The test keeps its limits, and the
  size is recorded in the task.
- [Fixed widths truncate long instrument names] → Truncation with the full name in the title and in Review.
  The name column takes all remaining width.
- [Hidden views lose their scroll position] → Each view keeps its own scroll position in memory while the page is
  open. On a view switch, the page scrolls to the top of the new view unless a link targets content in it.
- [Old bookmarks with `#grouping=...` land in a different place than before] → The mapping (D2) opens Exposure,
  where the grouping lives, so the user sees what the address names.
- [The no-script page gets longer by the Overview] → Overview is short. All other content is unchanged.

## Migration Plan

No data migration. The next run writes the new page because the Lens version is part of the input fingerprint.
Rollback is the previous release.

## Verification notes (tasks 4.4 and 6.2)

- Page size test (4,000 companies, 200 instruments, four periods, signals): 2,473,383 bytes and 29,656 elements,
  below the limits of 3 MB and 30,000 elements. The element margin is small; a later change that adds markup per
  period must reduce elements elsewhere or change the test with a reason.
- Browser check of the synthetic sample page on 2026-11-30 (light theme; the preview renders local files only
  in light): on a period switch and on sorting, all 12 instrument table columns keep position and width; the
  performance panel keeps its top and height; all rows, with and without chips, are 29.3 px high; sub-tab panels
  keep one height; view tabs keep their positions between a short and a long view; a chip switches to Review and
  selects the signal; every address change keeps the other parts; no console errors. At 800 px the Overview's
  two-column tables scroll inside their container, and the page has no horizontal scrollbar. The dark theme was
  not checked in the browser.
