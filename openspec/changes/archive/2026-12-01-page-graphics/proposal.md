# Proposal

## Why

Overview, Performance and Review show their figures only as text and tables. Review is the hardest to read: every
signal is a sentence that repeats its values, its window and the rule, so the size of a gap or how far a value is
past its threshold has to be read number by number. Charts exist only in Exposure, Funds and Data quality.

## What Changes

- Review opens with one count tile per signal group: performance (behind benchmark, behind portfolio, return for
  risk), structure (fund duplication, held via funds, small position), lots (lot at loss) and costs (costs against
  the result). A tile leads to its group. A group without signals is shown muted.
- Each signal becomes one compact row: subject, a small chart of the measured values against the threshold and one
  short value. The rule text and "why it fires" move into a disclosure per kind and per signal, available without
  scripts.
- Lot signals are grouped per instrument with the number of lots.
- Chart per signal kind: behind benchmark as gap bars per window; behind portfolio as instrument and portfolio
  return per period; return for risk as return and maximum drawdown next to the benchmark values; fund
  duplication and small position as a bar against the threshold line; held via funds as a stacked bar of direct and
  through-fund exposure with the threshold line; lot at loss as the lot return with the threshold line and the
  benchmark return; costs against the result as costs next to the result.
- Overview: the contributors become positive and negative bars, the largest exposures bars with their share, and
  the data quality line shows the small coverage bar.
- Performance: the value bridge becomes a waterfall chart, the contributions by kind positive and negative bars,
  and the instrument table shows a bar in the contribution column and in the excess return column.
- Funds and Data quality show their key figures in the same tile style as Overview.
- Every chart has a text equivalent, works without scripts and in light and dark, and keeps the stable layout of
  `page-views`.

This is a `feat` and releases a MINOR version: the page changes visibly. The look of `index.html` is not part of
the public interface, so nothing is breaking.

### Out of scope

- New data, calculations, requests, settings, `status.json` fields or cache entries.
- Changes to the signal rules, thresholds or kinds.
- Changes to the Exposure charts, the treemap or the overlap matrix.
- Interactive chart features such as zoom, brushing or animated transitions.
- Printing and export.

### Dependency

This change builds on the views, the Overview and the Performance sub-tabs of `page-views` (pull request #28). It
is implemented only after `page-views` is merged and archived. Its first task checks this and compares the
archived specs with these deltas.

## Capabilities

### New Capabilities

- `page-graphics`: how the page shows figures as charts: the chart rules shared by all views (text equivalent,
  threshold and benchmark marks, signs and direction besides colour, no scripts needed, stable layout, data
  colours) and the charts of Overview, Performance, Review, Funds and Data quality.

### Modified Capabilities

- `review-signals`: the requirement "Review section" changes its scenarios for the group tiles and the charts. New
  requirements add the group tiles, one compact row per signal with the rule and reasons in disclosures, lot signals
  grouped per instrument, and the chart of each signal kind.

## Impact

- Code: `page/ReviewSection`, `page/OverviewSection`, `page/PerformanceSection`, `page/PageWriter` (Funds and Data
  quality figures), `page/Style` (chart rules and data colour tokens), `page/Texts`, and a small shared chart
  renderer in `page/`. No change outside `page/` except tests.
- Page size: charts are drawn without adding elements to rows that repeat per period, so the page stays within the
  existing size test limits.
- Docs: README description of the page.
