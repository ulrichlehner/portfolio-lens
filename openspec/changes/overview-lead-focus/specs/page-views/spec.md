## MODIFIED Requirements

### Requirement: Overview lead card
The lead card SHALL state whether the portfolio is ahead of or behind the benchmark in the selected period after
taxes, the difference in money, both returns on the same money, the tax rate with its source, the comparison before
taxes, the portfolio's TTWROR and IRR as Portfolio Performance shows them, the largest drags and lifts against the
benchmark, and the benchmark's name on a labelled line. Without a tax rate it SHALL compare before taxes and say how
to set a rate.

#### Scenario: Rate matched from the bookings
- **WHEN** the tax rate was matched to the Austrian capital gains tax from the bookings
- **THEN** the lead card reads "after taxes at 27.50% (Austrian capital gains tax, matched from your bookings)" and shows the comparison before taxes below.

#### Scenario: Figures of Portfolio Performance
- **WHEN** PP reports a TTWROR of +8.00% and an IRR of +7.50% for the period
- **THEN** the lead card shows "In Portfolio Performance: TTWROR +8.00%, IRR +7.50%, after taxes and fees".

#### Scenario: Drags and lifts
- **WHEN** four instruments have a money excess of -1,700, -500, -300 and -100 and two of +600 and +20
- **THEN** the lead card names the first three as the largest drags with their amounts, largest first, then the two as the largest lifts, the same instruments as the ranking below the card.

#### Scenario: Benchmark named
- **WHEN** the benchmark has the name "Vanguard FTSE All-World UCITS ETF (USD) Accumulating"
- **THEN** the lead card shows a line "Benchmark: Vanguard FTSE All-World UCITS ETF (USD) Accumulating · IE00BK5BQT80, price return".

#### Scenario: Without benchmark
- **WHEN** no benchmark is configured and the period has contributions
- **THEN** the lead card names the largest losses and gains by contribution instead of drags and lifts.
