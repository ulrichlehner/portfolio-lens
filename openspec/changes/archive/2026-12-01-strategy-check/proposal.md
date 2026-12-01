# Proposal

## Why

The user's real questions are about the strategy as a whole: "Am I doing well? Am I overdoing it? Would a simple
FTSE All-World ETF have done as well, without the trouble? What would I need to beat the market meaningfully?" And,
before acting: "What would it cost to switch a fund to the benchmark, or to sell a position?" Professional investors
answer these with the same few tools, and Lens has most of the data:
- **Cost of activity:** what the chosen way of investing costs per year compared with holding one ETF.
- **Evidence:** whether the excess return is large and steady enough to tell skill from luck (tracking error,
  information ratio).
- **Scenarios with break-even:** the cost of an action now, set against the outperformance it would need.

## What Changes

- **New view "Strategy"**, after Performance. It answers in this order:
  1. **Verdict:** the after-tax comparison with the same money in the benchmark since the first trade, from
     `after-tax-comparison`.
  2. **Cost of activity per year, in money and % of the average capital:**
     - order and account fees
     - taxes paid on realized gains, which an ETF held unsold would have deferred
     - running costs (TER) of the held funds above the benchmark's
  3. **Evidence:** the yearly excess return against the benchmark, its tracking error and the information ratio,
     with the number of years needed to tell this excess from luck at the usual 95% level.
     Wording: "consistent with luck" or "distinguishable from luck", never "skill".
  4. **Hurdle:** the cost of activity against the measured excess, which is already after those costs, so the
     view shows the excess before them.
- **Scenarios** that start from an action the user picks, never from a suggestion:
  - **Keep or switch a fund to the benchmark:** the tax a sale would cost today, the yearly TER difference, and the
    break-even. "Switching pays off over 5 years unless the fund beats the benchmark by more than N% a year." This
    is shown for 5 and 10 years.
  - **Sell a position:**
    - which lots FIFO would sell, the realized gain and the tax at the rate
    - lots at a loss elsewhere that could offset that gain
  - **Cost drag:** each position's yearly costs projected over 5 and 10 years, at a low, middle and high return
    taken from the benchmark's own rolling 5-year history and named as such.
- **Facts, not advice:** every statement is a measurement or a condition ("unless …", "if …"). The view states that
  it gives no recommendation, and the existing texts test extends to it.
- **New data:**
  - the TER of each held fund from the provider's ETF profile, one request per fund, kept in the cache with the
    compositions
  - the portfolio's time-weighted return per calendar year from PP, one GET request per year since the first
    trade, only on recalculation

This is a `feat` and releases a MINOR version. It adds cache entries (TER), which a previous release ignores, and
PP and provider requests, but no setting and no `status.json` field.

### Out of scope

- Recommendations, rankings of what to buy or sell, target allocations.
- Forecasts presented as expected outcomes. Future returns appear only as a stated range from the benchmark's
  history.
- Exact national tax rules (see `after-tax-comparison`).

## Capabilities

### New Capabilities

- `strategy-check`: the Strategy view: verdict, cost of activity, evidence, hurdle and the three scenarios, with
  their data and wording rules.

### Modified Capabilities

- `page-views`: "Views" (the Strategy view in the order).
- `fund-compositions`: the fund's TER read from the provider profile and cached.

## Impact

- **Code:**
  - `core`: cost of activity, evidence, scenarios
  - `job/LensRun`: yearly PP requests
  - `provider/EulerpoolFundCompositionProvider` or a small profile reader: TER
  - `page`: a new `StrategySection`, `Views`, `Texts`, tests
- **Requests:** one PP GET per calendar year since the first trade on recalculation, and one provider request per
  held fund whose TER is not cached.
- **Page size:** one view of fixed size plus one row per position for the scenarios. This stays within the limits.
- **Order:** after `after-tax-comparison`. It also uses the periods of `more-periods` where they help, but does not
  depend on them.
