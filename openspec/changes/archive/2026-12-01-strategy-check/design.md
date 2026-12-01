# Design

## Context

- `after-tax-comparison` gives the verdict and the tax rate. `fair-benchmark` gives earnings per lot against the
  benchmark.
- Lens reads fees and taxes per instrument and period. The trades give lots with dates, shares and entry values,
  and open lots with their current value.
- The provider's ETF profile (`etf/profile/<isin>`) has an `expenseRatio` field; it was seen in the benchmark's
  profile. Lens reads that profile already for the benchmark's currency and name.
- PP's REST API reports returns per requested interval only. So yearly returns need one request per calendar year.

## Goals / Non-Goals

**Goals:** answer "am I doing well, am I overdoing it, what would it take" with standard measures, and show the cost
and break-even of a chosen action. All of it as facts and conditions.

**Non-Goals:** see the proposal's "Out of scope".

## Decisions

### D1. A view of its own

"Strategy" comes after Performance. Its order is verdict, cost of activity, evidence with the hurdle, then the
scenarios. Each scenario is one table with a row per position (funds for keep or replace and running costs, open
positions for a sale), computed on the server. A table compares positions at a glance and needs no select control,
no address state and no script. A sale row opens in place to list its lots and the offsetting lots. The view
starts with one statement that it gives measurements and conditions, not recommendations.

### D2. Cost of activity

- **Fees and taxes on realized gains:** totals since the first trade, divided by its length in years. The taxes on
  realized gains are the rate times the positive realized gains; dividends would be taxed in an ETF too.
- **Running-cost difference:** Σ (fund TER − benchmark TER) × the fund's value today, per year. A history of each
  fund's average value since the first trade is not available.
- **Share:** the total as a share of today's securities value.

The TERs come from the provider's ETF profile. They are kept in `fund-costs.json` in the cache directory and asked
again at most every 30 days. The provider states them in percent; 0.14 means 0.14%.

### D3. Evidence

Yearly excess for each complete calendar year: the portfolio's time-weighted return from PP, after taxes and fees,
less the benchmark's price return. The basis is named on the view, because yearly before-tax returns are not
available. The view shows:
- the mean `m`
- the sample standard deviation `s`, which is the tracking error
- the information ratio `IR = m / s`
- the years needed, `(1.96 / IR)²`

Below three complete years the view says the history is too short. The verdict says "consistent with luck" when
the years needed exceed the years measured, else "distinguishable from luck at the 95% level". The yearly
requests are made only when benchmark prices exist, because without them there is no excess to measure.

### D3a. Hurdle

The measured excess is after the fees and taxes paid and after the funds' running costs, so the cost of activity
is already inside it. Comparing the two directly would count the costs twice. The view therefore states the
excess before the cost of activity, `m + cost share`: what the choices earned against the benchmark before what
they cost. With a cost of 0.88% and a measured excess of +0.4% that is about +1.28% a year.

### D4. Break-even of a switch

For horizon `H` years, value `V`, the tax on a sale today `T = rate × max(0, unrealized gain)` and the yearly cost
difference `c = TER_fund − TER_benchmark`: keeping does better if the fund's excess per year after its own costs
exceeds `T / (V × H) − c`. This first-order formula ignores compounding and is named as approximate. For the spec
example (`V` 20,000, `T` 1,000, `H` 5, `c` 0.4%): 1% − 0.4% gives 0.6%. A negative break-even means keeping does
better even at equal performance.

### D5. Sell scenario

FIFO over the position's open lots, matching PP's cost basis method (`costMethod=fifo`, as Lens reads today). Gain =
current value share − entry value per lot. Offsetting losses: open lots of other positions with a current value
below their entry value, listed largest loss first, as facts.

### D6. Cost drag range

Rolling 5-year annualized returns from the benchmark's daily prices, low (10th percentile), middle (median) and
high (90th percentile). With less than 10 years of prices the range is named as from a shorter history.

### D7. Wording guard

The texts test of the Performance and Review views (`testNoRecommendationWords`) extends to the Strategy texts and
to the rendered view.

## Risks / Trade-offs

- [Yearly excess is after taxes on the portfolio side] → named on the view. The verdict, after taxes on both sides,
  remains the main answer.
- [TER from one provider may be missing or stale] → unknown TERs are named and never assumed to be zero.
- [Users may read conditions as advice] → the fixed wording and the statement that the view gives no
  recommendation. The legal judgement stays with the maintainer (see the proposal).
- [More PP requests] → one per calendar year, only on recalculation.

## Migration Plan

None. The cache gains a TER field that a previous release ignores.
