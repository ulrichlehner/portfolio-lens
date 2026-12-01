## 1. Calculation

- [x] 1.1 Infer the effective tax rate from the since-first-trade period, bounded, and read `LENS_TAX_RATE` as an override with validation (D2, D4)
- [x] 1.2 Add the after-tax sums per period on the liquidation basis (D1)
- [x] 1.3 Test the spec scenarios: behind after taxes, benchmark at a loss, rate from bookings, rate set, no rate, invalid setting

## 2. Page and command

- [x] 2.1 Lead with the after-tax comparison, the rate and its source, and keep the before-tax line (D3)
- [x] 2.2 Report the rate's source in `lens check`, and add `LENS_TAX_RATE` to the README configuration table
- [x] 2.3 Update the page tests for the lead card

## 3. Verification

- [x] 3.1 Run `scripts/dev.sh test`
- [x] 3.2 Check the lead card on the real page: the inferred rate is plausible against the value bridge's taxes, and no real value is written into the repository
- [x] 3.3 Run `scripts/dev.sh clean`
