# Tasks

## 1. Job
- [ ] 1.1 Branch `feat/add-today-view`. `job/src/core/today.ts`: last price day, periods, percentages, bridge, IRR; a unit test per scenario.
- [ ] 1.2 PP reads: valuation-date periods, trades with costs, dated holdings; measure the added time on the owner's machine.
- [ ] 1.3 Compare value, change, gain and IRR with PP for the same scope on the owner's machine; only the differences leave it.
- [ ] 1.4 Page data 1.7.0: schema, writer, golden files, integration tests with `FakePpServer`, without a benchmark and with old benchmark prices.

## 2. Page
- [ ] 2.1 `Today.svelte` with headline, value chart, tiles, bridge and holdings; a unit test per scenario.
- [ ] 2.2 First tab and opening view; older page data; the other addresses unchanged.
- [ ] 2.3 Demo data for the view, synthetic. Browser tests: periods, sorting, keyboard, no layout shift, no sideways scroll at 320 px, axe in light and dark.

## 3. Docs and evidence
- [ ] 3.1 `README.md`, `docs/how-it-works.md` and `docs/calculations.md` (what each figure means and leaves out).
- [ ] 3.2 Screenshots from synthetic data for the PR.
- [ ] 3.3 `scripts/dev.sh test`, all checks and a privacy scan of the diff, then one PR into `main` with the archived change.
