# Tasks

Branch `feature/comparison-start` from `main`.

## 1. Price history

- [x] 1.1 Check once against the real provider that a quotes request from 2000-01-01 for the default benchmark and gold succeeds and returns the same history as from 2020-01-01; keep the response only in `scratch/` and delete it afterwards (design D5 risk)
- [x] 1.2 `BenchmarkRefresher` requests a full history from 2000-01-01 for the benchmark and gold (D5); unit test with a fake source that the full request opens on 2000-01-01 and incremental requests are unchanged
- [x] 1.3 `BenchmarkPrices.firstPriceDate` reaches `StatusFile`: `firstPriceDate` in the `benchmark` and `gold` objects (D6); status test for both objects, and that the field is absent without prices

## 2. Comparison start

- [x] 2.1 Pure function `ComparisonStart.of` (D2): first trade, first benchmark and gold price days, gold only when compared, any first price after the opening; unit tests for trades before the history, trades within it, gold history shorter, no benchmark
- [x] 2.2 `LensRun.readPerformance` reads the compared window (opening on the comparison start, closing on the comparison date, with instruments) when the start is after the first trade, and carries it next to the since-first-trade result (D1); test with synthetic PP responses that exactly one extra period read happens, and none when the first trade is inside the history
- [x] 2.3 The since-first-trade benchmark and gold comparisons use the compared window (D3): lots held on the comparison start count with their value then, and the compared share is 100% for a synthetic portfolio with a fund bought before the history and still held; the panel's own figures (time-weighted return, IRR, bridge, contributions) still come from the full period
- [x] 2.4 After taxes: the compared window uses the shorter-period basis, and the Strategy step "Excess before and after taxes" is left out with a line naming the basis; the extra taxes of the cost of activity are estimated on the same basis over the window (D4); tests for both starts

## 3. Page

- [x] 3.1 Lead card on the Overview and in the Strategy view name the comparison start (the Performance tab since the first trade has no benchmark columns, D3) when it is after the first trade ("Compared from {date}, the first day with benchmark prices; positions held then count at their value on that day"); page tests for both cases
- [x] 3.2 Texts in `Texts`; no new colour, token or element outside the design guide (`openspec/specs/page-design/spec.md`)

## 4. Docs and verification

- [x] 4.1 README: the comparison start and why it exists (provider history), that the portfolio's own figures stay since the first trade, the after-tax basis it uses, the `firstPriceDate` fields of `status.json`, and the full history request; check each claim against the code
- [x] 4.2 `scripts/openspec validate comparison-start --strict` and `scripts/dev.sh test` pass
- [x] 4.3 Real run against the local PP: since the first trade the lead card names 2020-01-02, compares 100% of the capital, and its before-tax excess is within a few hundred euros of an independent same-money check; real data stays in `scratch/` and is deleted afterwards
- [x] 4.4 Privacy scan of the diff; commit as `feat(benchmark): ...` (MINOR: new `status.json` fields); push and open the pull request into `main` when the user authorizes it
- [x] 4.5 `scripts/dev.sh clean`

## Workflow follow-up

- Archive the change in a docs pull request after the merge, when the user asks.
