## 1. Calculation

- [x] 1.1 Add the money excess before taxes per instrument (contribution plus taxes, less earned) and keep the after-tax value internal (D1)
- [x] 1.2 Sum the comparison before taxes per period over the instruments compared in full, with coverage (D1, D2)
- [x] 1.3 Test the spec scenarios with synthetic numbers: a single instrument, the period sum, a partial instrument and no instrument compared

## 2. Page

- [x] 2.1 Rebuild the lead card on the comparison before taxes, with coverage, basis line, hint and the fallback without a comparison (D3)
- [x] 2.2 Label the Performance tiles with their basis and update the excess and benchmark hints (D4)
- [x] 2.3 Use the money excess before taxes in lift and drag and in the opened instrument row, with its label (D4)
- [x] 2.4 Add the basis sentence to the explanation of the behind-benchmark signal (D5)
- [x] 2.5 Update the page tests for the lead card, the labels and the ranking

## 3. Verification

- [x] 3.1 Check from the provider profile whether the benchmark ETF is accumulating, in `scratch/` only, and state the result in the verification notes
- [x] 3.2 Run `scripts/dev.sh test` and record the large test's size
- [x] 3.3 Check the lead card on the real page in the browser: the figures add up with the value bridge's taxes, and no real value is written into the repository
- [x] 3.4 Update the README on the benchmark comparison
- [x] 3.5 Run `scripts/dev.sh clean`
