# Proposal

## Why

Since the first trade, the lead card on the Overview is titled with the date range from the first trade, for example
2018-01-04 to 2026-12-04. The comparison with the benchmark and gold opens later, on the comparison start (for example
2020-01-02, the first day with benchmark prices). The start is named only further down, in the row "Compared from". A
reader takes the figures for the whole history.

## What Changes

- When the comparison start is after the first trade, the Overview's date range for "Since first trade" opens on the
  comparison start and closes on the comparison date. A line next to it says the comparison starts on that day because
  no benchmark (or gold) prices exist earlier.
- The Performance view keeps the whole history in its heading, because most of its figures are the portfolio's own, and
  adds a line saying the benchmark comparison starts later.
- When the comparison start is the first trade, nothing changes. The period selector label stays "Since first trade".

## Out of scope

- The portfolio's own figures (time-weighted return, IRR, contributions): they keep covering the whole history.
- The Strategy view: its lead card has no date range heading and already shows "Compared from".
- The calculation of the comparison start and the after-tax basis.

## Capabilities

### Modified Capabilities
- `page-views`: new requirement "Lead card date range".

## Impact

- Code: `PerformanceSection` (panel model, Performance heading note), `OverviewSection` (heading), `Texts`.
- Tests: `PerformancePageTest`.
- Docs: `docs/calculations.md` (comparison start paragraph).
- No new request, setting or dependency.
