# Design

## Context

- PP's REST endpoint `/performance/instruments` takes `ttwror` from `LazySecurityPerformanceRecord`, which builds its
  index with `PerformanceIndex.forInvestment`. That filters the client with `ClientSecurityFilter`, which ignores tax
  transactions, adds the taxes back to buy, sell and delivery amounts and books dividends before their taxes. Fees stay.
- PP's portfolio `ttwror` from `/performance` is after taxes, because taxes leave the accounts without being removals.
- Lens's instrument contribution is gains plus dividends less fees and taxes, so it is after taxes.

## Goals / Non-Goals

**Goals:**
- Each instrument comparison uses the instrument's before-tax return exactly once.
- `behind-portfolio` puts two before-tax returns side by side.

**Non-Goals:** see the proposal's "Out of scope".

## Decisions

### D1. The instrument return as reported

- `excessReturn = ttwror − benchmark return over the holding window`. `benchmark-best-practice` D4 is withdrawn.
- **Rejected:** adding back per interval (built and measured during this change). It counts the taxes twice like the
  per-period add-back, and it doubled the PP requests.

### D2. `behind-portfolio` before taxes

- The portfolio side is `PeriodBenchmark.portfolioBeforeTax` when a benchmark comparison exists for the period, else
  the period's own add-back (`BenchmarkComparison.periodBeforeTax`), which needs no prices.
- The measure keeps its name `PORTFOLIO_RETURN`; the rule text names the basis.

## Risks / Trade-offs

- **[`behind-benchmark` and `behind-portfolio` fire more often]** → expected, the earlier figures favoured taxed
  instruments.
- **[PP could change its instrument calculation]** → the v1 contract keeps the meaning of `ttwror`; a spec scenario
  pins the expectation.
