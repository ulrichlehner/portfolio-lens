## MODIFIED Requirements

### Requirement: Performance data status
The section SHALL state the valuation date, the comparison date when it is earlier than the valuation date, the cost
basis method, whether taxes and fees are excluded from the cost basis, the date of the last benchmark price and, when
a figure is missing, the reason, such as no trades, period not available, trade warnings, benchmark unavailable or
benchmark not configured.

#### Scenario: Trade warnings
- **WHEN** PP reports trade warnings for two instruments
- **THEN** the section states that two instruments have incomplete lot data and marks their rows.

#### Scenario: Comparison before the valuation date
- **WHEN** the valuation date is 2026-12-03 and the comparison date is 2026-12-02
- **THEN** the section states the valuation date and that the figures are compared up to 2026-12-02, the last day with benchmark prices.
