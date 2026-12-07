# Design

## Context

`PageInput` already gathers everything a page needs before any HTML is built. The page data is a faithful,
markup-free serialization of it, plus the few values the page sections compute on their own (period variants,
formatted groupings). Those are moved to the data side or recomputed there, never changed.

## Decisions

1. **Source: `PageInput`, not the HTML.** The page data is mapped from the same model the page is built from, so both
   come from one set of inputs. Values that `page/` derives today (for example per-period variants in
   `PerformanceSection`) get a pure function that both the page and the mapper call.
2. **Gson, no new dependency.** Records in `io.portfoliolens.data` with explicit field names; `BigDecimal` for money,
   written as JSON numbers.
3. **Stable output.** Fixed key order and list order (by value, then ISIN), no timestamps beyond `generatedAt`, so
   golden files diff cleanly.
4. **Golden files with an update switch.** `-Dlens.golden.update=true` rewrites them; without it a difference fails.
   A changed golden file in a pull request is the visible record that a figure changed.
5. **Parity test.** Reads every element with a figure from today's page (it already marks figures with data
   attributes and classes) and checks the page data for each value at the page's precision.
6. **Size budget.** The large synthetic portfolio's page data (4,000 companies, 200 instruments) is about 10.8 MB,
   1.6 MB compressed; the test asserts it stays under 12 MB. Most of it is the look-through rows of the seven
   groupings. The new page may derive groupings from the company rows instead, which is a new schema version.
7. **Schema** in `src/main/resources/page-data/schema-1.json`, checked in tests by a small validator for the subset
   of JSON Schema it uses (types, required, enums), to avoid a new dependency.

8. **Units.** Amounts are in major units of the reporting currency, returns, shares and fractions are decimal
   fractions. The look-through presenter counts in minor units; the mapper converts them.
9. **Derived figures.** A record of the page model is written with its components plus the figures it derives
   without arguments (for example a gain or a difference). Figures that only a page section computes (after-tax
   returns, money excess per kind, the value bridge, the fund table) come from `PageFacts` and small static methods
   that the section itself uses, so they cannot drift apart.
10. **Known gaps of the parity test.** Three kinds of text are not checked: the revenue-data coverage line (worded by
    the presenter), the treemap's tile of the smallest companies (its size depends on the layout) and the worked
    example of the concentration concept. Fixed chart labels such as "Top 20" are constants, not figures.

## Direction recorded in the ADR

- The page becomes a static app that reads the page data; no server and no API.
- The job moves from Java to TypeScript (Deno) after the new page ships, one module at a time. A module moves only
  when its page data equals the Java output on every golden file. Java is removed after the last module.

## Risks

- **Missed figures:** the parity test is the guard; any figure it cannot match is listed, not ignored.
- **Golden churn:** synthetic inputs and a fixed clock keep runs deterministic; a flaky golden file is a bug.
