## MODIFIED Requirements

### Requirement: Overview content
The Overview view SHALL open with the lead card, then show what lifts and drags against the benchmark, the
returns per period, the largest contributors, the first five signals, the five largest company exposures and the
data quality line. Each part SHALL lead to its view. It SHALL use only data the page has.

#### Scenario: Behind the benchmark
- **WHEN** the comparison before taxes of the 1-year period is behind by 500 with +9.86% against +10.57% on the same money
- **THEN** the lead card leads with the comparison before taxes and shows the row "Before taxes" with +9.86%, +10.57%, -EUR 500 and -0.71 pp first in its comparison table, followed by the row after taxes when a tax rate is known.

#### Scenario: Without benchmark
- **WHEN** no benchmark is configured
- **THEN** the lead card shows the time-weighted return without a comparison and states how to set a benchmark, and the other parts are shown.

#### Scenario: No trades
- **WHEN** the file contains no trade
- **THEN** the Overview shows the securities value, the largest exposures and the data quality line, and states that there is no performance yet.

### Requirement: Overview lead card
The lead card SHALL show four parts in this order: the verdict before taxes with the difference in money and in
percentage points at the same weight; a table of both returns and their difference in money and points, before and,
with a tax rate, after taxes; the largest drags and lifts against the benchmark in two lists; and the sources: the
benchmark's name and ISIN, the TTWROR and IRR as Portfolio Performance shows them, and the tax rate's source, or
without a rate how to set one.

#### Scenario: Rate matched from the bookings
- **WHEN** the tax rate was matched to the Austrian capital gains tax from the bookings
- **THEN** the table's second row is "After taxes 27.50%" and the sources name "Austrian capital gains tax, matched from your bookings".

#### Scenario: Money and points in the verdict
- **WHEN** before taxes the portfolio returned +8.00% and the benchmark +9.00% on the same money, a difference of -500
- **THEN** the verdict reads "Behind the benchmark by EUR 500 and 1.00 pp before taxes" and the table's first row shows -EUR 500 and -1.00 pp.

#### Scenario: Drags and lifts
- **WHEN** four instruments have a money excess of -1,700, -500, -300 and -100 and two of +600 and +20
- **THEN** the list "Cost the most" shows the first three, largest first, and "Helped the most" the two, the same instruments as the ranking below the card.

#### Scenario: No lifts
- **WHEN** no instrument has a positive money excess
- **THEN** only the list "Cost the most" is shown, at the full width.

#### Scenario: Figures of Portfolio Performance
- **WHEN** PP reports a TTWROR of +8.00% and an IRR of +7.50% for the period
- **THEN** the sources show "In Portfolio Performance" with "TTWROR +8.00% · IRR +7.50% · after taxes and fees".

#### Scenario: Benchmark named
- **WHEN** the benchmark has the name "Vanguard FTSE All-World UCITS ETF (USD) Accumulating"
- **THEN** the sources show "Benchmark" with "Vanguard FTSE All-World UCITS ETF (USD) Accumulating · IE00BK5BQT80, price return".

#### Scenario: Without benchmark
- **WHEN** no benchmark is configured and the period has contributions
- **THEN** the lead card lists the largest losses and gains by contribution instead of what cost and helped the most.

#### Scenario: Without a tax rate
- **WHEN** no tax rate is set or matched
- **THEN** the table has one row "Before taxes" and the card says how to set `LENS_TAX_RATE`.

### Requirement: Lead card against gold
With gold prices, the lead card SHALL add one line below its table: ahead of or behind gold in money and in
percentage points, before taxes like the verdict, with gold named. Without gold the line SHALL be left out.

#### Scenario: Behind gold
- **WHEN** the portfolio is ahead of the benchmark but behind gold before taxes
- **THEN** the verdict and the card's state follow the benchmark, and the gold line says "Behind gold" with its marker in the bad colour.
