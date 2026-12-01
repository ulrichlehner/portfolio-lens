## 1. Data

- [x] 1.1 Read the fund TER from the provider profile with the composition and cache it; tolerate a missing value (spec "Fund running costs")
- [x] 1.2 Read the portfolio's time-weighted return per complete calendar year from PP on recalculation
- [x] 1.3 Compute the benchmark's rolling 5-year returns and their 10th, 50th and 90th percentiles (D6)

## 2. Calculations

- [x] 2.1 Cost of activity with its three parts (D2), with the spec scenario as a test
- [x] 2.2 Evidence: yearly excess, tracking error, information ratio, years needed, and the short-history case (D3), with tests
- [x] 2.3 Hurdle against the measured excess
- [x] 2.4 Keep-or-switch break-even for 5 and 10 years per fund (D4), sell scenario with FIFO lots and offsetting losses (D5), cost drag (D6), with tests

## 3. View

- [x] 3.1 Add the Strategy view after Performance with one table per scenario and a row per position (D1)
- [x] 3.2 Lay out verdict, cost of activity, evidence with the hurdle (D3a) and scenarios per the design guide
- [x] 3.3 Extend the recommendation-words test to the Strategy texts and view (D7)

## 4. Verification

- [x] 4.1 Run `scripts/dev.sh test` and record the large test's size. Large test: 21,335 elements, 2.88 MB.
- [x] 4.2 Check the view on the real page in the browser, and that no real value is written into the repository
- [x] 4.3 Update the README on the Strategy view and its requests
- [x] 4.4 Run `scripts/dev.sh clean`
