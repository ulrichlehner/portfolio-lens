# Design

## Context

- **PP's REST API v1** (`openapi.yaml` at `rest-api-v1.0.0`):
  - `GET .../performance` returns `ttwror`, `irr` and a breakdown in which `fees` and `taxes` are negative parts
    of the performance-driven change.
  - `taxesAndFees` changes only the cost basis and gains, "nor any return ratio".
  - There is no daily value series, so Lens cannot compute a time-weighted return without taxes.
- **Lens per instrument:** `InstrumentResult.contribution` is gains plus dividends less fees and taxes (spec "Money
  contribution"). `InstrumentPerformance.expenses` carries the instrument's `fees` and `taxes`.
  `BenchmarkComparison.instrument` already sums, per included lot, `capital × benchmark return over the lot
  window`, and reports `moneyExcess = contribution − earned` with a `partial` flag when a lot could not be
  compared.
- **The page:** the lead card compares the time-weighted returns (portfolio after taxes and fees, benchmark price
  before taxes). The benchmark caveat states only "price only".

## Goals / Non-Goals

**Goals:** a headline that compares like with like, says its basis, and agrees with the lift and drag ranking.

**Non-Goals:** see the proposal's "Out of scope".

## Decisions

### D1. Money comparison before taxes, after fees

Per instrument: `beforeTax = contribution + taxes` and `earned` as today. The money excess before taxes is
`beforeTax − earned`. Per period, for the instruments that are compared in full (`any && !partial`), Lens sums
`beforeTax`, `earned` and the lots' `capital`:
- difference = Σ beforeTax − Σ earned
- portfolio return = Σ beforeTax / Σ capital
- benchmark return = Σ earned / Σ capital, both on the same money and dates

This is not a time-weighted return, so it is labelled "on the same money and dates", never "pp" of returns. The
lead card's headline is the difference in money.

- **Why before taxes:** taxes depend on the investor's realization and income timing. An ETF held unsold defers
  them, and a modelled benchmark tax would depend on the country.
- **Why after fees:** fees are a cost of the chosen investments compared with holding one ETF. The cost of buying
  the benchmark itself (order fees, spread) is not modelled. The hint says this.
- **Alternative:** adding the taxes back to the time-weighted return as `ttwror + taxes / average capital`.
  Rejected: an approximation that would look exact.

### D2. Coverage

An instrument counts only when every lot was compared. Short holdings and instruments with incomplete lot data are
left out, as for the money excess today, and cash never counts. Coverage = Σ capital compared / Σ capital of all
lots in the period. Below 100% the card states it ("compares 94% of the invested capital"). With no instrument
compared, the card falls back to the time-weighted comparison and says why.

### D3. Lead card

- Headline: "Ahead of / Behind the benchmark by EUR 1,234 before taxes", in the colour of the sign.
- Second line: "+9.8% vs +11.2% on the same money and dates · before taxes, after fees · Benchmark <name>".
- A hint (ⓘ) explains the basis in two sentences and points to the Performance view for the time-weighted returns
  after taxes.

The time-weighted figures leave the lead card. The returns-per-period chart keeps them, with its legend naming the
basis.

### D4. Labels in Performance

The time-weighted return tile gets the context line "after taxes and fees", and the benchmark tile "price, before
taxes". The excess hint says that the excess compares these two bases and that the Overview compares before taxes.
The money excess in the opened instrument row and in lift and drag is before taxes (D1), labelled "Money excess
before taxes".

### D5. Signals

The Review rule "behind benchmark" keeps comparing time-weighted returns. Its explanation gains the sentence that
the instrument's return is after taxes and fees and the benchmark's before taxes. Changing the rule is a change of
its own.

## Risks / Trade-offs

- [Two kinds of comparison on one page] → each states its basis, and the lead card hint names the other one.
- [The simple return on capital mixes lots of different lengths] → it is labelled "on the same money and dates" and
  only used beside the money difference, never compared with a time-weighted return.
- [Taxes not attributed to an instrument, such as taxes on account interest] → they are not added back, because
  cash does not count either. The hint says this.
- [Withholding tax inside the benchmark fund] → it is in the fund's price, so the benchmark is slightly after that
  tax. The hint names it as a small, unmodelled difference.

## Migration Plan

None. The page is regenerated on every run.

## Verification notes

- `scripts/dev.sh test` passes with 704 tests. New unit tests cover the spec scenarios: money excess before taxes,
  the period sum with its returns, an instrument not compared in full, and no instrument compared.
- Large portfolio test: 2,751,820 bytes and 27,584 of 30,000 elements.
- The benchmark profile (`etf/profile`) has a `name` field. For the default ISIN the name states that the fund is
  accumulating, so its price includes reinvested dividends. The profile has no separate distribution field. The
  response was kept in `scratch/` and deleted after the check.
- Real page in the browser:
  - The lead card compares before taxes, after fees, in money and as a return on the same money and dates.
  - For the 1-year period the verdict turned from behind on the time-weighted basis to slightly ahead before taxes.
    This is the difference the change addresses: taxes and the different bases.
  - Every instrument was compared in full, so no coverage line was shown.
- The returns-per-period chart keeps the time-weighted returns. Its hint now names both bases.
- Added on the user's request during the check: cards side by side in the Overview form a grid row of equal
  height. The Breakdown panes keep top alignment, because their chart pane is sticky.
