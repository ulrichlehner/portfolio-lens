## MODIFIED Requirements

### Requirement: Instrument against the benchmark
For each instrument and period Lens SHALL report the benchmark return over the instrument's holding window and
the excess return. It SHALL also report the money excess before taxes: the instrument's money contribution with its
taxes added back, less the money the benchmark would have earned on the same capital over the same lot windows.

#### Scenario: Position bought during the period
- **WHEN** an instrument was bought on 2026-02-10 and the period is year to date
- **THEN** its benchmark return is taken from 2026-02-09 to the closing date, not from the start of the year.

#### Scenario: Money excess
- **WHEN** a position's money contribution is 300 after taxes of 40, and the same capital in the benchmark over the same lot windows would have earned 450
- **THEN** its money excess before taxes is -110.

## ADDED Requirements

### Requirement: Portfolio against the benchmark before taxes
For each period with benchmark prices Lens SHALL compare the money the portfolio's instruments earned before taxes
and after fees with the money the same capital would have earned in the benchmark over the same lot windows. Only
instruments whose every lot can be compared SHALL count, and cash SHALL NOT count. Lens SHALL report the
difference, both sums as a return on the compared capital, and the compared share of the capital.

#### Scenario: Behind before taxes
- **WHEN** the compared instruments earned 6,000 after taxes of 900 on a capital of 70,000, and the benchmark would have earned 7,400
- **THEN** the portfolio is behind by 500 before taxes, with +9.86% against +10.57% on the same money.

#### Scenario: Instrument with a lot that cannot be compared
- **WHEN** one instrument has a lot without capital
- **THEN** that instrument does not count, and the compared share of the capital is below 100%.
