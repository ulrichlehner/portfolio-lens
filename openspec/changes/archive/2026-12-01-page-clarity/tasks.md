## 1. Foundations (pull request 1)

- [x] 1.1 Add the type tokens `--fs-s`, `--fs-m`, `--fs-l` and `--fs-xl` and the spacing tokens `--sp-1` to `--sp-4` to `Style`, replace every font size and view margin with them, and add a `StyleTest` that allows no other font size (D1, D2)
- [x] 1.2 Turn the sections of Overview, Performance, Funds and Data quality into cards, and make section headings text-coloured with a separate link control to their view
- [x] 1.3 Set the page title per view in `ViewScript`, and hand the Exposure grouping heading to it (D12)
- [x] 1.4 Write "pp" with the "percentage points" title in text, and add the unit sentence to the excess hint

## 2. Overview (pull request 1)

- [x] 2.1 Add the lead card with ahead or behind, the excess, both returns and the benchmark name, plus its states without benchmark and without trades (D3)
- [x] 2.2 Show lift and drag by money excess as one diverging chart with the values next to the bars
- [x] 2.3 Add the returns-per-period chart with a muted row for a period that is not available (D4)
- [x] 2.4 Put lift and drag next to returns per period, and signals next to largest companies, from 1280 px; one column below that (D3)
- [x] 2.5 Update `PerformancePageTest` and `PageViewsTest` for the Overview order, the lead card and the period chart

## 3. Performance (pull request 2)

- [x] 3.1 Name the benchmark with its identifier and "price return" in the key figures
- [x] 3.2 Reduce the instrument table to the columns of D6 with a diverging contribution bar, and move the other figures into the opened row
- [x] 3.3 Put sold instruments into their own `tbody` under "Sold in this period" with the sale date, and sort each `tbody` (D7)
- [x] 3.4 Replace the chip-fitting with one count chip per row, at the end of the name cell in the Performance tables, and narrow `--w-chips` (D8)
- [x] 3.5 Rebuild the value bridge as a waterfall from zero with the heading line and two subtotals (D5)
- [x] 3.6 Update the Performance tests: columns, opened row, sold group, sort within groups, waterfall arithmetic

## 4. Review, Exposure, Funds and Data quality (pull request 3)

- [x] 4.1 Apply the Review row grid and baseline alignment, and centre track names on their bars (D9)
- [x] 4.2 Write opened Review rows as one line per measured value and a reason line, with the sale date on sold subjects (D10)
- [x] 4.3 Always label zero on Review axes, and put the currency on amount axes
- [x] 4.4 Show only non-zero "left out" entries, or the "nothing was left out" line
- [x] 4.5 Show both Exposure charts without tabs in tall windows (D11); the rename to "Group by" and "Exposure by" headings came with the page titles in 1.3
- [x] 4.6 Set overlap matrix labels to the label size, and make an unresolved value below 1% a note (D13)
- [x] 4.7 Remove the empty and orphaned lines of the Data quality list

## 5. Verification

- [x] 5.1 Run `scripts/dev.sh test` and record the large test's size against 30,000 elements and 3 MB after each pull request
- [x] 5.2 Check every view at 1280, 1440 and 800 px in the browser: no cut text, no sideways scroll at 1280 and above, no empty space, chevrons only on disclosures
- [x] 5.3 Check light and dark on the real page with `scripts/dev.sh run` and `scripts/dev.sh page`, and ask the user to check
- [x] 5.4 Update the README description of the views
- [x] 5.5 Run `scripts/dev.sh clean`
