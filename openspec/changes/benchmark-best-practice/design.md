# Design

## Context

- PP's REST API v1 returns performance only for a requested interval. A response has the time-weighted return
  (TTWROR) after taxes and fees, and a breakdown with the opening value, taxes, fees, net deposits and closing value.
  There is no daily series and no before-tax return.
- The benchmark's return comes from the provider's prices. For an accumulating ETF the price is a total return, net
  of withholding tax inside the fund and before the investor's taxes.
- Today the period excess, the instrument excess, the `behind-benchmark` signal and the Strategy view's yearly
  excess put PP's after-tax return against the benchmark's before-tax return. The money comparison before taxes
  (`fair-benchmark`) and the after-tax comparison on the liquidation basis (`after-tax-comparison`) are already
  consistent.
- `strategy-check` reads one PP interval per calendar year since the first trade.

## Goals / Non-Goals

**Goals:**
- Every comparison uses the same basis on both sides and names it.
- The basis follows GIPS:
  - time-weighted, linked from at least monthly intervals
  - after fees and fund costs
  - before investor taxes
  - against a total-return benchmark
  - the after-tax result shown as supplemental information
- Statistics come from enough observations to mean something, and excess from market exposure is told apart from
  excess at the same exposure.

**Non-Goals:** see the proposal's "Out of scope".

## Decisions

### D1. The basis rule

- **Primary comparison:** before investor taxes, after fees and fund costs, against the benchmark's total return.
  Taxes depend on the investor, and a holder of the benchmark pays them too, only later. GIPS and the CFA Institute's
  after-tax guidance treat the pre-tax return as the comparable figure.
- **Net outcome:** the after-tax comparison on the liquidation basis stays as it is.
- **The bridge between them:** D6 makes the difference between the two visible.
- **Rejected:**
  - Comparing after taxes everywhere. Per interval it would need a tax on the benchmark's unrealized gains each
    month, which no investor pays.
  - Keeping the mixed basis with a note.

### D2. Intervals anchored on the valuation date

- The boundaries are the valuation date stepped back by whole months (the 31st becomes the month's last day),
  every 31 December, and every available period's opening, all from the first trade on. One request reads each
  interval between two neighbouring boundaries.
- Every period, every calendar year and every month of the grid then consists of whole intervals, so all of them
  link exactly, without weighting by days. A month of the grid that a year end splits links its two pieces.
- **Requests:** about 13 per year of history plus the period openings, only with benchmark prices and only on
  recalculation. They replace the yearly requests of `strategy-check`.
- **No cache across runs:** a recalculation is caused by a change in the file, and that change can alter any
  interval.
- An interval PP cannot deliver stays out. A period that needs it falls back to its own add-back, and a month that
  needs it is left out of the statistics.

### D3. Taxes added back per interval

- The return before taxes of an interval is `r_bt = r + |taxes| / (opening value + net deposits / 2)`, the Modified
  Dietz denominator. PP reports the portfolio's taxes as a negative contribution, so a refund lowers `r_bt`. Monthly intervals keep the error of this add-back small, as GIPS requires for time-weighted
  returns. Fees stay deducted (net of fees).
- A period links its intervals: `Π(1 + r_bt) − 1`.
- An interval with a capital of zero or less has no return. A period with such an interval has no return before
  taxes and shows "not available".
- During apply, confirm in PP's `openapi.yaml` at `rest-api-v1.0.0` that no request option gives a before-tax
  return directly. If one exists, it replaces the add-back.

### D4. Instruments

- No monthly instrument requests (out of scope).
- The instrument's excess before taxes is `r + taxes / capital − r_benchmark`. Here `capital` is the instrument's
  compared capital over its lot windows, which the money excess already uses. Both instrument figures then rest on
  the same capital.
- The `behind-benchmark` signal reads this excess. Its rule and thresholds stay unchanged.

### D5. Risk-adjusted statistics

- **Inputs:** monthly excess `e_t = r_bt,t − r_b,t` over the intervals with a benchmark return. At least 36 of
  them, a common minimum in the industry.
- **Measures:**
  - annualized mean `12 · mean(e)`
  - tracking error `sd(e) · √12`, with the sample standard deviation
  - information ratio `IR = 12 · mean(e) / TE`
  - beta `cov(r_bt, r_b) / var(r_b)`
  - alpha `12 · (mean(r_bt) − β · mean(r_b))`
  - years needed `(1.96 / IR)²`
- **Rate of zero:** with a risk-free rate of zero, the alpha is off by about `(1 − β) · rf`. The view names the
  zero rate.
- **The page splits the annualized excess** into the market-exposure part `(β − 1) · 12 · mean(r_b)` and alpha, in
  words: "about X from a market exposure of β, about Y at the same exposure". A beta below 1 also shows the drag of
  cash, which the benchmark does not hold.

### D6. From before to after taxes since the first trade

The after-tax comparison already computes all parts:
- the money excess before taxes `E_bt`
- the taxes the portfolio paid `P`
- the tax a sale today adds `S` (net of the prepaid fund tax credit)
- the benchmark's tax at a sale `B`

The view shows `E_bt`, then the extra taxes `X = P + S − B`, then `E_at = E_bt − X`. Splitting `X` into `P` (paid
early) and `S − B` (still owed by the portfolio, less what the benchmark would owe) shows how much of the gap is the
timing of taxes. The existing spec scenario gives -500, -200 and -300.

### D7. Strategy view

- **The yearly table:** each complete calendar year is linked from its intervals, before taxes on both sides. The
  design guide's table blocks stay.
- **The evidence:** the D5 measures, with the luck sentence from the years needed.
- **The cost of activity:** its tax part becomes the extra taxes `X` per year since the first trade, which can be
  negative.
- **The hurdle becomes a chain per year:** before costs `m + f + c`, fees `f`, running costs `c`, before taxes `m`,
  extra taxes `x`, after taxes `m − x`. Here `m` is the annualized mean excess before taxes, and `f`, `c` and `x` are
  the cost parts as shares of the securities value. It is labelled "about", because it mixes time-weighted and money
  figures.

### D8. Benchmark fit

- **Cash share:** the account cash divided by the cash plus the valued securities at the valuation date, both from
  the holdings Lens reads already. It is shown with the period comparison from 5% upward, in the Overview lead and
  in the note of the Performance excess.
- **Distribution:** the provider's ETF profile has no field that states whether a fund distributes. Its dividend
  yield is empty for an accumulating fund but is no reliable statement of the policy. The existing caveat (price
  only, an accumulating ETF recommended) stays the only notice.

### D9. Where the before-tax return shows

- **Performance summary:** the time-weighted return tile stays PP's after-tax figure, so it matches PP. The excess
  tile becomes before taxes and names the portfolio's before-tax return in its note.
- **Returns-per-period chart and Overview rows:** the portfolio bar becomes before taxes, labelled so, because each
  row sets it against the benchmark.

## Risks / Trade-offs

- **[Up to about 200 PP requests per recalculation]** → measure on a real PP. If a recalculation takes too long
  for `LENS_RUN_TIMEOUT`, cache the intervals that close more than a year before the valuation date and key them
  by the file fingerprint.
- **[The add-back is approximate in a month with large flows]** → monthly intervals limit it. The basis names
  before taxes, not "exact".
- **[The instrument add-back is per period, not per month]** → the money excess in the opened row stays exact on
  the same capital.
- **[`behind-benchmark` fires less often]** → expected. The earlier firings partly came from the mismatch of bases.
- **[A risk-free rate of zero]** → named. A rate source is out of scope.

## Migration Plan

- No cache or `status.json` change.
- The yearly requests of `strategy-check` are replaced by the monthly ones.
