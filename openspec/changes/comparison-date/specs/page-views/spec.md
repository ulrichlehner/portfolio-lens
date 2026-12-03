## ADDED Requirements

### Requirement: Lead card comparison date
When the comparison date is earlier than the holdings valuation date, the sources of the lead card on the Overview and
in the Strategy view SHALL name the comparison date and that it is the last day with prices for the yardsticks. When
both dates are the same, the sources SHALL NOT add this line.

#### Scenario: Compared up to the day before
- **WHEN** the holdings are valued on 2026-12-03 and the comparison date is 2026-12-02
- **THEN** the lead card sources show "Compared up to 2026-12-02, the last day with benchmark prices".

#### Scenario: Same day
- **WHEN** the comparison date is the valuation date
- **THEN** the lead card sources show no comparison date line.
