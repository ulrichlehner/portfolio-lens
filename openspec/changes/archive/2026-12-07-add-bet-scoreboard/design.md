# Design

## Context

See proposal.md for the motivation. What exists and shapes the approach:

- `TradeMirror` already gives the money excess before taxes per instrument for a period, and its sum is the lead
  card's figure. The scoreboard is a grouping of that result, so the total needs no second calculation.
- `MonthlyReturns` gives the portfolio's monthly returns and the risk-adjusted comparison (`Risk`: mean excess,
  tracking error, information ratio, years needed). The verdict per row can reuse that calculation on another series.
- `FundOverlap` measures the shared weight of two held funds through the look-through. The benchmark's composition is
  not kept today: `BenchmarkLeaderCache` stores only its largest company.
- The Strategy view states measurements only, and a test checks its texts against a list of recommendation words.

## Goals / Non-Goals

**Goals:**

- One grouping (core, bets) computed in `core`, independent of the page.
- The total row is the lead card's figure by construction.
- No provider request when `LENS_CORE` is set, one cached composition request otherwise.

**Non-Goals:**

- Factor models, regions or sectors as bet names.
- A verdict from daily data. PP's REST API gives performance per requested interval, and monthly intervals are
  already the unit of the risk-adjusted comparison.

## Decisions

1. **Core by overlap with the benchmark, threshold 50%.** The same measure and threshold as the fund duplication
   signal, so "holds much the same" means one thing on the page. Alternative: instrument kind or fund name. Rejected,
   because neither tells a world fund from a theme fund.
2. **`LENS_CORE` overrides the split, `LENS_BETS` only groups.** A user without a provider key still gets the card by
   naming the core. Alternative: one setting for both. Rejected, because the common case needs no setting at all.
3. **A new class `BetScoreboard` in `core`** takes the `TradeMirror.Mirror`, the split and the monthly instrument
   returns and returns the rows. `StrategyCheck.Result` carries it as an optional part. `StrategySection` only renders.
4. **Monthly instrument returns from PP, one request per interval.** The run already asks PP once per interval for
   dividends. The new request reads the full instrument performance for the same interval. Requests go to the local
   PP only and need no provider budget. Alternative: derive monthly values from the lot data. Rejected, because PP
   already calculates the instrument return before taxes.
5. **Row return per interval: value-weighted instrument returns** at the interval's opening value. An interval counts
   for a row only when at least one of its instruments was held from opening to closing. The verdict reuses the
   calculation behind `MonthlyReturns.Risk`, moved to a shared method.
6. **The benchmark's composition is cached with the fund compositions**, through the existing composition store, with
   the same persistence rules. `BenchmarkLeaderCache` stays as it is.
7. **Excess per year uses the average capital of `BenchmarkAccount`**, the same denominator as the lead card's returns.

## Risks / Trade-offs

- [The run reads about twice as many monthly intervals from PP] → Requests are local and small. Measure the run time
  on the synthetic fixture and in one run against a local PP, and name it in the PR.
- [A user reads "bet" as a verdict on the instrument] → The card explains the word once, and the concept in the guide
  repeats it.
- [A bet with a short history and a large loss reads as proof] → The verdict column says "history too short" and the
  months it has.
- [Overlap near 50% flips a fund between runs] → `LENS_CORE` fixes the split. The card names the overlap of each core fund.

## Open Questions

- Whether the card should later follow the period selector. It does not change this change's specs.
