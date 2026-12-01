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

Per instrument of the since-first-trade period that has taxes and positive realized gains plus dividends, take its
ratio of taxes to those. The median of these ratios is matched to a short list of known flat rates on investment
income:
- Austria: 27.5%
- Germany with solidarity surcharge: 26.375%
- Germany with church tax: about 27.99%

Within two percentage points, that rate is used and named ("Austrian capital gains tax, matched from your
bookings"). Otherwise the median itself is used, at most 50%. `LENS_TAX_RATE` overrides it. Without a rate the card
stays before taxes.

- **Why a median:** on a real Austrian portfolio the simple quotient of all taxes over all realized gains and
  dividends gave 39%. Two effects push single instruments off the rate:
  - Accumulating funds pay tax on deemed income every year without a sale or a dividend, which raises the ratio of
    a fund when it is sold later.
  - Foreign withholding that is not booked as tax lowers the ratio of some dividends.

  Taken per instrument, the dividend-only instruments sat at exactly 27.5%, and the median was within a point of
  it.
- **Only the tax on investment income:** income tax, social insurance and other personal taxes are not modelled.

### D2a. Taxes paid in advance

Per instrument: `prepaid = max(0, taxes − rate × (realized gains + dividends))`. These are the taxes on deemed fund
income, which the investor's later sale does not pay again. The tax of a sale today is then
`max(0, rate × unrealized − prepaid)` per instrument. The benchmark is taxed at `rate × earned` in total, which
covers its own yearly tax on deemed income. Both sides carry the same total tax, and only its timing differs.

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
- Found on the real page and fixed with the user:
  - **The rate:** the first inference, all taxes over all realized gains and dividends, came out far above the
    portfolio's flat rate, because accumulating funds pay tax on deemed income without a sale or dividend. The
    inference became a per-instrument median matched to known flat rates (D2), and it now names the Austrian
    capital gains tax.
  - **Fund taxes paid in advance:** they are credited against the tax of a sale today (D2a).
  - **Shorter periods:** taxes paid in a short period also cover gains of earlier years, which made such periods
    swing against the portfolio in a year with sales. Shorter periods now tax the period's own earnings on both
    sides, and only the period since the first trade counts the actual taxes ("Taxes in a shorter period").
- After the fixes the after-tax and before-tax verdicts agree in direction in every period of the real page, and
  over the whole history the actual taxes take a visible share of the lead.
- The user asked that only the tax on investment income be modelled, not income tax or social insurance. The spec
  and the hint say so.
