## MODIFIED Requirements

### Requirement: Instrument against the benchmark
For each instrument and period Lens SHALL report the benchmark return over the instrument's holding window and the
excess return before taxes: the instrument's time-weighted return, which PP calculates without the instrument's
taxes and after its fees, less the benchmark return. Lens SHALL NOT add the instrument's taxes to that return. It
SHALL also report the money excess before taxes: the money contribution with its taxes added back, less what the same
capital earned in the benchmark over the same lot windows.

#### Scenario: Position bought during the period
- **WHEN** an instrument was bought on 2026-02-10 and the period is year to date
- **THEN** its benchmark return is taken from 2026-02-09 to the closing date, not from the start of the year.

#### Scenario: Excess before taxes
- **WHEN** PP reports an instrument's time-weighted return of +6.0% in a period in which it paid taxes of 40, and the benchmark returned +9.0% over its holding window
- **THEN** its excess return is -3.0 percentage points.

#### Scenario: Money excess
- **WHEN** a position's money contribution is 300 after taxes of 40, and the same capital in the benchmark over the same lot windows would have earned 450
- **THEN** its money excess before taxes is -110.
