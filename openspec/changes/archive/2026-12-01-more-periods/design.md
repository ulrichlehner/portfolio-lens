# Design

## Context

- `PerformancePeriods.Kind` has four values. `PerformanceSection` keeps a label per kind, and `StatusFile.periodId`
  maps each kind to an identifier.
- `LensRun` asks PP for the performance and the instrument performance of every available period: two GET
  requests per period.
- `ReviewSignals` compares fixed periods (`COMPARED_PERIODS`: 1 year, 3 years, since the first trade) and uses all
  periods only for the order of instruments. More periods therefore leave the signals as they are.
- `PerformanceSection` renders every period as a variant of a stack, and `PerformanceScript` switches between
  them. The large portfolio test (200 instruments, four periods) has 27,572 of 30,000 elements and 2.74 MB. One
  period costs about 3,500 elements and 0.25 MB.
- The Exposure view already builds rows on demand from JSON embedded in the page (`lens-data`).
  `TreemapParityTest` runs the page script in Node in the dev container and compares it with the Java result.
- `EulerpoolBenchmarkSource.priceCurrency` reads `currency` from the `etf/profile/<isin>` response. The refresher
  requests the profile on every full refetch, which happens at least every 30 days. `BenchmarkCache` stores version
  1 JSON with named fields.
- A period whose benchmark return is missing drops the benchmark and excess tiles and adds a notice below the row.
  So the row changes from five tiles to three when switching periods.

## Goals / Non-Goals

**Goals:**
- seven periods everywhere a period applies, with one selection for Overview and Performance
- no layout shift between periods
- the benchmark named
- the size limits kept with every period available

**Non-Goals:** see the proposal's "Out of scope".

## Decisions

### D1. Seven period kinds

`Kind` gains `TWO_YEARS`, `FIVE_YEARS` and `TEN_YEARS`. The tab order is YTD, 1 year, 2 years, 3 years, 5 years, 10
years, since the first trade. A period of n years opens n years before the valuation date, as 1 year and 3 years
do today. The status identifiers are `2y`, `5y` and `10y`.

### D2. Default period rendered, others as data

The server renders the default period as today. Every other available period goes into one JSON block
(`perf-data`), and each of its tables and figures is stored as finished text:
- the key figure items: label, value, note, hint
- the instrument rows: cells with text, sort key and bar style, marks, chips, detail text
- the bridge, kinds and ranking rows
- the lead card and the returns-per-period highlight of the Overview

The script builds a period's markup from that data the first time it is selected, using the same structure as
`PerformanceSection.tableHtml` and `rowsHtml`. After that it switches between built periods.

- **Why finished text:** the script only assembles markup. Amounts, percentages and bar positions stay formatted
  and computed in Java, so the two cannot round differently.
- **Size:** about 150 bytes per instrument row and period, so roughly 30 KB per period for 200 instruments, against
  0.25 MB rendered.
- **Alternative:** `<template>` elements per period. Rejected: they keep the bytes, and the size test counts their
  markup.
- **Without scripts:** only the default period shows. The data block is not used.

### D3. Parity test

A Node test, like `TreemapParityTest`, builds the default period from its own embedded data with the page script.
It compares the result with the server markup of that period: key figures, every table row and every chart style.
This keeps the two builders from drifting apart.

### D4. One selection for two views

The Overview gets the same period tabs in its toolbar. Both tab lists change one shared state, which is kept in
the page address (`period`). The returns-per-period chart of the Overview lists all seven periods, rendered once,
and the script moves the `cur` mark.

### D5. Same tiles in every period

The key figure row always has the same tiles. With a benchmark these are: time-weighted return, money-weighted
return, performance-driven change, benchmark return and excess return. A figure a period cannot show is a muted
tile, "not available", with the reason as its context line. The notice below the row (`view-notice`) is dropped
for this case. Without a benchmark at all, the row has three tiles in every period, so it does not shift either.

### D6. Layout while a period is built

Built periods join the stack, so the period variants already built keep one height. A period built for the first
time may make the content below the toolbar taller or shorter, but never what is above the period tabs. That is
what the modified "Stable layout across views" allows.

### D7. Benchmark name

- **Reading it:** `priceCurrency` becomes `profile` and returns the currency and an optional `name`, a non-blank
  string. The name is cut to 120 characters.
- **Storing it:** `BenchmarkCache.Data` gains `Optional<String> name`, written as an optional field `name`. The
  version stays 1. The previous release reads only its named fields, so it ignores the new one, and this release
  reads a file without `name` as having no name.
- **Old caches:** when the cache has prices but no name, the next update requests the profile once. That is the
  only extra provider request.
- **Showing it:** the page names the benchmark as "<name> · <ISIN>", and as the ISIN alone without a name. The name
  never goes into `status.json` or the log.

## Risks / Trade-offs

- [Two builders of the same markup] → finished text from Java and the Node parity test (D3).
- [A period built later than the page load may be slow on large portfolios] → it is built once and kept. 200 rows
  of string assembly take milliseconds.
- [Up to six more PP requests per recalculation] → they run only when the inputs changed, as today, and are GET
  requests on loopback.
- [The provider may not return a name for ETFs] → the ISIN stays as the fallback. Task 1.1 checks the response with
  the user's own key and keeps no payload.

## Migration Plan

None for the page, which is regenerated on every run. The benchmark cache migrates itself (D7). Rollback is a
revert; the previous release ignores the `name` field.

## Verification notes

- `scripts/dev.sh test` passes with 712 tests:
  - `PerformanceTableParityTest` builds an instrument table with every kind of cell in Node with the page script
    and compares it byte for byte with the server's markup. It ran and passed (not skipped).
  - `BenchmarkRefresherTest` covers the name being asked once for a cache without one.
  - The page tests check that every period has the same key figure tiles.
- Large portfolio test with every available period: 2,795,905 bytes and 19,600 of 30,000 elements. With five
  periods rendered on the server, before D2, it was 30,328 elements, over the limit.
- **Task 1.1:** the benchmark's `etf/profile` response has a `name` field. It was checked with the user's key,
  the response kept in `scratch/` and deleted.
- **Task 1.3:** a cache written by this release has an optional `name`, which the previous release ignores. A cache
  without one gets a single profile request, and an empty name records "asked, none given", so the profile is not
  asked again daily. That second case was found by the refresher tests.
- **Task 2.2:** `ReviewSignals` names its compared periods (1 year, 3 years, since the first trade) and uses all
  periods only for the order of instruments. Its tests pass unchanged, so no separate test was added.
- Real page in the browser at 1440 × 1000:
  - Six of seven periods are available; 10 years is disabled.
  - Each period is built on first selection, with no console errors.
  - The five key figure tiles keep the same width in every period. "Since first trade" shows the benchmark tiles
    as "not available" with the reason.
  - The Overview's period tabs change the Performance selection and the address.
  - The run had today's benchmark prices cached and made no provider request. So the name will arrive with the
    next day's update, as specified for an older cache.
