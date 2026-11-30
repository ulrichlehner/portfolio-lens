# Proposal

## Why

After `performance-insights`, the page shows returns, contributions and the benchmark comparison, but a user still
has to scan several tables to find the positions that deserve a second look: positions that trail the benchmark
over several periods, funds that duplicate each other, a share also held heavily through funds, or lots with a
large unrealized loss. Lens already has the data for these facts, and only Lens has the look-through.

## What Changes

- New Review section on the page, after Performance, that lists review signals. A signal is a fixed, documented
  rule over data the run already computed. Each signal names its subject, the measured values, the threshold and
  why it fires. It never recommends buying, selling or holding.
- Eight signal kinds with fixed thresholds:
  - `behind-benchmark`: excess return below zero in at least 2 distinct holding windows of the periods 1Y, 3Y and
    since the first trade;
  - `behind-portfolio`: time-weighted return below the portfolio's in at least 2 of those periods in which the
    instrument was held for the whole period;
  - `return-for-risk`: over a full-period holding window of at least 1 year, a lower return and a larger maximum
    drawdown than the benchmark over the same window;
  - `fund-duplication`: two decomposed funds overlap by 50 % or more;
  - `held-via-funds`: a company held directly whose exposure through funds is 1 % or more of the portfolio;
  - `small-position`: a position below 0.5 % of the securities value;
  - `lot-at-loss`: an open lot down 10 % or more since its purchase;
  - `costs-vs-result`: 1-year fees and taxes of 25 % or more of a positive gross result before costs.
- Holdings of less than 30 days and instruments with trade warnings do not fire signals. Signals that cannot be
  evaluated (for example without a benchmark) are listed with the reason instead of being left out.
- Rows in the Performance and Funds tables that have a signal show a chip that links to it in the Review section.
- The page gets five sections and the top bar links to all five.
- `status.json` gains a `signals` object with the state and, per signal kind, whether it was evaluated and how
  many signals fired.

This is a `feat` and releases a MINOR version: new `status.json` fields with new kind identifiers. No setting is
added and nothing existing changes incompatibly.

The change builds on `performance-insights` and is implemented after that change is merged and archived.

### Out of scope

- Any buy, sell, hold or switch recommendation, scores, rankings across signal kinds or "best alternative"
  suggestions. Lens states measurements only.
- Configurable thresholds or disabling individual signal kinds. Both can be added later as a compatible change.
- Fund running costs (TER, ongoing charges). Neither PP REST v1 nor Lens's provider data contain them, so
  `costs-vs-result` covers transaction fees and taxes only, and says so.
- Tax effects of selling, such as realizable losses for tax purposes.
- Signals over time (history of when a signal first fired) and notifications.
- New PP or provider requests. Signals use only data the run already has.
- Any change to Portfolio Performance or its API.

## Capabilities

### New Capabilities

- `review-signals`: the signal kinds, their rules and fixed thresholds, the exclusion of short holdings and
  warned instruments, the reasons stated with each signal, how signals that cannot be evaluated are reported, and
  how signals are presented on the page and in the status file.

### Modified Capabilities

- `breakdown-view`: the page has five sections (Performance, Review, Exposure, Funds, Data quality) and the top
  bar links to all of them.

## Impact

- Code: a new signal evaluation in `core` over the performance, benchmark, overlap and look-through results,
  `job/LensRun` and `job/StatusFile`, and `page` (new section, row chips, top bar, texts).
- No new requests to PP or the provider, no new setting, no new cache entry.
- `status.json`: new `signals` object (public interface, compatible addition).
- Docs: README section describing the Review section, the signal kinds and their thresholds, and that signals are
  not advice.
