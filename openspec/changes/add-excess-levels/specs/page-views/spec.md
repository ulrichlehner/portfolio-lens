# Spec Delta

## MODIFIED Requirements

### Requirement: Overview lead card
The lead card SHALL show four parts in this order: the verdict before taxes, worded by the level of the gap, with the
difference in money and in percentage points at the same weight; a table of both returns and their difference in
money and points, before and, with a tax rate, after taxes; the largest drags and lifts against the benchmark in two
lists; and the sources: the benchmark's name and ISIN, the TTWROR and IRR as Portfolio Performance shows them, and the
tax rate's source, or without a rate how to set one. Under the verdict it SHALL show the scale of the usual swings
when there is one.

#### Scenario: Rate matched from the bookings
- **WHEN** the tax rate was matched to the Austrian capital gains tax from the bookings
- **THEN** the table's second row is "After taxes 27.50%" and the sources name "Austrian capital gains tax, matched from your bookings".

#### Scenario: Money and points in the verdict
- **WHEN** before taxes the portfolio returned +8.00% and the benchmark +9.00% on the same money, a difference of -500, and the usual swing is 0.40 pp
- **THEN** the verdict reads "Clearly behind the benchmark by EUR 500 and 1.00 pp before taxes" and the table's first row shows -EUR 500 and -1.00 pp.

#### Scenario: About level
- **WHEN** the same difference of -500 and -1.00 pp has a usual swing of 3.00 pp
- **THEN** the verdict reads "About level with the benchmark: EUR 500 and 1.00 pp behind before taxes".

#### Scenario: Within the usual swings
- **WHEN** the same difference has a usual swing of 0.80 pp
- **THEN** the verdict reads "Behind the benchmark, within the usual swings, by EUR 500 and 1.00 pp before taxes".

#### Scenario: History too short
- **WHEN** the same difference has no usual swing
- **THEN** the verdict reads "Behind the benchmark by EUR 500 and 1.00 pp before taxes" and a line says that at least 36 months are needed to judge the size of the gap.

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
