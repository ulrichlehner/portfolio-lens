# Proposal

## Why

The page grew from one Exposure view into five stacked sections. The answers to "how am I doing, what needs a
look, where is my risk" are spread over three of them, Performance alone stacks six full-width tables, the top bar
mixes global controls with controls that only affect Exposure, and switching a period rebuilds tables whose
columns then move. The "Stable layout" rule covers Exposure only.

## What Changes

- The page is organised in six views: Overview, Performance, Review, Exposure, Funds and Data quality. One view
  is shown at a time, and Overview is the default.
- The selected view is kept in the page address. Addresses of earlier pages keep working and open the view that
  their other parts belong to.
- Without scripts all views are shown one below the other, so the page still works offline and without scripts.
- The top bar holds only global elements: the view tabs (Review with its signal count), the valuation date, the
  generation time and the staleness notice. "Breakdown by" and the company search move into the Exposure view's
  toolbar, the period tabs into the Performance view's toolbar.
- New Overview view built from data the page already has: a key figure row (securities value, time-weighted
  return, excess over the benchmark, signal count), the largest contributors, the first signals, the largest
  exposures and the data quality line, each leading to its view.
- The Performance view shows its key figures and the instrument table. The value bridge, the contributions by
  instrument kind and the open lots move into sub-tabs. The contributor lists move to Overview.
- Signal chips sit in a fixed-width column, so rows keep their height.
- Stable layout applies to every view: switching views, periods and sub-tabs, and sorting, do not move column
  positions or widths, tab panels keep their height, and the page reserves the scrollbar space. Numbers use
  digits of equal width.

This is a `feat` and releases a MINOR version: the page changes visibly. The look of `index.html` is not part of
the public interface, so nothing is breaking.

### Out of scope

- New data, calculations, requests, settings, `status.json` fields or cache entries.
- New colour, radius, control height or shadow tokens. The existing design tokens and building blocks are used.
- Changes to chart kinds, the treemap, the signal rules or the look-through.
- Printing and export.

### Dependency

Both this change and `review-signals` modify the requirements "Page sections" and "Top bar". This change is
implemented only after `review-signals` is merged and archived. Its first task compares the archived specs with
these deltas.

## Capabilities

### New Capabilities

- `page-views`: the view model of the page: the views and their order, view navigation, the view in the page
  address and the mapping of earlier addresses, the views without scripts, view toolbars, the Overview content,
  the Performance sub-tabs, the chip column and stable layout across views.

### Modified Capabilities

- `breakdown-view`: "Page sections" becomes the list of views, "Top bar" holds only global elements, and
  "Self-contained static page" describes the page without scripts with all views shown.
- `performance-view`: the largest contributors move to Overview, the scripts-disabled view shows the sub-tab
  content one below the other, and the period selection also drives the Overview contributors.

## Impact

- Code: `page/PageWriter`, `page/Script`, `page/PerformanceSection`, `page/PerformanceScript`,
  `page/ReviewSection`, `page/Style` (layout rules with existing tokens), `page/Texts`, and a new Overview
  renderer. No change outside `page/` except tests.
- Page size: all periods are rendered on the server instead of built by script. The page size test must stay
  below the existing limits.
- Docs: README description of the page.
