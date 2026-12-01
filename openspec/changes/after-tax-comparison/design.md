# Design

## Context

- `fair-benchmark` gives per instrument `beforeTax` (contribution plus taxes), `earned` (the benchmark on the same lots)
  and `capital`. Per period it gives `BeforeTax` over the instruments compared in full.
- Per instrument and period PP reports realized and unrealized capital gains, dividends, fees and taxes
  (`InstrumentGains`, `InstrumentIncome`, `InstrumentExpenses`). Gains are read with taxes and fees excluded from
  the cost basis.
- The since-first-trade period covers the whole history, so its sums are the base for an effective rate.

## Goals / Non-Goals

**Goals:** a net, after-tax comparison that taxes both sides alike, without configuration, with its simplifications
stated.

**Non-Goals:** see the proposal's "Out of scope".

## Decisions

### D1. Liquidation basis

For the instruments compared in full in a period:
- portfolio net = Σ beforeTax − Σ taxes paid − rate × max(0, Σ unrealized gains)
- benchmark net = Σ earned − rate × max(0, Σ earned)

Both nets are also shown as a return on Σ capital. The benchmark sells when the portfolio sold, because its lots
are the portfolio's lots, and it sells today for what is still held. So both sides pay tax on everything they
earned. The portfolio has paid part of it earlier, and that earlier payment is in its taxes. What the benchmark
keeps is the deferral while held. Losses offset gains within the period on each side, which is the "max(0, …)".

- **Why liquidation basis:** it is how after-tax performance is usually compared when the holding periods differ.
  It treats unrealized gains as what they are worth to the investor after tax.
- **Alternative:** taxing only what was realized (pre-liquidation). Rejected: it would reward holding the ETF
  forever and make the portfolio's unrealized gains look tax-free.

### D2. Inferred rate

`rate = Σ taxes / Σ (realized gains + dividends)` over all instruments of the since-first-trade period, counted only
when the sum is positive and taxes were paid, and bounded to 0–50%. It reflects the investor's real effective rate,
including any allowance and partial exemptions, as booked. `LENS_TAX_RATE` overrides it. Without both, the card
stays before taxes and says how to set a rate.

- **Known limit:** taxes on account interest booked without an instrument are not in the instrument sums. The
  rate is computed from instruments only, and the hint says so.

### D3. Lead card

- Headline: "Ahead of / Behind the benchmark by EUR … after taxes".
- Line 2: "+a% vs +b% on the same money and dates, after taxes at 26.4% (from your bookings)".
- Line 3, muted: "Before taxes: EUR … , +c% vs +d%".
- The hint states the liquidation basis and the simplifications in three sentences.

Coverage and the benchmark name stay as in `fair-benchmark`.

### D4. Setting

`LensConfig` reads `LENS_TAX_RATE` like the other settings. It goes into `Settings.taxRate` as an optional
fraction, and `lens check` prints its source. The README configuration table gets the row.

## Risks / Trade-offs

- [The inferred rate is off when taxes were refunded or booked late] → it is bounded, shown with its source, and
  can be set.
- [One rate for gains and dividends] → a stated simplification. The difference between them is small next to the
  effect of comparing after taxes at all.
- [A short period with few realizations] → the rate comes from the whole history, not the period.

## Migration Plan

None for the page. The new setting is optional.

## Verification notes

- `scripts/dev.sh test` passes with 707 tests. New tests cover the spec scenarios: behind after taxes, benchmark at
  a loss, rate from bookings, rate set, no rate, the invalid setting and the `check` output.
- Real page in the browser: the lead card leads with the comparison after taxes, names the rate and its source, and
  keeps the comparison before taxes as the second line in every period.
- Found on the real page: the inferred rate came out well above the statutory flat rate the portfolio is subject to.
  Taxes booked without a sale or a dividend, such as an advance tax on accumulating funds, are in the numerator
  without a matching gain or dividend in the denominator. The inference therefore overstates the rate for such
  portfolios. The README names this, and `LENS_TAX_RATE` corrects it. Whether to change the inference is left to the
  user (see the pull request).
