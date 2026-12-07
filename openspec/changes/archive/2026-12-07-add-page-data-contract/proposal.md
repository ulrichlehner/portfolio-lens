# Proposal

## Why

The page is built as HTML strings inside the Java job, so every figure exists only as markup. That blocks the next
steps: a new page in Svelte that can show the same figures in a clearer way, scenarios that recompute figures in the
browser, and a later move of the job from Java to TypeScript. All three need the figures as data, and all three must
not change a single figure by accident. Today nothing would notice if they did: the tests check parts of the page, not
every figure it shows.

## What Changes

- The job writes a second file next to `index.html`: `lens-data.json`, the **page data**. It holds every fact the page
  shows (holdings, returns per period, the benchmark and gold comparison, look-through exposures, funds and overlap,
  signals, strategy, risk budget, data quality, run metadata) as numbers and identifiers, not as text or markup.
- The page data carries a schema version. A JSON Schema in the repository describes it, and every run's output must
  pass it.
- The comparison instruments are described by name and role (for example "FTSE All-World (Vanguard)", role
  benchmark), so a page never has to show a bare role.
- **Golden files:** the synthetic test portfolios are run through the job and their page data is committed under
  `src/test/resources/golden/`. A test fails when a run produces different page data, and a figure can only change
  together with its golden file in the same pull request.
- **Page parity:** a test reads every figure from today's `index.html` and finds it in the page data, so the page data
  is proven complete before any new page is built on it.
- An ADR records the direction: a static page built from the page data, no server, and the job moving to TypeScript
  module by module after the new page ships, with Java as the reference until each module matches.

Out of scope:

- Any change to what `index.html` shows or how it looks.
- The Svelte page, scenarios, extra benchmarks and the fund watchlist (later changes).
- Porting any code to TypeScript.
- A server or an API. The page data is a file, like `status.json`.

## Capabilities

### New Capabilities
- `page-data`: the page data file, its schema and version, its privacy rules, golden files and parity with the page.

### Modified Capabilities
- `lens-job`: "Atomic output" covers the page data, written together with the page.

## Impact

- Code: a new `io.portfoliolens.data` package that maps `PageInput` to the page data with Gson; `LensRun` writes it
  atomically. `page/` changes only where a figure moves into a method that the page and the page data share.
- Tests: golden files for the synthetic portfolios (`PageSmokeTest`, `LargePortfolioTest` and the run tests that use
  `SyntheticUniverse`), a schema test, and a parity test against the current page.
- Size: the large synthetic portfolio's page data is about 11 MB (1.6 MB compressed); the design records the budget.
- Public interface: a new output file. Its fields are not part of the public interface until the new page uses it;
  the schema version is.
- Docs: `docs/configuration.md` (files Lens writes), `docs/how-it-works.md` (data flow), a new ADR in `docs/adr/`.
