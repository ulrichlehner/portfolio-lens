# Spec Delta

## ADDED Requirements

### Requirement: Lead card date range
When the comparison start is after the first trade, the Overview SHALL title the period since the first trade with the
range from the comparison start to the comparison date and say next to it why the comparison starts there. The
Performance view SHALL keep the range of the whole history and say that the benchmark comparison starts later. The
period's label SHALL stay "Since first trade".

#### Scenario: Benchmark history starts later
- **WHEN** the first trade is on 2023-03-06, the first benchmark price is from 2024-01-02 and the comparison date is 2026-07-20
- **THEN** the Overview shows "Since first trade" with the range "2024-01-02 to 2026-07-20" and the line "The comparison starts on this day because no benchmark prices exist earlier."

#### Scenario: Gold compared
- **WHEN** the comparison start is 2024-01-02 and gold is compared
- **THEN** the line reads "The comparison starts on this day because no benchmark or gold prices exist earlier."

#### Scenario: Prices cover the first trade
- **WHEN** the benchmark prices start before the first trade
- **THEN** the range runs from the day before the first trade as before and no line is added.

#### Scenario: Performance view
- **WHEN** the comparison start is 2024-01-02 and the first trade is in 2023
- **THEN** the Performance view's range still opens on the whole history and a line says the comparison with the benchmark starts on the first day with benchmark prices.
