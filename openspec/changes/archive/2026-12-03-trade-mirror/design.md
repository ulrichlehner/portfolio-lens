# Design

## Context

See proposal.md for why. Today `BenchmarkComparison.compare` builds the portfolio's `BeforeTax` from the lot windows
of `PerformanceAnalysis`: each lot's capital times the benchmark return over its window, summed over the instruments
compared in full. `BeforeTax` feeds the Overview and Strategy lead card (`OverviewSection.moneyLead`), the after-tax
comparison, the tax step and the Strategy view's extra taxes (`StrategyCheck.Input.sinceFirst`), and the gold line.
`BenchmarkComparison.since` combines the whole history with the window from the comparison start.

Lens already reads, per run: PP's per-lot trades (`grouping=per-lot`, `taxesAndFees=excluded`), the instrument
performance of each period and of the compared window, and one aggregate `/performance` per monthly interval
(`MonthlyReturns.boundaries`), the last only with benchmark prices.

## Goals / Non-Goals

**Goals:**
- One benchmark account per period that mirrors the compared instruments' cash flows, with the result in the same
  `BeforeTax` shape, so the after-tax rules, the tax step, the Strategy view's extra taxes and gold keep working.
- Holding the benchmark fund itself compares even.

**Non-Goals:**
- Changing the per-instrument comparison, drags and lifts, open lots or signals (they keep the lot method).
- Caching the new income reads beyond what the existing interval reads do.

## Decisions

### D1. Cash flows come from data Lens already reads

For each instrument and period (opening `o`, closing `c`):

- **Opening:** the instrument's `openingValue` from the period's instrument performance enters on `o`. PP books an
  activity on the opening date into the opening balance, so flows dated `o` are part of it.
- **Buys:** each long per-lot trade with a start in `(o, c]` adds its `entryValue` on its start date. A partial sale
  splits a lot into trades with the same start, so their entry values add up to the purchase.
- **Sales:** each closed long trade with an end in `(o, c]` takes out its `exitValue` on its end date.
- **Dividends:** see D4.

Flows of the same instrument on the same day are netted. A transfer between the user's own accounts that PP reports
as an end and a new start on the same day at the same value therefore cancels out.

The trade values are read with `taxesAndFees=excluded`, as today: the account invests what the shares cost before fees
and taxes. The portfolio's side is the existing contribution with its taxes added back (realized and unrealized gains
plus dividends less fees), so fees count against the portfolio and taxes on neither side. A second trade read with
fees included was rejected: PP's `included` moves fees and taxes together, which would put taxes into the flows.

### D2. The account counts units

A new pure class in `core` keeps a unit balance per account. At each flow day `d` the balance changes by
`flow / price(d)`, where `price(d)` is `BenchmarkPrices.priceOn(d)`: the last price on or before `d`, at most 7 days
old. The account's closing value is `units * price(c)`. Its earnings are the closing value plus all outflows less all
inflows. The balance may go below zero when a sale takes out more than the account holds; the figures stay defined.

A buy on day `d` uses `price(d)`, not the price of the day before as the lot windows do. Buying the benchmark fund at
that day's close then compares even; a purchase during the day differs only by the move from the purchase price to the
close, a real effect of the timing.

Because the account is linear in its flows, the portfolio's account equals the sum of per-instrument accounts. The
implementation computes one account per instrument, so that an instrument left out (D5) drops its flows without
changing the others, and sums them.

### D3. Returns on the same average capital

Both sides use the same flows, so they share one average capital, the modified Dietz denominator:
`C = V0 + sum(f_i * (c - t_i) / (c - o))` with inflows positive and outflows negative. Each side's return is its
earnings over `C`, so the difference in points equals the difference in money over `C`. With `C <= 0` the returns are
undefined and only the money is shown. `BeforeTax.capital` holds `C`.

Alternative considered: the money-weighted return (IRR) of each side, as GIPS uses for a public market equivalent.
Rejected for the lead card: it annualizes, so short periods would need another rule, and the points would no longer
match the money difference. PP's own IRR stays in the sources.

### D4. Dividends from one income read per monthly interval

For each interval of `MonthlyReturns.boundaries`, Lens reads `GET /performance/instruments` with `metrics=income` and
the interval's dates, only with benchmark prices and in the same loop as the aggregate interval reads. Per instrument,
`dividends` leaves the account on `lastDividend` when `dividendCount` is 1, else on the interval's closing date.
Dividends are gross, as PP reports them, which matches the comparison before taxes.

Alternative considered: no dividend dates, counting dividends at face value without taking them out. Rejected: the
account would keep earning on money the portfolio paid out, a bias of roughly the dividend yield times the benchmark
return over the remaining years, about 2% of capital over five years at a 2% yield.

### D5. What is left out, and the compared share

An instrument is left out of both sides when PP reports a trade warning for it, when a trade in the window is short or
of unknown direction, when a flow in the window has no value, when it has lots carried into the window without an
opening value, or when a flow day has no benchmark price. The reasons reuse and extend `LotExclusion`.

The compared share weighs every instrument of the period by `max(openingValue, closingValue)`, which PP reports for
every instrument, including those with warnings. An instrument bought and sold within the period weighs zero but is
still counted as left out by reason. `BeforeTax` keeps the compared and total weights and the counts per reason; the
page states them below 100%. This replaces the lot-capital coverage, from which instruments with warnings vanished.

### D6. `BeforeTax` keeps its shape

`beforeTax` is the compared instruments' earnings before taxes, `earned` the account's earnings, `capital` the
average capital, `taxesPaid`, `unrealized` and `items` as today. `afterTax`, `taxStep`, `liquidationTax`,
`StrategyCheck.Input.extraTaxesPerYear` and the gold line need no change. `compare` takes the flows as an input, and
`since` keeps combining the whole history with the compared window, whose opening is the comparison start (D1's
opening rule already enters positions with their value on that day).

### D7. The lead card leads before taxes

`OverviewSection.moneyLead` always uses the before-tax verdict templates; the table shows "Before taxes" first and,
with a rate, "After taxes" second. `Texts.OverviewScope` and `OverviewBeforeTaxHint` describe the mirror of buys,
sales and dividends and that cash is not part of it. `OverviewAfterTaxHint` keeps its rules.

## Risks / Trade-offs

- [The portfolio figure no longer equals the sum of the instruments' money excess in the drags and lifts] → The hint
  says that instruments are compared lot by lot and the portfolio as one account.
- [PP may report a transfer between the user's own accounts as an end and a start at different values] → A fixture
  test with a transfer checks that the figure does not change; if PP values the two sides differently, the change
  records it in its tasks and handles the pair explicitly.
- [Several dividends in one month are dated at the month's end] → The error is at most those dividends times the
  benchmark's move within the month.
- [A large outperformance drives the account below zero, which can read oddly] → The figures stay defined; the
  account's balance is not shown on the page.
- [One more request per monthly interval, about 13 per year of history per changed run] → Made only with benchmark
  prices, in the existing loop, and named in the README.

## Migration Plan

No data or interface change. The next run after the release computes the new figure; the before-tax figures of the
lead card change. Rollback is a revert.
