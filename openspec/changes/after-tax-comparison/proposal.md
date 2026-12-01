# Proposal

## Why

The lead card compares before taxes (change `fair-benchmark`). That is fair, but it is not what the investor keeps.
A real portfolio pays tax on dividends and realized gains, and it pays tax again when it is finally sold. The
question the user asks is net: "after taxes, would a simple FTSE All-World ETF with the same money have left me more
or less?" A fair answer must tax both sides the same way.

## What Changes

- **After-tax comparison on a liquidation basis** in the lead card, for each period. Both sides are measured as if
  everything were sold on the valuation date:
  - **Portfolio:** what the compared instruments earned before taxes, less the taxes actually paid, less the tax
    that a sale today would cost on their unrealized gains.
  - **Benchmark with the same money and dates:** what it would have earned, less the tax on it, because it sells
    when the portfolio sold and today for what is still held.

  An accumulating ETF pays no tax while it is held, and this deferral is the one advantage it keeps.
- **Headline:** the difference after taxes in money, and both sides as a return on the same money: "Behind the
  benchmark by EUR 1,234 after taxes · +7.9% vs +8.6%". The before-tax comparison stays as a second line.
- **Tax rate without configuration:**
  - Lens infers an effective rate from the portfolio's own bookings: the taxes paid divided by the realized gains
    and dividends since the first trade.
  - The card names it, for example "tax rate 26.4%, from your bookings".
  - The new setting `LENS_TAX_RATE` overrides it.
  - When no rate can be inferred and none is set, the card compares before taxes as today and says how to set one.
- **Stated simplifications:** one rate, losses offset gains within the period, no yearly allowance beyond what the
  inferred rate reflects, and no fund-specific rules such as partial exemption or a tax on accumulating funds.

This is a `feat` and releases a MINOR version. It adds the setting `LENS_TAX_RATE`, a compatible addition to the
public interface. `status.json` and the cache do not change.

### Out of scope

- Exact national tax rules: allowance per year, church tax, partial exemption, loss pots by kind, tax on
  accumulating funds.
- The strategy check (cost of activity, evidence, scenarios): change `strategy-check`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `benchmark-comparison`: new requirements "Portfolio against the benchmark after taxes" and "Tax rate".
- `page-views`: "Overview content" (the lead card leads with the comparison after taxes).
- `lens-job`: new requirement "Tax rate setting".

## Impact

- **Code:** `core/BenchmarkComparison` (after-tax sums), a small tax-rate step in `core` (inference), `job/LensConfig`
  (setting), `page/OverviewSection` (lead card), `page/Texts`, README configuration table, and tests.
- **Requests:** none.
- **Order:** builds on `fair-benchmark` (PR #43). Planned before `more-periods`, which then carries it into every
  period.
